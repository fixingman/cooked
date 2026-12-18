// Recipe search: accent-insensitive ("gradde" finds "Gräddsås"), multi-word
// (every word must appear somewhere) and ingredient-aware. Haystacks are built
// once per recipe object, so typing stays cheap even with a big library.
import type { Recipe } from "@/types/recipe";

const COMBINING = new RegExp("\\p{M}+", "gu");
const LETTER_FOLDS: [RegExp, string][] = [
  [/ø/g, "o"], [/æ/g, "ae"], [/œ/g, "oe"], [/ß/g, "ss"], [/ł/g, "l"], [/đ/g, "d"],
];

export function foldText(text: string): string {
  let t = text.toLowerCase().normalize("NFD").replace(COMBINING, "");
  for (const [re, to] of LETTER_FOLDS) t = t.replace(re, to);
  return t;
}

const haystacks = new WeakMap<Recipe, string>();

function haystackFor(r: Recipe): string {
  let h = haystacks.get(r);
  if (h === undefined) {
    h = foldText(
      [r.title, r.subtitle ?? "", r.description, r.cuisine, ...r.tags, ...r.ingredients.map((i) => i.name)].join(" \n ")
    );
    haystacks.set(r, h);
  }
  return h;
}

export function matchesQuery(recipe: Recipe, query: string): boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const h = haystackFor(recipe);
  return words.every((w) => h.includes(w));
}
