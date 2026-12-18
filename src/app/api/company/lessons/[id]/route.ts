import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getCompany } from "@/lib/auth";
import { json, notFound, readJson, unauthorized } from "@/lib/http";
import { after } from "next/server";
import { healCompany, missingWork, processingError } from "@/lib/processing";
import { companyTranslationMap } from "@/lib/translations";
import { LESSON_ICONS } from "@/lib/constants";

async function load(id: string) {
  const company = await getCompany();
  if (!company) return { error: unauthorized() } as const;
  const lesson = await db.query.lessons.findFirst({
    where: and(eq(schema.lessons.id, id), eq(schema.lessons.companyId, company.id)),
  });
  if (!lesson) return { error: notFound() } as const;
  return { company, lesson } as const;
}

export async function GET(_req: Request, ctx: RouteContext<"/api/company/lessons/[id]">) {
  const { id } = await ctx.params;
  const found = await load(id);
  if ("error" in found) return found.error;

  const words = await db
    .select({
      id: schema.words.id,
      dutch: schema.words.dutch,
      term: schema.words.term,
      status: schema.words.status,
      image: {
        id: schema.images.id,
        url: schema.images.url,
        credit: schema.images.credit,
        license: schema.images.license,
        pageUrl: schema.images.pageUrl,
      },
      syllables: schema.termInfo.syllables,
      exampleNl: schema.termInfo.exampleNl,
    })
    .from(schema.words)
    .leftJoin(schema.images, eq(schema.images.id, schema.words.imageId))
    .leftJoin(schema.termInfo, eq(schema.termInfo.term, schema.words.term))
    .where(eq(schema.words.lessonId, id))
    .orderBy(asc(schema.words.sortOrder), asc(schema.words.createdAt));

  // Translations in the languages this company's workers speak.
  const languages = (
    await db
      .selectDistinct({ language: schema.workers.language })
      .from(schema.workers)
      .where(eq(schema.workers.companyId, found.company.id))
  ).map((r) => r.language);
  // Workers' own languages first, English last as the fallback.
  const shown = Array.from(new Set([...languages, "en"]));
  const terms = words.map((w) => w.term);
  const [merged, automatic] = await Promise.all([
    companyTranslationMap(found.company.id, terms, shown),
    words.length
      ? db
          .select()
          .from(schema.translations)
          .where(and(inArray(schema.translations.term, terms), inArray(schema.translations.language, shown)))
      : Promise.resolve([]),
  ]);

  after(() => healCompany(found.company.id));
  const { missingTranslations } = await missingWork(found.company.id);

  return json({
    lesson: found.lesson,
    languages: shown,
    processingError: processingError(found.company.id),
    missingTranslations,
    words: words.map((w) => {
      const own = merged.get(w.term) ?? new Map();
      return {
        ...w,
        image: w.image?.id ? w.image : null,
        // What workers see: the company's version if there is one, else automatic.
        translations: Object.fromEntries([...own].map(([lang, t]) => [lang, t.text])),
        edited: [...own].filter(([, t]) => t.edited).map(([lang]) => lang),
        automatic: Object.fromEntries(automatic.filter((t) => t.term === w.term).map((t) => [t.language, t.text])),
      };
    }),
  });
}

const Patch = z.object({
  title: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(160).nullable().optional(),
  icon: z.enum(LESSON_ICONS).optional(),
  published: z.boolean().optional(),
});

export async function PATCH(request: Request, ctx: RouteContext<"/api/company/lessons/[id]">) {
  const { id } = await ctx.params;
  const found = await load(id);
  if ("error" in found) return found.error;
  const body = await readJson(request, Patch);
  if ("error" in body) return body.error;
  await db.update(schema.lessons).set(body.data).where(eq(schema.lessons.id, id));
  return json({ ok: true });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/company/lessons/[id]">) {
  const { id } = await ctx.params;
  const found = await load(id);
  if ("error" in found) return found.error;
  await db.delete(schema.lessons).where(eq(schema.lessons.id, id));
  return json({ ok: true });
}
