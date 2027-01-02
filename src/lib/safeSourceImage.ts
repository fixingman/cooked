import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { request as httpRequest } from "node:http";
import { BlockList, isIP } from "node:net";
import { decodeEntities } from "@/lib/htmlEntities";

const blocked = new BlockList();
for (const [address, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]] as const) blocked.addSubnet(address, bits, "ipv4");

function publicAddress(address: string, family: number) {
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family === 6) return false;
  return false;
}

async function readPage(address: string, signal: AbortSignal, redirects = 0): Promise<string | null> {
  const url = new URL(address);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || (url.port && url.port !== "80" && url.port !== "443")) return null;
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const literal = isIP(hostname);
  const addresses = literal ? [{ address: hostname, family: literal }] : await lookup(hostname, { all: true, verbatim: true });
  if (!Array.isArray(addresses)) return null;
  const selected = addresses.find(item => item.family === 4 && publicAddress(item.address, item.family));
  if (!selected || signal.aborted) return null;
  return new Promise((resolve, reject) => {
    const send = url.protocol === "https:" ? request : httpRequest;
    const req = send(url, {
      signal,
      family: 4,
      headers: { "User-Agent": "Cooked/1.0 (https://github.com/fixingman/cooked)", Accept: "text/html,*/*;q=0.8" },
      lookup: (_host, _options, callback) => callback(null, selected.address, selected.family),
    }, response => {
      if (response.statusCode && [301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location && redirects < 4) {
        let next: string;
        try { next = new URL(response.headers.location, url).href; }
        catch { response.resume(); resolve(null); return; }
        response.resume();
        readPage(next, signal, redirects + 1).then(resolve, reject);
        return;
      }
      if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
        response.resume();
        resolve(null);
        return;
      }
      let html = "";
      response.setEncoding("utf8");
      response.on("data", chunk => {
        html += chunk;
        if (html.length > 300_000) response.destroy(); // ica.se names its photo 89 KB in
      });
      response.on("end", () => resolve(html));
      response.on("close", () => resolve(html));
      response.on("error", reject);
    });
    req.on("error", reject);
    req.end();
  });
}

export async function fetchSourceImageUrl(url: string): Promise<string | null> {
  try {
    const html = await readPage(url, AbortSignal.timeout(5_000));
    if (!html) return null;
    const ld = html.match(/"image"\s*:\s*"(https?:\/\/[^"]+)"/);
    const og = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)
      ?? html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i);
    return ld?.[1] ?? (og ? decodeEntities(og[1]) : null);
  } catch {
    return null;
  }
}
