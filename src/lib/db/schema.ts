import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .default(sql`(unixepoch() * 1000)`);

/** A company (employer, temp agency…) that manages workers and word lists. */
export const companies = sqliteTable("companies", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  /** When the company picked its standard courses (onboarding). Null = not yet. */
  coursesChosenAt: integer("courses_chosen_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/** A worker who learns on their phone. Logs in once with an invite code. */
export const workers = sqliteTable(
  "workers",
  {
    id: id(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** ISO 639-1 code of the worker's own language, e.g. "ar", "so", "tr". */
    language: text("language").notNull(),
    jobTitle: text("job_title"),
    /** Short code the worker types once in the app. Null = no active code. */
    inviteCode: text("invite_code").unique(),
    /** Bumped when the company makes a new code: logs out every phone. */
    tokenVersion: integer("token_version").notNull().default(1),
    activatedAt: integer("activated_at", { mode: "timestamp_ms" }),
    lastActiveAt: integer("last_active_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("workers_company_idx").on(t.companyId)],
);

/** A themed word list ("Veiligheid", "Magazijn"…). */
export const lessons = sqliteTable(
  "lessons",
  {
    id: id(),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    icon: text("icon").notNull().default("book"),
    sortOrder: integer("sort_order").notNull().default(0),
    /** Only published (online) lessons are shown to workers. */
    published: integer("published", { mode: "boolean" }).notNull().default(true),
    /** Set when the lesson was made from a standard course (e.g. "magazijn"). */
    standardKey: text("standard_key"),
    createdAt: createdAt(),
  },
  (t) => [index("lessons_company_idx").on(t.companyId)],
);

/** One Dutch word inside a lesson. */
export const words = sqliteTable(
  "words",
  {
    id: id(),
    lessonId: text("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    dutch: text("dutch").notNull(),
    /** Lowercased, trimmed key used to share images and translations. */
    term: text("term").notNull(),
    imageId: text("image_id").references(() => images.id, {
      onDelete: "set null",
    }),
    /** pending → being processed, ready → image + translations done. */
    status: text("status", { enum: ["pending", "ready", "error"] })
      .notNull()
      .default("pending"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    index("words_lesson_idx").on(t.lessonId),
    index("words_company_idx").on(t.companyId),
    uniqueIndex("words_lesson_term_idx").on(t.lessonId, t.term),
  ],
);

/**
 * Image library shared by every company. The first image saved for a term is
 * reused for that term everywhere, so we only search the web once per word.
 */
export const images = sqliteTable(
  "images",
  {
    id: id(),
    term: text("term").notNull(),
    url: text("url").notNull(),
    source: text("source", { enum: ["wikipedia", "wikimedia", "pixabay", "upload"] }).notNull(),
    pageUrl: text("page_url"),
    credit: text("credit"),
    license: text("license"),
    createdAt: createdAt(),
  },
  (t) => [index("images_term_idx").on(t.term)],
);

/** AI-made info about a Dutch term, shared by every company. */
export const termInfo = sqliteTable("term_info", {
  term: text("term").primaryKey(),
  syllables: text("syllables"),
  exampleNl: text("example_nl"),
  imageQuery: text("image_query"),
  createdAt: createdAt(),
});

/** Translation of a Dutch term into one language, shared by every company. */
export const translations = sqliteTable(
  "translations",
  {
    term: text("term").notNull(),
    language: text("language").notNull(),
    text: text("text").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.term, t.language] })],
);

/**
 * A translation a company corrected or wrote itself. It wins over the
 * automatic one, but only for that company's workers.
 */
export const companyTranslations = sqliteTable(
  "company_translations",
  {
    companyId: text("company_id")
      .notNull()
      .references(() => companies.id, { onDelete: "cascade" }),
    term: text("term").notNull(),
    language: text("language").notNull(),
    text: text("text").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [primaryKey({ columns: [t.companyId, t.term, t.language] })],
);

/** How well a worker knows a word. level 0 = new … 3 = knows it well. */
export const wordProgress = sqliteTable(
  "word_progress",
  {
    workerId: text("worker_id")
      .notNull()
      .references(() => workers.id, { onDelete: "cascade" }),
    wordId: text("word_id")
      .notNull()
      .references(() => words.id, { onDelete: "cascade" }),
    level: integer("level").notNull().default(0),
    correct: integer("correct").notNull().default(0),
    wrong: integer("wrong").notNull().default(0),
    lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.workerId, t.wordId] })],
);

/** One row per worker per day they practised. Drives streaks and charts. */
export const activity = sqliteTable(
  "activity",
  {
    workerId: text("worker_id")
      .notNull()
      .references(() => workers.id, { onDelete: "cascade" }),
    /** Local day as YYYY-MM-DD. */
    day: text("day").notNull(),
    seconds: integer("seconds").notNull().default(0),
    sessions: integer("sessions").notNull().default(0),
    wordsPracticed: integer("words_practiced").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.workerId, t.day] })],
);

/**
 * Hidden rating per worker and skill (like a matchmaking rating in a game).
 * Workers never see it; the server uses it to pick words and exercises that are
 * neither too easy nor too hard. skill = overall | listen | read | speak.
 */
export const skillRatings = sqliteTable(
  "skill_ratings",
  {
    workerId: text("worker_id")
      .notNull()
      .references(() => workers.id, { onDelete: "cascade" }),
    skill: text("skill").notNull(),
    rating: real("rating").notNull().default(1000),
    games: integer("games").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .default(sql`(unixepoch() * 1000)`),
  },
  (t) => [primaryKey({ columns: [t.workerId, t.skill] })],
);

/** How hard a word really is, learned from everybody's answers (shared across companies). */
export const termDifficulty = sqliteTable("term_difficulty", {
  term: text("term").primaryKey(),
  rating: real("rating").notNull(),
  games: integer("games").notNull().default(0),
});

/**
 * Recorded or pre-generated speech for a word or sentence, shared by every company.
 * The phone plays this instead of the phone's own robot voice when it exists.
 * `key` is the text in audioKey() form, so "Reachtruck." and "reachtruck" share one clip.
 */
export const audioClips = sqliteTable("audio_clips", {
  key: text("key").primaryKey(),
  text: text("text").notNull(),
  /** A file name in data/audio (served by /api/files/audio/…), or a full https URL (R2, Supabase…). */
  file: text("file").notNull(),
  /** Which voice made it, e.g. "babbeldoos-antwerpen-1". Lets a new voice replace an old one. */
  voice: text("voice"),
  createdAt: createdAt(),
});

export type Company = typeof companies.$inferSelect;
export type Worker = typeof workers.$inferSelect;
export type Lesson = typeof lessons.$inferSelect;
export type Word = typeof words.$inferSelect;
export type Image = typeof images.$inferSelect;
