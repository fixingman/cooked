export const maxDuration = 15;

import { decodeEntities } from "@/lib/htmlEntities";
import { buildImageQuery, tryFullResUrl } from "@/lib/imageUtils";

import { searchStock, searchWikipedia } from "@/lib/pickerImageSearch";

const DESKTOP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";

async function fetchSourceImageUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": DESKTOP_UA, "Accept": "text/html,*/*;q=0.8" },
      signal: AbortSignal.timeout(5_000),
      redirect: "follow",
    });
    if (!res.ok) return null;
    const reader = res.body?.getReader();
    if (!reader) return null;
    const dec = new TextDecoder();
    let html = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        html += dec.decode(value, { stream: true });
        if (html.length > 60_000) break;
      }
    } finally { reader.cancel().catch(() => {}); }
    const ldMatch = html.match(/"image"\s*:\s*"(https?:\/\/[^"]+)"/);
    if (ldMatch) return ldMatch[1];
    const ogMatch = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)
                ?? html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i);
    if (ogMatch) return decodeEntities(ogMatch[1]); // attribute value: "&amp;" in the query string
  } catch {}
  return null;
}

export async function POST(req: Request) {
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
  const [stock, wikipedia, sourceImage] = await Promise.all([
    searchStock(query, shorter, title),
    searchWikipedia(query).catch(() => null),
    typeof body.sourceImageUrl === "string" && body.sourceImageUrl
      ? Promise.resolve(body.sourceImageUrl)
      : typeof body.sourceUrl === "string" && body.sourceUrl ? fetchSourceImageUrl(body.sourceUrl) : Promise.resolve(null),
  ]);
  const images = wikipedia ? [wikipedia, ...stock] : stock;
  const sourceImageUrl = sourceImage ? tryFullResUrl(sourceImage) : null;

  return Response.json({ images, sourceImageUrl, usedQuery: query });
}
