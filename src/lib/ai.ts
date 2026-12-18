import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { languageForAi } from "@/lib/languages";

/**
 * Uses Claude to translate Dutch workplace words into the workers' own
 * languages, and to add a short example sentence, syllables and an English
 * image-search phrase. Results are cached in the database (see processing.ts),
 * so each word is only sent to the API once per language.
 */

// Order: a local model via Ollama when OLLAMA_MODEL is set (free, no limits),
// else Groq when GROQ_API_KEY is set, else OpenRouter, else the Anthropic API.
const OLLAMA_MODEL = process.env.OLLAMA_MODEL?.trim();
const OLLAMA_URL = (process.env.OLLAMA_URL?.trim() || "http://127.0.0.1:11434").replace(/\/$/, "");
const GROQ_KEY = process.env.GROQ_API_KEY?.trim();
const OPENROUTER_KEY = process.env.OPENROUTER_API_KEY?.trim();
const PROVIDER = OLLAMA_MODEL ? "ollama" : GROQ_KEY ? "groq" : OPENROUTER_KEY ? "openrouter" : "anthropic";
const MODEL =
  process.env.JARGO_AI_MODEL ??
  {
    ollama: OLLAMA_MODEL ?? "",
    groq: "openai/gpt-oss-120b",
    openrouter: "anthropic/claude-opus-5.5",
    anthropic: "claude-opus-5-5",
  }[PROVIDER];
const MAX_BATCH = 40;
/** Keeps each answer well under max_tokens: fewer words per request when there are many languages. */
// Groq's free tier allows 8,000 tokens per minute, and a small local model works
// best on short lists: those requests stay small and go one by one.
const SMALL = PROVIDER === "groq" || PROVIDER === "ollama";
const WORD_LANGUAGE_BUDGET = SMALL ? 90 : 400;
/** Requests that run at the same time. */
const PARALLEL = SMALL ? 1 : 3;
const MAX_TOKENS = SMALL ? 4000 : 16000;

const ResultSchema = z.object({
  words: z.array(
    z.object({
      dutch: z.string().describe("The Dutch word exactly as given"),
      syllables: z.string().describe("The Dutch word split into syllables with ' · ', e.g. 'hef · truck'"),
      example_nl: z
        .string()
        .describe("One short, simple Dutch sentence (max 8 words) using the word at work"),
      image_query_en: z
        .string()
        .describe("2-4 English words to find a clear photo of this thing or action"),
      translations: z.array(
        z.object({
          language: z.string().describe("ISO 639-1 code from the requested list"),
          text: z.string().describe("Short translation in that language's own script"),
        }),
      ),
    }),
  ),
});

export type TermEnrichment = z.infer<typeof ResultSchema>["words"][number];

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic();
  return client;
}

const SYSTEM = `You help build a vocabulary app that teaches workplace Dutch (as spoken in Flanders and the Netherlands) to adult workers who are new to the language. Many have little schooling and read slowly.

For every Dutch word or short phrase you receive:
- translations: give the most common, everyday translation a worker would recognise, in the language's own script. Keep it short (1-4 words). Match the workplace meaning (e.g. "heftruck" is a forklift, not a generic truck).
- example_nl: one short, simple Dutch sentence a colleague or supervisor might say at work. Present tense, common words, max 8 words, with the right article (de/het) where Dutch needs one.
- syllables: split the Dutch word into spoken syllables joined with " · ".
- image_query_en: a concrete English search phrase that would find a clear photo of the object or action.

Some lines give the meaning in English in brackets, e.g. "stelling (meaning: pallet racking)". Use that meaning, and copy only the Dutch word itself into "dutch".

Return every input word once, in the same order, with "dutch" copied exactly.`;

/** Returns enrichment for each word, or an empty list if AI is not configured. */
export async function enrichTerms(dutchWords: string[], languages: string[], meanings: Record<string, string> = {}) {
  if (dutchWords.length === 0) return [];
  const size = Math.max(5, Math.min(MAX_BATCH, Math.floor(WORD_LANGUAGE_BUDGET / Math.max(1, languages.length))));
  const languageList = languages.map((code) => `${code} = ${languageForAi(code)}`).join("\n- ");
  const batches: string[][] = [];
  for (let i = 0; i < dutchWords.length; i += size) batches.push(dutchWords.slice(i, i + size));

  // A few requests at the same time instead of one after the other.
  const results: TermEnrichment[][] = new Array(batches.length);
  let next = 0;
  const worker = async () => {
    while (next < batches.length) {
      const index = next++;
      const userText = `Languages to translate into (use exactly these codes):\n- ${languageList}\n\nDutch words (one per line):\n${batches[index]
        .map((w) => (meanings[w] ? `${w} (meaning: ${meanings[w]})` : w))
        .join("\n")}`;
      results[index] =
        (PROVIDER === "ollama"
          ? await viaChatApi("Ollama", `${OLLAMA_URL}/v1/chat/completions`, "ollama", userText)
          : PROVIDER === "groq"
            ? await viaChatApi("Groq", "https://api.groq.com/openai/v1/chat/completions", GROQ_KEY!, userText)
            : PROVIDER === "openrouter"
            ? await viaChatApi("OpenRouter", "https://openrouter.ai/api/v1/chat/completions", OPENROUTER_KEY!, userText)
            : await viaAnthropic(userText)) ?? [];
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, batches.length) }, worker));
  return results.flat();
}

