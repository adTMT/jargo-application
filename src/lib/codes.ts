import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

// No 0/O, 1/I/L, 5/S, 2/Z, 8/B: characters people mix up when reading a code
// off paper or typing it on a small keyboard.
const ALPHABET = "ACDEFGHJKMNPQRTUVWXY34679";
export const CODE_LENGTH = 6;

function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export function normalizeCode(input: string) {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export async function generateUniqueCode() {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = randomCode();
    const taken = await db.query.workers.findFirst({
      where: eq(schema.workers.inviteCode, code),
      columns: { id: true },
    });
    if (!taken) return code;
  }
  throw new Error("Could not generate a unique invite code");
}

/** "ACD34F" → "ACD 34F" so it is easier to read aloud and type. */
export function formatCode(code: string) {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}
