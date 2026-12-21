import type { Ingredient, Recipe } from "@/types/recipe";
import type { Substitute } from "@/lib/recipeEnrichment";
import { mergeEditedFields } from "@/lib/recipeRefresh";

/** "1:1", "1 : 1", "1:1 ratio" are the same amount — nothing worth showing. */
function isOneToOne(ratio: string): boolean {
  return /^\s*1\s*[:：]\s*1(\s+ratio)?\s*\.?$/i.test(ratio);
}

/** "Ground chicken" → "ground chicken" when the row it replaces is written in lower case. */
function matchCase(original: string, name: string): string {
  const n = name.trim();
  const startsLower = /^[a-zà-ÿ]/.test(original.trim());
  const sentenceCased = /^[A-ZÀ-Þ][a-zà-ÿ]/.test(n);
  return startsLower && sentenceCased ? n.charAt(0).toLowerCase() + n.slice(1) : n;
}

export interface IngredientSwapPatch {
  ingredients: Ingredient[];
  editedFields: string[] | undefined;
}

/**
 * Replace one ingredient with a suggested substitute. Quantity and unit are kept — the model's
 * ratio is free text ("¾ cup per 500g"), so it is shown, not applied. Returns null if the
 * ingredient is gone. Swapping an already-swapped row keeps the very first name as `from`.
 * `editedFields` gains "ingredients" so Settings → Refresh never overwrites the swap.
 */
export function swapIngredient(recipe: Recipe, ingredientId: string, sub: Substitute): IngredientSwapPatch | null {
  const target = recipe.ingredients.find((i) => i.id === ingredientId);
  if (!target || !sub.name.trim()) return null;
  const ratio = sub.ratio?.trim();
  const note = sub.note?.trim();
  const swapped: Ingredient = {
    ...target,
    name: matchCase(target.name, sub.name),
    substitution: {
      from: target.substitution?.from ?? target.name,
      ...(ratio && !isOneToOne(ratio) ? { ratio } : {}),
      ...(note ? { note } : {}),
    },
  };
  return {
    ingredients: recipe.ingredients.map((i) => (i.id === ingredientId ? swapped : i)),
    editedFields: mergeEditedFields(recipe.editedFields, ["ingredients"]),
  };
}
