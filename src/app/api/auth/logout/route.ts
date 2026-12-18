import { endCompanySession } from "@/lib/auth";

export async function POST() {
  await endCompanySession();
  return Response.json({ ok: true });
}
