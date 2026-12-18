/**
 * Small in-memory brake against guessing passwords and codes.
 * Counts failures per key inside a time window. (One server process; for several
 * servers behind a load balancer, move this to a shared store such as Redis.)
 */
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

function prune(now: number) {
  if (buckets.size < 5000) return;
  for (const [key, b] of buckets) if (b.resetAt <= now) buckets.delete(key);
}

/** Seconds until you may try again, or 0 when you are not blocked. */
export function blockedFor(key: string, limit: number) {
  const b = buckets.get(key);
  const now = Date.now();
  if (!b || b.resetAt <= now || b.count < limit) return 0;
  return Math.ceil((b.resetAt - now) / 1000);
}

export function addFailure(key: string, windowMs: number) {
  const now = Date.now();
  prune(now);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) buckets.set(key, { count: 1, resetAt: now + windowMs });
  else b.count++;
}

export function clearFailures(key: string) {
  buckets.delete(key);
}

/**
 * Best guess of the caller's address. Behind a hosting proxy the proxy appends the
 * real address as the LAST entry of x-forwarded-for; anything before it comes from
 * the caller and can be faked, so we never use it. Locally the header can be faked
 * entirely, which is why every limit below also has a global backstop.
 */
export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return request.headers.get("x-real-ip")?.trim() || forwarded || "unknown";
}

export function tooMany(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return `Te veel pogingen. Wacht ${minutes} ${minutes === 1 ? "minuut" : "minuten"} en probeer opnieuw.`;
}
