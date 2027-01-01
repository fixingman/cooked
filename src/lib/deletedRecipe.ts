// What a deleted recipe took with it, so the notice that outlives its page can put it back.
// Kept for this tab only, past a page load: without a connection the recipes page opens with one.
import type { SavedPlan } from "@/hooks/useCookPlan";
import type { HistoryItem, StateItem } from "@/lib/syncNormalize";
import type { Recipe } from "@/types/recipe";

export const UNDO_DELETE_MS = 6000;
export const DELETED_EVENT = "cooked:recipe-deleted";
const KEY = "cooked-deleted-recipe";

export interface DeletedRecipe {
  recipe: Recipe;
  /** Its place in the library. */
  index: number;
  history: HistoryItem[];
  state?: StateItem;
  plan?: SavedPlan;
  /** Undo is offered until then (ms). */
  until: number;
}

let latest: DeletedRecipe | null = null;

export function offerDeleted(deleted: Omit<DeletedRecipe, "until">): void {
  latest = { ...deleted, until: Date.now() + UNDO_DELETE_MS };
  try { sessionStorage.setItem(KEY, JSON.stringify(latest)); } catch {} // too large: memory only
  window.dispatchEvent(new Event(DELETED_EVENT));
}

/** The recipe that can still be brought back, if any. */
export function deletedRecipe(): DeletedRecipe | null {
  try {
    latest ??= JSON.parse(sessionStorage.getItem(KEY) ?? "null") as DeletedRecipe | null;
  } catch {}
  return latest && latest.until > Date.now() ? latest : null;
}

export function forgetDeleted(): void {
  latest = null;
  try { sessionStorage.removeItem(KEY); } catch {}
}
