import type { CookingHistoryEntry, RecipeState } from "@/types/recipe";

const LONG_GAP_DAYS = 30;

/** One true thing about this cook, for the finish screen. Pass the history from *before* it. */
export function finishLine(
  history: CookingHistoryEntry[],
  state: RecipeState | undefined,
  recipeId: string,
  now: Date,
): string {
  const entries = history
    .filter((e) => e.recipeId === recipeId)
    .sort((a, b) => b.cookedAt.localeCompare(a.cookedAt));
  const dates = [...entries.map((e) => e.cookedAt), ...(state?.cookedAt ?? [])].sort();
  const last = dates[dates.length - 1];
  if (!last) return "your first time making it.";

  const rating = entries.find((e) => e.rating)?.rating ?? state?.rating;
  const stars = rating ? `${rating} star${rating === 1 ? "" : "s"}` : null;

  const then = new Date(last);
  if (now.getTime() - then.getTime() > LONG_GAP_DAYS * 86_400_000) {
    const when = then.toLocaleDateString("en-GB", {
      month: "long",
      ...(then.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
    });
    return `it's been a while. Last made in ${when}${stars ? `, when you gave it ${stars}` : ""}.`;
  }
  return stars ? `last time you gave it ${stars}.` : "hope it was delicious.";
}
