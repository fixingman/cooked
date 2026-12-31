import { decodeEntities } from "@/lib/htmlEntities";

export function isYouTubeUrl(url: URL): boolean {
  const h = url.hostname.replace(/^(www\.|m\.)/, "");
  return h === "youtube.com" || h === "youtu.be";
}

export function extractVideoId(url: URL): string | null {
  const h = url.hostname.replace(/^(www\.|m\.)/, "");
  if (h === "youtu.be") return url.pathname.slice(1).split("?")[0] || null;
  if (url.pathname.startsWith("/shorts/")) return url.pathname.split("/")[2] || null;
  return url.searchParams.get("v");
}

export interface YouTubeVideoData {
  title: string;
  description: string;
  transcript: string;
  channelName: string;
  thumbnailUrl: string;
}

// `s` is the raw body of a JSON string literal lifted out of ytInitialPlayerResponse. Let the JSON
// parser decode it (all escapes, \uXXXX incl. surrogate pairs, in the right order) — the previous
// hand-rolled replace chain mis-ordered `\\n` vs `\n` and left `\/`, `\r` and other \u escapes raw.
export function unescapeJsonString(s: string): string {
  try {
    return JSON.parse(`"${s}"`) as string;
  } catch {
    return s; // malformed/truncated literal — return as-is rather than lose the description
  }
}

/** Read the full description when YouTube includes it in the returned page. */
export function youtubeDescription(html: string): string {
  // Full description from ytInitialPlayerResponse.videoDetails.shortDescription —
  // this is the most reliable source and contains the complete description text.
  const full = html.match(/"shortDescription"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  const expanded = html.match(/"attributedDescriptionBodyText"\s*:\s*\{\s*"content"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  const structured = html.match(/"attributedDescription"\s*:\s*\{\s*"content"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  for (const match of [full, expanded, structured]) {
    const description = match && unescapeJsonString(match[1]).trim();
    if (description) return description;
  }
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!/\b(?:name|property)=["'](?:og:)?description["']/i.test(tag[0])) continue;
    const content = tag[0].match(/\bcontent=(?:"([^"]*)"|'([^']*)')/i);
    const description = content && decodeEntities(content[1] ?? content[2]).trim();
    if (description && !description.startsWith("Enjoy the videos and music you love")) return description;
  }
  return "";
}

/** Fetch only a caption track advertised in the public watch page. */
async function fetchTranscript(html: string): Promise<string> {
  const match = html.match(/"captionTracks"\s*:\s*(\[(?:"(?:[^"\\]|\\.)*"|[^"\]])*\])/);
  if (!match) return "";
  try {
    const tracks: { baseUrl?: string; kind?: string; vssId?: string }[] = JSON.parse(match[1]);
    const original = tracks.find(track => track.vssId?.endsWith("-orig"));
    const track = original ?? tracks.find(track => track.kind === "asr") ?? tracks[0];
    if (!track?.baseUrl) return "";
    const url = new URL(track.baseUrl);
    if (url.origin !== "https://www.youtube.com" || url.pathname !== "/api/timedtext") return "";
    url.searchParams.set("fmt", "json3");
    const response = await fetch(url, { signal: AbortSignal.timeout(4_000), redirect: "error" });
    if (!response.ok) return "";
    const payload: { events?: { segs?: { utf8?: string }[] }[] } = await response.json();
    return (payload.events ?? []).map(event => (event.segs ?? []).map(segment => segment.utf8 ?? "").join("").trim())
      .filter(Boolean).join(" ").slice(0, 30_000);
  } catch {
    return "";
  }
}

async function resolveYouTubeThumbnail(videoId: string): Promise<string> {
  const maxRes = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
  try {
    const r = await fetch(maxRes, {
      method: "HEAD",
      signal: AbortSignal.timeout(3_000),
    });
    if (r.ok) return maxRes;
  } catch {}
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

export async function fetchYouTubeVideoData(
  videoId: string,
): Promise<YouTubeVideoData | null> {
  if (!/^[\w-]{11}$/.test(videoId)) return null;
  const url = `https://www.youtube.com/watch?v=${videoId}`;
  let html: string;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
        "Accept": "text/html,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(12_000),
      redirect: "follow",
    });
    if (!res.ok) return null;
    html = await res.text();
  } catch {
    return null;
  }

  // Title from og:title or page <title>
  const titleMatch =
    html.match(/<meta property="og:title" content="([^"]+)"/) ??
    html.match(/<title>(.+?) - YouTube<\/title>/);
  const title = titleMatch
    ? decodeEntities(titleMatch[1])
    : "YouTube Recipe";

  const description = youtubeDescription(html);

  // Channel name from the same ytInitialPlayerResponse blob
  const authorMatch = html.match(/"author":"((?:[^"\\]|\\.)*)"/);
  const channelName = authorMatch ? unescapeJsonString(authorMatch[1]) : "YouTube";

  const [thumbnailUrl, transcript] = await Promise.all([resolveYouTubeThumbnail(videoId), fetchTranscript(html)]);

  return { title, description, transcript, channelName, thumbnailUrl };
}
