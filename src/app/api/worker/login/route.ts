import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { createWorkerToken } from "@/lib/auth";
import { CODE_LENGTH, normalizeCode } from "@/lib/codes";
import { fail, json, readJson } from "@/lib/http";
import { addFailure, blockedFor, clearFailures, clientIp, tooMany } from "@/lib/rate-limit";

const Body = z.object({ code: z.string() });

const WINDOW = 10 * 60 * 1000;

export async function POST(request: Request) {
  // Per address, plus a global backstop for when the address can be faked.
  const ipKey = `worker-ip:${clientIp(request)}`;
  const wait = Math.max(blockedFor(ipKey, 10), blockedFor("worker-all", 200));
  if (wait > 0) return fail(tooMany(wait), 429);

  const body = await readJson(request, Body);
  if ("error" in body) return body.error;
  const code = normalizeCode(body.data.code);
  if (code.length !== CODE_LENGTH) return fail("De code heeft 6 tekens.");

  const worker = await db.query.workers.findFirst({ where: eq(schema.workers.inviteCode, code) });
  if (!worker) {
    addFailure(ipKey, WINDOW);
    addFailure("worker-all", WINDOW);
    return fail("Deze code klopt niet. Kijk goed of vraag je leidinggevende.", 401);
  }
  clearFailures(ipKey);

  await db
    .update(schema.workers)
    .set({ activatedAt: worker.activatedAt ?? new Date(), lastActiveAt: new Date() })
    .where(eq(schema.workers.id, worker.id));

  const token = await createWorkerToken(worker);
  return json({ token, worker: { id: worker.id, name: worker.name, language: worker.language } });
}
