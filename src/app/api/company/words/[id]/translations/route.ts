import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { companyTranslations } from "@/lib/db/schema";
import { getCompany } from "@/lib/auth";
import { json, notFound, readJson, unauthorized } from "@/lib/http";
import { LANGUAGE_CODES } from "@/lib/languages";

const Body = z.object({
  translations: z
    .array(
      z.object({
        language: z.enum(LANGUAGE_CODES),
        // Empty text = go back to the automatic translation.
        text: z.string().trim().max(80, "Een vertaling mag maximaal 80 tekens zijn."),
      }),
    )
    .max(LANGUAGE_CODES.length),
});

/** Saves the company's own translations for one word (all languages at once). */
export async function PUT(request: Request, ctx: RouteContext<"/api/company/words/[id]/translations">) {
  const { id } = await ctx.params;
  const company = await getCompany();
  if (!company) return unauthorized();
  const word = await db.query.words.findFirst({
    where: and(eq(schema.words.id, id), eq(schema.words.companyId, company.id)),
  });
  if (!word) return notFound();
  const body = await readJson(request, Body);
  if ("error" in body) return body.error;

  const automatic = new Map(
    (await db.select().from(schema.translations).where(eq(schema.translations.term, word.term))).map((t) => [
      t.language,
      t.text,
    ]),
  );

  for (const { language, text } of body.data.translations) {
    const key = and(
      eq(companyTranslations.companyId, company.id),
      eq(companyTranslations.term, word.term),
      eq(companyTranslations.language, language),
    );
    // Empty, or the same as the automatic one: no override needed.
    if (!text || text === automatic.get(language)) {
      await db.delete(companyTranslations).where(key);
      continue;
    }
    await db
      .insert(companyTranslations)
      .values({ companyId: company.id, term: word.term, language, text })
      .onConflictDoUpdate({
        target: [companyTranslations.companyId, companyTranslations.term, companyTranslations.language],
        set: { text, updatedAt: new Date() },
      });
  }
  return json({ ok: true });
}
