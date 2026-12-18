/**
 * Smoke tests — regression guards for the core parser + import utilities.
 * Each test is named after the bug/behaviour it protects.
 */

import { describe, it, expect } from "vitest";
import { buildRecipeFromSchema, parseRecipeFromHtml, scanForRecipeJsonLd } from "@/lib/parseJsonLd";
import { isYouTubeUrl, extractVideoId } from "@/lib/youtubeImport";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function schema(overrides: Record<string, unknown>) {
  return {
    name: "Test Recipe",
    recipeYield: "4",
    recipeIngredient: [] as string[],
    recipeInstructions: [] as unknown[],
    ...overrides,
  };
}

function build(overrides: Record<string, unknown>) {
  return buildRecipeFromSchema(schema(overrides), "https://example.com", "test-id");
}

// ---------------------------------------------------------------------------
// parseServings — descriptive yield strings
// ---------------------------------------------------------------------------

describe("parseServings", () => {
  it("extracts number from 'Cuts into 10 slices'", () => {
    expect(build({ recipeYield: "Cuts into 10 slices" }).servings).toBe(10);
  });

  it("extracts number from 'Makes 20'", () => {
    expect(build({ recipeYield: "Makes 20" }).servings).toBe(20);
  });

  it("handles plain numeric string", () => {
    expect(build({ recipeYield: "8" }).servings).toBe(8);
  });

  it("handles numeric value", () => {
    expect(build({ recipeYield: 24 }).servings).toBe(24);
  });

  it("handles array yield ['4 servings']", () => {
    expect(build({ recipeYield: ["4 servings"] }).servings).toBe(4);
  });

  it("returns 0 for missing yield", () => {
    expect(build({ recipeYield: undefined }).servings).toBe(0);
  });

  it("does not read a liquid/weight yield as servings (\"2.5 dl\" ≠ 2)", () => {
    expect(build({ recipeYield: "2.5 dl" }).servings).toBe(0);
    expect(build({ recipeYield: "1 litre" }).servings).toBe(0);
    expect(build({ recipeYield: ["500 g"] }).servings).toBe(0);
  });

  it("prefers the servings entry in a mixed yield array", () => {
    expect(build({ recipeYield: ["2.5 dl", "10 portioner"] }).servings).toBe(10);
    expect(build({ recipeYield: ["4", "4 servings"] }).servings).toBe(4);
    expect(build({ recipeYield: "Serves 6 (about 2 cups each)" }).servings).toBe(6);
  });
});

// ---------------------------------------------------------------------------
// parseMixedNumber — unicode fraction characters
// ---------------------------------------------------------------------------

describe("parseMixedNumber (via ingredient quantities)", () => {
  it("parses '1½ cups flour' as 1.5", () => {
    const r = build({ recipeIngredient: ["1½ cups flour"] });
    expect(r.ingredients[0].quantity).toBe(1.5);
  });

  it("parses '2¾ tsp salt' as 2.75", () => {
    const r = build({ recipeIngredient: ["2¾ tsp salt"] });
    expect(r.ingredients[0].quantity).toBe(2.75);
  });

  it("parses '½ cup sugar' as 0.5", () => {
    const r = build({ recipeIngredient: ["½ cup sugar"] });
    expect(r.ingredients[0].quantity).toBe(0.5);
  });

  it("parses '1 ½ cups milk' (space-separated) as 1.5", () => {
    const r = build({ recipeIngredient: ["1 ½ cups milk"] });
    expect(r.ingredients[0].quantity).toBe(1.5);
  });

  it("parses '1/2 cup butter' as 0.5", () => {
    const r = build({ recipeIngredient: ["1/2 cup butter"] });
    expect(r.ingredients[0].quantity).toBe(0.5);
  });
});

// ---------------------------------------------------------------------------
// splitInstructionString — recipeInstructions as HTML string (Food Network)
// ---------------------------------------------------------------------------

