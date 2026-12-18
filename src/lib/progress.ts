import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

/** A word counts as "learned" from this level on (0 = new … 3 = solid). */
export const LEARNED_LEVEL = 2;
export const MAX_LEVEL = 3;

export function dayString(date: Date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(day: string, delta: number) {
  const [y, m, d] = day.split("-").map(Number);
  return dayString(new Date(y, m - 1, d + delta));
}

/** Consecutive days with practice, ending today (or yesterday: still alive). */
export function computeStreak(days: string[], today: string) {
  const set = new Set(days);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function lastNDays(today: string, n: number) {
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)));
}

export type WorkerStats = {
  workerId: string;
  wordsTotal: number;
  wordsLearned: number;
  wordsSeen: number;
  percent: number;
  streak: number;
  minutesThisWeek: number;
  practicedToday: boolean;
  week: { day: string; minutes: number }[];
};

/** Progress numbers for many workers of one company at once. */
export async function statsForWorkers(companyId: string, workerIds: string[], today = dayString(new Date())) {
  const result = new Map<string, WorkerStats>();
  if (workerIds.length === 0) return result;

  const [[{ total }], progressRows, activityRows] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)` })
      .from(schema.words)
      .innerJoin(schema.lessons, eq(schema.lessons.id, schema.words.lessonId))
      .where(and(eq(schema.words.companyId, companyId), eq(schema.lessons.published, true))),
    db
      .select({
        workerId: schema.wordProgress.workerId,
        seen: sql<number>`count(*)`,
        learned: sql<number>`sum(case when ${schema.wordProgress.level} >= ${LEARNED_LEVEL} then 1 else 0 end)`,
        levels: sql<number>`sum(min(${schema.wordProgress.level}, ${MAX_LEVEL}))`,
      })
      .from(schema.wordProgress)
      .innerJoin(schema.words, eq(schema.words.id, schema.wordProgress.wordId))
      .innerJoin(schema.lessons, eq(schema.lessons.id, schema.words.lessonId))
      .where(and(inArray(schema.wordProgress.workerId, workerIds), eq(schema.lessons.published, true)))
      .groupBy(schema.wordProgress.workerId),
    db
      .select()
      .from(schema.activity)
      .where(and(inArray(schema.activity.workerId, workerIds), gte(schema.activity.day, lastNDays(today, 60)[0]))),
  ]);

  const week = lastNDays(today, 7);
  for (const id of workerIds) {
    const p = progressRows.find((r) => r.workerId === id);
    const acts = activityRows.filter((a) => a.workerId === id);
    const byDay = new Map(acts.map((a) => [a.day, a]));
    const weekRows = week.map((day) => ({ day, minutes: Math.round((byDay.get(day)?.seconds ?? 0) / 60) }));
    result.set(id, {
      workerId: id,
      wordsTotal: Number(total),
      wordsLearned: Number(p?.learned ?? 0),
      wordsSeen: Number(p?.seen ?? 0),
      percent: total ? Math.round((Number(p?.levels ?? 0) / (Number(total) * MAX_LEVEL)) * 100) : 0,
      streak: computeStreak(
        acts.map((a) => a.day),
        today,
      ),
      minutesThisWeek: weekRows.reduce((s, r) => s + r.minutes, 0),
      practicedToday: byDay.has(today),
      week: weekRows,
    });
  }
  return result;
}

/** Per-lesson progress for one worker. */
export async function lessonProgressForWorker(workerId: string, companyId: string) {
  const rows = await db
    .select({
      lessonId: schema.words.lessonId,
      total: sql<number>`count(${schema.words.id})`,
      learned: sql<number>`sum(case when ${schema.wordProgress.level} >= ${LEARNED_LEVEL} then 1 else 0 end)`,
      levels: sql<number>`coalesce(sum(min(${schema.wordProgress.level}, ${MAX_LEVEL})), 0)`,
    })
    .from(schema.words)
    .leftJoin(
      schema.wordProgress,
      and(eq(schema.wordProgress.wordId, schema.words.id), eq(schema.wordProgress.workerId, workerId)),
    )
    .where(eq(schema.words.companyId, companyId))
    .groupBy(schema.words.lessonId);

  return new Map(
    rows.map((r) => [
      r.lessonId,
      {
        total: Number(r.total),
        learned: Number(r.learned ?? 0),
        percent: r.total ? Math.round((Number(r.levels) / (Number(r.total) * MAX_LEVEL)) * 100) : 0,
      },
    ]),
  );
}
