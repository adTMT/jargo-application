import { ZodError, type ZodType } from "zod";

export function json(data: unknown, init?: ResponseInit) {
  return Response.json(data, init);
}

/** Error with a short, plain-language message that is safe to show users. */
export function fail(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

export const unauthorized = () => fail("Je bent niet ingelogd.", 401);
export const notFound = () => fail("Niet gevonden.", 404);

export async function readJson<T>(request: Request, schema: ZodType<T>) {
  try {
    const body = await request.json();
    return { data: schema.parse(body) } as const;
  } catch (error) {
    if (error instanceof ZodError) {
      return { error: fail(error.issues[0]?.message ?? "Ongeldige invoer.") } as const;
    }
    return { error: fail("Ongeldige invoer.") } as const;
  }
}
