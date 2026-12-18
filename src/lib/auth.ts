import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

const COOKIE = "jargo_session";
const COMPANY_TTL_DAYS = 30;
// Workers stay logged in "forever" on their phone; the company can cut
// every phone off by making a new code (bumps tokenVersion).
const WORKER_TTL_DAYS = 365 * 2;

/** The signing secret must be private and long. The sample value from .env.example is refused. */
function secret() {
  const value = process.env.JARGO_SECRET?.trim();
  if (!value || value.length < 32 || /change-me|example|secret|password/i.test(value)) {
    throw new Error(
      "JARGO_SECRET ontbreekt of is te zwak. Start de server met `npm run dev` (die maakt er automatisch een) " +
        "of zet in web/.env.local een lange willekeurige tekst van minstens 32 tekens (bv. `openssl rand -hex 32`).",
    );
  }
  return new TextEncoder().encode(value);
}

/**
 * Cookies get the "Secure" flag whenever the visitor is on HTTPS. A Secure cookie is
 * dropped by browsers on plain http://, which would make login silently fail there,
 * so it follows the real connection instead of NODE_ENV.
 */
async function onHttps() {
  const forced = process.env.JARGO_COOKIE_SECURE;
  if (forced === "true") return true;
  if (forced === "false") return false;
  const proto = (await headers()).get("x-forwarded-proto")?.split(",")[0]?.trim();
  return proto === "https";
}

// ---------- Companies (cookie session, used by the web dashboard) ----------

export async function startCompanySession(companyId: string) {
  const token = await new SignJWT({ kind: "company" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(companyId)
    .setIssuedAt()
    .setExpirationTime(`${COMPANY_TTL_DAYS}d`)
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await onHttps(),
    path: "/",
    maxAge: COMPANY_TTL_DAYS * 24 * 60 * 60,
  });
}

export async function endCompanySession() {
  (await cookies()).delete(COOKIE);
}

export async function getCompany() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.kind !== "company" || !payload.sub) return null;
    const company = await db.query.companies.findFirst({
      where: eq(schema.companies.id, payload.sub),
    });
    return company ?? null;
  } catch {
    return null;
  }
}

// ---------- Workers (bearer token, used by the phone app) ----------

export async function createWorkerToken(worker: { id: string; tokenVersion: number }) {
  return new SignJWT({ kind: "worker", v: worker.tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(worker.id)
    .setIssuedAt()
    .setExpirationTime(`${WORKER_TTL_DAYS}d`)
    .sign(secret());
}

export async function getWorker(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.kind !== "worker" || !payload.sub) return null;
    const worker = await db.query.workers.findFirst({
      where: eq(schema.workers.id, payload.sub),
    });
    if (!worker || worker.tokenVersion !== payload.v) return null;
    return worker;
  } catch {
    return null;
  }
}
