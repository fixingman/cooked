import { decodeEntities } from "@/lib/htmlEntities";
import { reserveImageSearch } from "@/lib/imageSearchQuota";
import type { ImageCredit } from "@/types/recipe";

export interface SearchImage {
  url: string;
  thumb: string;
  alt: string;
  credit: ImageCredit;
}

const wikiHeaders = { "User-Agent": "Cooked/1.0 (https://github.com/fixingman/cooked)" };
const deadline = () => AbortSignal.timeout(3_000);

function normalize(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function httpsUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {}
}

const stockCache = new Map<string, { expires: number; result: Promise<{ images: SearchImage[]; unavailable: string[] }> }>();

export function searchStock(query: string, shorter: string, title: string) {
  const key = JSON.stringify([query, shorter, title]);
  const cached = stockCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.result;
  const result = searchStockSources(query, shorter, title);
  stockCache.set(key, { expires: Date.now() + 5 * 60_000, result });
  if (stockCache.size > 100) stockCache.delete(stockCache.keys().next().value!);
  result.then(value => { if (value.unavailable.length) stockCache.delete(key); }, () => stockCache.delete(key));
  return result;
}

async function searchStockSources(query: string, shorter: string, title: string) {
  const pexafy = process.env.PEXAFY_API_KEY;
  const unsplash = process.env.UNSPLASH_ACCESS_KEY;

  async function searchPexafy(q: string): Promise<SearchImage[]> {
    if (!pexafy) return [];
    if (!await reserveImageSearch()) throw new Error("Image search limit reached");
    const params = new URLSearchParams({ q: `A photo of the prepared dish ${q}`, source: "Pexels", orientation: "landscape", per_page: "9" });
    const res = await fetch(`https://api.pexafy.com/api/v1/search/photos?${params}`, {
      headers: { "x-api-key": pexafy }, signal: deadline(),
    });
    if (!res.ok) throw new Error("Image provider unavailable");
    const { data } = await res.json();
    if (!Array.isArray(data)) return [];
    return data.flatMap(photo => {
      const url = httpsUrl(photo?.urls?.regular);
      const thumb = httpsUrl(photo?.urls?.small ?? photo?.urls?.thumb);
      const credit = photo?.attribution?.plain;
      if (!url || !thumb || photo.source !== "Pexels" || typeof credit !== "string" || !credit.trim()) return [];
      return [{
        url, thumb, alt: photo.alt_description || photo.description || title,
        credit: { text: credit, url: "https://pexafy.com/legal/licenses/#pexels" },
      }];
    });
  }

  async function searchUnsplash(q: string): Promise<SearchImage[]> {
    if (!unsplash) return [];
    if (!await reserveImageSearch()) throw new Error("Image search limit reached");
    const params = new URLSearchParams({ query: q, per_page: "9", orientation: "landscape", content_filter: "high" });
    const res = await fetch(`https://api.unsplash.com/search/photos?${params}`, {
      headers: { Authorization: `Client-ID ${unsplash}` }, signal: deadline(),
    });
    if (!res.ok) throw new Error("Image provider unavailable");
    const { results } = await res.json();
    if (!Array.isArray(results)) return [];
    return results.flatMap(photo => {
      const url = httpsUrl(photo?.urls?.regular);
      const thumb = httpsUrl(photo?.urls?.small);
      if (!url || !thumb) return [];
      return [{
        url, thumb, alt: photo.alt_description || photo.description || title,
        credit: { text: photo.user?.name ? `Photo by ${photo.user.name} on Unsplash` : "Unsplash",
          url: httpsUrl(photo.links?.html) ?? "https://unsplash.com" },
      }];
    });
  }

  async function searchWithFallback(search: (q: string) => Promise<SearchImage[]>) {
    const results = await search(query);
    if (results.length >= 3 || !shorter || normalize(query) === normalize(shorter)) return { images: results, partial: false };
    try {
      const fallback = await search(shorter);
      return { images: [...results, ...fallback], partial: false };
    } catch {
      return { images: results, partial: true };
    }
  }

  const [pexels, unsplashImages] = await Promise.allSettled([searchWithFallback(searchPexafy), searchWithFallback(searchUnsplash)]);
  const unavailable = [
    pexels.status === "rejected" || pexels.value.partial ? "Pexels" : null,
    unsplashImages.status === "rejected" || unsplashImages.value.partial ? "Unsplash" : null,
  ].filter((name): name is string => name !== null);
  const results = [pexels, unsplashImages].flatMap(result => result.status === "fulfilled" ? result.value.images : []);
  const name = ` ${normalize(query)} `;
  const score = (image: SearchImage) => Number(` ${normalize(image.alt)} `.includes(name));
  const images = [...new Map(results.map(image => [image.url, image])).values()]
    .sort((a, b) => score(b) - score(a)).slice(0, 18);
  return { images, unavailable };
}

