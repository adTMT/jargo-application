import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getCompany } from "@/lib/auth";
import { json, readJson, unauthorized } from "@/lib/http";
import { SECTORS, SECTOR_KEYS, STANDARD_KEYS } from "@/lib/standard-catalog";
import { setStandardCourses, standardCoursesFor } from "@/lib/standard-courses";

/** The standard courses per sector, and whether each one is online, offline or not added yet. */
export async function GET() {
  const company = await getCompany();
  if (!company) return unauthorized();
  return json({ sectors: await standardCoursesFor(company.id), chosen: company.coursesChosenAt !== null });
}

const Choose = z.object({ sectors: z.array(z.enum(SECTOR_KEYS)).max(SECTOR_KEYS.length) });

/** Onboarding: puts every course of the chosen sectors online. */
export async function POST(request: Request) {
  const company = await getCompany();
  if (!company) return unauthorized();
  const body = await readJson(request, Choose);
  if ("error" in body) return body.error;
  const keys = SECTORS.filter((s) => body.data.sectors.includes(s.key)).flatMap((s) => s.courses.map((c) => c.key));
  await setStandardCourses(company.id, keys, true);
  await db.update(schema.companies).set({ coursesChosenAt: new Date() }).where(eq(schema.companies.id, company.id));
  return json({ sectors: await standardCoursesFor(company.id) });
}

const Toggle = z.object({
  keys: z.array(z.enum(STANDARD_KEYS)).min(1).max(STANDARD_KEYS.length),
  published: z.boolean(),
});

/** Puts one or more standard courses online or takes them offline. */
export async function PATCH(request: Request) {
  const company = await getCompany();
  if (!company) return unauthorized();
  const body = await readJson(request, Toggle);
  if ("error" in body) return body.error;
  await setStandardCourses(company.id, body.data.keys, body.data.published);
  return json({ sectors: await standardCoursesFor(company.id) });
}
