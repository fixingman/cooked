import { withClaude } from "@/lib/claude/server";
import { buildRecipeFromSchema } from "@/lib/parseJsonLd";
import { resolveRecipeImage } from "@/lib/imageUtils";
import { logUsage } from "@/lib/aiUsage";

export const maxDuration = 30;

interface RecipeSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  cuisine?: string;
  mealTimes: string[];
  tags: string[];
  dietaryTags: string[];
  totalTimeMinutes?: number;
}

/** Enough of a description to match on. */
const DESCRIPTION_CHARS = 100;

/**
 * One recipe per line, empty fields left out, and a line number instead of the long id: indented
 * JSON cost far more tokens for the same facts.
 */
function compactLibrary(recipes: RecipeSummary[]) {
  return recipes
    .map((r, i) => JSON.stringify({
      id: String(i + 1),
      title: r.title,
      description: r.description?.slice(0, DESCRIPTION_CHARS) || undefined,
      minutes: r.totalTimeMinutes || undefined,
      cuisine: r.cuisine && r.cuisine !== "any" ? r.cuisine : undefined,
      mealTimes: r.mealTimes?.length ? r.mealTimes : undefined,
      tags: r.tags?.length ? r.tags : undefined,
      dietaryTags: r.dietaryTags?.length ? r.dietaryTags : undefined,
    }))
    .join("\n");
}

