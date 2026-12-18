import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

// Locally this is a SQLite file. For hosting, point DATABASE_URL at Turso
// (libsql://…) and set DATABASE_AUTH_TOKEN — no code changes needed.
const globalForDb = globalThis as unknown as { client?: ReturnType<typeof createClient> };

const DATABASE_URL = process.env.DATABASE_URL ?? "file:./data/jargo.db";
// A local database file needs its folder to exist.
if (DATABASE_URL.startsWith("file:")) mkdirSync(dirname(DATABASE_URL.slice(5)), { recursive: true });

const client =
  globalForDb.client ??
  createClient({
    url: DATABASE_URL,
    authToken: process.env.DATABASE_AUTH_TOKEN,
  });
if (process.env.NODE_ENV !== "production") globalForDb.client = client;

export const db = drizzle(client, { schema });
export { schema };
