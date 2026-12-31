import { keyClaude } from "@/lib/claude/server";
import { describe, it, expect, vi, afterEach } from "vitest";
import { buildImportResponse, extractWithClaude } from "@/lib/recipeImport";

function mockClaude(json: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({ content: [{ text: JSON.stringify(json) }] }),
  })));
}

afterEach(() => vi.unstubAllGlobals());

describe("extractWithClaude — empty extractions are failures (tasteline.com)", () => {
  it("returns null for a titled recipe with no ingredients and no steps", async () => {
    mockClaude({ title: "Classic Swedish Pancakes", ingredients: [], steps: [] });
    expect(await extractWithClaude("page text", "https://www.tasteline.com/recept/pannkakor", "id", keyClaude("key"))).toBeNull();
  });

  it("returns the recipe when it has ingredients and steps", async () => {
    mockClaude({
      name: "Pancakes",
      recipeIngredient: ["3 dl flour"],
      recipeInstructions: [{ "@type": "HowToStep", text: "Whisk." }],
    });
    const r = await extractWithClaude("page text", "https://example.com", "id", keyClaude("key"));
    expect(r?.recipe.ingredients).toHaveLength(1);
    expect(r?.recipe.steps).toHaveLength(1);
    expect(r?.tags).toBeNull(); // left out → asked for separately
  });

  const risotto = {
    name: "Risotto", prepTime: "PT15M", cookTime: "PT30M", timesStated: false, cuisine: "Italian", recipeIngredient: ["300 g rice"], recipeInstructions: ["Stir."],
    mealTimes: ["dinner", "brunch"], dietaryTags: ["vegetarian"], typeTags: [], thermomixSuitable: true,
  };

  it("takes tags from the same answer: one request per import, unknown values dropped", async () => {
    mockClaude(risotto);
    const claude = keyClaude("key");
    const read = await extractWithClaude("page text", "https://example.com/risotto", "id", claude);
    const { recipe, enrichments } = await buildImportResponse(read!.recipe, "page text", { claude, unsplashKey: undefined, tags: read!.tags });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(recipe).toMatchObject({ cuisine: "italian", mealTimes: ["dinner"], dietaryTags: ["vegetarian"] });
    expect(enrichments.thermomixSuitable).toBe(true);
    expect(recipe).toMatchObject({ totalTimeMinutes: 45, timesEstimated: true });
  });

  it("asks for tags separately when the answer left them out", async () => {
    mockClaude({ ...risotto, mealTimes: undefined });
    const claude = keyClaude("key");
    const read = await extractWithClaude("page text", "https://example.com/risotto", "id", claude);
    await buildImportResponse(read!.recipe, "page text", { claude, unsplashKey: undefined, tags: read!.tags });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

// ---------------------------------------------------------------------------
// Thermomix output validation + translation gating + YouTube unescape
// ---------------------------------------------------------------------------
import { generateThermomixSteps, sanitizeThermomixItem, looksNonEnglish } from "@/lib/recipeEnrichment";
import { unescapeJsonString, youtubeDescription } from "@/lib/youtubeImport";
import type { CookingStep } from "@/types/recipe";

const steps: CookingStep[] = [
  { id: "s0", order: 1, instruction: "Chop the onion.", shortLabel: "Step 1" },
  { id: "s1", order: 2, instruction: "Fry the onion for 5 minutes.", shortLabel: "Step 2" },
  { id: "s2", order: 3, instruction: "Serve.", shortLabel: "Step 3" },
];

function mockModel(items: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => ({
    ok: true,
    json: async () => ({ content: [{ text: JSON.stringify(items) }] }),
  })));
}

describe("sanitizeThermomixItem", () => {
  const ok = { stepNumber: 1, speed: 5, tempC: 100, timeSeconds: 30, instruction: "Blend", label: "Blend" };

  it("accepts a valid item and maps stepNumber to a 0-based index", () => {
    expect(sanitizeThermomixItem(ok, 3)).toEqual({
      index: 0,
      step: { speed: 5, tempC: 100, timeSeconds: 30, instruction: "Blend", label: "Blend" },
    });
  });

  it("accepts Varoma (any case) and numeric strings like '100C'", () => {
    expect(sanitizeThermomixItem({ ...ok, tempC: "varoma" }, 3)?.step.tempC).toBe("Varoma");
    expect(sanitizeThermomixItem({ ...ok, tempC: "100C", speed: "5", timeSeconds: "30" }, 3)?.step).toMatchObject({ tempC: 100, speed: 5, timeSeconds: 30 });
  });

  it.each([
    ["speed out of range", { speed: 15 }],
    ["temperature below 37 (not 0)", { tempC: 20 }],
    ["temperature above 120", { tempC: 300 }],
    ["time as prose", { timeSeconds: "2 min" }],
    ["negative time", { timeSeconds: -5 }],
    ["time over 3 hours", { timeSeconds: 99_999 }],
    ["stepNumber outside the recipe", { stepNumber: 9 }],
    ["non-integer stepNumber", { stepNumber: 1.5 }],
    ["missing speed", { speed: undefined }],
  ])("drops an item with %s", (_name, patch) => {
    expect(sanitizeThermomixItem({ ...ok, ...patch }, 3)).toBeNull();
  });

  it("drops null / non-object elements instead of throwing", () => {
    expect(sanitizeThermomixItem(null, 3)).toBeNull();
    expect(sanitizeThermomixItem("x", 3)).toBeNull();
  });
});

describe("generateThermomixSteps — validates model output", () => {
  it("keeps valid steps, drops bad ones, tolerates null elements", async () => {
    mockModel([
      { stepNumber: 1, speed: 7, tempC: 0, timeSeconds: 5, instruction: "Chop", label: "Chop" },
      null,
      { stepNumber: 2, speed: 15, tempC: 100, timeSeconds: 300, instruction: "bad speed" },
    ]);
    const out = await generateThermomixSteps(steps, keyClaude("key"));
    expect(out?.[0].thermomix).toMatchObject({ speed: 7, tempC: 0, timeSeconds: 5 });
    expect(out?.[1].thermomix).toBeUndefined();
    expect(out?.[2].thermomix).toBeUndefined();
  });

  it("returns null when every item is invalid", async () => {
    mockModel([{ stepNumber: "x", speed: "fast" }]);
    expect(await generateThermomixSteps(steps, keyClaude("key"))).toBeNull();
  });

  it("falls back to the original instruction when the model's is missing", async () => {
    mockModel([{ stepNumber: 2, speed: 1, tempC: 100, timeSeconds: 300 }]);
    const out = await generateThermomixSteps(steps, keyClaude("key"));
    expect(out?.[1].thermomix?.instruction).toBe("Fry the onion for 5 minutes.");
  });
});

describe("looksNonEnglish — English recipes with accented loanwords", () => {
  const r = (title: string, ...names: string[]) => ({ title, ingredients: names.map(name => ({ name })) });

  it.each([
    ["Jalapeño Poppers", "jalapeño peppers", "cream cheese"],
    ["Crème Brûlée", "crème fraîche", "sugar"],
    ["Sautéed Mushrooms", "sauté onions", "butter"],
    ["Carrot Purée", "purée of carrots"],
  ])("does not flag %s", (title, ...names) => {
    expect(looksNonEnglish(r(title, ...names))).toBe(false);
  });

  it("still flags genuinely non-English recipes", () => {
    expect(looksNonEnglish(r("Gräddsås", "gul lök, skivad"))).toBe(true);
    expect(looksNonEnglish(r("Pâte à crêpes", "farine", "œufs"))).toBe(true);
    expect(looksNonEnglish(r("Jalapeño Köttbullar", "färsk persilja"))).toBe(true);
  });
});

describe("unescapeJsonString (YouTube description)", () => {
  it("decodes in the right order: escaped backslash before n stays literal", () => {
    expect(unescapeJsonString("fold at 180\\\\nC")).toBe("fold at 180\\nC");
    expect(unescapeJsonString("line1\\nline2")).toBe("line1\nline2");
  });

  it("decodes \\uXXXX, surrogate pairs, \\/ and \\r", () => {
    expect(unescapeJsonString("caf\\u00e9 \\ud83c\\udf5d a\\/b\\r")).toBe("café 🍝 a/b\r");
  });

  it("returns the input when the literal is malformed", () => {
    expect(unescapeJsonString('bad \\u12 "')).toBe('bad \\u12 "');
  });
});


describe("youtubeDescription", () => {
  it("reads formatted JSON and preserves line breaks", () => {
    expect(youtubeDescription(String.raw`"shortDescription" : "Ingredients\n2 eggs"`)).toBe("Ingredients\n2 eggs");
  });

  it("returns empty when the fetched page omits the description", () => {
    expect(youtubeDescription("<title>Recipe video</title>")).toBe("");
  });
});
