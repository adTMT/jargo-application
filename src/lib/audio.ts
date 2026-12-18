import path from "node:path";
import { inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { audioKey } from "@/lib/audio-key";
import { absoluteUrl } from "@/lib/worker-data";

export { audioKey };

/**
 * Pre-made speech (e.g. a Flemish voice made with Chatterbox/Babbeldoos on Colab).
 *
 * Files are made once, outside the app, then imported with `npm run audio:import`.
 * Where they live:
 *   - by default in web/data/audio, served by /api/files/audio/<name>
 *   - or on any storage (Cloudflare R2, Supabase Storage…): set AUDIO_BASE_URL to the
 *     public folder URL and upload the same files there.
 * Texts without a clip are read by the phone's own voice, as before.
 */

export const AUDIO_DIR = path.join(process.cwd(), "data", "audio");

/** File names we make and serve: a hash or uuid, then a known audio type. */
export const AUDIO_FILE = /^[0-9a-z-]{8,64}\.(mp3|ogg|m4a|wav)$/;

function clipUrl(request: Request, file: string) {
  if (/^https:\/\//.test(file)) return file;
  const base = process.env.AUDIO_BASE_URL?.trim().replace(/\/$/, "");
  if (base) return `${base}/${file}`;
  return absoluteUrl(request, `/api/files/audio/${file}`);
}

/**
 * Clips for these texts, as { audioKey(text): url }. Texts without a clip are left out.
 * The phone looks texts up with the same audioKey rules.
 */
export async function audioFor(request: Request, texts: (string | null | undefined)[]) {
  const keys = Array.from(new Set(texts.filter((t): t is string => !!t?.trim()).map(audioKey)));
  const out: Record<string, string> = {};
  for (let i = 0; i < keys.length; i += 400) {
    const rows = await db
      .select({ key: schema.audioClips.key, file: schema.audioClips.file })
      .from(schema.audioClips)
      .where(inArray(schema.audioClips.key, keys.slice(i, i + 400)));
    for (const row of rows) {
      const url = clipUrl(request, row.file);
      if (url) out[row.key] = url;
    }
  }
  return out;
}
