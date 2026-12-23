import type { CookingHistoryEntry } from "@/types/recipe";

/** The note from the most recent cook of this recipe that has one. */
export function lastNote(history: CookingHistoryEntry[], recipeId: string): string | undefined {
  return history
    .filter((e) => e.recipeId === recipeId && e.notes?.trim())
    .sort((a, b) => b.cookedAt.localeCompare(a.cookedAt))[0]?.notes?.trim();
}
