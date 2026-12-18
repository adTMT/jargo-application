// Pre-builds pictures, translations and example sentences for every word of
// the standard courses, so new companies don't have to wait for them.
//
//   npx tsx --env-file=.env.local scripts/build-standard-seed.mts
//
// Writes src/lib/standard-seed.json. Safe to run again: only fills what is missing.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { enrichTerms } from "@/lib/ai";
import { findImagesForTerms, normalizeTerm } from "@/lib/images";
import { LANGUAGE_CODES } from "@/lib/languages";
import { STANDARD_COURSES, STANDARD_IMAGE_QUERIES } from "@/lib/standard-catalog";
import type { StandardSeed } from "@/lib/standard-seed";

const FILE = join(process.cwd(), "src/lib/standard-seed.json");
const seed: StandardSeed = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : { terms: {} };
const save = () => writeFileSync(FILE, JSON.stringify(seed, null, 1) + "\n");

const dutchFor = new Map<string, string>();
for (const c of STANDARD_COURSES) for (const [dutch] of c.words) dutchFor.set(normalizeTerm(dutch), dutch);
for (const [term, dutch] of dutchFor) {
  seed.terms[term] ??= { dutch, syllables: null, exampleNl: null, imageQuery: STANDARD_IMAGE_QUERIES[term] ?? null, translations: {}, image: null };
}
const languages: string[] = [...LANGUAGE_CODES];
console.log(`${dutchFor.size} woorden, ${languages.length} talen`);

async function translations() {
  const todo = [...dutchFor.keys()].filter((t) => !seed.terms[t].exampleNl || languages.some((l) => !seed.terms[t].translations[l]));
  console.log(`vertalen: ${todo.length} woorden`);
  // Per 60 words, so progress is saved along the way.
  for (let i = 0; i < todo.length; i += 60) {
    const part = todo.slice(i, i + 60);
    const byDutch = new Map(part.map((t) => [seed.terms[t].dutch.trim().toLowerCase(), t]));
    try {
      const result = await enrichTerms(
        part.map((t) => seed.terms[t].dutch),
        languages,
        Object.fromEntries(part.map((t) => [seed.terms[t].dutch, seed.terms[t].imageQuery ?? ""])),
      );
      for (const item of result) {
        const term = byDutch.get(item.dutch.trim().toLowerCase());
        if (!term) continue;
        const entry = seed.terms[term];
        entry.syllables ??= item.syllables;
        entry.exampleNl ??= item.example_nl;
        for (const t of item.translations) {
          const lang = t.language.trim().toLowerCase();
          if (languages.includes(lang) && t.text.trim() && !entry.translations[lang]) entry.translations[lang] = t.text.trim();
        }
      }
    } catch (error) {
      console.warn("vertalen mislukt voor een deel:", error instanceof Error ? error.message : error);
    }
    save();
    console.log(`vertalen: ${Math.min(i + 60, todo.length)}/${todo.length}`);
  }
}

async function pictures() {
  const todo = [...dutchFor.keys()].filter((t) => !seed.terms[t].image);
  console.log(`foto's zoeken: ${todo.length} woorden`);
  for (let i = 0; i < todo.length; i += 50) {
    const part = todo.slice(i, i + 50);
    // Only Wikimedia here: its pictures may be linked from anywhere. Pixabay pictures
    // must live on our own server, so those are fetched when a company uses the course.
    const found = await findImagesForTerms(
      part.map((term) => ({ term, dutch: seed.terms[term].dutch, query: seed.terms[term].imageQuery })),
      { pixabay: false },
    );
    for (const [term, c] of found) {
      if (c.source === "pixabay") continue;
      seed.terms[term].image = { url: c.url, source: c.source, pageUrl: c.pageUrl, credit: c.credit, license: c.license };
    }
    save();
    console.log(`foto's: ${Math.min(i + 50, todo.length)}/${todo.length}`);
  }
}

await Promise.all([translations(), pictures()]);
const entries = Object.values(seed.terms);
console.log(
  `klaar: ${entries.filter((e) => e.image).length} foto's, ${entries.filter((e) => languages.every((l) => e.translations[l])).length} volledig vertaald, van ${entries.length}`,
);