describe("splitInstructionString (recipeInstructions as string)", () => {
  it("splits numbered HTML string into steps", () => {
    const r = build({
      recipeInstructions: "1) Mix flour and eggs.<br><br>2) Bake for 30 min.",
    });
    expect(r.steps.length).toBe(2);
    expect(r.steps[0].instruction).toContain("Mix flour");
    expect(r.steps[1].instruction).toContain("Bake");
  });

  it("splits on double-newline when no numbering", () => {
    const r = build({
      recipeInstructions: "Mix all ingredients.\n\nBake for 30 min.\n\nCool and serve.",
    });
    expect(r.steps.length).toBe(3);
  });

  it("handles 'Step 1:' prefix style", () => {
    const r = build({
      recipeInstructions: "Step 1: Preheat oven.\nStep 2: Mix ingredients.",
    });
    expect(r.steps.length).toBe(2);
  });

  it("falls back to single step for unparseable string", () => {
    const r = build({ recipeInstructions: "Mix everything and bake." });
    expect(r.steps.length).toBe(1);
  });

  it("returns empty steps for missing instructions", () => {
    const r = build({ recipeInstructions: undefined });
    expect(r.steps.length).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// JSON-LD @graph unwrapping (Serious Eats / schema.org pattern)
// ---------------------------------------------------------------------------

describe("parseRecipeFromHtml — @graph unwrapping", () => {
  it("finds Recipe inside @graph array", () => {
    const html = `<script type="application/ld+json">
      {"@context":"https://schema.org","@graph":[
        {"@type":"WebPage","name":"Test"},
        {"@type":"Recipe","name":"Graph Recipe","recipeIngredient":["1 egg"],"recipeInstructions":[{"@type":"HowToStep","text":"Boil the egg."}]}
      ]}
    </script>`;
    const recipe = parseRecipeFromHtml(html, "https://seriouseats.com/test", "id");
    expect(recipe).not.toBeNull();
    expect(recipe!.title).toBe("Graph Recipe");
    expect(recipe!.steps.length).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Barefootcontessa.com — all ingredients in one \n-delimited string
// ---------------------------------------------------------------------------

describe("flatMap ingredient splitting", () => {
  it("splits single \\n-delimited ingredient string into separate ingredients", () => {
    const r = build({
      recipeIngredient: ["225g butter\n225g sugar\n4 eggs"],
    });
    expect(r.ingredients.length).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// Dietary tags — schema.org URL format (BBC Good Food)
// ---------------------------------------------------------------------------

describe("mapDietaryTags", () => {
  it("handles full schema.org URL for VegetarianDiet", () => {
    const r = build({ suitableForDiet: "https://schema.org/VegetarianDiet" });
    expect(r.dietaryTags).toContain("vegetarian");
  });

  it("handles plain string 'VeganDiet'", () => {
    const r = build({ suitableForDiet: "VeganDiet" });
    expect(r.dietaryTags).toContain("vegan");
  });

  it("handles array of diet tags", () => {
    const r = build({ suitableForDiet: ["VegetarianDiet", "GlutenFreeDiet"] });
    expect(r.dietaryTags).toContain("vegetarian");
    expect(r.dietaryTags).toContain("gluten-free");
  });
});

// ---------------------------------------------------------------------------
// isYouTubeUrl + extractVideoId
// ---------------------------------------------------------------------------

describe("isYouTubeUrl", () => {
  it.each([
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com/shorts/abc123",
  ])("recognises %s as YouTube", (url) => {
    expect(isYouTubeUrl(new URL(url))).toBe(true);
  });

  it.each([
    "https://www.bbcgoodfood.com/recipes/test",
    "https://vimeo.com/123456",
  ])("rejects %s as non-YouTube", (url) => {
    expect(isYouTubeUrl(new URL(url))).toBe(false);
  });
});

describe("extractVideoId", () => {
  it("extracts from /watch?v=", () => {
    expect(extractVideoId(new URL("https://www.youtube.com/watch?v=dQw4w9WgXcQ"))).toBe("dQw4w9WgXcQ");
  });

  it("extracts from youtu.be short URL", () => {
    expect(extractVideoId(new URL("https://youtu.be/dQw4w9WgXcQ"))).toBe("dQw4w9WgXcQ");
  });

  it("extracts from /shorts/", () => {
    expect(extractVideoId(new URL("https://youtube.com/shorts/abc123def"))).toBe("abc123def");
  });

  it("returns null for playlist URL with no v param", () => {
    expect(extractVideoId(new URL("https://www.youtube.com/playlist?list=PL123"))).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// koket.se — empty recipeCuisine/recipeCategory arrays crashed mapCuisine, the
// swallowed catch in parseRecipeFromHtml returned null, and the import fell
// through to the Claude full-page fallback (wrong ingredients, steps drifting).
// ---------------------------------------------------------------------------

describe("koket.se gräddsås — JSON-LD fast path", () => {
  const html = `<script type="application/ld+json">${JSON.stringify([
    { "@type": "Corporation", name: "Köket" },
    {
      "@type": "Recipe",
      name: "Gräddsås",
      recipeYield: "2.5 dl",
      recipeCategory: [],
      recipeCuisine: [],
      recipeIngredient: [
        "0,5 gul lök, skivad", "2 dl kalvfond", "1 msk svartvinbärsgelé",
        "1-2 tsk majsstärkelse", "smör, till stekning", "salt",
      ],
      recipeInstructions: [{ "@type": "HowToStep", text: "Stek lök i smör." }],
    },
  ])}</script>`;

  it("does not return null for empty cuisine/category arrays", () => {
    const r = parseRecipeFromHtml(html, "https://www.koket.se/graddsas", "id");
    expect(r).not.toBeNull();
    expect(r!.cuisine).toBe("any");
    expect(r!.mealTimes).toEqual(["dinner"]);
  });

  it("parses Swedish quantities, units and ranges", () => {
    const ing = parseRecipeFromHtml(html, "https://www.koket.se/graddsas", "id")!.ingredients;
    expect(ing[0]).toMatchObject({ quantity: 0.5, unit: "", name: "gul lök, skivad" });
    expect(ing[1]).toMatchObject({ quantity: 2, unit: "dl", name: "kalvfond" });
    expect(ing[2]).toMatchObject({ quantity: 1, unit: "tbsp", name: "svartvinbärsgelé" });
    expect(ing[3]).toMatchObject({ quantity: 1, unit: "tsp", name: "majsstärkelse" });
    expect(ing[4]).toMatchObject({ quantity: 0, name: "smör, till stekning" });
    expect(ing[5]).toMatchObject({ quantity: 0, name: "salt" });
  });
});

describe("ingredient number parsing", () => {
  const first = (line: string) => build({ recipeIngredient: [line] }).ingredients[0];

  it("treats a comma followed by 3 digits as a thousands separator", () => {
    expect(first("1,000 g flour")).toMatchObject({ quantity: 1000, unit: "g", name: "flour" });
  });

  it("drops the 'st' count word: '2 st ägg' → 2 × ägg", () => {
    expect(first("2 st ägg")).toMatchObject({ quantity: 2, unit: "", name: "ägg" });
  });

  it("handles non-ASCII unit words: '1 förp tomater'", () => {
    expect(first("1 förp tomater")).toMatchObject({ quantity: 1, unit: "förp", name: "tomater" });
  });

  it("keeps English parsing intact", () => {
    expect(first("1.5 cups milk")).toMatchObject({ quantity: 1.5, unit: "cups", name: "milk" });
    expect(first("2 tablespoons olive oil")).toMatchObject({ quantity: 2, unit: "tbsp", name: "olive oil" });
  });
});

// Same bug class as koket: any throw inside buildRecipeFromSchema is swallowed and silently
// downgrades the import to the Claude fallback. Odd-but-valid JSON-LD shapes must not throw.
describe("buildRecipeFromSchema — tolerates unusual JSON-LD shapes", () => {
  it("accepts numeric nutrition values", () => {
    const r = build({ nutrition: { calories: 250, proteinContent: 12.4 } });
    expect(r.calories).toBe(250);
    expect(r.protein).toBe(12);
  });

  it("ignores non-string suitableForDiet entries", () => {
    expect(() => build({ suitableForDiet: [{ "@id": "x" }, "https://schema.org/VegetarianDiet"] })).not.toThrow();
    expect(build({ suitableForDiet: [{ "@id": "x" }, "https://schema.org/VegetarianDiet"] }).dietaryTags).toContain("vegetarian");
  });

  it("falls back to a default title when name is not a string", () => {
    expect(build({ name: { text: "x" } }).title).toBe("Imported Recipe");
  });
});

describe("scraper audit regressions", () => {
  const first = (line: string) => build({ recipeIngredient: [line] }).ingredients[0];

  it("parses space-separated slash mixed numbers: '1 1/2 cups flour'", () => {
    expect(first("1 1/2 cups flour")).toMatchObject({ quantity: 1.5, unit: "cups", name: "flour" });
    expect(first("2 1/4 tsp salt")).toMatchObject({ quantity: 2.25, unit: "tsp", name: "salt" });
  });

  it("thousands separator only for small units; otherwise a decimal comma", () => {
    expect(first("1,000 g flour").quantity).toBe(1000);
    expect(first("1,250 kg potatis").quantity).toBe(1.25);
    expect(first("2,500 dl mjölk").quantity).toBe(2.5);
  });

  it("recipeCategory as an object does not throw", () => {
    const r = build({ recipeCategory: { "@type": "DefinedTerm", name: "Dessert" } });
    expect(r.mealTimes).toContain("dessert");
  });

  it("cuisine picks the first recognised non-empty entry", () => {
    expect(build({ recipeCuisine: ["", "Italian"] }).cuisine).toBe("italian");
  });

  it("nutrient: decimal comma and sub-1 values", () => {
    expect(build({ nutrition: { fatContent: "1,5 g" } }).fat).toBe(2);
    expect(build({ nutrition: { fatContent: 0.4 } }).fat).toBeUndefined();
  });
});

describe("scanForRecipeJsonLd — streaming early-exit", () => {
  const block = (o: unknown, type = "application/ld+json") => `<script type="${type}">${JSON.stringify(o)}</script>`;

  it("does not stop at a non-recipe JSON-LD block (bbcgoodfood: VideoObject before Recipe)", () => {
    const html = "<html>" + block({ "@type": "VideoObject" }) + "<div>…</div>";
    const first = scanForRecipeJsonLd(html, 0);
    expect(first.found).toBe(false);
    const later = html + block({ "@type": "Recipe", name: "x" });
    expect(scanForRecipeJsonLd(later, first.next).found).toBe(true);
  });

  it("waits for a block that is still streaming in", () => {
    const partial = '<script type="application/ld+json">{"@type":"Recipe","name":"x"';
    const r = scanForRecipeJsonLd(partial, 0);
    expect(r.found).toBe(false);
    expect(scanForRecipeJsonLd(partial + "}</script>", r.next).found).toBe(true);
  });

  it("finds Recipe inside a typed array and an entity-encoded ld+json (arla.se)", () => {
    expect(scanForRecipeJsonLd(block({ "@type": ["Recipe", "Article"] }), 0).found).toBe(true);
    expect(scanForRecipeJsonLd(block({ "@type": "Recipe" }, "application/ld&#x2B;json"), 0).found).toBe(true);
  });
});

describe("parseRecipeFromHtml — entity-encoded ld+json", () => {
  it("parses arla.se style `application/ld&#x2B;json` blocks", () => {
    const html = `<script type="application/ld&#x2B;json">${JSON.stringify([
      { "@type": "Organization", name: "Arla" },
      { "@type": "Recipe", name: "Pannkakor", recipeIngredient: ["3 dl vetemjöl"], recipeInstructions: [{ "@type": "HowToStep", text: "Vispa." }] },
    ])}</script>`;
    expect(parseRecipeFromHtml(html, "https://www.arla.se/recept/pannkakor/", "id")?.ingredients[0]).toMatchObject({ quantity: 3, unit: "dl", name: "vetemjöl" });
  });
});

describe("ingredient formats seen in the wild", () => {
  const first = (line: string) => build({ recipeIngredient: [line] }).ingredients[0];

  it("units with a trailing period + leading metric weight (bonappetit: '¾ tsp. (4 g) baking soda')", () => {
    expect(first("¾ tsp. (4 g) baking soda")).toMatchObject({ quantity: 0.75, unit: "tsp", name: "baking soda (4 g)" });
    expect(first("1 Tbsp. olive oil")).toMatchObject({ quantity: 1, unit: "tbsp", name: "olive oil" });
  });

  it("Finnish spoons (valio.fi)", () => {
    expect(first("1 tl suolaa")).toMatchObject({ quantity: 1, unit: "tsp", name: "suolaa" });
    expect(first("1-2 rkl sokeria")).toMatchObject({ quantity: 1, unit: "tbsp", name: "sokeria" });
  });

  it("quantity after the name (giallozafferano.it)", () => {
    expect(first("Spaghetti 320 g")).toMatchObject({ quantity: 320, unit: "g", name: "Spaghetti" });
    expect(first("Tuorli (di uova medie) 6")).toMatchObject({ quantity: 6, unit: "", name: "Tuorli (di uova medie)" });
    expect(first("Pepe nero q.b.")).toMatchObject({ quantity: 0, name: "Pepe nero q.b." });
  });
});

describe("single-paragraph method (foodnetwork.com)", () => {
  const para =
    "Preheat oven to 170 C. In a large pot of boiling, salted water cook the pasta to al dente. " +
    "While the pasta is cooking, in a separate pot, melt the butter. Whisk in the flour and mustard and keep it moving for about five minutes. " +
    "Make sure it's free of lumps. Stir in the milk, onion, bay leaf, and paprika. Simmer for ten minutes and remove the bay leaf. " +
    "Temper in the egg. Stir in 3/4 of the cheese. Season with salt and pepper. Fold the macaroni into the mix and pour into a casserole dish.";

  it("splits one long paragraph into sentence-based steps", () => {
    const steps = build({ recipeInstructions: [{ "@type": "HowToStep", text: para }] }).steps;
    expect(steps.length).toBeGreaterThanOrEqual(6);
    expect(steps.every(s => s.instruction.length > 0)).toBe(true);
    expect(steps[0].instruction).toBe("Preheat oven to 170 C.");
    expect(steps.map(s => s.instruction).join(" ").replace(/\s+/g, " ")).toBe(para);
  });

  it("merges very short sentences into the previous step", () => {
    const steps = build({ recipeInstructions: [{ "@type": "HowToStep", text: para }] }).steps;
    expect(steps.some(s => s.instruction === "Temper in the egg.")).toBe(false);
  });

  it("leaves multi-step and short single-step recipes untouched", () => {
    expect(build({ recipeInstructions: [{ text: para }, { text: "Serve." }] }).steps.length).toBe(2);
    expect(build({ recipeInstructions: [{ text: "Mix. Bake. Serve." }] }).steps.length).toBe(1);
  });
});

describe("translated/European ingredient phrasing (marmiton.org)", () => {
  const first = (line: string) => build({ recipeIngredient: [line] }).ingredients[0];

  it("drops the linking particle after a unit: '300 g de farine', '2 cups of flour'", () => {
    expect(first("300 g de farine")).toMatchObject({ quantity: 300, unit: "g", name: "farine" });
    expect(first("2 cups of flour")).toMatchObject({ quantity: 2, unit: "cups", name: "flour" });
    expect(first("1 dl d'huile")).toMatchObject({ quantity: 1, unit: "dl", name: "huile" });
  });

  it("parses spelled-out spoons: '3 cuillères à soupe de sucre', '2 cuillères à café de sel'", () => {
    expect(first("3 cuillères à soupe de sucre")).toMatchObject({ quantity: 3, unit: "tbsp", name: "sucre" });
    expect(first("2 cuillères à café de sel")).toMatchObject({ quantity: 2, unit: "tsp", name: "sel" });
    expect(first("2 EL Zucker")).toMatchObject({ quantity: 2, unit: "tbsp", name: "Zucker" });
  });

  it("does not eat names that merely start with those letters: '2 g deep-fried onions'", () => {
    expect(first("2 g deep-fried onions")).toMatchObject({ unit: "g", name: "deep-fried onions" });
  });
});
