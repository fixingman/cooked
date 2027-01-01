export const maxDuration = 15;

import { buildImageQuery, tryFullResUrl } from "@/lib/imageUtils";
import { searchStock, searchWikipedia } from "@/lib/pickerImageSearch";
import { fetchSourceImageUrl } from "@/lib/safeSourceImage";

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return new Response(null, { status: 403 });
  let body: { title: string; cuisine?: string; sourceUrl?: string; sourceImageUrl?: string; query?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (typeof body?.title !== "string" || !body.title.trim()) {
    return Response.json({ error: "title is required" }, { status: 400 });
  }

  const title = body.title.trim().slice(0, 160);
  const query = (typeof body.query === "string" && body.query.trim().slice(0, 160)) || title;
  const shorter = buildImageQuery(query);
  // Strip only generic recipe adjectives, keeping every ingredient and regional qualifier.
  const wikiQuery = query.replace(/^(?:(?:easy|quick|simple|homemade|classic)\s+)+/i, "").trim();
  const findWikipedia = async () => {
    const image = await searchWikipedia(query);
    if (image || !wikiQuery || wikiQuery === query) return image;
    return searchWikipedia(wikiQuery);
  };
  const [stock, wikipedia, sourceImage] = await Promise.all([
    searchStock(query, shorter, title),
    findWikipedia().then(image => ({ image, failed: false })).catch(() => ({ image: null, failed: true })),
    typeof body.sourceImageUrl === "string" && body.sourceImageUrl
      ? Promise.resolve(body.sourceImageUrl)
      : typeof body.sourceUrl === "string" && body.sourceUrl ? fetchSourceImageUrl(body.sourceUrl) : Promise.resolve(null),
  ]);
  const images = wikipedia.image ? [wikipedia.image, ...stock.images] : stock.images;
  const unavailable = [...stock.unavailable, ...(wikipedia.failed ? ["Wikipedia"] : [])];
  const sourceImageUrl = sourceImage ? tryFullResUrl(sourceImage) : null;

  return Response.json({ images, sourceImageUrl, usedQuery: query, unavailable });
}
