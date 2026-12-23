import { describe, expect, it } from "vitest";
import { applyAdjustment, restoreOriginal, sanitizeAdjustments } from "@/lib/nutritionAdjust";
import type { Recipe } from "@/types/recipe";

const recipe = {
  id: "r", calories: 500, protein: 18, fat: 22,
  ingredients: [{ id: "a", name: "Cream", quantity: 200, unit: "ml" }, { id: "b", name: "Pasta", quantity: 300, unit: "g" }],
  steps: [{ id: "s1", order: 1, shortLabel: "", instruction: "Boil for 10 min.", durationSeconds: 600 }, { id: "s2", order: 2, shortLabel: "", instruction: "Add cream." }],
} as unknown as Recipe;

const suggestion = {
  title: "Use yoghurt",
  changes: [{ op: "update", index: 1, name: "Greek yoghurt", quantity: 150, unit: "g" }, { op: "add", name: "Peas", quantity: 100, unit: "g" }],
  steps: [{ number: 2, instruction: "Add yoghurt and peas, simmer 3 min." }],
  perServing: { fat: -9, protein: 4, calories: -70 },
};
const clean = (raw: unknown) => sanitizeAdjustments([raw], "fat", "less", 2, 2);

describe("sanitizeAdjustments", () => {
  it("drops suggestions that go the wrong way or can't be applied whole", () => {
    expect(clean(suggestion)).toHaveLength(1);
    expect(clean({ ...suggestion, perServing: { fat: 3 } })).toEqual([]);
    expect(clean({ ...suggestion, changes: [...suggestion.changes, { op: "remove", index: 9 }] })).toEqual([]);
    expect(sanitizeAdjustments("nonsense", "fat", "less", 2, 2)).toEqual([]);
  });
});

describe("applying and restoring", () => {
  const changed = { ...recipe, ...applyAdjustment(recipe, clean(suggestion)[0], "x") } as Recipe;

  it("changes ingredients, the reworded step and the numbers", () => {
    expect(changed.ingredients.map(i => i.name)).toEqual(["Greek yoghurt", "Pasta", "Peas"]);
    expect(changed.ingredients[0].substitution).toEqual({ from: "Cream" });
    expect(changed.steps[1].durationSeconds).toBe(180);
    expect(changed.steps[0]).toBe(recipe.steps[0]);
    expect([changed.fat, changed.protein, changed.calories]).toEqual([13, 22, 430]);
    expect(changed.editedFields).toEqual(expect.arrayContaining(["ingredients", "steps"]));
  });

  it("restores the first version even after a second adjustment", () => {
    const twice = { ...changed, ...applyAdjustment(changed, { ...clean(suggestion)[0], changes: [{ op: "remove", index: 3 }] }) } as Recipe;
    const back = { ...twice, ...restoreOriginal(twice) } as Recipe;
    expect(back.ingredients).toEqual(recipe.ingredients);
    expect(back.steps).toEqual(recipe.steps);
    expect([back.fat, back.protein, back.calories]).toEqual([22, 18, 500]);
    expect(back.beforeAdjust).toBeUndefined();
    expect(back.editedFields).toBeUndefined();
  });
});
