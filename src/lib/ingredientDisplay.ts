// Shared ingredient presentation — used by the recipe page (IngredientList) and
// cook mode so quantities, units and grouping can never drift apart.
import { scaleQuantity } from "@/lib/scaleIngredient";
import type { Ingredient } from "@/types/recipe";

export type UnitSystem = "metric" | "imperial";

const UNIT_ABBREV: Record<string, string> = {
  tablespoon: "tbsp", tablespoons: "tbsp",
  teaspoon: "tsp", teaspoons: "tsp",
};

// Units that read as part of the name ("1 pinch salt" shows as an amount-less row).
const HIDDEN_UNITS = new Set(["whole", "pinch", "handful"]);

export function convertToImperial(qty: number, unit: string): { qty: number; unit: string } | null {
  const u = (unit ?? "").toLowerCase();
  if (u === "g") {
    if (qty >= 454) return { qty: qty / 453.592, unit: "lb" };
    return { qty: qty / 28.3495, unit: "oz" };
  }
  if (u === "kg") return { qty: qty * 2.20462, unit: "lb" };
  if (u === "ml") {
    if (qty >= 240) return { qty: qty / 240, unit: "cup" };
    if (qty >= 14) return { qty: qty / 14.7868, unit: "tbsp" };
    if (qty >= 4)  return { qty: qty / 4.92892, unit: "tsp" };
    return { qty: qty / 29.5735, unit: "fl oz" };
  }
  if (u === "l") {
    const ml = qty * 1000;
    if (ml >= 240) return { qty: ml / 240, unit: "cup" };
    return { qty: qty * 33.814, unit: "fl oz" };
  }
  return null;
}

export interface IngredientAmount {
  qty: string;
  unit: string;       // already abbreviated; "" when hidden/absent
  hasAmount: boolean;
}

/** "1–2" for a range, one number when both ends read the same after scaling. */
export function formatQuantityRange(min: number, max: number | undefined, scale = 1): string {
  const low = scaleQuantity(min, scale);
  if (!max || max <= min) return low;
  const high = scaleQuantity(max, scale);
  return low && high && low !== high ? `${low}–${high}` : low || high;
}

export function formatIngredientAmount(
  ing: Ingredient,
  scale: number,
  units: UnitSystem = "metric"
): IngredientAmount {
  let qty: string;
  let unit: string | undefined;

  if (units === "imperial" && ing.unitImperial) {
    qty = scaleQuantity(ing.quantityImperial ?? 0, scale);
    unit = ing.unitImperial;
  } else if (units === "imperial" && ing.unit) {
    // The top of a range picks the unit, so both ends are stated in the same one.
    const top = (ing.quantityMax ?? ing.quantity) * scale;
    const conv = convertToImperial(top, ing.unit);
    const factor = conv && top ? conv.qty / top : 1;
    qty = formatQuantityRange(ing.quantity, ing.quantityMax, scale * factor);
    unit = conv ? conv.unit : ing.unit;
  } else {
    qty = formatQuantityRange(ing.quantity, ing.quantityMax, scale);
    unit = ing.unit;
  }

  const normUnit = unit ? (UNIT_ABBREV[unit.toLowerCase()] ?? unit) : "";
  const displayUnit = normUnit && !HIDDEN_UNITS.has(normUnit) ? normUnit : "";
  return { qty, unit: displayUnit, hasAmount: qty !== "" || displayUnit !== "" };
}

/** No-amount ingredients (salt, pepper…) sink to the bottom; otherwise order is kept. */
export function sortNoAmountLast(items: Ingredient[]): Ingredient[] {
  return [...items].sort((a, b) => (a.quantity > 0 ? 0 : 1) - (b.quantity > 0 ? 0 : 1));
}

export function groupIngredients(ingredients: Ingredient[]): Map<string, Ingredient[]> {
  const groups = new Map<string, Ingredient[]>();
  for (const ing of ingredients) {
    const key = ing.group ?? "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(ing);
  }
  groups.forEach((items, key) => groups.set(key, sortNoAmountLast(items)));
  return groups;
}
