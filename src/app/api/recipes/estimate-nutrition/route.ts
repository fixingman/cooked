import { withClaude } from "@/lib/claude/server";
import { estimateNutrition } from "@/lib/recipeEnrichment";

export const maxDuration = 30;

export const POST = withClaude(async (req, claude) => {
  let recipe: { title: string; servings: number; ingredients: { quantity: number; unit: string; name: string }[] };
  try {
    recipe = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const result = await estimateNutrition(recipe, claude);
  const { servings, ...nutrition } = result;
  if (Object.keys(nutrition).length === 0) {
    return Response.json({ error: "Could not estimate nutrition" }, { status: 422 });
  }
  return Response.json({ nutrition, ...(servings ? { servings } : {}) });
});
