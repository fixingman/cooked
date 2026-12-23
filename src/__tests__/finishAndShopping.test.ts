import { describe, it, expect } from "vitest";
import { finishLine } from "@/lib/finishLine";
import { pickAfterShopping } from "@/lib/afterShopping";
import type { Recipe } from "@/types/recipe";

const now = new Date("2026-12-23T18:00:00Z");

describe("finishLine", () => {
  it("says first time when there is no earlier cook", () => {
    expect(finishLine([], undefined, "a", now)).toBe("your first time making it.");
  });
  it("recalls the last rating", () => {
    const h = [{ recipeId: "a", cookedAt: "2026-12-20T18:00:00Z", rating: 4 }];
    expect(finishLine(h, undefined, "a", now)).toBe("last time you gave it 4 stars.");
  });
  it("mentions a long gap with month and year", () => {
    const h = [{ recipeId: "a", cookedAt: "2025-10-10T18:00:00Z" }];
    expect(finishLine(h, undefined, "a", now)).toBe("it's been a while. Last made in October 2025.");
  });
});

describe("pickAfterShopping", () => {
  const recipe = (id: string, names: string[]) =>
    ({ id, ingredients: names.map((name) => ({ name })) }) as unknown as Recipe;
  const all = [recipe("x", ["Eggs", "Flour", "Milk"]), recipe("y", ["Lemon", "Eggs"]), recipe("z", ["Rice"])];

  it("prefers the recipe using most of what was bought", () => {
    expect(pickAfterShopping(all, ["eggs", "lemon"], new Set())?.recipe.id).toBe("y");
  });
  it("skips a recipe you have less than half of", () => {
    expect(pickAfterShopping(all, ["flour"], new Set())).toBeNull();
  });
  it("returns nothing when no recipe uses it", () => {
    expect(pickAfterShopping(all, ["soap"], new Set())).toBeNull();
  });
});
