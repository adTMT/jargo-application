import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { after } from "next/server";
import { getWorker } from "@/lib/auth";
import { healCompany } from "@/lib/processing";
import { json, unauthorized } from "@/lib/http";
import { lessonProgressForWorker, statsForWorkers } from "@/lib/progress";
import { thumbUrl } from "@/lib/thumbs";
import { absoluteUrl } from "@/lib/worker-data";

/** Everything the home screen needs in one call. `?day=YYYY-MM-DD` = phone's local day. */
export async function GET(request: Request) {
  const worker = await getWorker(request);
  if (!worker) return unauthorized();
  after(() => healCompany(worker.companyId));
  const day = new URL(request.url).searchParams.get("day");
  const today = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined;

  const [company, lessons, stats, progress] = await Promise.all([
    db.query.companies.findFirst({ where: eq(schema.companies.id, worker.companyId), columns: { name: true } }),
    db
      .select({
        id: schema.lessons.id,
        title: schema.lessons.title,
        description: schema.lessons.description,
        icon: schema.lessons.icon,
        imageUrl: sql<string | null>`(select i.url from ${schema.words} w join ${schema.images} i on i.id = w.image_id where w.lesson_id = "lessons"."id" order by w.sort_order limit 1)`,
      })
      .from(schema.lessons)
      .where(and(eq(schema.lessons.companyId, worker.companyId), eq(schema.lessons.published, true)))
      .orderBy(asc(schema.lessons.sortOrder), asc(schema.lessons.createdAt)),
    statsForWorkers(worker.companyId, [worker.id], today),
    lessonProgressForWorker(worker.id, worker.companyId),
  ]);

  const lessonList = lessons
    .map((l) => ({
      ...l,
      // Shown small on a lesson card: a light copy loads much faster.
      imageUrl: absoluteUrl(request, thumbUrl(l.imageUrl, 330)),
      total: progress.get(l.id)?.total ?? 0,
      learned: progress.get(l.id)?.learned ?? 0,
      percent: progress.get(l.id)?.percent ?? 0,
    }))
    .filter((l) => l.total > 0);

  // Next lesson: the first one that isn't finished yet.
  const next = lessonList.find((l) => l.percent < 100) ?? lessonList[0] ?? null;

  return json({
    worker: { name: worker.name, language: worker.language, jobTitle: worker.jobTitle },
    company: company?.name ?? "",
    stats: stats.get(worker.id),
    nextLessonId: next?.id ?? null,
    lessons: lessonList,
  });
}
