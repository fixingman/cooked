import { recipes } from "@/data/recipes";
import type { Recipe } from "@/types/recipe";

export function getRecipe(slug: string): Recipe | undefined {
  return recipes.find((r) => r.slug === slug);
}
