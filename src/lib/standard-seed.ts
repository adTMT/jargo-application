import { db, schema } from "@/lib/db";
import { libraryImages } from "@/lib/images";
import data from "./standard-seed.json";

/**
 * Pictures, translations and example sentences made in advance for the words
 * of the standard courses (see scripts/build-standard-seed.mts). Copying them
 * into the shared tables means a new company doesn't wait for the AI or the
 * picture search.
 */
export type StandardSeed = {
  terms: Record<
    string,
    {
      dutch: string;
      syllables: string | null;
      exampleNl: string | null;
      imageQuery: string | null;
      translations: Record<string, string>;
      image: {
        url: string;
        source: "wikipedia" | "wikimedia";
        pageUrl: string | null;
        credit: string | null;
        license: string | null;
      } | null;
    }
  >;
};

const seed = data as StandardSeed;

/** Copies what we have in advance for these terms into the shared tables. Never overwrites. */
export async function applyStandardSeed(terms: string[]) {
  const known = Array.from(new Set(terms)).filter((t) => seed.terms[t]);
  if (known.length === 0) return;

  const info = known
    .map((term) => ({ term, ...seed.terms[term] }))
    .filter((e) => e.syllables || e.exampleNl)
    .map((e) => ({ term: e.term, syllables: e.syllables, exampleNl: e.exampleNl, imageQuery: e.imageQuery }));
  for (let i = 0; i < info.length; i += 200) {
    await db.insert(schema.termInfo).values(info.slice(i, i + 200)).onConflictDoNothing();
  }

  const translations = known.flatMap((term) =>
    Object.entries(seed.terms[term].translations).map(([language, text]) => ({ term, language, text })),
  );
  for (let i = 0; i < translations.length; i += 300) {
    await db.insert(schema.translations).values(translations.slice(i, i + 300)).onConflictDoNothing();
  }

  const library = await libraryImages(known);
  const images = known
    .filter((term) => seed.terms[term].image && !library.has(term))
    .map((term) => ({ term, ...seed.terms[term].image! }));
  for (let i = 0; i < images.length; i += 200) {
    await db.insert(schema.images).values(images.slice(i, i + 200));
  }
}
