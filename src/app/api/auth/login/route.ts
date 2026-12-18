import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { startCompanySession } from "@/lib/auth";
import { fail, json, readJson } from "@/lib/http";
import { addFailure, blockedFor, clearFailures, clientIp, tooMany } from "@/lib/rate-limit";

// A real hash of a random value, so unknown emails cost the same time as wrong passwords.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomUUID(), 10);
const WINDOW = 15 * 60 * 1000;

const Body = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string(),
});

export async function POST(request: Request) {
  const body = await readJson(request, Body);
  if ("error" in body) return body.error;

  const ip = clientIp(request);
  // Per address+account, per account (works even if the address is faked), per address, and overall.
  const keys = [`login:${ip}:${body.data.email}`, `login-email:${body.data.email}`, `login-ip:${ip}`, "login-all"];
  const limits = [8, 20, 30, 300];
  const wait = Math.max(...keys.map((k, i) => blockedFor(k, limits[i])));
  if (wait > 0) return fail(tooMany(wait), 429);

  const company = await db.query.companies.findFirst({
    where: eq(schema.companies.email, body.data.email),
  });
  const ok = await bcrypt.compare(body.data.password, company?.passwordHash ?? DUMMY_HASH);
  if (!company || !ok) {
    for (const k of keys) addFailure(k, WINDOW);
    return fail("E-mailadres of wachtwoord klopt niet.", 401);
  }
  clearFailures(keys[0]);

  await startCompanySession(company.id);
  return json({ company: { id: company.id, name: company.name, email: company.email } });
}
