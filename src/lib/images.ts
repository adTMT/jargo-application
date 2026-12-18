import { asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { PIXABAY_LICENSE, pixabayEnabled, pixabaySearch, storePixabayImage } from "@/lib/pixabay";

/**
 * Finds pictures for words.
 *
 * 1. If the image library already has a picture for a term, reuse it.
 * 2. Otherwise search Wikimedia (no API key needed), save the result in the
 *    library and use it. The next time any company uploads the same word, the
 *    saved picture is used and no search happens.
 *
 * With PIXABAY_API_KEY set, Pixabay is tried first (fast, clear stock photos).
 *
 * Wikimedia rate-limits anonymous clients, so every request goes through one
 * throttled queue and lookups are batched (up to 50 titles per request).
 */

// Wikimedia asks API clients to identify themselves.
const USER_AGENT = "JargoApp/0.1 (workplace Dutch learning app; student project)";
const THUMB_WIDTH = 800;
const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;
const MIN_GAP_MS = 1100;
const BATCH = 50;

export type ImageCandidate = {
  url: string;
  source: "wikipedia" | "wikimedia" | "pixabay";
  pageUrl: string | null;
  credit: string | null;
  license: string | null;
  fileName: string;
};

export function normalizeTerm(word: string) {
  return word.trim().replace(/\s+/g, " ").toLowerCase();
}

// ---------- throttled Wikimedia client ----------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely shaped external JSON
function wikiGet(host: string, params: Record<string, string>): Promise<any> {
  const task = async () => {
    const url = new URL(`https://${host}/w/api.php`);
    for (const [k, v] of Object.entries({ format: "json", formatversion: "2", ...params })) {
      url.searchParams.set(k, v);
    }
    for (let attempt = 0; attempt < 4; attempt++) {
      const wait = lastRequestAt + MIN_GAP_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastRequestAt = Date.now();
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(10_000),
      });
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get("retry-after")) || 5;
        await sleep(Math.min(retryAfter, 30) * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`Wikimedia ${res.status}`);
      return res.json();
    }
    throw new Error("Wikimedia rate limit");
  };
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

