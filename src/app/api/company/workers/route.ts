import { after } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getCompany } from "@/lib/auth";
import { formatCode, generateUniqueCode } from "@/lib/codes";
import { json, readJson, unauthorized } from "@/lib/http";
import { LANGUAGE_CODES } from "@/lib/languages";
import { processCompany } from "@/lib/processing";
import { statsForWorkers } from "@/lib/progress";
import { levelBand } from "@/lib/rating";

export async function GET() {
  const company = await getCompany();
  if (!company) return unauthorized();

  const workers = await db.query.workers.findMany({
    where: eq(schema.workers.companyId, company.id),
    orderBy: asc(schema.workers.name),
  });
  const stats = await statsForWorkers(
    company.id,
    workers.map((w) => w.id),
  );
  // Hidden rating -> only a coarse label for managers; the number itself never leaves the server.
  const overall = workers.length
    ? await db
        .select()
        .from(schema.skillRatings)
        .where(and(inArray(schema.skillRatings.workerId, workers.map((w) => w.id)), eq(schema.skillRatings.skill, "overall")))
    : [];
  const ratingOf = new Map(overall.map((r) => [r.workerId, r]));
  return json({
    workers: workers.map((w) => ({
      level: levelBand(ratingOf.get(w.id)?.rating ?? 1000, ratingOf.get(w.id)?.games ?? 0),
      id: w.id,
      name: w.name,
      language: w.language,
      jobTitle: w.jobTitle,
      code: w.inviteCode ? formatCode(w.inviteCode) : null,
      activated: Boolean(w.activatedAt),
      lastActiveAt: w.lastActiveAt,
      createdAt: w.createdAt,
      stats: stats.get(w.id),
    })),
  });
}

const Body = z.object({
  name: z.string().trim().min(1, "Vul een naam in.").max(80),
  language: z.enum(LANGUAGE_CODES, { message: "Kies een taal." }),
  jobTitle: z.string().trim().max(80).optional().nullable(),
});

export async function POST(request: Request) {
  const company = await getCompany();
  if (!company) return unauthorized();
  const body = await readJson(request, Body);
  if ("error" in body) return body.error;

  const code = await generateUniqueCode();
  const [worker] = await db
    .insert(schema.workers)
    .values({
      companyId: company.id,
      name: body.data.name,
      language: body.data.language,
      jobTitle: body.data.jobTitle || null,
      inviteCode: code,
    })
    .returning();

  // A new language may need new translations for the existing words.
  after(() => processCompany(company.id));
  return json({ worker: { id: worker.id, name: worker.name, code: formatCode(code) } }, { status: 201 });
}
