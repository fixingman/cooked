import type { CookingHistoryEntry } from "@/types/recipe";

/** Each recipe once, at its latest cook, with the latest rating it was given. Newest first. */
export function recentlyCooked(history: CookingHistoryEntry[]): CookingHistoryEntry[] {
  const byRecipe = new Map<string, CookingHistoryEntry>();
  for (const entry of [...history].sort((a, b) => b.cookedAt.localeCompare(a.cookedAt))) {
    const seen = byRecipe.get(entry.recipeId);
    if (!seen) byRecipe.set(entry.recipeId, { ...entry });
    else if (!seen.rating && entry.rating) seen.rating = entry.rating;
  }
  return Array.from(byRecipe.values());
}
