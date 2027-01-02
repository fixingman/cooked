import type { Claude } from "@/lib/claude/server";
import { buildRecipeFromSchema, slugifyTitle } from "@/lib/parseJsonLd";
import { stableImportId } from "@/lib/recipeIdentity";
import {
  estimateTimeSplit,
  classifyRecipe,
  translateRecipe,
  looksNonEnglish,
  readTags,
  type RecipeTags,
} from "@/lib/recipeEnrichment";
import { resolveRecipeImage } from "@/lib/imageUtils";
import { withStepsSignals } from "@/lib/stepSignals";
import { logUsage } from "@/lib/aiUsage";
import type { Recipe } from "@/types/recipe";

/** A recipe read from text. `tags` come with it, so they need no second request (null if the answer left them out). */
export interface Extracted {
  recipe: Recipe;
  tags: RecipeTags | null;
}

export interface ExtractedFromPhotos extends Extracted {
  /** Other recipes in the same pictures, by name. */
  others: string[];
  /** Index of the picture that shows the dish. */
  dishPicture: number | null;
}

export const MAX_NAME = 120;
export interface Picture { mimeType: string; data: string }

/** What only pictures need: pages that belong together, and recipes that don't. */
const pictureRules = (count: number, only?: string) => [
  ...(count > 1 ? ["- The pictures are parts of one recipe (pages, screenshots, the dish), in any order and maybe overlapping. Combine them in cooking order, without repeating anything"] : []),
  only
    ? `- Extract only the recipe called ${JSON.stringify(only)}`
    : "- Name every other separate recipe whose ingredients can be read in otherRecipes. Never a part of the extracted dish, and not one that is only mentioned",
].join("\n");
const pictureFields = `,
  "otherRecipes": ["English name of each other separate recipe", ...] or [],
  "dishPicture": number of the picture that shows the finished dish best (the first is 1), or null if none does`;

const recipePrompt = (from: "text below" | "picture" | "pictures", sourceHint?: string, rules?: string) => `Extract a recipe from the ${from} and return ONLY a valid JSON object with these exact fields (use null for missing values).

It may be a full recipe page, a structured recipe, or informal cooking notes (e.g. a bullet list of steps). In all cases:
- Infer a concise recipe title if none is explicitly given
- Extract all ingredients, including ones mentioned only within the instructions (e.g. "add 2 onions" → ingredient: "2 onions")
- Use metric units throughout: g for solids, ml for liquids, L for large volumes, cm for lengths, °C. Convert any imperial measures (cups → ml, oz → g, lb → g, tsp → ml, tbsp → ml), also inside brackets. Keep "tsp" and "tbsp" as-is for small amounts under 15ml.
- End an ingredient that may be left out with "(optional)"
- Write clean step-by-step instructions, without references to other pages. Never make up a method: if there are no instructions, recipeInstructions is []
- If there are several separate recipes, extract only the first. Parts of one dish (sauce, batter, filling) belong together
- If there is no recipe at all, return {}
- Translate everything to English if it is in another language${sourceHint ? `\n- ${sourceHint}` : ""}${rules ? `\n${rules}` : ""}

{
  "name": "recipe title",
  "description": "1-2 natural sentences: what the dish is, how it tastes and why you'd make it. No page references, no safety remarks, nothing about how the recipe was written",
  "author": "author name or site name",
  "prepTime": "ISO 8601 duration e.g. PT15M — if no times are given at all, your realistic estimate",
  "cookTime": "ISO 8601 duration e.g. PT30M — same",
  "totalTime": "ISO 8601 duration",
  "timesStated": true if a prep, cook or total time is given; false if you estimated them,
  "recipeYield": "number of portions as integer — if only an amount is given (e.g. makes 350 ml), or nothing, your realistic estimate for this dish",
  "servingsStated": true if a number of portions is given; false if you estimated it,
  "recipeIngredient": ["ingredient string with quantity and unit", ...],
  "recipeInstructions": ["step 1 text", "step 2 text", ...],
  "cuisine": "cuisine as one lowercase word or short phrase e.g. italian, middle eastern — infer it from the dish and ingredients; any only if impossible to tell",
  "recipeCategory": "meal type e.g. Dinner, Breakfast, Dessert",
  "image": "image URL if found",
  "dietaryTags": ["vegetarian"|"vegan"|"gluten-free"|"dairy-free"|"pescatarian" — only if clearly true of all ingredients],
  "mealTimes": ["breakfast"|"lunch"|"dinner"|"snack"|"dessert" — at least one; a light dish is lunch, a hearty main is dinner],
  "typeTags": ["soup"|"pasta"|"bake"|"salad"|"freezable" — only tags that clearly apply, freezable only if it says so, can be empty array],
  "thermomixSuitable": true if a step mixes, blends, chops, cooks, steams or kneads; false for pure assembly or a salad,
  "chefNotes": "every tip it gives beside the steps: making ahead, storing, reheating, variations, serving, warnings, and the amount it makes if that isn't a number of portions. Concise prose in metric units, only what it says itself, or null"${rules ? pictureFields : ""}
}

Return ONLY the JSON object, no explanation, no markdown fences.`;

