// What did the user put in the import box: a link, or recipe text?

/** The server needs at least this much text to look for a recipe. */
export const MIN_TEXT_CHARS = 50;
/** A link with no more than this around it is still "a link" (share sheets add the page title). */
const MAX_WORDS_AROUND_LINK = 100;

const URL_IN_TEXT = /https?:\/\/[^\s<>"']+/gi;

/** A full web address from what was typed or pasted, or null if it isn't one. */
export function parseLink(value: string): string | null {
  let v = value.trim().replace(/[).,;!?]+$/, "");
  if (!v || /\s/.test(v)) return null;
  // "www.site.com/x" and "site.com/recipes/x" count; a bare "site.com" or "1.5kg" does not.
  if (!/^https?:\/\//i.test(v)) {
    if (!/^(www\.[\w-]+(\.[\w-]+)+(\/.*)?|[\w-]+(\.[\w-]+)*\.[a-z]{2,}\/.*)$/i.test(v)) return null;
    v = `https://${v}`;
  }
  try {
    const url = new URL(v);
    return url.hostname.includes(".") ? v : null;
  } catch {
    return null;
  }
}

export type ImportInput =
  | { kind: "empty" }
  | { kind: "link"; url: string }
  /** `source` is a link found on its own line, to offer as the text's origin. */
  | { kind: "text"; ready: boolean; source: string | null };

export function detectImport(value: string): ImportInput {
  const text = value.trim();
  if (!text) return { kind: "empty" };

  const whole = parseLink(text);
  if (whole) return { kind: "link", url: whole };

  const links = text.match(URL_IN_TEXT) ?? [];
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  if (links.length === 1 && lines.length <= 3 && text.replace(links[0], "").trim().length <= MAX_WORDS_AROUND_LINK) {
    const url = parseLink(links[0]);
    if (url) return { kind: "link", url };
  }

  // Copied pages are full of links; only a lone one at the very top or bottom is likely the source.
  const edge = links.length === 1 ? [lines[0], lines[lines.length - 1]].find(l => l === links[0]) : undefined;
  return { kind: "text", ready: text.length >= MIN_TEXT_CHARS, source: edge ? parseLink(edge) : null };
}

/** Why a site can't be fetched at all, or null if it's worth trying. */
export function unfetchableReason(url: string): string | null {
  const host = new URL(url).hostname.replace(/^www\./, "");
  if (host === "instagram.com" || host === "tiktok.com") return "Instagram and TikTok can't be read from a link.";
  if (host.includes("cookidoo")) return "Cookidoo needs you to be signed in, so a link can't be read.";
  if (host === "cooking.nytimes.com") return "NYT Cooking needs you to be signed in, so a link can't be read.";
  return null;
}
