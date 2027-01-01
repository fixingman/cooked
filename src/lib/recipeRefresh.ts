// "Refresh imported recipes" — re-read a URL import with the current parser and merge the result
// without touching anything the user changed. Pure functions only (tested); the network call lives
// in /api/recipes/refresh and the UI in components/settings/RefreshImportsSection.
import { PARSER_VERSION } from "@/lib/parserVersion";
import type { CookingStep, Ingredient, Recipe } from "@/types/recipe";

export type EditableField = "ingredients" | "steps" | "servings" | "times";

/** What the refresh route returns: the page's recipe data, parsed without any AI. */
export interface FreshRecipeData {
  ingredients: Ingredient[];
  steps: CookingStep[];
  servings: number;
  servingsEstimated?: boolean;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  totalTimeMinutes: number;
  hasTimes: boolean;
  nutrition: Partial<Pick<Recipe,
    "calories" | "protein" | "fat" | "carbs" | "fiber" | "sugar" | "sodium" | "saturatedFat" | "cholesterol" | "transFat">>;
  nonEnglish: boolean;
}

const NUTRITION_KEYS = [
  "calories", "protein", "fat", "carbs", "fiber", "sugar", "sodium", "saturatedFat", "cholesterol", "transFat",
] as const;

// Pages that only reach us through an AI call (video/Notion) can't be re-read for free.
const AI_ONLY_HOSTS = /(^|\.)(youtube\.com|youtu\.be|notion\.so|notion\.site)$/i;

export function isRefreshable(r: Recipe): boolean {
  if (r.deletedAt || r.sourceType !== "url" || !r.sourceUrl) return false;
  try {
    const u = new URL(r.sourceUrl);
    return (u.protocol === "http:" || u.protocol === "https:") && !AI_ONLY_HOSTS.test(u.hostname);
  } catch {
    return false;
  }
}

export function needsRefresh(r: Recipe): boolean {
  return isRefreshable(r) && (r.parserVersion ?? 0) < PARSER_VERSION;
}

const COMBINING = new RegExp("\\p{M}+", "gu");
const NON_WORD = new RegExp("[^\\p{L}\\p{N}]+", "u");
const wordsOf = (s: string) =>
  new Set(s.toLowerCase().normalize("NFD").replace(COMBINING, "").split(NON_WORD).filter((w) => w.length > 2));

/** Word-set similarity 0–1 (Jaccard) — tolerant of small rewording, unlike exact text equality. */
export function similarity(a: string, b: string): number {
  const x = wordsOf(a), y = wordsOf(b);
  if (x.size === 0 || y.size === 0) return 0;
  let both = 0;
  x.forEach((w) => { if (y.has(w)) both++; });
  return both / (x.size + y.size - both);
}

const TM_CARRY_THRESHOLD = 0.7;

/**
 * Re-attach Thermomix settings to freshly parsed steps. Each new step takes the settings of the
 * most similar old step (≥ 0.7, each old step used once), so a step that merely moved, was split, or
 * got a reworded sentence keeps its machine settings; steps that really changed lose them.
 */
