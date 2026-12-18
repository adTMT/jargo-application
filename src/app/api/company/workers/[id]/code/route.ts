import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getCompany } from "@/lib/auth";
import { formatCode, generateUniqueCode } from "@/lib/codes";
import { json, notFound, unauthorized } from "@/lib/http";

/** Makes a new login code. The old code stops working and every phone is logged out. */
export async function POST(_req: Request, ctx: RouteContext<"/api/company/workers/[id]/code">) {
  const { id } = await ctx.params;
  const company = await getCompany();
  if (!company) return unauthorized();

  const code = await generateUniqueCode();
  const updated = await db
    .update(schema.workers)
    .set({ inviteCode: code, tokenVersion: sql`${schema.workers.tokenVersion} + 1`, activatedAt: null })
    .where(and(eq(schema.workers.id, id), eq(schema.workers.companyId, company.id)))
    .returning({ id: schema.workers.id });
  if (updated.length === 0) return notFound();
  return json({ code: formatCode(code) });
}
