// Runs automatically before `npm run dev` so a fresh clone just works:
//  1. makes the data/ folder for the local database
//  2. makes web/.env.local with a private random JARGO_SECRET (or fixes a missing/weak one)
//  3. creates/updates the database tables (local database only)
// Safe to run again and again. Never touches a secret that is already strong.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

const ENV_FILE = ".env.local";
const MIN_SECRET = 32;
const isWeak = (v) => !v || v.length < MIN_SECRET || /change-me|example|secret|password|^x+$/i.test(v);

// 1. folders
mkdirSync("data", { recursive: true });

// 2. secret
let env = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : existsSync(".env.example") ? readFileSync(".env.example", "utf8") : "";
const line = env.match(/^JARGO_SECRET=(.*)$/m);
const current = (line?.[1] ?? "").trim();
if (!process.env.JARGO_SECRET && isWeak(current)) {
  const secret = randomBytes(32).toString("hex");
  env = line ? env.replace(/^JARGO_SECRET=.*$/m, `JARGO_SECRET=${secret}`) : `JARGO_SECRET=${secret}\n${env}`;
  writeFileSync(ENV_FILE, env);
  console.log(`[setup] ${ENV_FILE}: nieuw geheim JARGO_SECRET gemaakt (blijft alleen op deze computer).`);
}

// 3. database (never auto-push to a hosted database)
const remote = /^DATABASE_URL=(libsql|https?|wss?):/m.test(env) || /^(libsql|https?|wss?):/.test(process.env.DATABASE_URL ?? "");
if (remote) {
  console.log("[setup] Online database gevonden: tabellen worden niet automatisch aangepast. Gebruik `npx drizzle-kit push`.");
} else {
  const result = spawnSync("npx", ["drizzle-kit", "push"], { stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) {
    console.error("\n[setup] De database kon niet worden klaargezet. Zie de fout hierboven.");
    process.exit(1);
  }
}
