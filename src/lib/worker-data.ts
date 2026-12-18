import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { companyTranslationMap } from "@/lib/translations";
import type { Worker } from "@/lib/db/schema";

/**
 * Makes "/api/files/x.jpg" absolute so the phone can load it.
 * Uses the address the phone itself called (Host header), not request.url: with
 * `next dev -H 0.0.0.0` that is "http://0.0.0.0:3000", which a phone cannot open.
 */
export function absoluteUrl(request: Request, url: string | null | undefined) {
  if (!url) return null;
  if (/^https?:\/\//.test(url)) return url;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? new URL(request.url).protocol.replace(":", "");
  const base = host && /^[\w.\-\[\]:]+$/.test(host) ? `${proto}://${host}` : request.url;
  return new URL(url, base).toString();
}

/** Ready words of a lesson with picture, translation and the worker's level. */
export async function lessonWordsForWorker(request: Request, worker: Worker, lessonId: string) {
  const rows = await db
    .select({
      id: schema.words.id,
      dutch: schema.words.dutch,
      term: schema.words.term,
      imageUrl: schema.images.url,
      syllables: schema.termInfo.syllables,
      exampleNl: schema.termInfo.exampleNl,
      level: schema.wordProgress.level,
      lastSeenAt: schema.wordProgress.lastSeenAt,
    })
    .from(schema.words)
    .leftJoin(schema.images, eq(schema.images.id, schema.words.imageId))
    .leftJoin(schema.termInfo, eq(schema.termInfo.term, schema.words.term))
    .leftJoin(
      schema.wordProgress,
      and(eq(schema.wordProgress.wordId, schema.words.id), eq(schema.wordProgress.workerId, worker.id)),
    )
    .where(and(eq(schema.words.lessonId, lessonId), eq(schema.words.status, "ready")))
    .orderBy(asc(schema.words.sortOrder), asc(schema.words.createdAt));

  const translations = await translationsFor(
    rows.map((r) => r.term),
    worker.language,
    worker.companyId,
  );
  return rows.map((r) => ({
    id: r.id,
    dutch: r.dutch,
    term: r.term,
    imageUrl: absoluteUrl(request, r.imageUrl),
    syllables: r.syllables,
    exampleNl: r.exampleNl,
    translation: translations.get(r.term) ?? null,
    level: r.level ?? 0,
    seen: r.level !== null,
    lastSeenAt: r.lastSeenAt ? r.lastSeenAt.getTime() : null,
  }));
}

/** Worker's language first, English as a fallback. Company corrections win. */
export async function translationsFor(terms: string[], language: string, companyId: string) {
  const map = new Map<string, { text: string; language: string }>();
  const all = await companyTranslationMap(companyId, terms, [language, "en"]);
  for (const [term, byLanguage] of all) {
    const pick = byLanguage.get(language) ? language : "en";
    const value = byLanguage.get(pick);
    if (value) map.set(term, { text: value.text, language: pick });
  }
  return map;
}

/** Extra pictures from other lessons, used as wrong answers in the quiz. */
export async function distractorPool(request: Request, worker: Worker, lessonId: string) {
  const rows = await db
    .select({ id: schema.words.id, dutch: schema.words.dutch, term: schema.words.term, imageUrl: schema.images.url })
    .from(schema.words)
    .innerJoin(schema.images, eq(schema.images.id, schema.words.imageId))
    .innerJoin(schema.lessons, eq(schema.lessons.id, schema.words.lessonId))
    .where(
      and(
        eq(schema.words.companyId, worker.companyId),
        eq(schema.lessons.published, true),
        ne(schema.words.lessonId, lessonId),
        eq(schema.words.status, "ready"),
      ),
    )
    .orderBy(sql`random()`)
    .limit(12);
  const translations = await translationsFor(
    rows.map((r) => r.term),
    worker.language,
    worker.companyId,
  );
  return rows.map((r) => ({
    id: r.id,
    dutch: r.dutch,
    term: r.term,
    imageUrl: absoluteUrl(request, r.imageUrl),
    translation: translations.get(r.term) ?? null,
    exampleNl: null,
  }));
}
