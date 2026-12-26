// Hands an Undo over to the recipe page when the change was made somewhere else (import review).
// In memory only: a reload means the offer has passed.
import type { Recipe } from "@/types/recipe";

interface PendingUndo {
  recipeId: string;
  label: string;
  before: Partial<Recipe>;
}

let pending: PendingUndo | null = null;

export function offerUndo(undo: PendingUndo): void {
  pending = undo;
}

/** The waiting Undo for this recipe, once. Opening any other recipe drops it. */
export function takeUndo(recipeId: string): PendingUndo | null {
  const undo = pending;
  pending = null;
  return undo?.recipeId === recipeId ? undo : null;
}
