import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { after } from "next/server";
import { audioFor } from "@/lib/audio";
import { getWorker } from "@/lib/auth";
import { healCompany } from "@/lib/processing";
import { json, notFound, unauthorized } from "@/lib/http";
import { getDifficulties, getRatings } from "@/lib/rating";
import { planRound } from "@/lib/round";
import { speechCheckAvailable } from "@/lib/stt";
import { distractorPool, lessonWordsForWorker } from "@/lib/worker-data";

export async function GET(request: Request, ctx: RouteContext<"/api/worker/lessons/[id]">) {
  const worker = await getWorker(request);
  if (!worker) return unauthorized();
  after(() => healCompany(worker.companyId));
  const { id } = await ctx.params;
  const lesson = await db.query.lessons.findFirst({
    where: and(eq(schema.lessons.id, id), eq(schema.lessons.companyId, worker.companyId), eq(schema.lessons.published, true)),
  });
  if (!lesson) return notFound();

  const [words, extra, ratings] = await Promise.all([
    lessonWordsForWorker(request, worker, id),
    distractorPool(request, worker, id),
    getRatings(worker.id),
  ]);
  const difficulty = await getDifficulties(Array.from(new Set([...words, ...extra].map((w) => w.term))));
  // The round is planned here, from the worker's hidden rating. The phone never sees the rating.
  const plan = planRound({ words, extra, ratings, difficulty });
  const audio = await audioFor(request, [...words.flatMap((w) => [w.dutch, w.exampleNl]), ...extra.map((w) => w.dutch)]);
  return json({
    lesson: { id: lesson.id, title: lesson.title, description: lesson.description, icon: lesson.icon },
    words,
    extra,
    plan,
    // Pre-made voice clips, { audioKey(text): url }. Anything missing is read by the phone's own voice.
    audio,
    // When off, the app lets workers rate their own speaking instead of recording.
    features: { speechCheck: speechCheckAvailable() },
  });
}
