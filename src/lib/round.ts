import { EXERCISES, expectedScore, type ExerciseKind, type RatedKind, type Ratings } from "@/lib/rating";

/**
 * Builds one practice round (about 3-4 minutes) for a worker.
 *
 *  1. Pick the words: new words first (a few), then the ones that need it most
 *     (low level, not seen for a while, close to the worker's hidden rating).
 *  2. Pick an exercise for each word so that the worker should get it right
 *     about 3 times out of 4: hard enough to learn, easy enough to stay motivated.
 *  3. Add one matching game and one speaking exercise.
 * The phone only draws the steps; it never sees ratings.
 */

export type PoolItem = {
  id: string;
  dutch: string;
  term: string;
  imageUrl: string | null;
  translation: { text: string; language: string } | null;
  exampleNl?: string | null;
};
export type RoundWord = PoolItem & { level: number; seen: boolean; lastSeenAt: number | null };

export type PlanStep =
  | { kind: "learn"; wordId: string }
  | { kind: "speak"; wordId: string; /** say just the word, or the whole example sentence */ target: "word" | "sentence" }
  | { kind: "match"; wordIds: string[] }
  | { kind: "spell"; wordId: string }
  | {
      kind: "pick_photo" | "listen_sentence" | "name_word" | "translate" | "cloze";
      wordId: string;
      optionIds: string[];
      /** translate only: show the translation and pick the Dutch word */
      reverse?: boolean;
    };

const TARGET_SUCCESS = 0.75;
const ROUND_SIZE = 6;

