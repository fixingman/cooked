import { describe, expect, it } from "vitest";
import { cleanForPantry, normalizeForMatch } from "@/lib/ingredientUtils";

describe("ingredient plural matching", () => {
  it.each([["lime", "limes"], ["cherry tomato", "cherry tomatoes"], ["berry", "berries"], ["bay leaf", "bay leaves"], ["ground almond", "ground almonds"]])("matches %s and %s", (one, many) => {
    expect(normalizeForMatch(one)).toBe(normalizeForMatch(many));
  });
  it.each([["lime", "lime juice"], ["tomato", "crushed tomatoes"], ["pepper", "roasted peppers"], ["molasses", "molasse"], ["couscous", "couscou"]])("keeps %s distinct from %s", (a, b) => {
    expect(normalizeForMatch(a)).not.toBe(normalizeForMatch(b));
  });
  it("preserves display names", () => expect(cleanForPantry("limes")).toBe("Limes"));
});