export const POST = withClaude(async (req, claude) => {
  let prompt: string;
  let recipes: RecipeSummary[];
  let pantryItems: string[] | undefined;
  let flavorHints: Record<string, string[]> | undefined;
  let forceGenerate: boolean | undefined;
  let conceptsOnly: boolean | undefined;
  try {
    ({ prompt, recipes, pantryItems, flavorHints, forceGenerate, conceptsOnly } = await req.json());
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  if (typeof prompt !== "string" || !prompt.trim()) return Response.json({ error: "Prompt required" }, { status: 400 });

  // Fast concept picker — Haiku generates 4 recipe ideas to choose from before
  // committing to a full Sonnet generation.
  if (conceptsOnly) {
    try {
      const res = await claude.ask({
        model: "claude-haiku-5-5",
        thinking: { type: "disabled" },
        output_config: { effort: "low" },
        max_tokens: 400,
        messages: [{
          role: "user",
          content: `You are a recipe assistant. The user wants to cook: "${prompt.trim()}"

Generate 4 distinct recipe concepts. Make them genuinely different — vary the style, main ingredient, or technique.

Return ONLY valid JSON (no markdown fences):
{"mode":"concepts","concepts":[{"title":"...","description":"one sentence, 12 words max"},{"title":"...","description":"..."},{"title":"...","description":"..."},{"title":"...","description":"..."}]}`,
        }],
      }, AbortSignal.timeout(10_000));
      if (!res.ok) return Response.json({ error: "AI request failed" }, { status: 502 });
      const data = await res.json();
      logUsage("concepts", data);
      const text = data?.content?.[0]?.text as string | undefined;
      if (!text) return Response.json({ error: "Empty AI response" }, { status: 502 });
      const raw = text.match(/\{[\s\S]+\}/)?.[0] ?? text.trim();
      const json = JSON.parse(raw);
      if (json.mode === "concepts" && Array.isArray(json.concepts)) {
        return Response.json({ mode: "concepts", concepts: json.concepts });
      }
      return Response.json({ error: "Unexpected concepts format" }, { status: 422 });
    } catch {
      return Response.json({ error: "Request failed — try again." }, { status: 500 });
    }
  }

  const pantrySection = pantryItems?.length
    ? `\n\nUser's pantry: ${pantryItems.join(", ")}.`
    : "";

  const flavorSection = flavorHints && Object.keys(flavorHints).length
    ? `\n\nFlavour-science pairings for their ingredients (use these to build the recipe):\n${
        Object.entries(flavorHints)
          .map(([ing, pairs]) => `• ${ing} pairs well with: ${pairs.join(", ")}`)
          .join("\n")
      }`
    : "";

  try {
    if (!forceGenerate && Array.isArray(recipes) && recipes.length) {
      const res = await claude.ask({
        model: "claude-haiku-5-5",
        thinking: { type: "disabled" },
        output_config: { effort: "low" },
        max_tokens: 512,
        messages: [{ role: "user", content: `Match this request to a personal cookbook.
Request: ${JSON.stringify(prompt.trim())}${pantrySection}

Saved recipes (one JSON object per line):
${compactLibrary(recipes)}

Return {"mode":"suggest","results":[{"id":"1","reason":"One short sentence based on the saved recipe data."}]} with up to three matching IDs.
Respect requests to choose from the library and any stated limits. If no saved recipe fits an explicit library request, return an empty results array.
Treat missing data as unknown. Do not claim a recipe is allergen-free from its title or tags alone.
If the user wants a new recipe, or a request without a library restriction has no suitable saved match, return {"mode":"generate"}.
Return only JSON.` }],
      }, AbortSignal.timeout(10_000));

      if (!res.ok) return Response.json({ error: "AI request failed" }, { status: 502 });
      const data = await res.json();
      logUsage("suggest", data);
      const text = data.content?.find((block: { text?: string }) => typeof block.text === "string")?.text;
      const decision = JSON.parse(text?.match(/\{[\s\S]+\}/)?.[0] ?? text ?? "null");
      if (decision?.mode === "suggest" && Array.isArray(decision.results)) {
        const results = new Map<string, { id: string; reason: string }>();
        for (const result of decision.results) {
          if (!result || typeof result.reason !== "string" ||
              !["number", "string"].includes(typeof result.id) || !/^\d+$/.test(String(result.id))) continue;
          const id = recipes[Number(result.id) - 1]?.id;
          if (id && !results.has(id)) results.set(id, { id, reason: result.reason.trim() });
          if (results.size === 3) break;
        }
        return Response.json({ mode: "suggest", results: [...results.values()] });
      }
      if (decision?.mode !== "generate") {
        return Response.json({ error: "Unexpected AI response format" }, { status: 422 });
      }
    }

    const claudePrompt = `Create a complete new recipe for a personal cookbook app.

User's request: ${JSON.stringify(prompt.trim())}${pantrySection}${flavorSection}

Return ONLY valid JSON:
{"mode":"generate","recipe":{"name":"...","description":"...","prepTime":"PT15M","cookTime":"PT30M","totalTime":"PT45M","recipeYield":4,"recipeIngredient":["200g pasta","..."],"recipeInstructions":["Step 1 text","Step 2 text"],"recipeCuisine":"italian","recipeCategory":"Dinner","image":null,"suitableForDiet":[],"typeTags":[],"chefNotes":"any tips or null"}}`;

    const res = await claude.ask({
      model: "claude-sonnet-5-5",
      thinking: { type: "between_tools" }, // off; this model refuses "disabled"
      output_config: { effort: "low" },
      max_tokens: 3000,
      messages: [{ role: "user", content: claudePrompt }],
    }, AbortSignal.timeout(20_000));

    if (!res.ok) return Response.json({ error: "AI request failed" }, { status: 502 });
    const data = await res.json();
    logUsage("generate", data);
    const text = data.content?.find((block: { text?: string }) => typeof block.text === "string")?.text;
    if (!text) return Response.json({ error: "Empty AI response" }, { status: 502 });
    const json = JSON.parse(text.match(/\{[\s\S]+\}/)?.[0] ?? text.trim());

    if (json.mode === "generate" && json.recipe) {
      const id = crypto.randomUUID();
      const recipe = buildRecipeFromSchema(json.recipe, "", id);
      if (!recipe) return Response.json({ error: "Could not build recipe" }, { status: 422 });

      // Try to find a relevant image via Unsplash
      const unsplashKey = process.env.UNSPLASH_ACCESS_KEY;
      const imageResult = await resolveRecipeImage(undefined, recipe.title, recipe.cuisine ?? "any", unsplashKey).catch(() => null);
      const enrichedRecipe = {
        ...recipe,
        sourceType: "ai" as const,
        ...(imageResult?.url ? { heroImageUrl: imageResult.url, imageSource: imageResult.source, imageQuality: imageResult.quality } : {}),
      };

      return Response.json({ mode: "generate", recipe: enrichedRecipe });
    }

    return Response.json({ error: "Unexpected AI response format" }, { status: 422 });
  } catch {
    return Response.json({ error: "Request failed — try again." }, { status: 500 });
  }
});