function chunks<T>(list: T[], size: number) {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function cleanUrl(url: string) {
  const u = new URL(url);
  u.search = "";
  return u.toString();
}

function stripHtml(value: unknown) {
  if (typeof value !== "string") return null;
  const text = value.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  return text ? text.slice(0, 200) : null;
}

// ---------- lookups ----------

/** Lead image file of the Wikipedia article for each title (follows redirects). */
async function wikipediaImages(lang: "nl" | "en", titles: string[]) {
  const result = new Map<string, string>(); // input title → file name
  for (const batch of chunks(titles, BATCH)) {
    const data = await wikiGet(`${lang}.wikipedia.org`, {
      action: "query",
      prop: "pageimages",
      piprop: "name",
      redirects: "1",
      titles: batch.join("|"),
    });
    const q = data?.query ?? {};
    const follow = (title: string) => {
      let t = title;
      for (const map of [q.normalized ?? [], q.redirects ?? []] as { from: string; to: string }[][]) {
        t = map.find((m) => m.from === t)?.to ?? t;
      }
      return t;
    };
    const byTitle = new Map<string, string>();
    for (const page of (q.pages ?? []) as { title: string; pageimage?: string; missing?: boolean }[]) {
      if (!page.missing && page.pageimage && ALLOWED_EXT.test(page.pageimage)) {
        byTitle.set(page.title, page.pageimage);
      }
    }
    for (const title of batch) {
      const file = byTitle.get(follow(title));
      if (file) result.set(title, file);
    }
  }
  return result;
}

/** File names from a Wikimedia Commons search. */
async function commonsSearch(query: string, limit: number): Promise<string[]> {
  const data = await wikiGet("commons.wikimedia.org", {
    action: "query",
    list: "search",
    srsearch: `${query} filetype:bitmap`,
    srnamespace: "6",
    srlimit: String(limit),
  });
  const results: { title: string }[] = data?.query?.search ?? [];
  return results.map((r) => r.title.replace(/^File:/, "")).filter((name) => ALLOWED_EXT.test(name));
}

const fileKey = (name: string) => name.replace(/ /g, "_");

/** Resolves Commons file names to thumbnail URLs + credit/licence. */
async function fileDetails(names: string[], source: ImageCandidate["source"]) {
  const byName = new Map<string, ImageCandidate>();
  const unique = Array.from(new Set(names.map(fileKey)));
  for (const batch of chunks(unique, BATCH)) {
    const data = await wikiGet("commons.wikimedia.org", {
      action: "query",
      prop: "imageinfo",
      iiprop: "url|mime|extmetadata",
      iiurlwidth: String(THUMB_WIDTH),
      iiextmetadatafilter: "Artist|LicenseShortName",
      titles: batch.map((n) => `File:${n}`).join("|"),
    });
    const pages: {
      title: string;
      imageinfo?: {
        thumburl?: string;
        url: string;
        descriptionurl?: string;
        mime?: string;
        extmetadata?: Record<string, { value: string }>;
      }[];
    }[] = data?.query?.pages ?? [];
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (!info || !info.mime?.startsWith("image/") || info.mime === "image/svg+xml") continue;
      const fileName = page.title.replace(/^File:/, "");
      byName.set(fileKey(fileName), {
        url: cleanUrl(info.thumburl ?? info.url),
        source,
        pageUrl: info.descriptionurl ?? null,
        credit: stripHtml(info.extmetadata?.Artist?.value),
        license: stripHtml(info.extmetadata?.LicenseShortName?.value),
        fileName,
      });
    }
  }
  return byName;
}

export type TermToFind = { term: string; dutch: string; query?: string | null };

/**
 * Finds one picture per term, using as few Wikimedia requests as possible:
 * Dutch Wikipedia → English Wikipedia (AI search phrase) → Commons search.
 */
export async function findImagesForTerms(items: TermToFind[], options: { pixabay?: boolean } = {}) {
  const found = new Map<string, ImageCandidate>();
  if (items.length === 0) return found;

  const fileFor = new Map<string, { file: string; source: ImageCandidate["source"] }>();
  const left = () => items.filter((i) => !fileFor.has(i.term) && !found.has(i.term));

  const lookup = async (lang: "nl" | "en", list: TermToFind[], titleOf: (i: TermToFind) => string) => {
    if (list.length === 0) return;
    const files = await wikipediaImages(lang, list.map(titleOf));
    for (const i of list) {
      const file = files.get(titleOf(i));
      if (file && !fileFor.has(i.term)) fileFor.set(i.term, { file, source: "wikipedia" });
    }
  };

  // Pixabay first: one quick search per term, the best photo is downloaded to our server.
  if (pixabayEnabled() && options.pixabay !== false) {
    await Promise.all(
      items.map(async (i) => {
        try {
          const [hit] = i.query ? await pixabaySearch(i.query, "en", 3) : await pixabaySearch(i.dutch, "nl", 3);
          if (!hit) return;
          const url = await storePixabayImage(hit.previewUrl);
          found.set(i.term, {
            url,
            source: "pixabay",
            pageUrl: hit.pageUrl,
            credit: hit.credit,
            license: PIXABAY_LICENSE,
            fileName: url,
          });
        } catch (error) {
          console.warn("[images] pixabay failed", i.term, error instanceof Error ? error.message : error);
        }
      }),
    );
    if (found.size === items.length) return found;
  }

  try {
    // An English search phrase ("hard hat") is less ambiguous than the Dutch
    // word ("helm"), so it goes first when we have one.
    await lookup("en", left().filter((i) => i.query), (i) => i.query!);
    await lookup("nl", left(), (i) => i.dutch);
    for (const i of left()) {
      const [file] = await commonsSearch(i.query || i.dutch, 3);
      if (file) fileFor.set(i.term, { file, source: "wikimedia" });
    }
  } catch (error) {
    console.warn("[images] search failed", error);
  }

  if (fileFor.size === 0) return found;
  const details = await fileDetails(
    Array.from(fileFor.values(), (v) => v.file),
    "wikipedia",
  );
  for (const [term, { file, source }] of fileFor) {
    const candidate = details.get(fileKey(file));
    if (candidate) found.set(term, { ...candidate, source });
  }
  return found;
}

