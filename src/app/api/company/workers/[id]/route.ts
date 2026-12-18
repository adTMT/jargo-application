import { after } from "next/server";
import { and, asc, desc, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getCompany } from "@/lib/auth";
import { formatCode } from "@/lib/codes";
import { json, notFound, readJson, unauthorized } from "@/lib/http";
import { LANGUAGE_CODES } from "@/lib/languages";
import { processCompany } from "@/lib/processing";
import { dayString, lastNDays, lessonProgressForWorker, statsForWorkers } from "@/lib/progress";
import { getRatings, levelBand } from "@/lib/rating";

async function load(id: string) {
  const company = await getCompany();
  if (!company) return { error: unauthorized() } as const;
  const worker = await db.query.workers.findFirst({
    where: and(eq(schema.workers.id, id), eq(schema.workers.companyId, company.id)),
  });
  if (!worker) return { error: notFound() } as const;
  return { company, worker } as const;
}

export async function GET(_req: Request, ctx: RouteContext<"/api/company/workers/[id]">) {
  const { id } = await ctx.params;
  const found = await load(id);
  if ("error" in found) return found.error;
  const { company, worker } = found;

  const today = dayString(new Date());
  const [stats, lessonProgress, lessons, activity, recentWords] = await Promise.all([
    statsForWorkers(company.id, [worker.id], today),
    lessonProgressForWorker(worker.id, company.id),
    db.query.lessons.findMany({
      where: eq(schema.lessons.companyId, company.id),
      orderBy: [asc(schema.lessons.sortOrder), asc(schema.lessons.createdAt)],
    }),
    db
      .select()
      .from(schema.activity)
      .where(and(eq(schema.activity.workerId, worker.id), gte(schema.activity.day, lastNDays(today, 28)[0]))),
    db
      .select({
        dutch: schema.words.dutch,
        level: schema.wordProgress.level,
        correct: schema.wordProgress.correct,
        wrong: schema.wordProgress.wrong,
        lastSeenAt: schema.wordProgress.lastSeenAt,
      })
      .from(schema.wordProgress)
      .innerJoin(schema.words, eq(schema.words.id, schema.wordProgress.wordId))
      .where(eq(schema.wordProgress.workerId, worker.id))
      .orderBy(desc(schema.wordProgress.lastSeenAt))
      .limit(200),
  ]);

  const byDay = new Map(activity.map((a) => [a.day, a]));
  const ratings = await getRatings(worker.id);
  return json({
    // A coarse label only. The hidden rating itself is never sent to anyone.
    level: levelBand(ratings.overall.rating, ratings.overall.games),
    worker: {
      id: worker.id,
      name: worker.name,
      language: worker.language,
      jobTitle: worker.jobTitle,
      code: worker.inviteCode ? formatCode(worker.inviteCode) : null,
      activated: Boolean(worker.activatedAt),
      lastActiveAt: worker.lastActiveAt,
      createdAt: worker.createdAt,
    },
    stats: stats.get(worker.id),
    lessons: lessons.map((l) => ({ id: l.id, title: l.title, icon: l.icon, ...lessonProgress.get(l.id) })),
    days: lastNDays(today, 28).map((day) => ({
      day,
      minutes: Math.round((byDay.get(day)?.seconds ?? 0) / 60),
      words: byDay.get(day)?.wordsPracticed ?? 0,
    })),
    hardestWords: recentWords
      .filter((w) => w.wrong > 0)
      .sort((a, b) => b.wrong - b.correct - (a.wrong - a.correct))
      .slice(0, 8),
  });
}

const Patch = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  language: z.enum(LANGUAGE_CODES).optional(),
  jobTitle: z.string().trim().max(80).nullable().optional(),
});

export async function PATCH(request: Request, ctx: RouteContext<"/api/company/workers/[id]">) {
  const { id } = await ctx.params;
  const found = await load(id);
  if ("error" in found) return found.error;
  const body = await readJson(request, Patch);
  if ("error" in body) return body.error;

  await db.update(schema.workers).set(body.data).where(eq(schema.workers.id, id));
  if (body.data.language && body.data.language !== found.worker.language) {
    after(() => processCompany(found.company.id));
  }
  return json({ ok: true });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/company/workers/[id]">) {
  const { id } = await ctx.params;
  const found = await load(id);
  if ("error" in found) return found.error;
  await db.delete(schema.workers).where(eq(schema.workers.id, id));
  return json({ ok: true });
}
