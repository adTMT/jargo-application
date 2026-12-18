// Lists every Dutch word and example sentence that still needs a voice clip.
//
//   npm run audio:export            only texts without a clip
//   npm run audio:export -- --all   every text (e.g. to redo everything with a new voice)
//
// Writes data/audio/texts.json: [{ "key": "...", "text": "..." }].
// Take that file to Colab (scripts/audio/generate_voice.py), then bring the result back
// with `npm run audio:import`.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { audioKey } from "@/lib/audio-key";
import { STANDARD_COURSES } from "@/lib/standard-catalog";

const all = process.argv.includes("--all");
const texts = new Map<string, string>();
const add = (text: string | null | undefined) => {
  const clean = text?.replace(/\s+/g, " ").trim();
  if (clean) texts.set(audioKey(clean), texts.get(audioKey(clean)) ?? clean);
};

// 1. Words that companies use, with their example sentences.
const words = await db
  .select({ dutch: schema.words.dutch, exampleNl: schema.termInfo.exampleNl })
  .from(schema.words)
  .leftJoin(schema.termInfo, eq(schema.termInfo.term, schema.words.term));
for (const w of words) {
  add(w.dutch);
  add(w.exampleNl);
}

// 2. The standard courses, also before any company picked them.
for (const course of STANDARD_COURSES) for (const [dutch] of course.words) add(dutch);
const seedFile = join(process.cwd(), "src/lib/standard-seed.json");
if (existsSync(seedFile)) {
  const seed = JSON.parse(readFileSync(seedFile, "utf8")) as { terms?: Record<string, { exampleNl?: string | null }> };
  for (const t of Object.values(seed.terms ?? {})) add(t.exampleNl);
}

// 3. Leave out what already has a clip.
let skipped = 0;
if (!all) {
  const keys = [...texts.keys()];
  for (let i = 0; i < keys.length; i += 400) {
    const done = await db
      .select({ key: schema.audioClips.key })
      .from(schema.audioClips)
      .where(inArray(schema.audioClips.key, keys.slice(i, i + 400)));
    for (const d of done) {
      texts.delete(d.key);
      skipped++;
    }
  }
}

const dir = join(process.cwd(), "data", "audio");
mkdirSync(dir, { recursive: true });
const out = join(dir, "texts.json");
writeFileSync(out, JSON.stringify([...texts].map(([key, text]) => ({ key, text })), null, 1) + "\n");
console.log(`${texts.size} teksten in ${out}${skipped ? ` (${skipped} hebben al een opname)` : ""}`);
process.exit(0);
