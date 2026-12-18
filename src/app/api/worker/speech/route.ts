import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getWorker } from "@/lib/auth";
import { fail, json, unauthorized } from "@/lib/http";
import { addFailure, blockedFor, tooMany } from "@/lib/rate-limit";
import { scoreSpeech } from "@/lib/speech-score";
import { SttError, sniffAudio, speechCheckAvailable, transcribe } from "@/lib/stt";

const MAX_BYTES = 2.5 * 1024 * 1024; // ~ 1 minute of speech: far more than a word or a sentence
const MIN_BYTES = 1500; // shorter than this is a tap, not speech
const PER_HOUR = 150; // every check costs a little money (or free-tier quota)

/**
 * Checks a recording against a word or sentence.
 * multipart fields: audio (file), wordId, target = "word" | "sentence"
 * The expected text is looked up here; the phone can't choose it.
 */
export async function POST(request: Request) {
  const worker = await getWorker(request);
  if (!worker) return unauthorized();
  if (!speechCheckAvailable()) return json({ error: "Spraakcontrole staat uit.", code: "speech_off" }, { status: 503 });

  const wait = blockedFor(`speech:${worker.id}`, PER_HOUR);
  if (wait > 0) return fail(tooMany(wait), 429);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("Geen geldige opname.");
  }
  const file = form.get("audio");
  const wordId = String(form.get("wordId") ?? "");
  const target = form.get("target") === "sentence" ? "sentence" : "word";
  if (!(file instanceof File) || !wordId) return fail("Geen geldige opname.");
  if (file.size > MAX_BYTES) return fail("Deze opname is te lang.");
  if (file.size < MIN_BYTES) return json({ heard: "", passed: false, score: 0, words: [], heardAnything: false });

  const word = await db.query.words.findFirst({
    where: and(eq(schema.words.id, wordId), eq(schema.words.companyId, worker.companyId)),
  });
  if (!word) return fail("Woord niet gevonden.", 404);
  const info = await db.query.termInfo.findFirst({ where: eq(schema.termInfo.term, word.term) });
  const expected = target === "sentence" && info?.exampleNl ? info.exampleNl : word.dutch;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffAudio(bytes);
  if (!kind) return fail("Dit geluidsformaat kennen we niet.");

  // The lesson's words help the recognizer spell trade words right. All of them, in lesson order,
  // not only the expected one: a prompt with just the answer would push it to "hear" the answer.
  const lessonTerms = await db
    .select({ dutch: schema.words.dutch })
    .from(schema.words)
    .where(and(eq(schema.words.lessonId, word.lessonId), eq(schema.words.companyId, worker.companyId)))
    .orderBy(asc(schema.words.sortOrder), asc(schema.words.createdAt))
    .limit(40);

  addFailure(`speech:${worker.id}`, 60 * 60 * 1000); // counts every attempt, not only failures
  let heard: string;
  try {
    // `bytes` lives only in memory for this request and is gone once it ends.
    heard = await transcribe({ bytes, fileName: `opname.${kind.ext}`, mimeType: kind.mime }, lessonTerms.map((t) => t.dutch));
  } catch (error) {
    const status = error instanceof SttError ? error.status : 502;
    return json({ error: "Spraakcontrole lukt nu niet. Probeer het zo nog eens.", code: "speech_unavailable" }, { status });
  }

  const result = scoreSpeech(expected, heard);
  return json({ heard, expected, passed: result.passed, score: result.score, words: result.words, heardAnything: result.heardAnything });
}
