import type { ImageCredit } from "@/types/recipe";

/**
 * The fewest words that still credit: "Rachel Claire · Pexels", "E4024" + "CC BY-SA 4.0".
 * Done when shown, so photos chosen earlier and shared recipes get it too.
 */
export function shortCredit({ text, licenseUrl }: ImageCredit): { name: string; license?: string } {
  const plain = text.replace(/\s*\(https?:[^)]*\)/g, "").trim();
  const stock = plain.match(/^Photo by (.+) on (\S+)$/);
  if (stock) return { name: `${stock[1]} · ${stock[2]}` };
  const commons = plain.match(/^(.+) · Wikimedia Commons · (.+)$/);
  if (commons) return { name: commons[1], license: commons[2] };
  return { name: plain, license: licenseUrl ? "License" : undefined };
}
