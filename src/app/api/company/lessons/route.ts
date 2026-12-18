import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getCompany } from "@/lib/auth";
import { LESSON_ICONS } from "@/lib/constants";
import { json, readJson, unauthorized } from "@/lib/http";
import { isStandardLesson } from "@/lib/standard-courses";

export async function GET() {
  const company = await getCompany();
  if (!company) return unauthorized();

  const lessons = await db
    .select({
      id: schema.lessons.id,
      title: schema.lessons.title,
      description: schema.lessons.description,
      icon: schema.lessons.icon,
      published: schema.lessons.published,
      standardKey: schema.lessons.standardKey,
      createdAt: schema.lessons.createdAt,
      wordCount: sql<number>`count(${schema.words.id})`,
      pending: sql<number>`sum(case when ${schema.words.status} = 'pending' then 1 else 0 end)`,
      preview: sql<string | null>`(select i.url from ${schema.words} w join ${schema.images} i on i.id = w.image_id where w.lesson_id = "lessons"."id" order by w.sort_order limit 1)`,
    })
    .from(schema.lessons)
    .leftJoin(schema.words, eq(schema.words.lessonId, schema.lessons.id))
    .where(eq(schema.lessons.companyId, company.id))
    .groupBy(schema.lessons.id)
    .orderBy(asc(schema.lessons.sortOrder), asc(schema.lessons.createdAt));

  return json({
    lessons: lessons.map((l) => ({ ...l, standard: isStandardLesson(l.standardKey), wordCount: Number(l.wordCount), pending: Number(l.pending ?? 0) })),
  });
}

const Body = z.object({
  title: z.string().trim().min(2, "Geef de les een naam.").max(60),
  description: z.string().trim().max(160).optional().nullable(),
  icon: z.enum(LESSON_ICONS).optional(),
});

export async function POST(request: Request) {
  const company = await getCompany();
  if (!company) return unauthorized();
  const body = await readJson(request, Body);
  if ("error" in body) return body.error;

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(schema.lessons)
    .where(eq(schema.lessons.companyId, company.id));
  const [lesson] = await db
    .insert(schema.lessons)
    .values({
      companyId: company.id,
      title: body.data.title,
      description: body.data.description || null,
      icon: body.data.icon ?? "book",
      sortOrder: Number(count),
    })
    .returning();
  return json({ lesson }, { status: 201 });
}
