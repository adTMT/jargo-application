import { eq, inArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { db, schema } from "@/lib/db";

/**
 * Hidden rating ("MMR") of a worker, a bit like Elo in chess or a matchmaking
 * rating in a game. Every answer is a small match between the worker and the
 * word: beat a hard word and you gain a lot, miss an easy word and you lose a
 * lot. The server uses it to pick words and exercises that are challenging but
 * doable. Workers never see the number.
 */

export const START_RATING = 1000;
const MIN_RATING = 300;
const MAX_RATING = 2200;

export type Skill = "listen" | "read" | "speak";
export type ExerciseKind =
  | "learn"
  | "pick_photo"
  | "listen_sentence"
  | "name_word"
  | "translate"
  | "cloze"
  | "match"
  | "spell"
  | "speak";
export type RatedKind = Exclude<ExerciseKind, "learn">;

export const RATED_KINDS = ["pick_photo", "listen_sentence", "name_word", "translate", "cloze", "match", "spell", "speak"] as const;

/**
 * offset: how much harder than a plain word this exercise is (Elo points).
 * guess:  chance of being right by luck (1 / number of options).
 * weight: how much one answer counts (self-rated speaking counts less).
 */
export const EXERCISES: Record<RatedKind, { skill: Skill; offset: number; guess: number; weight: number }> = {
  match: { skill: "read", offset: -120, guess: 0.2, weight: 0.6 },
  pick_photo: { skill: "listen", offset: -100, guess: 0.25, weight: 1 },
  name_word: { skill: "read", offset: -40, guess: 0.33, weight: 1 },
  translate: { skill: "read", offset: 20, guess: 0.33, weight: 1 },
  listen_sentence: { skill: "listen", offset: 60, guess: 0.25, weight: 1 },
  cloze: { skill: "read", offset: 100, guess: 0.33, weight: 1 },
  spell: { skill: "read", offset: 220, guess: 0.02, weight: 1 },
  speak: { skill: "speak", offset: 40, guess: 0.15, weight: 0.8 },
};

const clamp = (v: number) => Math.max(MIN_RATING, Math.min(MAX_RATING, v));

/** First guess of how hard a word is, before anyone has answered it. */
export function initialDifficulty(term: string) {
  const letters = term.replace(/\s+/g, "").length;
  const phrase = term.includes(" ") ? 60 : 0;
  return clamp(850 + 30 * (letters - 4) + phrase);
}

/** Chance (0-1) that this worker answers right, guessing included. */
export function expectedScore(rating: number, difficulty: number, kind: RatedKind) {
  const { offset, guess } = EXERCISES[kind];
  const skill = 1 / (1 + Math.pow(10, (difficulty + offset - rating) / 400));
  return guess + (1 - guess) * skill;
}

/** New players move fast so we find their level quickly; later ratings settle. */
const playerK = (games: number) => (games < 20 ? 48 : games < 60 ? 32 : 20);
const wordK = (games: number) => (games < 30 ? 24 : 12);

export type Ratings = Record<"overall" | Skill, { rating: number; games: number }>;

export async function getRatings(workerId: string): Promise<Ratings> {
  const rows = await db.select().from(schema.skillRatings).where(eq(schema.skillRatings.workerId, workerId));
  const result: Ratings = {
    overall: { rating: START_RATING, games: 0 },
    listen: { rating: START_RATING, games: 0 },
    read: { rating: START_RATING, games: 0 },
    speak: { rating: START_RATING, games: 0 },
  };
  for (const row of rows) {
    if (row.skill in result) result[row.skill as keyof Ratings] = { rating: row.rating, games: row.games };
  }
  return result;
}

export async function getDifficulties(terms: string[]) {
  const map = new Map<string, { rating: number; games: number }>();
  if (terms.length === 0) return map;
  const rows = await db.select().from(schema.termDifficulty).where(inArray(schema.termDifficulty.term, terms));
  for (const row of rows) map.set(row.term, { rating: row.rating, games: row.games });
  for (const term of terms) if (!map.has(term)) map.set(term, { rating: initialDifficulty(term), games: 0 });
  return map;
}

export type AnswerResult = { term: string; kind: RatedKind; correct: boolean };

/**
 * The writes that update the worker's ratings and the words' difficulty from one finished round.
 * They are returned (not run) so the caller can save them together with the rest in one go.
 */
export async function ratingWrites(workerId: string, results: AnswerResult[]): Promise<BatchItem<"sqlite">[]> {
  if (results.length === 0) return [];
  const [ratings, difficulties] = await Promise.all([
    getRatings(workerId),
    getDifficulties(Array.from(new Set(results.map((r) => r.term)))),
  ]);

  for (const { term, kind, correct } of results) {
    const spec = EXERCISES[kind];
    const word = difficulties.get(term)!;
    const score = correct ? 1 : 0;

    // The worker is compared to the word using their overall rating, blended with the skill used.
    const own = 0.5 * ratings.overall.rating + 0.5 * ratings[spec.skill].rating;
    const expected = expectedScore(own, word.rating, kind);
    const surprise = score - expected;

    for (const key of ["overall", spec.skill] as const) {
      const r = ratings[key];
      r.rating = clamp(r.rating + playerK(r.games) * spec.weight * surprise);
      r.games += 1;
    }
    // A word that people keep missing gets harder, one that everyone knows gets easier.
    word.rating = clamp(word.rating - wordK(word.games) * spec.weight * surprise);
    word.games += 1;
  }

  const now = new Date();
  const writes: BatchItem<"sqlite">[] = [];
  for (const [skill, r] of Object.entries(ratings)) {
    writes.push(
      db
      .insert(schema.skillRatings)
      .values({ workerId, skill, rating: r.rating, games: r.games, updatedAt: now })
      .onConflictDoUpdate({
        target: [schema.skillRatings.workerId, schema.skillRatings.skill],
        set: { rating: r.rating, games: r.games, updatedAt: now },
      }),
    );
  }
  for (const [term, d] of difficulties) {
    if (d.games === 0) continue;
    writes.push(
      db
        .insert(schema.termDifficulty)
        .values({ term, rating: d.rating, games: d.games })
        .onConflictDoUpdate({ target: schema.termDifficulty.term, set: { rating: d.rating, games: d.games } }),
    );
  }
  return writes;
}

/** A coarse label for managers. The number itself stays hidden. */
export function levelBand(rating: number, games: number) {
  if (games < 5) return { key: "new", label: "Nog aan het inschatten" } as const;
  if (rating < 900) return { key: "starter", label: "Beginner" } as const;
  if (rating < 1050) return { key: "growing", label: "Bezig" } as const;
  if (rating < 1200) return { key: "fluent", label: "Vlot" } as const;
  return { key: "strong", label: "Sterk" } as const;
}
