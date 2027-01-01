import { checkFacts, type StepFact } from "@/lib/cookPlan";
import { recipePhoto } from "@/lib/recipePhoto";
import type { CookingStep, Ingredient, Recipe, ThermomixStep } from "@/types/recipe";

export const MAX_SHARE_BYTES = 376_000;
export const SHARE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type SharedFields = Pick<Recipe, "title" | "description" | "subtitle" | "heroImageUrl" | "heroImageCredit" | "sourceUrl" |
  "authorName" | "servings" | "prepTimeMinutes" | "cookTimeMinutes" | "timesEstimated" | "difficulty" |
  "cuisine" | "ingredients" | "steps" | "methodSuggested" | "servingsEstimated" | "calories" | "protein" | "fat" | "carbs" | "fiber" | "sugar" |
  "sodium" | "saturatedFat" | "cholesterol" | "transFat">;

/** `timings`: the cooking times already worked out, so whoever saves it doesn't pay for the AI call again. */
export type SharedRecipe = SharedFields & { timings?: StepFact[] };

const text = (value: unknown) => typeof value === "string" ? value : undefined;
const number = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : undefined;
function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : {};
}

function webUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password &&
        !/(^|\.)(dropboxusercontent\.com|dropboxapi\.com|dropbox\.com)$/i.test(url.hostname)) return url.href;
  } catch {}
}

function ingredient(value: unknown, index: number): Ingredient | null {
  const item = record(value);
  const name = text(item.name);
  if (!name?.trim()) return null;
  return { id: String(index), name, quantity: number(item.quantity) ?? 0, unit: text(item.unit) ?? "",
    quantityMax: number(item.quantityMax), group: text(item.group), optional: item.optional === true,
    quantityImperial: number(item.quantityImperial), unitImperial: text(item.unitImperial) };
}

function machineStep(value: unknown): ThermomixStep | undefined {
  const tm = record(value);
  const instruction = text(tm.instruction);
  const timeSeconds = number(tm.timeSeconds);
  const tempC = tm.tempC === "Varoma" ? tm.tempC : number(tm.tempC);
  const speed = number(tm.speed);
  if (instruction === undefined || timeSeconds === undefined || tempC === undefined || speed === undefined) return;
  const accessories = Array.isArray(tm.accessories)
    ? tm.accessories.filter((item): item is NonNullable<ThermomixStep["accessories"]>[number] =>
      item === "simmering-basket" || item === "varoma-tray" || item === "butterfly")
    : undefined;
  return { instruction, timeSeconds, tempC, speed, label: text(tm.label),
    reverse: tm.reverse === true, turbo: tm.turbo === true, dough: tm.dough === true,
    noCup: tm.noCup === true, inferred: tm.inferred === true, accessories,
    mode: tm.mode === "slow-cook" || tm.mode === "sous-vide" || tm.mode === "thermo-serve" ? tm.mode : undefined };
}

function step(value: unknown, index: number): CookingStep | null {
  const item = record(value);
  const instruction = text(item.instruction);
  if (!instruction?.trim()) return null;
  return { id: String(index), order: index + 1, instruction, shortLabel: text(item.shortLabel) ?? "",
    durationSeconds: number(item.durationSeconds), temperature: number(item.temperature), thermomix: machineStep(item.thermomix) };
}

/** Explicit snapshot. Never store library IDs, edits/history, notes or Dropbox credentials/paths. */
export function recipeForSharing(value: unknown): SharedRecipe | null {
  const recipe = record(value);
  const title = text(recipe.title)?.trim();
  if (!title || !Array.isArray(recipe.ingredients) || !Array.isArray(recipe.steps)) return null;
  const ingredients = recipe.ingredients.map(ingredient);
  const steps = recipe.steps.map(step);
  if (ingredients.includes(null) || steps.includes(null)) return null;
  const credit = record(recipe.heroImageCredit);
  const creditText = text(credit.text)?.trim().slice(0, 500);
  const creditUrl = webUrl(credit.url);
  return {
    heroImageCredit: creditText && creditUrl ? { text: creditText, url: creditUrl, licenseUrl: webUrl(credit.licenseUrl) } : undefined,
    timings: checkFacts(recipe.timings, steps.length) ?? undefined,
    title, ingredients: ingredients as Ingredient[], steps: steps as CookingStep[],
    description: text(recipe.description) ?? "", subtitle: text(recipe.subtitle),
    authorName: text(recipe.authorName) ?? "", sourceUrl: webUrl(recipe.sourceUrl),
    heroImageUrl: recipePhoto(recipe.heroImageUrl) ?? webUrl(recipe.heroImageUrl) ?? "",
    cuisine: text(recipe.cuisine) ?? "", servings: number(recipe.servings) ?? 0,
    difficulty: recipe.difficulty === "easy" || recipe.difficulty === "hard" ? recipe.difficulty : "medium",
    prepTimeMinutes: number(recipe.prepTimeMinutes) ?? 0, cookTimeMinutes: number(recipe.cookTimeMinutes) ?? 0,
    timesEstimated: recipe.timesEstimated === true,
    servingsEstimated: recipe.servingsEstimated === true || undefined,
    methodSuggested: recipe.methodSuggested === true || undefined,
    calories: number(recipe.calories), protein: number(recipe.protein), fat: number(recipe.fat),
    carbs: number(recipe.carbs), fiber: number(recipe.fiber), sugar: number(recipe.sugar),
    sodium: number(recipe.sodium), saturatedFat: number(recipe.saturatedFat),
    cholesterol: number(recipe.cholesterol), transFat: number(recipe.transFat),
  };
}
