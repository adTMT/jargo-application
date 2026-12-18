import { after } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getCompany } from "@/lib/auth";
import { json, notFound, readJson, unauthorized } from "@/lib/http";
import { normalizeTerm } from "@/lib/images";
import { processCompany } from "@/lib/processing";

const Patch = z.object({ dutch: z.string().trim().min(1).max(60) });

export async function PATCH(request: Request, ctx: RouteContext<"/api/company/words/[id]">) {
  const { id } = await ctx.params;
  const company = await getCompany();
  if (!company) return unauthorized();
  const body = await readJson(request, Patch);
  if ("error" in body) return body.error;

  // A different word needs a new picture and translation.
  const updated = await db
    .update(schema.words)
    .set({ dutch: body.data.dutch, term: normalizeTerm(body.data.dutch), imageId: null, status: "pending" })
    .where(and(eq(schema.words.id, id), eq(schema.words.companyId, company.id)))
    .returning({ id: schema.words.id });
  if (updated.length === 0) return notFound();
  after(() => processCompany(company.id));
  return json({ ok: true });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/company/words/[id]">) {
  const { id } = await ctx.params;
  const company = await getCompany();
  if (!company) return unauthorized();
  const deleted = await db
    .delete(schema.words)
    .where(and(eq(schema.words.id, id), eq(schema.words.companyId, company.id)))
    .returning({ id: schema.words.id });
  if (deleted.length === 0) return notFound();
  return json({ ok: true });
}
