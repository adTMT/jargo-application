import { readFile } from "node:fs/promises";
import path from "node:path";
import { AUDIO_DIR, AUDIO_FILE } from "@/lib/audio";

const TYPES: Record<string, string> = { mp3: "audio/mpeg", ogg: "audio/ogg", m4a: "audio/mp4", wav: "audio/wav" };

/** Serves pre-made speech clips (see lib/audio.ts). Public, like the word pictures. */
export async function GET(_req: Request, ctx: RouteContext<"/api/files/audio/[name]">) {
  const { name } = await ctx.params;
  if (!AUDIO_FILE.test(name)) return new Response("Not found", { status: 404 });
  try {
    const data = await readFile(path.join(AUDIO_DIR, name));
    return new Response(data, {
      headers: {
        "Content-Type": TYPES[name.split(".")[1]],
        "Cache-Control": "public, max-age=31536000, immutable",
        "Access-Control-Allow-Origin": "*",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
