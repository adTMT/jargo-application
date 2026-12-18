import { after } from "next/server";
import { and, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { libraryImages, normalizeTerm } from "@/lib/images";
import { processCompany } from "@/lib/processing";
import { SECTORS, STANDARD_COURSES } from "@/lib/standard-catalog";
import { applyStandardSeed } from "@/lib/standard-seed";

const KNOWN = new Set(STANDARD_COURSES.map((c) => c.key));

/** True when a lesson came from a standard course that is still in the catalog. */
export const isStandardLesson = (standardKey: string | null) => standardKey !== null && KNOWN.has(standardKey);

/** The catalog per sector, with what this company did with each course. */
export async function standardCoursesFor(companyId: string) {
  const lessons = await db
    .select({
      id: schema.lessons.id,
      standardKey: schema.lessons.standardKey,
      published: schema.lessons.published,
      wordCount: sql<number>`(select count(*) from ${schema.words} w where w.lesson_id = "lessons"."id")`,
    })
    .from(schema.lessons)
    .where(and(eq(schema.lessons.companyId, companyId), isNotNull(schema.lessons.standardKey)));
  const byKey = new Map(lessons.map((l) => [l.standardKey, l]));
  return SECTORS.map((s) => {
    const courses = s.courses.map((c) => {
      const lesson = byKey.get(c.key);
      return {
        key: c.key,
        title: c.title,
        sample: c.words.slice(0, 4).map(([dutch]) => dutch),
        wordCount: lesson ? Number(lesson.wordCount) : c.words.length,
        lessonId: lesson?.id ?? null,
        status: !lesson ? ("available" as const) : lesson.published ? ("online" as const) : ("offline" as const),
      };
    });
    return {
      key: s.key,
      title: s.title,
      description: s.description,
      icon: s.icon,
      online: courses.filter((c) => c.status === "online").length,
      courses,
    };
  });
}

/**
 * Puts standard courses online or offline for a company. The first time a
 * course goes online, it is copied into the company as a lesson.
 */
export async function setStandardCourses(companyId: string, keys: string[], published: boolean) {
  const wanted = STANDARD_COURSES.filter((c) => keys.includes(c.key));
  if (wanted.length === 0) return;

  const existing = await db
    .select({ id: schema.lessons.id, standardKey: schema.lessons.standardKey })
    .from(schema.lessons)
    .where(
      and(
        eq(schema.lessons.companyId, companyId),
        inArray(
          schema.lessons.standardKey,
          wanted.map((c) => c.key),
        ),
      ),
    );
  if (existing.length) {
    await db
      .update(schema.lessons)
      .set({ published })
      .where(
        inArray(
          schema.lessons.id,
          existing.map((l) => l.id),
        ),
      );
  }
  if (!published) return;

  const have = new Set(existing.map((l) => l.standardKey));
  const missing = wanted.filter((c) => !have.has(c.key));
  if (missing.length === 0) return;

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)` })
    .from(schema.lessons)
    .where(eq(schema.lessons.companyId, companyId));
  const lessons = await db
    .insert(schema.lessons)
    .values(
      missing.map((c, i) => ({
        companyId,
        title: c.title,
        description: c.description,
        icon: c.icon,
        sortOrder: Number(count) + i,
        standardKey: c.key,
        published: true,
      })),
    )
    .returning({ id: schema.lessons.id, standardKey: schema.lessons.standardKey });
  const lessonFor = new Map(lessons.map((l) => [l.standardKey, l.id]));

  // Pictures and translations made in advance: the words are ready right away.
  const terms = missing.flatMap((c) => c.words.map(([dutch]) => normalizeTerm(dutch)));
  await applyStandardSeed(terms);
  const library = await libraryImages(terms);

  const rows = missing.flatMap((c) =>
    c.words.map(([dutch], i) => {
      const image = library.get(normalizeTerm(dutch));
      return {
        lessonId: lessonFor.get(c.key)!,
        companyId,
        dutch,
        term: normalizeTerm(dutch),
        sortOrder: i,
        imageId: image?.id ?? null,
        status: image ? ("ready" as const) : ("pending" as const),
      };
    }),
  );
  for (let i = 0; i < rows.length; i += 200) await db.insert(schema.words).values(rows.slice(i, i + 200));
  after(() => processCompany(companyId));
}
