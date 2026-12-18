import { getCompany } from "@/lib/auth";
import { json, unauthorized } from "@/lib/http";

export async function GET() {
  const company = await getCompany();
  if (!company) return unauthorized();
  return json({ company: { id: company.id, name: company.name, email: company.email, coursesChosen: company.coursesChosenAt !== null } });
}
