import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { UPLOAD_DIR } from "@/lib/uploads";

/**
 * Pixabay: a fast photo API with clear stock photos of tools, machines and
 * workplaces. Used first when PIXABAY_API_KEY is set; Wikimedia stays the fallback.
 *
 * Pixabay's rules: cache search results for 24 hours, and don't hotlink
 * pictures permanently: a chosen picture is downloaded to our own server first.
 * Limit: 100 requests per minute per key.
 */

const KEY = process.env.PIXABAY_API_KEY?.trim();
export const pixabayEnabled = () => Boolean(KEY);

export type PixabayHit = {
  /** Temporary preview URL on Pixabay (only for showing search results). */
  previewUrl: string;
  pageUrl: string;
  credit: string;
};

const DAY = 24 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; hits: PixabayHit[] }>();

// At most 4 requests at the same time and ~90 per minute, under Pixabay's limit.
const MAX_PARALLEL = 4;
const MIN_GAP_MS = 667;
let active = 0;
let lastStart = 0;
const waiting: (() => void)[] = [];
async function slot() {
  while (active >= MAX_PARALLEL) await new Promise<void>((r) => waiting.push(r));
  active++;
  const wait = lastStart + MIN_GAP_MS - Date.now();
  lastStart = Math.max(Date.now(), lastStart + MIN_GAP_MS);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}
function release() {
  active--;
  waiting.shift()?.();
}

/** Photos for a search phrase, best first. `lang` is the language of the phrase. */
export async function pixabaySearch(query: string, lang: "en" | "nl", perPage = 5): Promise<PixabayHit[]> {
  if (!KEY || !query.trim()) return [];
  const cacheKey = `${lang}|${perPage}|${query.trim().toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < DAY) return cached.hits;

  const url = new URL("https://pixabay.com/api/");
  url.searchParams.set("key", KEY);
  url.searchParams.set("q", query.trim().slice(0, 100));
  url.searchParams.set("lang", lang);
  url.searchParams.set("image_type", "photo");
  url.searchParams.set("safesearch", "true");
  url.searchParams.set("per_page", String(Math.max(3, Math.min(perPage, 20))));

  await slot();
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 15_000));
        continue;
      }
      if (!res.ok) throw new Error(`Pixabay ${res.status}`);
      const data = (await res.json()) as { hits?: { webformatURL: string; pageURL: string; user: string }[] };
      const hits = (data.hits ?? []).map((h) => ({
        previewUrl: h.webformatURL,
        pageUrl: h.pageURL,
        credit: `${h.user} via Pixabay`,
      }));
      cache.set(cacheKey, { at: Date.now(), hits });
      return hits;
    }
    throw new Error("Pixabay rate limit");
  } finally {
    release();
  }
}

/** Pixabay preview links we accept when a company picks one. */
export function isPixabayUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "pixabay.com" && url.pathname.startsWith("/get/");
  } catch {
    return false;
  }
}

/** Downloads a Pixabay picture to our own server and returns its local URL. */
export async function storePixabayImage(previewUrl: string) {
  if (!isPixabayUrl(previewUrl)) throw new Error("Not a Pixabay picture");
  const res = await fetch(previewUrl, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Pixabay download ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const ext = bytes[0] === 0x89 ? "png" : "jpg";
  await mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${crypto.randomUUID()}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), bytes);
  return `/api/files/${name}`;
}

export const PIXABAY_LICENSE = "Pixabay Content License";
