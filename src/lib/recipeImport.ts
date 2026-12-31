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

export async function extractWithClaude(
  pageText: string,
  sourceUrl: string,
  id: string,
  claude: Claude,
  sourceHint?: string,
): Promise<Extracted | null> {
  const prompt = `Extract a recipe from the text below and return ONLY a valid JSON object with these exact fields (use null for missing values).

The input may be a full recipe page, a structured recipe, or informal cooking notes (e.g. a bullet list of steps). In all cases:
- Infer a concise recipe title if none is explicitly given
- Extract all ingredients, including ones mentioned only within the instructions (e.g. "add 2 onions" → ingredient: "2 onions")
- Use metric units throughout: g for solids, ml for liquids, L for large volumes. Convert any imperial measures (cups → ml, oz → g, lb → g, tsp → ml, tbsp → ml). Keep "tsp" and "tbsp" as-is for small amounts under 15ml.
- Write clean step-by-step instructions
- Translate everything to English if the text is in another language${sourceHint ? `\n- ${sourceHint}` : ""}

{
  "name": "recipe title",
  "description": "1-2 sentence description",
  "author": "author name or site name",
  "prepTime": "ISO 8601 duration e.g. PT15M — if the text gives no times at all, your realistic estimate",
  "cookTime": "ISO 8601 duration e.g. PT30M — same",
  "totalTime": "ISO 8601 duration",
  "timesStated": true if the text gives a prep, cook or total time; false if you estimated them,
  "recipeYield": "number of servings as integer",
  "recipeIngredient": ["ingredient string with quantity and unit", ...],
  "recipeInstructions": ["step 1 text", "step 2 text", ...],
  "cuisine": "cuisine as one lowercase word or short phrase e.g. italian, middle eastern — infer it from the dish and ingredients; any only if impossible to tell",
  "recipeCategory": "meal type e.g. Dinner, Breakfast, Dessert",
  "image": "image URL if found",
  "dietaryTags": ["vegetarian"|"vegan"|"gluten-free"|"dairy-free"|"pescatarian" — only if clearly true of all ingredients],
  "mealTimes": ["breakfast"|"lunch"|"dinner"|"snack"|"dessert" — at least one; a light dish is lunch, a hearty main is dinner],
  "typeTags": ["soup"|"pasta"|"bake"|"salad"|"freezable" — only tags that clearly apply, freezable only if the text says it freezes well, can be empty array],
  "thermomixSuitable": true if a step mixes, blends, chops, cooks, steams or kneads; false for pure assembly or a salad,
  "chefNotes": "any chef tips, notes, variations or serving suggestions — concise prose, or null"
}

Return ONLY the JSON object, no explanation, no markdown fences.

Text:
${pageText.slice(0, 40_000)}`;

  const res = await claude.ask({
    model: "claude-haiku-5-5",
    thinking: { type: "disabled" },
    output_config: { effort: "low" },
    max_tokens: 2048,
    messages: [{ role: "user", content: prompt }],
  }, AbortSignal.timeout(20_000));

  if (!res.ok) return null;

  const data = await res.json();
  logUsage("extract", data);
  const text = data?.content?.[0]?.text as string | undefined;
  if (!text) return null;

  // A model that finds no recipe on the page (JS-rendered content, wrong page) can still return a
  // titled-but-empty object. That is a failed extraction — never hand the user a blank recipe
  // (seen live: tasteline.com → "Classic Swedish Pancakes", 0 ingredients, 0 steps).
  const raw = text.match(/\{[\s\S]+\}/)?.[0];
  if (!raw) return null;
  try {
    const schema = JSON.parse(raw);
    const recipe: Recipe = buildRecipeFromSchema({ ...schema, recipeCuisine: schema.cuisine }, sourceUrl, id);
    if (!recipe.ingredients.length && !recipe.steps.length) return null;
    const tags = readTags(schema);
    if (schema.timesStated === false && recipe.prepTimeMinutes + recipe.cookTimeMinutes > 0) recipe.timesEstimated = true;
    return { recipe, tags: tags.mealTimes.length ? tags : null };
  } catch {
    return null;
  }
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
