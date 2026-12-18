import { after } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { getCompany } from "@/lib/auth";
import { fail, json, notFound, unauthorized } from "@/lib/http";
import { normalizeTerm } from "@/lib/images";
import { processCompany } from "@/lib/processing";
import { parseText, parseWordFile } from "@/lib/wordfile";

/**
 * Adds words to a lesson. Accepts either a file upload (multipart field
 * "file") or pasted text (multipart field "text", or JSON { text }).
 * Pictures and translations are added in the background.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/company/lessons/[id]/words">) {
  const { id } = await ctx.params;
  const company = await getCompany();
  if (!company) return unauthorized();
  const lesson = await db.query.lessons.findFirst({
    where: and(eq(schema.lessons.id, id), eq(schema.lessons.companyId, company.id)),
  });
  if (!lesson) return notFound();

  let list: string[] = [];
  try {
    const type = request.headers.get("content-type") ?? "";
    if (type.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      const text = form.get("text");
      if (file instanceof File && file.size > 0) {
        if (file.size > 2 * 1024 * 1024) return fail("Dit bestand is te groot (max 2 MB).");
        list = await parseWordFile(file);
      } else if (typeof text === "string") {
        list = parseText(text);
      }
    } else {
      const body = (await request.json()) as { text?: string };
      list = parseText(body.text ?? "");
    }
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Kon het bestand niet lezen.");
  }
  if (list.length === 0) return fail("We vonden geen woorden. Zet één woord per regel.");

  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${schema.words.sortOrder}), -1)` })
    .from(schema.words)
    .where(eq(schema.words.lessonId, id));

  const inserted = await db
    .insert(schema.words)
    .values(
      list.map((dutch, i) => ({
        lessonId: id,
        companyId: company.id,
        dutch,
        term: normalizeTerm(dutch),
        sortOrder: Number(max) + 1 + i,
      })),
    )
    .onConflictDoNothing()
    .returning({ id: schema.words.id });

  after(() => processCompany(company.id));
  return json({ added: inserted.length, skipped: list.length - inserted.length }, { status: 201 });
}
