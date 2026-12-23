import { normalizeForMatch } from "@/lib/ingredientUtils";
import type { Recipe } from "@/types/recipe";

export interface CookNext {
  recipe: Recipe;
  uses: string[];   // just-bought ingredients it uses
  have: number;     // ingredients in the kitchen
  total: number;
}

/**
 * The recipe that uses most of what was just bought, then the one you have most of.
 * Only recipes you have at least half of: otherwise it isn't something to cook next.
 */
export function pickAfterShopping(
  recipes: Recipe[],
  bought: string[],
  pantryNames: Set<string>,
): CookNext | null {
  const boughtByKey = new Map(bought.map((n) => [normalizeForMatch(n), n]));
  let best: CookNext | null = null;
  for (const recipe of recipes) {
    const keys = recipe.ingredients.map((i) => normalizeForMatch(i.name));
    const uses = Array.from(new Set(keys.filter((k) => boughtByKey.has(k)))).map((k) => boughtByKey.get(k)!);
    const have = keys.filter((k) => boughtByKey.has(k) || pantryNames.has(k)).length;
    if (!uses.length || have * 2 < keys.length) continue;
    const next = { recipe, uses, have, total: keys.length };
    if (
      !best ||
      uses.length > best.uses.length ||
      (uses.length === best.uses.length && have / next.total > best.have / best.total)
    ) best = next;
  }
  return best;
}