export function carryThermomix(oldSteps: CookingStep[], newSteps: CookingStep[]): { steps: CookingStep[]; carried: number; lost: number } {
  const used = new Set<number>();
  let carried = 0;
  const steps = newSteps.map((s) => {
    let best = -1, bestScore = 0;
    oldSteps.forEach((o, i) => {
      if (!o.thermomix || used.has(i)) return;
      const score = similarity(o.instruction, s.instruction);
      if (score > bestScore) { bestScore = score; best = i; }
    });
    if (best >= 0 && bestScore >= TM_CARRY_THRESHOLD) {
      used.add(best);
      carried++;
      return { ...s, thermomix: oldSteps[best].thermomix };
    }
    return s;
  });
  const total = oldSteps.filter((o) => o.thermomix).length;
  return { steps, carried, lost: total - carried };
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

function ingredientKey(i: Ingredient): string {
  return [norm(i.name), i.quantity, i.quantityMax ?? "", norm(i.unit ?? ""), norm(i.group ?? ""), i.optional ? "o" : ""].join("|");
}

export function sameIngredients(a: Ingredient[], b: Ingredient[]): boolean {
  return a.length === b.length && a.every((x, i) => ingredientKey(x) === ingredientKey(b[i]));
}

export function sameSteps(a: CookingStep[], b: CookingStep[]): boolean {
  return a.length === b.length && a.every((x, i) => norm(x.instruction) === norm(b[i].instruction));
}

/** Fields whose content differs between two versions of a recipe (used to record manual edits). */
export function diffEditedFields(before: Recipe, after: Recipe): EditableField[] {
  const out: EditableField[] = [];
  if (!sameIngredients(before.ingredients, after.ingredients)) out.push("ingredients");
  if (!sameSteps(before.steps, after.steps)) out.push("steps");
  if (before.servings !== after.servings) out.push("servings");
  if (before.prepTimeMinutes !== after.prepTimeMinutes || before.cookTimeMinutes !== after.cookTimeMinutes ||
      before.totalTimeMinutes !== after.totalTimeMinutes) out.push("times");
  return out;
}

export function mergeEditedFields(existing: string[] | undefined, added: string[]): string[] | undefined {
  const all = Array.from(new Set([...(existing ?? []), ...added]));
  return all.length ? all : undefined;
}

export type RefreshOutcome =
  | { kind: "updated"; patch: Partial<Recipe>; summary: string[]; kept: string[] }
  | { kind: "needs-translation"; fresh: FreshRecipeData }
  | { kind: "current"; kept: string[] }
  | { kind: "skipped"; reason: string };

/**
 * A freshly imported draft (pasted text, photo, link) as refresh data for the recipe already saved.
 * Null when it isn't good enough to replace anything: untranslated, or missing ingredients/steps.
 */
export function freshFromDraft(draft: Recipe, translationFailed = false): FreshRecipeData | null {
  if (translationFailed || draft.ingredients.length === 0 || draft.steps.length === 0) return null;
  return {
    ingredients: draft.ingredients,
    steps: draft.steps,
    servings: draft.servings,
    servingsEstimated: draft.servingsEstimated,
    prepTimeMinutes: draft.prepTimeMinutes,
    cookTimeMinutes: draft.cookTimeMinutes,
    totalTimeMinutes: draft.totalTimeMinutes,
    hasTimes: false, // an import fills in missing times with a guess, which must not replace saved ones
    nutrition: Object.fromEntries(NUTRITION_KEYS.map((k) => [k, draft[k]])),
    nonEnglish: false, // imports are translated already
  };
}

const countChange = (label: string, before: number, after: number) =>
  before === after ? `${label} reworded` : `${label} ${before} → ${after}`;

/** Decide what a refresh would change for one recipe. Never overwrites user-edited fields. */
export function planRefresh(recipe: Recipe, fresh: FreshRecipeData): RefreshOutcome {
  // All or nothing: a half-refreshed recipe (new servings, old ingredients) is worse than an
  // untouched one.
  if (fresh.ingredients.length === 0 || fresh.steps.length === 0) {
    return { kind: "skipped", reason: "The page no longer has a readable recipe" };
  }
  // Re-reading gives the original language. Translating costs an AI call, so it is offered as an
  // explicit opt-in (applyTranslation → planRefresh again) and the recipe stays untouched meanwhile.
  if (fresh.nonEnglish) return { kind: "needs-translation", fresh };

  const edited = new Set(recipe.editedFields ?? []);
  const patch: Partial<Recipe> = {};
  const summary: string[] = [];
  const kept: string[] = [];

  // Ingredients
  if (edited.has("ingredients")) kept.push("ingredients (edited by you)");
  else if (!sameIngredients(recipe.ingredients, fresh.ingredients)) {
    patch.ingredients = fresh.ingredients;
    summary.push(countChange("Ingredients", recipe.ingredients.length, fresh.ingredients.length));
  }

  // Steps — keep Thermomix settings on steps whose wording is unchanged
  if (edited.has("steps")) kept.push("steps (edited by you)");
  else if (!sameSteps(recipe.steps, fresh.steps)) {
    const hadTm = recipe.steps.some((s) => s.thermomix);
    let steps = fresh.steps;
    if (hadTm) {
      const c = carryThermomix(recipe.steps, fresh.steps);
      steps = c.steps;
      patch.thermomixAvailable = steps.some((s) => s.thermomix);
      kept.push(
        c.lost === 0 ? "Thermomix settings kept"
        : c.carried === 0 ? "Thermomix settings dropped — the steps changed too much (re-generate them in Settings → Thermomix)"
        : `Thermomix settings kept on ${c.carried} step${c.carried !== 1 ? "s" : ""}, ${c.lost} dropped`,
      );
    }
    patch.steps = steps;
    if (recipe.methodSuggested) patch.methodSuggested = false; // the real method replaces the suggestion
    summary.push(countChange("Steps", recipe.steps.length, fresh.steps.length));
  }

  // Servings — tied to the amounts, so they stay when the ingredients do
  if (edited.has("servings")) kept.push("servings (edited by you)");
  else if (!edited.has("ingredients") && fresh.servings > 0 && fresh.servings !== recipe.servings) {
    patch.servings = fresh.servings;
    if (recipe.servingsEstimated || fresh.servingsEstimated) patch.servingsEstimated = !!fresh.servingsEstimated;
    summary.push(`Servings ${recipe.servings} → ${fresh.servings}`);
  }

  // Times — only when the page actually states them (otherwise the parser's default would win)
  if (!edited.has("times") && fresh.hasTimes &&
      (fresh.prepTimeMinutes !== recipe.prepTimeMinutes || fresh.cookTimeMinutes !== recipe.cookTimeMinutes)) {
    patch.prepTimeMinutes = fresh.prepTimeMinutes;
    patch.cookTimeMinutes = fresh.cookTimeMinutes;
    patch.totalTimeMinutes = fresh.totalTimeMinutes;
    patch.timesEstimated = false;
    summary.push("Prep / cook time");
  }

  // Nutrition — fill gaps only; an existing value (possibly AI-estimated) is never replaced
  const filled = NUTRITION_KEYS.filter((k) => recipe[k] == null && fresh.nutrition[k] != null);
  if (filled.length) {
    for (const k of filled) patch[k] = fresh.nutrition[k];
    summary.push("Nutrition details");
  }

  return summary.length ? { kind: "updated", patch, summary, kept } : { kind: "current", kept };
}

/** Swap translated ingredient names / step text into freshly parsed data (positional, same lengths). */
export function applyTranslation(
  fresh: FreshRecipeData,
  t: { ingredientNames: string[]; stepInstructions: string[] },
): FreshRecipeData | null {
  if (t.ingredientNames.length !== fresh.ingredients.length || t.stepInstructions.length !== fresh.steps.length) return null;
  return {
    ...fresh,
    ingredients: fresh.ingredients.map((ing, i) => ({ ...ing, name: t.ingredientNames[i] })),
    steps: fresh.steps.map((s, i) => ({ ...s, instruction: t.stepInstructions[i] })),
    nonEnglish: false,
  };
}
