import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getCompany } from "@/lib/auth";
import { json, unauthorized } from "@/lib/http";
import { dayString, lastNDays, statsForWorkers } from "@/lib/progress";

export async function GET() {
  const company = await getCompany();
  if (!company) return unauthorized();

  const today = dayString(new Date());
  const [workers, lessons, [{ words }]] = await Promise.all([
    db.query.workers.findMany({
      where: eq(schema.workers.companyId, company.id),
      orderBy: asc(schema.workers.name),
    }),
    db.query.lessons.findMany({ where: and(eq(schema.lessons.companyId, company.id), eq(schema.lessons.published, true)) }),
    db
      .select({ words: sql<number>`count(*)` })
      .from(schema.words)
      .innerJoin(schema.lessons, eq(schema.lessons.id, schema.words.lessonId))
      .where(and(eq(schema.words.companyId, company.id), eq(schema.lessons.published, true))),
  ]);
  const stats = await statsForWorkers(
    company.id,
    workers.map((w) => w.id),
    today,
  );
  const all = workers.map((w) => ({ worker: w, stats: stats.get(w.id)! }));
  const week = lastNDays(today, 7);

  return json({
    company: { name: company.name },
    totals: {
      workers: workers.length,
      activeThisWeek: all.filter((a) => a.stats.minutesThisWeek > 0).length,
      notStarted: workers.filter((w) => !w.activatedAt).length,
      lessons: lessons.length,
      words: Number(words),
      averagePercent: all.length ? Math.round(all.reduce((s, a) => s + a.stats.percent, 0) / all.length) : 0,
      minutesThisWeek: all.reduce((s, a) => s + a.stats.minutesThisWeek, 0),
    },
    week: week.map((day) => ({
      day,
      minutes: all.reduce((s, a) => s + (a.stats.week.find((w) => w.day === day)?.minutes ?? 0), 0),
      activeWorkers: all.filter((a) => (a.stats.week.find((w) => w.day === day)?.minutes ?? 0) > 0).length,
    })),
    // Workers who logged in before but haven't practised for 7+ days.
    needsAttention: all
      .filter((a) => a.worker.activatedAt && a.stats.minutesThisWeek === 0)
      .map((a) => ({ id: a.worker.id, name: a.worker.name, lastActiveAt: a.worker.lastActiveAt })),
    leaders: all
      .filter((a) => a.stats.minutesThisWeek > 0)
      .sort((a, b) => b.stats.minutesThisWeek - a.stats.minutesThisWeek)
      .slice(0, 5)
      .map((a) => ({ id: a.worker.id, name: a.worker.name, minutes: a.stats.minutesThisWeek, streak: a.stats.streak })),
  });
}