const shuffle = <T,>(list: T[]) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** The sentence with the word replaced by a gap, or null if the word is not in it. */
export function gapSentence(sentence: string | null | undefined, word: string) {
  if (!sentence) return null;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(^|[^\\p{L}])${escaped}(?=$|[^\\p{L}])`, "iu");
  return re.test(sentence) ? sentence.replace(re, (_m, lead: string) => `${lead}____`) : null;
}

export function planRound(input: {
  words: RoundWord[];
  extra: PoolItem[];
  ratings: Ratings;
  difficulty: Map<string, { rating: number }>;
  now?: number;
}): PlanStep[] {
  const { words, extra, ratings, difficulty } = input;
  const now = input.now ?? Date.now();
  if (words.length === 0) return [];
  const overall = ratings.overall.rating;
  const diffOf = (w: PoolItem) => difficulty.get(w.term)?.rating ?? 1000;

  // ---------- 1. which words ----------
  const size = Math.min(ROUND_SIZE, words.length);
  const unseen = words.filter((w) => !w.seen);
  const seen = words.filter((w) => w.seen);
  // Never flood a worker with new words: a first round has 4, later rounds 2-3 next to words they know.
  const maxNew = seen.length === 0 ? 4 : overall < 1000 ? 2 : 3;
  const priority = (w: RoundWord) => {
    const hours = w.lastSeenAt ? (now - w.lastSeenAt) / 3_600_000 : 0;
    return (3 - Math.min(3, w.level)) * 10 + Math.min(30, hours / 8) - Math.abs(diffOf(w) - overall) / 40;
  };
  const newWords = unseen.slice(0, Math.min(maxNew, size));
  const known = [...seen].sort((a, b) => priority(b) - priority(a)).slice(0, size - newWords.length);
  const targets = [...newWords, ...known];
  const isNew = new Set(newWords.map((w) => w.id));

  // ---------- 2. which exercise ----------
  const pool: PoolItem[] = [...words, ...extra];
  const others = (target: PoolItem, need: (p: PoolItem) => boolean) => {
    const seenDutch = new Set([target.dutch.toLowerCase()]);
    const result: PoolItem[] = [];
    for (const p of shuffle(pool)) {
      if (p.id === target.id || seenDutch.has(p.dutch.toLowerCase()) || !need(p)) continue;
      seenDutch.add(p.dutch.toLowerCase());
      result.push(p);
    }
    return result;
  };

  const eligible = (w: RoundWord): RatedKind[] => {
    const kinds: RatedKind[] = [];
    const withImage = others(w, (p) => !!p.imageUrl).length;
    if (w.imageUrl && withImage >= 2) kinds.push("pick_photo");
    if (w.imageUrl && others(w, () => true).length >= 2) kinds.push("name_word");
    if (w.translation && others(w, (p) => !!p.translation && p.translation.text !== w.translation!.text).length >= 2) kinds.push("translate");
    if (gapSentence(w.exampleNl, w.dutch) && others(w, () => true).length >= 2) kinds.push("cloze");
    if (w.exampleNl && w.imageUrl && withImage >= 2) kinds.push("listen_sentence");
    if (!w.dutch.includes(" ") && w.dutch.length >= 4 && w.dutch.length <= 14) kinds.push("spell");
    return kinds;
  };

  const used: Record<string, number> = {};
  let previous: string | null = null;
  const chosen = new Map<string, RatedKind>();
  for (const w of shuffle(targets)) {
    let kinds = eligible(w);
    // A word the worker has just met is only asked in the easiest ways.
    if (isNew.has(w.id) || w.level === 0) {
      const easy = kinds.filter((k) => EXERCISES[k].offset <= 0);
      if (easy.length) kinds = easy;
    }
    if (kinds.length === 0) continue;
    const weights = kinds.map((k) => {
      const spec = EXERCISES[k];
      const own = 0.5 * overall + 0.5 * ratings[spec.skill].rating;
      const p = expectedScore(own, diffOf(w), k);
      let weight = Math.exp(-(((p - TARGET_SUCCESS) / 0.12) ** 2)) + 0.02;
      if (k === previous) weight *= 0.3;
      weight *= 1 / (1 + 0.6 * (used[k] ?? 0));
      return weight;
    });
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    let pick = kinds[kinds.length - 1];
    for (let i = 0; i < kinds.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        pick = kinds[i];
        break;
      }
    }
    chosen.set(w.id, pick);
    used[pick] = (used[pick] ?? 0) + 1;
    previous = pick;
  }

  // ---------- 3. build the steps ----------
  const optionCount = overall < 900 ? 3 : 4;
  const steps: PlanStep[] = [];
  for (const w of shuffle(targets)) {
    const kind = chosen.get(w.id);
    if (!kind) continue;
    if (kind === "spell") {
      steps.push({ kind: "spell", wordId: w.id });
    } else if (kind === "pick_photo" || kind === "listen_sentence") {
      const opts = others(w, (p) => !!p.imageUrl).slice(0, optionCount - 1);
      steps.push({ kind, wordId: w.id, optionIds: shuffle([w.id, ...opts.map((o) => o.id)]) });
    } else if (kind === "translate") {
      const opts = others(w, (p) => !!p.translation && p.translation.text !== w.translation!.text).slice(0, 2);
      steps.push({ kind, wordId: w.id, optionIds: shuffle([w.id, ...opts.map((o) => o.id)]), reverse: overall > 1150 });
    } else if (kind === "name_word" || kind === "cloze") {
      const opts = others(w, () => true).slice(0, 2);
      steps.push({ kind, wordId: w.id, optionIds: shuffle([w.id, ...opts.map((o) => o.id)]) });
    }
  }

  // New words get their picture card first.
  const learn: PlanStep[] = newWords.map((w) => ({ kind: "learn", wordId: w.id }));

  // A matching game with four pictured words (easier, so only below an advanced rating).
  const pictured = targets.filter((w) => w.imageUrl);
  if (pictured.length >= 4 && overall < 1150) {
    const four = [...pictured].sort((a, b) => a.level - b.level).slice(0, 4);
    steps.splice(Math.min(2, steps.length), 0, { kind: "match", wordIds: shuffle(four.map((w) => w.id)) });
  }

  // Speaking: a single word in the middle (best a word they just met), a whole sentence at the end.
  // Beginners only get a sentence for a word they already know a bit.
  const canSentence = (w: RoundWord) => !!w.exampleNl && !isNew.has(w.id) && (overall >= 950 || w.level >= 1);
  const wordSpeaker = newWords[0] ?? [...targets].sort((a, b) => a.level - b.level)[0];
  const sentenceSpeaker = [...targets].filter((w) => canSentence(w) && w.id !== wordSpeaker?.id).sort((a, b) => b.level - a.level)[0];
  if (targets.length >= 4 && wordSpeaker && sentenceSpeaker) {
    steps.splice(Math.ceil(steps.length / 2), 0, { kind: "speak", wordId: wordSpeaker.id, target: "word" });
    steps.push({ kind: "speak", wordId: sentenceSpeaker.id, target: "sentence" });
  } else if (targets.length) {
    const only = sentenceSpeaker ?? wordSpeaker ?? targets[0];
    steps.push({ kind: "speak", wordId: only.id, target: sentenceSpeaker ? "sentence" : "word" });
  }

  return [...learn, ...steps] as PlanStep[];
}

export type { ExerciseKind };
