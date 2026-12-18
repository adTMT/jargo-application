import { getCompany } from "@/lib/auth";
import { json, unauthorized } from "@/lib/http";
import { processCompany, processingError } from "@/lib/processing";

/** Runs the picture + translation step again (e.g. after adding an API key). */
export async function POST() {
  const company = await getCompany();
  if (!company) return unauthorized();
  await processCompany(company.id);
  return json({ ok: true, error: processingError(company.id) });
}