/** Several picture options for one word (used when a company wants another photo). */
export async function searchImages(dutch: string, englishQuery: string | null | undefined, limit = 9) {
  // Pixabay previews may be shown in search results; the chosen one is downloaded (see the image route).
  const pixabay: ImageCandidate[] = pixabayEnabled()
    ? (
        await (englishQuery ? pixabaySearch(englishQuery, "en", 6) : pixabaySearch(dutch, "nl", 6)).catch(() => [])
      ).map((h) => ({
        url: h.previewUrl,
        source: "pixabay" as const,
        pageUrl: h.pageUrl,
        credit: h.credit,
        license: PIXABAY_LICENSE,
        fileName: h.previewUrl,
      }))
    : [];
  const wiki = await searchWikimedia(dutch, englishQuery, limit).catch(() => []);
  return [...pixabay, ...wiki].slice(0, Math.max(limit, pixabay.length + 3));
}

async function searchWikimedia(dutch: string, englishQuery: string | null | undefined, limit: number) {
  const files: { file: string; source: ImageCandidate["source"] }[] = [];
  const nl = await wikipediaImages("nl", [dutch]);
  if (nl.get(dutch)) files.push({ file: nl.get(dutch)!, source: "wikipedia" });
  if (englishQuery) {
    const en = await wikipediaImages("en", [englishQuery]);
    if (en.get(englishQuery)) files.push({ file: en.get(englishQuery)!, source: "wikipedia" });
  }
  const search = await commonsSearch(englishQuery || dutch, limit);
  files.push(...search.map((file) => ({ file, source: "wikimedia" as const })));
  if (englishQuery && files.length < limit) {
    const extra = await commonsSearch(dutch, limit - files.length);
    files.push(...extra.map((file) => ({ file, source: "wikimedia" as const })));
  }

  const details = await fileDetails(
    files.map((f) => f.file),
    "wikimedia",
  );
  const seen = new Set<string>();
  const out: ImageCandidate[] = [];
  for (const { file, source } of files) {
    const c = details.get(fileKey(file));
    if (!c || seen.has(c.url)) continue;
    seen.add(c.url);
    out.push({ ...c, source });
  }
  return out.slice(0, limit);
}

/** Library images for terms (oldest first = the default picture for a term). */
export async function libraryImages(terms: string[]) {
  const map = new Map<string, typeof schema.images.$inferSelect>();
  if (terms.length === 0) return map;
  const rows = await db
    .select()
    .from(schema.images)
    .where(inArray(schema.images.term, terms))
    .orderBy(asc(schema.images.createdAt));
  for (const row of rows) if (!map.has(row.term)) map.set(row.term, row);
  return map;
}

export async function saveImage(
  term: string,
  candidate: Omit<ImageCandidate, "fileName" | "source"> & { source: "wikipedia" | "wikimedia" | "pixabay" | "upload" },
) {
  const [row] = await db
    .insert(schema.images)
    .values({
      term,
      url: candidate.url,
      source: candidate.source,
      pageUrl: candidate.pageUrl,
      credit: candidate.credit,
      license: candidate.license,
    })
    .returning();
  return row;
}

export async function firstImageForTerm(term: string) {
  return db.query.images.findFirst({
    where: eq(schema.images.term, term),
    orderBy: asc(schema.images.createdAt),
  });
}
