import { translateRecipe } from "@/lib/recipeEnrichment";

export const maxDuration = 30;

const MAX_INGREDIENTS = 100;
const MAX_STEPS = 60;
const MAX_CHARS = 30_000;

/**
 * Translate ingredient names + step text to English (one Sonnet call). Used only by the explicit,
 * confirmed "Translate & refresh" action in Settings. Paid model call behind a public route, so
 * input shape and size are bounded.
 */
export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return Response.json({ error: "AI not configured" }, { status: 503 });

  let body: { title?: unknown; ingredientNames?: unknown; stepInstructions?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { title, ingredientNames, stepInstructions } = body;
  const isStrings = (v: unknown, max: number): v is string[] =>
    Array.isArray(v) && v.length > 0 && v.length <= max && v.every((s) => typeof s === "string");
  if (typeof title !== "string" || !isStrings(ingredientNames, MAX_INGREDIENTS) || !isStrings(stepInstructions, MAX_STEPS)) {
    return Response.json({ error: "title, ingredientNames and stepInstructions required" }, { status: 400 });
  }
  const chars = title.length + ingredientNames.join("").length + stepInstructions.join("").length;
  if (chars > MAX_CHARS) return Response.json({ error: "Recipe too large" }, { status: 400 });

  const result = await translateRecipe(
    {
      title,
      description: "",
      ingredients: ingredientNames.map((name) => ({ name })),
      steps: stepInstructions.map((instruction) => ({ instruction })),
    },
    apiKey,
    { timeoutMs: 26_000 },
  );
  if (!result) return Response.json({ error: "Translation failed — try again" }, { status: 502 });
  return Response.json({ ingredientNames: result.ingredientNames, stepInstructions: result.stepInstructions });
}
