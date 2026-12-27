import { withClaude } from "@/lib/claude/server";
import { suggestSubstitutes } from "@/lib/recipeEnrichment";

export const maxDuration = 10;

export const POST = withClaude(async (req, claude) => {
  let body: {
    ingredient?: string;
    quantity?: number;
    unit?: string;
    recipeTitle?: string;
    cuisine?: string;
    dietaryPreferences?: string[];
    goal?: string;
  };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const ingredient = body.ingredient?.trim();
  if (!ingredient) return Response.json({ error: "Ingredient required" }, { status: 400 });

  const substitutes = await suggestSubstitutes(
    {
      ingredient,
      quantity: body.quantity,
      unit: body.unit,
      recipeTitle: body.recipeTitle,
      cuisine: body.cuisine,
      dietaryPreferences: body.dietaryPreferences,
      goal: body.goal,
    },
    claude,
  );

  if (!substitutes) return Response.json({ error: "Could not find substitutes" }, { status: 422 });
  return Response.json({ substitutes });
});