type Answer = { content?: { text?: string }[] };
function answerJson(data: Answer): Record<string, unknown> | null {
  const raw = data?.content?.find((block) => typeof block.text === "string")?.text?.match(/\{[\s\S]+\}/)?.[0];
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

/** The recipe in Claude's answer. Null when there is none: an empty recipe is never handed to the cook. */
function readAnswer(data: Answer, sourceUrl: string, id: string): Extracted | null {
  const schema = answerJson(data);
  if (!schema) return null;
  try {
    const recipe: Recipe = buildRecipeFromSchema({ ...schema, recipeCuisine: schema.cuisine }, sourceUrl, id);
    // A model that finds no recipe (JS-rendered page, wrong page) can still return a titled-but-empty object
    // (seen live: tasteline.com → "Classic Swedish Pancakes", 0 ingredients, 0 steps).
    if (!recipe.ingredients.length && !recipe.steps.length) return null;
    const tags = readTags(schema);
    if (schema.timesStated === false && recipe.prepTimeMinutes + recipe.cookTimeMinutes > 0) recipe.timesEstimated = true;
    if (schema.servingsStated === false && recipe.servings > 0) recipe.servingsEstimated = true;
    return { recipe, tags: tags.mealTimes.length ? tags : null };
  } catch {
    return null;
  }
}

export async function extractWithClaude(
  pageText: string,
  sourceUrl: string,
  id: string,
  claude: Claude,
  sourceHint?: string,
): Promise<Extracted | null> {
  const res = await claude.ask({
    model: "claude-haiku-5-5",
    thinking: { type: "disabled" },
    output_config: { effort: "low" },
    max_tokens: 3000,
    messages: [{ role: "user", content: `${recipePrompt("text below", sourceHint)}\n\nText:\n${pageText.slice(0, 40_000)}` }],
  }, AbortSignal.timeout(20_000));
  if (!res.ok) return null;
  const data = await res.json();
  logUsage("extract", data);
  return readAnswer(data, sourceUrl, id);
}

/** One request, however many pictures. `only`: the recipe to read when the pictures hold several. */
export async function extractFromPhotos(pictures: Picture[], id: string, claude: Claude, only?: string): Promise<ExtractedFromPhotos | null> {
  const res = await claude.ask({
    model: "claude-sonnet-5-5",
    thinking: { type: "between_tools" }, // off; this model refuses "disabled"
    output_config: { effort: "low" },
    max_tokens: 3000,
    messages: [{
      role: "user",
      content: [
        ...pictures.map(({ mimeType, data }) => ({ type: "image", source: { type: "base64", media_type: mimeType, data } })),
        { type: "text", text: recipePrompt(pictures.length > 1 ? "pictures" : "picture", undefined, pictureRules(pictures.length, only)) },
      ],
    }],
  }, AbortSignal.timeout(26_000));
  if (!res.ok) return null;
  const data = await res.json();
  logUsage("photo", data);
  const read = readAnswer(data, "", id);
  if (!read) return null;
  const { otherRecipes, dishPicture } = answerJson(data)!;
  const own = read.recipe.title.toLowerCase();
  const others = !only && Array.isArray(otherRecipes)
    ? [...new Set(otherRecipes.filter((n): n is string => typeof n === "string" && !!n.trim()).map((n) => n.trim().slice(0, MAX_NAME)))]
      .filter((n) => n.toLowerCase() !== own).slice(0, 4)
    : [];
  const shown = typeof dishPicture === "number" && pictures[dishPicture - 1] ? dishPicture - 1 : null;
  return { ...read, others, dishPicture: shown };
}

async function downloadPhoto(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
    const type = res.headers.get("content-type") ?? "image/jpeg";
    if (!res.ok || !type.startsWith("image/")) return null;
    const buf = await res.arrayBuffer();
    // A function response tops out around 6 MB; a bigger photo stays a link only.
    return buf.byteLength <= 4_000_000 ? `data:${type};base64,${Buffer.from(buf).toString("base64")}` : null;
  } catch {
    return null;
  }
}

