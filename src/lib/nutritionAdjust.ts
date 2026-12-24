// "More protein" / "less fat": a suggestion from the model changes ingredients, any affected steps
// and the per-serving numbers. The first change keeps a copy of the recipe so it can be restored.
import type { CookingStep, Ingredient, NutrientKey, Recipe } from "@/types/recipe";
import { mergeEditedFields } from "@/lib/recipeRefresh";
import { withStepsSignals } from "@/lib/stepSignals";

export const NUTRIENT_KEYS: NutrientKey[] = [
  "calories", "protein", "carbs", "fat", "fiber", "sugar", "sodium", "saturatedFat", "cholesterol", "transFat",
];

export type Direction = "more" | "less";

export type Change =
  | { op: "add"; name: string; quantity: number; unit: string }
  | { op: "update"; index: number; name: string; quantity: number; unit: string }
  | { op: "remove"; index: number };

export interface Adjustment {
  title: string;
  note: string;
  changes: Change[];
  steps: { number: number; instruction: string }[];
  /** Change per serving; negative = less. */
  delta: Partial<Record<NutrientKey, number>>;
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const amount = (v: unknown) => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n < 100_000 ? n : 0;
};
const position = (v: unknown, length: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= length ? v : null;

/**
 * Keep only suggestions that can be applied safely and that move the asked-for value the right way.
 * `index` and step `number` are 1-based positions in the lists the model was shown.
 */
export function sanitizeAdjustments(
  raw: unknown,
  target: NutrientKey,
  direction: Direction,
  ingredientCount: number,
  stepCount: number,
): Adjustment[] {
  if (!Array.isArray(raw)) return [];
  const out: Adjustment[] = [];
  for (const s of raw as Record<string, unknown>[]) {
    if (!s || !Array.isArray(s.changes)) continue;
    const changes: Change[] = [];
    let broken = false;
    for (const c of s.changes as Record<string, unknown>[]) {
      const name = text(c?.name, 120);
      const index = position(c?.index, ingredientCount);
      const measure = { quantity: amount(c?.quantity), unit: text(c?.unit, 20) };
      if (c?.op === "add" && name) changes.push({ op: "add", name, ...measure });
      else if (c?.op === "update" && name && index) changes.push({ op: "update", index, name, ...measure });
      else if (c?.op === "remove" && index) changes.push({ op: "remove", index });
      else broken = true; // half a change would leave the dish wrong
    }
    const delta: Adjustment["delta"] = {};
    for (const key of NUTRIENT_KEYS) {
      const v = (s.perServing as Record<string, unknown> | undefined)?.[key];
      if (typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 10_000 && v !== 0) delta[key] = v;
    }
    const moved = delta[target] ?? 0;
    const title = text(s.title, 140);
    if (broken || !changes.length || !title || (direction === "more" ? moved <= 0 : moved >= 0)) continue;
    const steps = (Array.isArray(s.steps) ? (s.steps as Record<string, unknown>[]) : []).flatMap((st) => {
      const number = position(st?.number, stepCount);
      const instruction = text(st?.instruction, 1500);
      return number && instruction ? [{ number, instruction }] : [];
    });
    out.push({ title, note: text(s.note, 240), changes, steps, delta });
  }
  return out.slice(0, 3);
}

const round = (key: NutrientKey, v: number) => (key === "transFat" ? Math.round(v * 10) / 10 : Math.round(v));

export type AdjustPatch = Partial<Recipe>;

function changeIngredients(list: Ingredient[], changes: Change[], stamp: string): Ingredient[] {
  const out: (Ingredient | null)[] = [...list];
  const added: Ingredient[] = [];
  changes.forEach((c, n) => {
    if (c.op === "add") {
      added.push({ id: `adj-${stamp}-${n}`, name: c.name, quantity: c.quantity, unit: c.unit });
      return;
    }
    const before = out[c.index - 1];
    if (!before) return;
    if (c.op === "remove") { out[c.index - 1] = null; return; }
    const renamed = c.name.toLowerCase() !== before.name.toLowerCase();
    out[c.index - 1] = {
      ...before,
      name: c.name,
      quantity: c.quantity,
      quantityMax: undefined, // the new amount is a single figure
      unit: c.unit,
      // imperial figures described the old amount
      unitImperial: undefined,
      quantityImperial: undefined,
      // the original name keeps steps that still say it matching (lib/stepIngredients)
      ...(renamed ? { substitution: { from: before.substitution?.from ?? before.name } } : {}),
    };
  });
  return [...out.filter((i): i is Ingredient => !!i), ...added];
}

function rewriteSteps(steps: CookingStep[], edits: Adjustment["steps"]): CookingStep[] {
  const byNumber = new Map(edits.map((e) => [e.number, e.instruction]));
  return steps.map((step, i) => {
    const instruction = byNumber.get(i + 1);
    if (!instruction) return step;
    const [fresh] = withStepsSignals([{ ...step, instruction, durationSeconds: undefined, temperature: undefined }]);
    return {
      ...fresh,
      durationSeconds: fresh.durationSeconds ?? step.durationSeconds,
      temperature: fresh.temperature ?? step.temperature,
      ...(step.thermomix ? { thermomix: { ...step.thermomix, instruction } } : {}),
    };
  });
}

export function applyAdjustment(recipe: Recipe, adjustment: Adjustment, stamp = Date.now().toString(36)): AdjustPatch {
  const nutrition: AdjustPatch = {};
  for (const key of NUTRIENT_KEYS) {
    const base = recipe[key];
    const d = adjustment.delta[key];
    if (base !== undefined && base !== null && d !== undefined) nutrition[key] = Math.max(0, round(key, base + d));
  }
  const beforeAdjust = recipe.beforeAdjust ?? {
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    nutrition: Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, recipe[k]])),
    editedFields: recipe.editedFields,
  };
  return {
    ...nutrition,
    beforeAdjust,
    ingredients: changeIngredients(recipe.ingredients, adjustment.changes, stamp),
    steps: rewriteSteps(recipe.steps, adjustment.steps),
    // so Settings → Refresh never overwrites the adjustment
    editedFields: mergeEditedFields(recipe.editedFields, ["ingredients", "steps"]),
  };
}

export function restoreOriginal(recipe: Recipe): AdjustPatch | null {
  const original = recipe.beforeAdjust;
  if (!original) return null;
  const nutrition: AdjustPatch = {};
  for (const key of NUTRIENT_KEYS) nutrition[key] = original.nutrition[key];
  return {
    ...nutrition,
    ingredients: original.ingredients,
    steps: original.steps,
    editedFields: original.editedFields,
    beforeAdjust: undefined,
  };
}

/** The fields a patch is about to change, so an Undo can put them back. */
export function snapshotFields(recipe: Recipe, patch: AdjustPatch): AdjustPatch {
  return Object.fromEntries((Object.keys(patch) as (keyof Recipe)[]).map((k) => [k, recipe[k]]));
}