async function viaAnthropic(userText: string) {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: MAX_TOKENS,
    // If the request is ever declined by a safety classifier, the API
    // retries it on a suitable fallback model inside the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "low",
      format: betaZodOutputFormat(ResultSchema),
    },
    system: SYSTEM,
    messages: [{ role: "user", content: userText }],
  });
  if (response.stop_reason === "refusal") {
    console.warn("[ai] request declined", response.stop_details);
    return null;
  }
  if (!response.parsed_output) {
    console.warn("[ai] could not parse response", response.stop_reason);
    return null;
  }
  return response.parsed_output.words;
}

export class ChatApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public provider: string,
  ) {
    super(message);
  }
}

/** Same request through an OpenAI-style chat API (Groq, OpenRouter), with a JSON schema. */
async function viaChatApi(name: string, endpoint: string, key: string, userText: string) {
  // Free tiers have per-minute limits: wait as long as the server asks and try again.
  for (let attempt = 0; ; attempt++) {
    const res = await chatRequest(endpoint, key, userText);
    if (res.status !== 429 || attempt >= 4) return readChatAnswer(name, res);
    const wait = Number(res.headers.get("retry-after")) || 10;
    await new Promise((r) => setTimeout(r, Math.min(wait, 60) * 1000));
  }
}

function chatRequest(endpoint: string, key: string, userText: string) {
  return fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "X-Title": "Jargo",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      // gpt-oss on Groq thinks before answering; little thinking is needed for short translations.
      ...(PROVIDER === "groq" ? { reasoning_effort: "low" } : {}),
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: userText },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "jargo_words", strict: true, schema: z.toJSONSchema(ResultSchema) },
      },
    }),
    // A local model on a laptop can take minutes for one list.
    signal: AbortSignal.timeout(PROVIDER === "ollama" ? 900_000 : 180_000),
  });
}

async function readChatAnswer(name: string, res: Response) {
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ChatApiError(res.status, `${name} ${res.status}: ${body.slice(0, 300)}`, name);
  }
  const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
  const content = data.choices?.[0]?.message?.content ?? "";
  // Some models wrap JSON in ``` fences even with a schema; strip them.
  const jsonText = content.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try {
    const parsed = ResultSchema.safeParse(JSON.parse(jsonText));
    if (parsed.success) return parsed.data.words;
    console.warn(`[ai] ${name} answer did not match the schema`, parsed.error.issues[0]);
  } catch {
    console.warn(`[ai] ${name} answer was not JSON`, jsonText.slice(0, 200));
  }
  return null;
}

export function aiErrorMessage(error: unknown) {
  if (PROVIDER === "ollama" && error instanceof Error && !(error instanceof ChatApiError)) {
    return "Het lokale vertaalmodel (Ollama) draait niet. Start Jargo met start-jargo.";
  }
  if (error instanceof ChatApiError) {
    const keyName = error.provider === "Groq" ? "GROQ_API_KEY" : "OPENROUTER_API_KEY";
    if (error.status === 401) return `${error.provider} key klopt niet. Controleer ${keyName}.`;
    if (error.status === 402) return `Geen tegoed meer op ${error.provider}. Laad je account op.`;
    if (error.status === 429) return "Te veel vertalingen tegelijk, probeer later opnieuw.";
    return `${error.provider} fout (${error.status}).`;
  }
  if (error instanceof Anthropic.AuthenticationError) return "Claude API key ontbreekt of is ongeldig.";
  if (error instanceof Anthropic.RateLimitError) return "Te veel vertalingen tegelijk, probeer later opnieuw.";
  if (error instanceof Anthropic.APIError) return `Claude API fout (${error.status}).`;
  if (error instanceof Error && /api key|apiKey|authentication/i.test(error.message)) {
    return "Claude API key ontbreekt. Vul ANTHROPIC_API_KEY in.";
  }
  return "Vertalen is mislukt.";
}
