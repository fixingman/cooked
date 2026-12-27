// "Save to my recipes" on a shared link. Works on plain localStorage: the guest page must not load the
// library hooks, which would create a library for someone who only came to read.
import { planKey } from "@/lib/cookPlan";
import { PARSER_VERSION } from "@/lib/parserVersion";
import { findDuplicate, stableImportId, textKey } from "@/lib/recipeIdentity";
import type { SharedRecipe } from "@/lib/recipeShare";
import type { Recipe } from "@/types/recipe";

const LIBRARY_KEY = "cooked-user-recipes";
const PLANS_KEY = "cooked-cook-plans";
const JUST_SAVED_KEY = "cooked-just-saved";

export function recipeFromShare(shared: SharedRecipe, now = new Date().toISOString()): Recipe {
  // The same shared recipe gets the same id on every device, so syncing never doubles it.
  const id = shared.sourceUrl
    ? stableImportId(shared.sourceUrl, shared.title)
    : textKey([shared.title, ...shared.ingredients.map(i => i.name)].join("\n"));
  const fields = { ...shared };
  delete fields.timings; // kept apart from the recipe (see saveTimings)
  return {
    ...fields,
    id,
    slug: `user-${id}`,
    updatedAt: now,
    cuisine: shared.cuisine || "any",
    mealTimes: [],
    tags: [],
    dietaryTags: [],
    rating: 0,
    reviewCount: 0,
    totalTimeMinutes: shared.prepTimeMinutes + shared.cookTimeMinutes,
    thermomixAvailable: shared.steps.some(s => s.thermomix),
    ...(shared.sourceUrl ? { sourceType: "url" as const, importedAt: now, parserVersion: PARSER_VERSION } : {}),
  };
}

function readLibrary(): Recipe[] {
  const stored: unknown = JSON.parse(localStorage.getItem(LIBRARY_KEY) ?? "[]");
  return Array.isArray(stored) ? stored : [];
}

const inLibrary = (recipe: Recipe, library: Recipe[]) => findDuplicate(recipe, library.filter(r => !r.deletedAt));

export function isAlreadySaved(shared: SharedRecipe): boolean {
  try {
    return !!inLibrary(recipeFromShare(shared), readLibrary());
  } catch {
    return false;
  }
}

/** Saves the recipe, unless it is there already, and returns the slug to open. Throws if storage is full or blocked. */
export async function saveShared(shared: SharedRecipe): Promise<string> {
  const recipe = recipeFromShare(shared);
  const library = readLibrary();
  const existing = inLibrary(recipe, library);
  if (existing) return existing.slug;
  if (!localStorage.getItem("cooked-seeded")) {
    // First visit: the starter recipes are added when the app opens, and this may be one of them.
    const { STARTER_RECIPES } = await import("@/data/starterRecipes");
    const starter = inLibrary(recipe, STARTER_RECIPES);
    if (starter) {
      markJustSaved(starter.id);
      return starter.slug;
    }
  }
  localStorage.setItem(LIBRARY_KEY, JSON.stringify([recipe, ...library.filter(r => r.id !== recipe.id)]));
  saveTimings(recipe, shared.timings);
  markJustSaved(recipe.id);
  return recipe.slug;
}

/** Where useCookPlan looks before it asks the AI. Optional: without it the recipe page works them out. */
function saveTimings(recipe: Recipe, facts: SharedRecipe["timings"]) {
  if (!facts) return;
  try {
    const plans: { id: string }[] = JSON.parse(localStorage.getItem(PLANS_KEY) ?? "[]");
    const plan = { id: recipe.id, updatedAt: recipe.updatedAt, key: planKey(recipe.steps), facts };
    localStorage.setItem(PLANS_KEY, JSON.stringify([...plans.filter(p => p.id !== recipe.id), plan]));
  } catch {}
}

function markJustSaved(id: string) {
  try { sessionStorage.setItem(JUST_SAVED_KEY, id); } catch {}
}

export function wasJustSaved(id: string): boolean {
  try { return sessionStorage.getItem(JUST_SAVED_KEY) === id; } catch { return false; }
}

export function forgetJustSaved() {
  try { sessionStorage.removeItem(JUST_SAVED_KEY); } catch {}
}
