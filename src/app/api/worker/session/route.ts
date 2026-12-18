import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getWorker } from "@/lib/auth";
import { json, readJson, unauthorized } from "@/lib/http";
import { MAX_LEVEL, dayString } from "@/lib/progress";
import type { BatchItem } from "drizzle-orm/batch";
import { RATED_KINDS, ratingWrites, type AnswerResult } from "@/lib/rating";
import { speechCheckAvailable } from "@/lib/stt";

const Body = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  seconds: z.number().int().min(0).max(60 * 60),
  results: z
    .array(
      z.object({
        wordId: z.string(),
        // null = only looked at the word card (or skipped), true/false = answer
        correct: z.boolean().nullable(),
        // which kind of exercise it was; used for the hidden rating
        kind: z.enum(RATED_KINDS).optional(),
      }),
    )
    .max(100),
});

/** Saves one finished practice round. */
export async function POST(request: Request) {
  const worker = await getWorker(request);
  if (!worker) return unauthorized();
  const body = await readJson(request, Body);
  if ("error" in body) return body.error;
  const { seconds } = body.data;
  // Without a speech service, speaking is rated by the worker themselves. That is not
  // reliable enough for the hidden rating or for a word's level, so it is left out.
  const selfRatedSpeaking = !speechCheckAvailable();
  const results = body.data.results.map((r) => (selfRatedSpeaking && r.kind === "speak" ? { ...r, correct: null } : r));
  const day = body.data.day ?? dayString(new Date());
  const now = new Date();

  // Only words of this worker's company count.
  const ids = Array.from(new Set(results.map((r) => r.wordId)));
  const termOf = new Map(
    ids.length
      ? (
          await db
            .select({ id: schema.words.id, term: schema.words.term })
            .from(schema.words)
            .where(and(inArray(schema.words.id, ids), eq(schema.words.companyId, worker.companyId)))
        ).map((r) => [r.id, r.term])
      : [],
  );

  // Hidden rating: every real answer is a small match between the worker and the word.
  const answers: AnswerResult[] = [];
  for (const r of results) {
    const term = termOf.get(r.wordId);
    if (term && r.kind && r.correct !== null) answers.push({ term, kind: r.kind, correct: r.correct });
  }
  const writes: BatchItem<"sqlite">[] = await ratingWrites(worker.id, answers);

  // Combine all answers per word: one wrong answer in a round means "not yet".
  const perWord = new Map<string, { correct: number; wrong: number }>();
  for (const r of results) {
    if (!termOf.has(r.wordId)) continue;
    const entry = perWord.get(r.wordId) ?? { correct: 0, wrong: 0 };
    if (r.correct === true) entry.correct++;
    // A missed speaking exercise counts for the hidden rating but does not lower a word's level:
    // speech recognition is strict with accents, and the worker may still know the word perfectly.
    if (r.correct === false && r.kind !== "speak") entry.wrong++;
    perWord.set(r.wordId, entry);
  }

  for (const [wordId, { correct, wrong }] of perWord) {
    const delta = wrong > 0 ? -1 : correct > 0 ? 1 : 0;
    writes.push(
      db
        .insert(schema.wordProgress)
        .values({ workerId: worker.id, wordId, level: Math.max(0, delta), correct, wrong, lastSeenAt: now })
        .onConflictDoUpdate({
          target: [schema.wordProgress.workerId, schema.wordProgress.wordId],
          set: {
            level: sql`max(0, min(${MAX_LEVEL}, ${schema.wordProgress.level} + ${delta}))`,
            correct: sql`${schema.wordProgress.correct} + ${correct}`,
            wrong: sql`${schema.wordProgress.wrong} + ${wrong}`,
            lastSeenAt: now,
          },
        }),
    );
  }

  // Everything is saved in one go: one trip to the database, and all or nothing.
  await db.batch([
    db
      .insert(schema.activity)
      .values({ workerId: worker.id, day, seconds, sessions: 1, wordsPracticed: perWord.size })
      .onConflictDoUpdate({
        target: [schema.activity.workerId, schema.activity.day],
        set: {
          seconds: sql`${schema.activity.seconds} + ${seconds}`,
          sessions: sql`${schema.activity.sessions} + 1`,
          wordsPracticed: sql`${schema.activity.wordsPracticed} + ${perWord.size}`,
        },
      }),
    db.update(schema.workers).set({ lastActiveAt: now }).where(eq(schema.workers.id, worker.id)),
    ...writes,
  ]);

  return json({ ok: true, saved: perWord.size });
}