export async function buildImportResponse(
  recipe: Recipe,
  pageText: string,
  opts: { claude: Claude | undefined; unsplashKey: string | undefined; tags?: RecipeTags | null },
) {
  // Same page → same id on every device (before translation can change the title).
  let r = recipe;
  if (r.sourceUrl) {
    const id = stableImportId(r.sourceUrl, r.title);
    r = { ...r, id, slug: slugifyTitle(r.title, id), importedAt: new Date().toISOString() };
  }
  const { claude, unsplashKey } = opts;

  const rawSourceImageUrl = r.heroImageUrl || null; // Capture before resolveRecipeImage may replace it
  const needsTimeSplit = r.prepTimeMinutes === 0 && r.cookTimeMinutes === 0 && r.totalTimeMinutes > 0;
  const needsTranslation = !!claude && looksNonEnglish(r);

  // Nutrition estimation is deferred to client-side post-save (like Thermomix enrichment).
  // JSON-LD nutrition is preserved if already present in the source.
  const [{ imageResult, heroImageBase64 }, classification, timeSplit, translation] = await Promise.all([
    resolveRecipeImage(r.heroImageUrl, r.title, r.cuisine, unsplashKey)
      .then(async (imageResult) => ({ imageResult, heroImageBase64: await downloadPhoto(imageResult.url) })),
    opts.tags ?? (claude ? classifyRecipe(r, claude, pageText) : readTags({})),
    claude && needsTimeSplit ? estimateTimeSplit(r, r.totalTimeMinutes, claude) : Promise.resolve(null),
    needsTranslation ? translateRecipe(r, claude!) : Promise.resolve(null),
  ]);

  const nutritionSource: "json-ld" | "none" = r.calories || r.protein ? "json-ld" : "none";

  const mergedTags = Array.from(new Set([...r.tags, ...classification.typeTags]));
  const mergedDietary = Array.from(new Set([...r.dietaryTags, ...classification.dietaryTags]));
  const aiMealTimes = classification.mealTimes ?? [];
  const mergedMealTimes = aiMealTimes.length > 0
    ? Array.from(new Set([
        ...r.mealTimes.filter(m => !(r.mealTimes.length === 1 && m === "dinner" && !aiMealTimes.includes("dinner"))),
        ...aiMealTimes,
      ]))
    : r.mealTimes;

  const enriched: Recipe = {
    ...r,
    tags: mergedTags,
    dietaryTags: mergedDietary,
    mealTimes: mergedMealTimes,
    heroImageUrl: imageResult.url ?? r.heroImageUrl,
    imageSource: imageResult.source,
    imageQuality: imageResult.quality,
    ...(rawSourceImageUrl ? { heroImageSourceUrl: rawSourceImageUrl } : {}),
    ...(classification.chefNotes && !r.chefNotes ? { chefNotes: classification.chefNotes } : {}),
    ...(classification.cuisine && (!r.cuisine || r.cuisine === "any") ? { cuisine: classification.cuisine } : {}),
    ...(needsTimeSplit
      ? timeSplit
        ? { prepTimeMinutes: timeSplit.prepTimeMinutes, cookTimeMinutes: timeSplit.cookTimeMinutes }
        : { cookTimeMinutes: r.totalTimeMinutes }
      : {}),
    ...(translation ? {
      title: translation.title,
      description: translation.description,
      ingredients: r.ingredients.map((ing, i) => ({ ...ing, name: translation.ingredientNames[i] ?? ing.name })),
      steps: r.steps.map((step, i) => ({ ...step, instruction: translation.stepInstructions[i] ?? step.instruction })),
      ...(translation.chefNotes ? { chefNotes: translation.chefNotes } : {}),
    } : {}),
  };

  return {
    // Timers + oven temperatures read from the (possibly just-translated) step text.
    recipe: { ...enriched, steps: withStepsSignals(enriched.steps) },
    ...(heroImageBase64 ? { heroImageBase64 } : {}),
    enrichments: {
      // true when the recipe is in another language and the AI translation did not come back —
      // the review screen tells the user instead of silently saving untranslated text.
      translationFailed: needsTranslation && !translation,
      nutritionSource,
      thermomix: false,
      thermomixSuitable: classification.thermomixSuitable,
    },
  };
}

export const RECIPE_SIGNAL_WORDS = [
  "ingredient", "ingredienser", "ingrediënten", "ingrédient",
  "zutat", "ingrediente", "oppskrift", "recept", "ricetta", "рецепт",
];
