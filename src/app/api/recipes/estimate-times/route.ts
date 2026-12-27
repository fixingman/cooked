import { withClaude } from "@/lib/claude/server";
import { estimateAllTimes } from "@/lib/recipeEnrichment";

export const maxDuration = 15;

export const POST = withClaude(async (req, claude) => {
  let recipe: { title: string; servings: number; ingredients: { name: string }[]; steps: { instruction: string }[] };
  try {
    recipe = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const times = await estimateAllTimes(recipe, claude);
  if (!times) return Response.json({ error: "Could not estimate times" }, { status: 422 });
  return Response.json({ times });
});
