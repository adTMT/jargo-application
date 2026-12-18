import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { companyTranslations } from "@/lib/db/schema";

export type Translation = { text: string; edited: boolean };

/**
 * Translations for these terms and languages as a company sees them:
 * the company's own version when it wrote one, otherwise the automatic one.
 * Result: term → language → translation.
 */
export async function companyTranslationMap(companyId: string, terms: string[], languages: string[]) {
  const map = new Map<string, Map<string, Translation>>();
  if (terms.length === 0 || languages.length === 0) return map;

  const [auto, own] = await Promise.all([
    db
      .select()
      .from(schema.translations)
      .where(and(inArray(schema.translations.term, terms), inArray(schema.translations.language, languages))),
    db
      .select()
      .from(companyTranslations)
      .where(
        and(
          eq(companyTranslations.companyId, companyId),
          inArray(companyTranslations.term, terms),
          inArray(companyTranslations.language, languages),
        ),
      ),
  ]);

  const set = (term: string, language: string, value: Translation) => {
    if (!map.has(term)) map.set(term, new Map());
    map.get(term)!.set(language, value);
  };
  for (const row of auto) set(row.term, row.language, { text: row.text, edited: false });
  // The company's own version always wins.
  for (const row of own) set(row.term, row.language, { text: row.text, edited: true });
  return map;
}
