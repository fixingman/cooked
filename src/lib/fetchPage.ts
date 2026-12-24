// Page fetch layer shared by URL import and "Refresh imported recipes".
import { scanForRecipeJsonLd } from "@/lib/parseJsonLd";

// --- Fetch layer -----------------------------------------------------------
// Full browser-like headers defeat most bot-detection checks (User-Agent,
// Accept-Language, Referer). Streaming with early-exit prevents timeouts on
// heavy pages (e.g. Waitrose) where the JSON-LD is in <head> but the full
// body takes 15–20s to transfer.

export const DESKTOP_UA   = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36";
export const MOBILE_UA    = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
export const GOOGLEBOT_UA = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";

export const BASE_HEADERS: Record<string, string> = {
  "Accept":                  "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language":         "en-US,en;q=0.9",
  "Cache-Control":           "no-cache",
  "Upgrade-Insecure-Requests": "1",
};

export async function streamFetch(url: string, headers: Record<string, string>): Promise<string> {
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(18_000),
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const ct = res.headers.get("content-type") ?? "";
  if (!ct.includes("html")) throw new Error("Not an HTML page");
  if (!res.body) return res.text();

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let html = "";
  let scanPos = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      html += dec.decode(value, { stream: true });
      // Exit as soon as a complete JSON-LD block that declares a Recipe is present — not just any
      // JSON-LD block (a VideoObject/Organization block often precedes the Recipe; see
      // scanForRecipeJsonLd). Handles <head>-embedded (Waitrose) and late <body>-embedded
      // (The Modern Proper, byte 200K+) JSON-LD.
      const scan = scanForRecipeJsonLd(html, scanPos);
      if (scan.found) break;
      scanPos = scan.next;
      if (html.length > 600_000) break; // absolute safety cap
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  return html;
}

export function friendlyFetchError(msg: string): string {
  if (msg.includes("403") || msg.includes("402") || msg.includes("451")) {
    return "This site blocks automatic imports. Open the recipe, select all, copy, and paste the text here instead — it works every time.";
  }
  if (msg.includes("401")) return "This page requires login.";
  if (msg.includes("404")) return "Page not found.";
  if (msg.includes("429")) return "This site is rate-limiting requests — try again in a minute.";
  if (msg.includes("TimeoutError") || msg.includes("timeout")) return "Page took too long to respond.";
  return `Could not fetch page: ${msg}`;
}

export async function fetchPage(url: string): Promise<string> {
  const attempts: Record<string, string>[] = [
    { "User-Agent": DESKTOP_UA, ...BASE_HEADERS, "Referer": "https://www.google.com/" },
    { "User-Agent": DESKTOP_UA, ...BASE_HEADERS },
    { "User-Agent": MOBILE_UA,  ...BASE_HEADERS, "Referer": "https://www.google.com/" },
  ];

  let lastErr: unknown;
  for (const headers of attempts) {
    try {
      return await streamFetch(url, headers);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : "";
      // Only retry on bot-detection 4xx — timeouts and 5xx won't benefit from a retry
      if (!/^HTTP 40[0-9]$/.test(msg)) break;
    }
  }
  throw lastErr;
}