interface WikiPage {
  title: string;
  pageimage?: string;
  thumbnail?: { source: string };
  pageprops?: { disambiguation?: string; "wikibase-shortdesc"?: string };
}

export async function searchWikipedia(query: string): Promise<SearchImage | null> {
  const params = new URLSearchParams({
    action: "query", generator: "search", gsrsearch: query, gsrlimit: "6", gsrnamespace: "0",
    prop: "pageimages|pageprops", piprop: "thumbnail|name", pilicense: "free",
    pithumbsize: "1000", format: "json", formatversion: "2",
  });
  async function wikipedia(parameters: URLSearchParams) {
    const response = await fetch(`https://en.wikipedia.org/w/api.php?${parameters}`, { headers: wikiHeaders, signal: deadline() });
    if (!response.ok) throw new Error("Wikipedia unavailable");
    return (await response.json()).query;
  }
  const exactParams = new URLSearchParams(params);
  for (const key of ["generator", "gsrsearch", "gsrlimit", "gsrnamespace"]) exactParams.delete(key);
  exactParams.set("titles", query.includes("|") ? query.replaceAll("|", " ") : `${query}|${query} (food)`);
  exactParams.set("redirects", "1");
  const [exactResult, searchResult] = await Promise.allSettled([wikipedia(exactParams), wikipedia(params)]);
  if (exactResult.status === "rejected" && searchResult.status === "rejected") throw new Error("Wikipedia unavailable");
  const exact = exactResult.status === "fulfilled" ? exactResult.value : undefined;
  const search = searchResult.status === "fulfilled" ? searchResult.value : undefined;
  const redirect = (exact?.redirects as { from: string; to: string }[] | undefined)
    ?.find(link => normalize(link.from) === normalize(query))?.to;
  const pages: WikiPage[] = [...(exact?.pages ?? []), ...(search?.pages ?? [])];
  const match = pages.find(page => {
    const title = page.title.replace(/\s*\([^()]*\)$/, "");
    const description = page.pageprops?.["wikibase-shortdesc"] ?? "";
    return page.pageimage && page.thumbnail && page.pageprops?.disambiguation === undefined &&
      (normalize(title) === normalize(query) || page.title === redirect) &&
      /\b(food|dish|dessert|cake|soup|bread|pasta|stew|salad|sauce|pastry|confection|pudding|cuisine|spread|sandwich|noodle|pancake|biscuit|cookie)\b/i.test(`${page.title} ${description}`);
  });
  const image = httpsUrl(match?.thumbnail?.source);
  if (!match || !image) return null;

  // Commons supplies the credit for the actual file, which can differ from the article author.
  const infoParams = new URLSearchParams({
    action: "query", titles: `File:${match.pageimage}`, prop: "imageinfo",
    iiprop: "url|extmetadata", iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl",
    format: "json", formatversion: "2",
  });
  const info = await fetch(`https://commons.wikimedia.org/w/api.php?${infoParams}`, { headers: wikiHeaders, signal: deadline() });
  if (!info.ok) throw new Error("Wikipedia unavailable");
  const file = (await info.json()).query?.pages?.[0]?.imageinfo?.[0];
  const artist = file?.extmetadata?.Artist?.value;
  const license = file?.extmetadata?.LicenseShortName?.value;
  const fileUrl = httpsUrl(file?.descriptionurl);
  const licenseUrl = httpsUrl(file?.extmetadata?.LicenseUrl?.value);
  if (!fileUrl || typeof artist !== "string" || typeof license !== "string" ||
      !/^(?:CC BY(?:-SA)? [1-4]\.0|CC0|Public domain)$/i.test(license)) return null;
  const author = decodeEntities(artist.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
  if (!author || author.length > 200) return null;
  return { url: image, thumb: image, alt: match.title,
    credit: { text: `${author} · Wikimedia Commons · ${license}`, url: fileUrl, licenseUrl } };
}
