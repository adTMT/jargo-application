import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getWorker } from "@/lib/auth";
import { json, unauthorized } from "@/lib/http";
import { LEARNED_LEVEL, statsForWorkers } from "@/lib/progress";
import { audioFor } from "@/lib/audio";
import { absoluteUrl, translationsFor } from "@/lib/worker-data";

export async function GET(request: Request) {
  const worker = await getWorker(request);
  if (!worker) return unauthorized();
  const day = new URL(request.url).searchParams.get("day");
  const today = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : undefined;

  const [stats, words] = await Promise.all([
    statsForWorkers(worker.companyId, [worker.id], today),
    db
      .select({
        id: schema.words.id,
        dutch: schema.words.dutch,
        term: schema.words.term,
        level: schema.wordProgress.level,
        imageUrl: schema.images.url,
      })
      .from(schema.wordProgress)
      .innerJoin(schema.words, eq(schema.words.id, schema.wordProgress.wordId))
      .leftJoin(schema.images, eq(schema.images.id, schema.words.imageId))
      .where(eq(schema.wordProgress.workerId, worker.id))
      .orderBy(desc(schema.wordProgress.level), desc(schema.wordProgress.lastSeenAt)),
  ]);
  const [translations, audio] = await Promise.all([
    translationsFor(
      words.map((w) => w.term),
      worker.language,
      worker.companyId,
    ),
    audioFor(
      request,
      words.map((w) => w.dutch),
    ),
  ]);

  return json({
    stats: stats.get(worker.id),
    words: words.map((w) => ({
      id: w.id,
      dutch: w.dutch,
      level: w.level,
      learned: w.level >= LEARNED_LEVEL,
      imageUrl: absoluteUrl(request, w.imageUrl),
      translation: translations.get(w.term)?.text ?? null,
    })),
    audio,
  });
}
