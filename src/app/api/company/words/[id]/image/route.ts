import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { getCompany } from "@/lib/auth";
import { fail, json, notFound, unauthorized } from "@/lib/http";
import { saveImage, searchImages } from "@/lib/images";
import { UPLOAD_DIR } from "@/lib/uploads";
import { isPixabayUrl, storePixabayImage } from "@/lib/pixabay";


async function loadWord(id: string) {
  const company = await getCompany();
  if (!company) return { error: unauthorized() } as const;
  const word = await db.query.words.findFirst({
    where: and(eq(schema.words.id, id), eq(schema.words.companyId, company.id)),
  });
  if (!word) return { error: notFound() } as const;
  return { company, word } as const;
}

/** Other pictures the company can choose from: library + fresh search. */
export async function GET(request: Request, ctx: RouteContext<"/api/company/words/[id]/image">) {
  const { id } = await ctx.params;
  const found = await loadWord(id);
  if ("error" in found) return found.error;
  const query = new URL(request.url).searchParams.get("q")?.trim();

  const info = await db.query.termInfo.findFirst({ where: eq(schema.termInfo.term, found.word.term) });
  const [library, fresh] = await Promise.all([
    db.query.images.findMany({ where: eq(schema.images.term, found.word.term), limit: 6 }),
    searchImages(query || found.word.dutch, query ? query : info?.imageQuery, 9).catch(() => []),
  ]);
  const seen = new Set<string>();
  const options = [
    ...library.map((i) => ({ url: i.url, source: i.source, pageUrl: i.pageUrl, credit: i.credit, license: i.license })),
    ...fresh.map((c) => ({ url: c.url, source: c.source, pageUrl: c.pageUrl, credit: c.credit, license: c.license })),
  ].filter((o) => (seen.has(o.url) ? false : (seen.add(o.url), true)));
  return json({ options, currentImageId: found.word.imageId });
}

/** Photos may only come from Wikimedia, Pixabay or this app's own uploads. */
function allowedImageUrl(value: string) {
  if (/^\/api\/files\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(value)) return true;
  if (isPixabayUrl(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ["upload.wikimedia.org", "thumb.wikimedia.org"].includes(url.hostname);
  } catch {
    return false;
  }
}

/** The real file type from the first bytes, not from what the sender claims. */
function sniffImage(bytes: Buffer): "jpg" | "png" | "webp" | null {
  if (bytes.length > 12 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.length > 12 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (bytes.length > 12 && bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  return null;
}

const Choose = z.object({
  url: z.string().max(2000).refine(allowedImageUrl, "Deze foto-link is niet toegestaan."),
  source: z.enum(["wikipedia", "wikimedia", "pixabay", "upload"]),
  pageUrl: z.string().nullable().optional(),
  credit: z.string().nullable().optional(),
  license: z.string().nullable().optional(),
});

/** Sets the picture: either a chosen option (JSON) or an uploaded photo (multipart "file"). */
export async function POST(request: Request, ctx: RouteContext<"/api/company/words/[id]/image">) {
  const { id } = await ctx.params;
  const found = await loadWord(id);
  if ("error" in found) return found.error;
  const { word } = found;

  let image;
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("multipart/form-data")) {
    const file = (await request.formData()).get("file");
    if (!(file instanceof File) || file.size === 0) return fail("Kies een foto.");
    if (file.size > 5 * 1024 * 1024) return fail("Deze foto is te groot (max 5 MB).");
    const bytes = Buffer.from(await file.arrayBuffer());
    const ext = sniffImage(bytes);
    if (!ext) return fail("Gebruik een JPG-, PNG- of WebP-foto.");
    await mkdir(UPLOAD_DIR, { recursive: true });
    const name = `${crypto.randomUUID()}.${ext}`;
    await writeFile(path.join(UPLOAD_DIR, name), bytes);
    image = await saveImage(word.term, {
      url: `/api/files/${name}`,
      source: "upload",
      pageUrl: null,
      credit: found.company.name,
      license: null,
    });
  } else {
    let body: z.infer<typeof Choose>;
    try {
      body = Choose.parse(await request.json());
    } catch {
      return fail("Ongeldige foto.");
    }
    const existing = await db.query.images.findFirst({
      where: and(eq(schema.images.term, word.term), eq(schema.images.url, body.url)),
    });
    // Pixabay doesn't allow hotlinking: keep our own copy.
    let url = body.url;
    if (!existing && isPixabayUrl(url)) {
      try {
        url = await storePixabayImage(url);
      } catch {
        return fail("Deze foto kon niet worden opgehaald. Kies een andere.");
      }
    }
    image =
      existing ??
      (await saveImage(word.term, {
        url,
        source: body.source,
        pageUrl: body.pageUrl ?? null,
        credit: body.credit ?? null,
        license: body.license ?? null,
      }));
  }

  await db.update(schema.words).set({ imageId: image.id, status: "ready" }).where(eq(schema.words.id, word.id));
  return json({ image });
}
