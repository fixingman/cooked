import { withClaude } from "@/lib/claude/server";
import { suggestAdjustments } from "@/lib/recipeEnrichment";
import { NUTRIENT_KEYS, sanitizeAdjustments } from "@/lib/nutritionAdjust";
import type { NutrientKey } from "@/types/recipe";

export const maxDuration = 30;

export const POST = withClaude(async (req, claude) => {
  let body: {
    recipeTitle?: string;
    servings?: number;
    ingredients?: { name?: unknown; quantity?: unknown; unit?: unknown }[];
    steps?: unknown[];
    nutrition?: Record<string, unknown>;
    target?: NutrientKey;
    direction?: string;
    dietaryPreferences?: string[];
    goal?: string;
    previousIdeas?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { ingredients, steps, target, direction } = body;
  if (!target || !NUTRIENT_KEYS.includes(target) || (direction !== "more" && direction !== "less")) {
    return Response.json({ error: "Choose what to change" }, { status: 400 });
  }
  // Bounded input: this is a paid model call behind a public route.
  if (
    !Array.isArray(ingredients) || !ingredients.length || ingredients.length > 100 ||
    !Array.isArray(steps) || steps.length > 60 ||
    !ingredients.every((i) => typeof i?.name === "string") || !steps.every((s) => typeof s === "string") ||
    JSON.stringify({ ingredients, steps }).length > 30_000
  ) {
    return Response.json({ error: "Recipe is too large to adjust" }, { status: 400 });
  }

  const nutrition: Record<string, number> = {};
  for (const key of NUTRIENT_KEYS) {
    const v = body.nutrition?.[key];
    if (typeof v === "number") nutrition[key] = v;
  }

  const raw = await suggestAdjustments(
    {
      recipeTitle: String(body.recipeTitle ?? "").slice(0, 200),
      servings: Number(body.servings) || 1,
      ingredients: ingredients.map((i) => ({ name: i.name as string, quantity: Number(i.quantity) || 0, unit: String(i.unit ?? "") })),
      steps: steps as string[],
      nutrition,
      target,
      direction,
      goal: body.goal,
      previousIdeas: Array.isArray(body.previousIdeas)
        ? body.previousIdeas.slice(-20).map(idea => ({
          title: typeof idea?.title === "string" ? idea.title.slice(0, 140) : "",
          changes: Array.isArray(idea?.changes) ? idea.changes.slice(0, 8).map((change: unknown) => JSON.stringify(change).slice(0, 200)) : [],
        })).filter(idea => idea.title)
        : [],
      dietaryPreferences: Array.isArray(body.dietaryPreferences) ? body.dietaryPreferences.slice(0, 6).map(String) : [],
    },
    claude,
  );
  if (!raw) return Response.json({ error: "Could not find a way to adjust this" }, { status: 422 });

  return Response.json({ suggestions: sanitizeAdjustments(raw, target, direction, ingredients.length, steps.length) });
});
