import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { aiErrorMessage, enrichTerms } from "@/lib/ai";
import { findImagesForTerms, libraryImages, saveImage } from "@/lib/images";
import { STANDARD_IMAGE_QUERIES } from "@/lib/standard-catalog";
import { applyStandardSeed } from "@/lib/standard-seed";

/**
 * Background job: makes sure every word of a company has
 *  - AI info (example sentence, syllables, image search phrase)
 *  - a translation in every language its workers speak
 *  - a picture
 * Everything is cached globally per term, so repeated words cost nothing.
 */

const running = new Map<string, Promise<void>>();
const lastError = new Map<string, string>();

export function processingError(companyId: string) {
  return lastError.get(companyId) ?? null;
}

/** Models sometimes answer with another code for the same language. */
const LANGUAGE_ALIASES: Record<string, string> = {
  ber: "rif", tarifit: "rif", riffian: "rif", rifian: "rif", riffijns: "rif",
  ara: "ar", arb: "ar", som: "so", tur: "tr", eng: "en", fas: "fa", per: "fa", prs: "fa",
  pus: "ps", kur: "ku", ckb: "ku", kmr: "ku", tir: "ti", amh: "am", ukr: "uk", rus: "ru",
  pol: "pl", ron: "ro", rum: "ro", bul: "bg", spa: "es", por: "pt", fra: "fr", fre: "fr",
};
function normalizeLanguage(code: string) {
  const c = code.trim().toLowerCase().split(/[-_]/)[0];
  return LANGUAGE_ALIASES[c] ?? c;
}

/** Starts processing (or joins the run already in progress). */
export function processCompany(companyId: string) {
  const current = running.get(companyId);
  if (current) return current;
  const run = doProcess(companyId)
    .catch((error) => console.error("[processing] failed", error))
    .finally(() => running.delete(companyId));
  running.set(companyId, run);
  return run;
}

async function companyLanguages(companyId: string) {
  const rows = await db
    .selectDistinct({ language: schema.workers.language })
    .from(schema.workers)
    .where(eq(schema.workers.companyId, companyId));
  // Always include English as a fallback for anyone without a translation.
  return Array.from(new Set(["en", ...rows.map((r) => r.language)]));
}

async function doProcess(companyId: string) {
  const languages = await companyLanguages(companyId);
  const words = await db
    .select({ id: schema.words.id, dutch: schema.words.dutch, term: schema.words.term, status: schema.words.status })
    .from(schema.words)
    .where(eq(schema.words.companyId, companyId));
  if (words.length === 0) return;

  // Pre-made translations and pictures of standard words: no AI or search needed for those.
  await applyStandardSeed(words.map((w) => w.term));

  // New words first, so they're ready quickly. Pictures for words whose search
  // phrase we already know (e.g. standard courses) are looked up meanwhile.
  const tried = new Set<string>();
  const fresh = words.filter((w) => w.status === "pending");
  await Promise.all([enrich(companyId, fresh, languages), attachImages(companyId, tried, true)]);
  // Then the rest of the pictures, now with the AI's search phrases, and mark every word ready.
  await attachImages(companyId, tried, false);
  // Last: translations still missing for older words (e.g. a worker with a new language).
  await enrich(companyId, words, languages);
}

/** AI enrichment for terms that miss info or a translation. */
async function enrich(companyId: string, words: { dutch: string; term: string }[], languages: string[]) {
  if (words.length === 0) return;
  const terms = Array.from(new Map(words.map((w) => [w.term, w.dutch])).entries());
  const termKeys = terms.map(([term]) => term);

  const [infoRows, translationRows] = await Promise.all([
    db.select({ term: schema.termInfo.term }).from(schema.termInfo).where(inArray(schema.termInfo.term, termKeys)),
    db
      .select({ term: schema.translations.term, language: schema.translations.language })
      .from(schema.translations)
      .where(and(inArray(schema.translations.term, termKeys), inArray(schema.translations.language, languages))),
  ]);
  const hasInfo = new Set(infoRows.map((r) => r.term));
  const hasTranslation = new Set(translationRows.map((r) => `${r.term}|${r.language}`));

  const needsAi = terms.filter(
    ([term]) => !hasInfo.has(term) || languages.some((lang) => !hasTranslation.has(`${term}|${lang}`)),
  );
  if (needsAi.length === 0) return;

  // Only ask for the languages that are actually missing (saves requests).
  const missingLanguages = languages.filter((lang) => needsAi.some(([term]) => !hasTranslation.has(`${term}|${lang}`)));
  try {
    const enriched = await enrichTerms(
      needsAi.map(([, dutch]) => dutch),
      missingLanguages.length ? missingLanguages : ["en"],
      // Standard words come with their English meaning, so "stelling" isn't read as scaffolding.
      Object.fromEntries(
        needsAi.filter(([term]) => STANDARD_IMAGE_QUERIES[term]).map(([term, dutch]) => [dutch, STANDARD_IMAGE_QUERIES[term]]),
      ),
    );
    const termByDutch = new Map(needsAi.map(([term, dutch]) => [dutch.trim().toLowerCase(), term]));
    for (const item of enriched) {
      const term = termByDutch.get(item.dutch.trim().toLowerCase());
      if (!term) continue;
      await db
        .insert(schema.termInfo)
        .values({
          term,
          syllables: item.syllables,
          exampleNl: item.example_nl,
          imageQuery: item.image_query_en,
        })
        .onConflictDoNothing();
      for (const t of item.translations) {
        const language = normalizeLanguage(t.language);
        if (!languages.includes(language) || !t.text.trim()) continue;
        await db.insert(schema.translations).values({ term, language, text: t.text.trim() }).onConflictDoNothing();
      }
    }
    lastError.delete(companyId);
  } catch (error) {
    console.warn("[processing] AI step failed", error);
    lastError.set(companyId, aiErrorMessage(error));
  }
}

