import { describe, expect, it } from "vitest";
import { parseRecipeFromHtml } from "@/lib/parseJsonLd";
import { formatIngredientAmount } from "@/lib/ingredientDisplay";

function parse(line: string) {
  const json = JSON.stringify({ "@type": "Recipe", name: "T", recipeIngredient: [line], recipeInstructions: ["Cook."] });
  const html = `<script type="application/ld+json">${json}</script>`;
  return parseRecipeFromHtml(html, "https://example.com/r", "t")!.ingredients[0];
}

describe("ingredient ranges", () => {
  it.each([
    ["1-2 tsp chilli", 1, 2, "tsp", "chilli"],
    ["1 – 2 tsk salt", 1, 2, "tsp", "salt"],
    ["2 to 3 tbsp oil", 2, 3, "tbsp", "oil"],
    ["1½-2 dl milk", 1.5, 2, "dl", "milk"],
    ["2-2 1/2 cups flour", 2, 2.5, "cups", "flour"],
    ["3-4 tomatoes", 3, 4, "", "tomatoes"],
  ])("%s", (line, quantity, quantityMax, unit, name) => {
    expect(parse(line)).toMatchObject({ quantity, quantityMax, name });
    if (unit) expect(parse(line).unit).toContain(unit.replace(/s$/, ""));
  });

  it("does not treat a hyphenated mixed number as a range", () => {
    expect(parse("1-1/2 cups flour").quantityMax).toBeUndefined();
  });

  it("shows and scales both ends", () => {
    const ing = parse("1-2 tsp chilli");
    expect(formatIngredientAmount(ing, 1).qty).toBe("1–2");
    expect(formatIngredientAmount(ing, 2).qty).toBe("2–4");
  });

  it("states both ends in one imperial unit", () => {
    const amount = formatIngredientAmount(parse("400-500 g beef"), 1, "imperial");
    expect(amount).toMatchObject({ qty: "⅞–1⅛", unit: "lb" });
  });
});