/**
 * Pictures for words that don't have one yet. With `knownOnly`, only terms
 * that already have a search phrase are searched and nothing is marked ready.
 * `tried` remembers terms searched earlier in this run, so they're not searched twice.
 */
async function attachImages(companyId: string, tried: Set<string>, knownOnly: boolean) {
  const missingImage = await db
    .select({ id: schema.words.id, dutch: schema.words.dutch, term: schema.words.term })
    .from(schema.words)
    .where(
      and(
        eq(schema.words.companyId, companyId),
        or(isNull(schema.words.imageId), eq(schema.words.status, "pending")),
      ),
    );
  if (missingImage.length === 0) return;
  const missingTerms = Array.from(new Set(missingImage.map((w) => w.term)));

  // Reuse pictures already in the library; only search for the rest.
  const library = await libraryImages(missingTerms);
  let toFind = missingTerms.filter((t) => !library.has(t) && !tried.has(t));
  if (toFind.length > 0) {
    const queries = new Map(
      (
        await db
          .select({ term: schema.termInfo.term, imageQuery: schema.termInfo.imageQuery })
          .from(schema.termInfo)
          .where(inArray(schema.termInfo.term, toFind))
      ).map((r) => [r.term, r.imageQuery ?? STANDARD_IMAGE_QUERIES[r.term]]),
    );
    const queryFor = (term: string) => queries.get(term) ?? STANDARD_IMAGE_QUERIES[term];
    if (knownOnly) toFind = toFind.filter((t) => queryFor(t));
    for (const term of toFind) tried.add(term);
    const dutchFor = new Map(missingImage.map((w) => [w.term, w.dutch]));
    const found = await findImagesForTerms(
      toFind.map((term) => ({ term, dutch: dutchFor.get(term)!, query: queryFor(term) ?? undefined })),
    );
    for (const [term, candidate] of found) {
      library.set(term, await saveImage(term, candidate));
    }
  }

  for (const word of missingImage) {
    const image = library.get(word.term);
    // Words without a picture stay usable; the next run tries again.
    if (image) {
      await db
        .update(schema.words)
        .set({ imageId: image.id })
        .where(and(eq(schema.words.id, word.id), isNull(schema.words.imageId)));
    }
    if (!knownOnly) await db.update(schema.words).set({ status: "ready" }).where(eq(schema.words.id, word.id));
  }
}

// ---------- self-healing ----------

const lastHeal = new Map<string, number>();
const HEAL_EVERY_MS = 10 * 60 * 1000;

/** Words of this company that miss a picture or a translation in a worker language. */
export async function missingWork(companyId: string) {
  const languages = await companyLanguages(companyId);
  const words = await db
    .select({ term: schema.words.term, imageId: schema.words.imageId, status: schema.words.status })
    .from(schema.words)
    .where(eq(schema.words.companyId, companyId));
  if (words.length === 0) return { missingTranslations: {} as Record<string, number>, missingImages: 0 };
  const terms = Array.from(new Set(words.map((w) => w.term)));
  const rows = await db
    .select({ term: schema.translations.term, language: schema.translations.language })
    .from(schema.translations)
    .where(and(inArray(schema.translations.term, terms), inArray(schema.translations.language, languages)));
  const have = new Set(rows.map((r) => `${r.term}|${r.language}`));
  const missingTranslations: Record<string, number> = {};
  for (const lang of languages) {
    const count = terms.filter((t) => !have.has(`${t}|${lang}`)).length;
    if (count) missingTranslations[lang] = count;
  }
  return { missingTranslations, missingImages: words.filter((w) => !w.imageId || w.status === "pending").length };
}

/**
 * Called whenever someone opens a lesson. If something is missing (for
 * example the AI key was added later, or a worker with a new language joined),
 * fill it in the background. At most once every 10 minutes per company.
 */
export async function healCompany(companyId: string) {
  if (running.has(companyId)) return;
  if (Date.now() - (lastHeal.get(companyId) ?? 0) < HEAL_EVERY_MS) return;
  lastHeal.set(companyId, Date.now());
  const { missingTranslations, missingImages } = await missingWork(companyId);
  if (Object.keys(missingTranslations).length === 0 && missingImages === 0) return;
  await processCompany(companyId);
}
