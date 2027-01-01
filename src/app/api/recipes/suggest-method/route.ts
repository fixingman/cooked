import { withClaude } from "@/lib/claude/server";
import { logUsage } from "@/lib/aiUsage";
import { buildRecipeFromSchema } from "@/lib/parseJsonLd";

export const maxDuration = 30;

/** Writes steps for a recipe whose source had none. Only when the cook asks; the recipe is marked as suggested. */
export const POST = withClaude(async (req, claude) => {
  const body = await req.json().catch(() => null);
  const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
  const title = text(body?.title, 200);
  const ingredients = Array.isArray(body?.ingredients)
    ? body.ingredients.slice(0, 60).map((i: unknown) => text(i, 200)).filter(Boolean)
    : [];
  if (!title || !ingredients.length) return Response.json({ error: "A title and ingredients are required" }, { status: 400 });

  const prompt = `A recipe was saved without its method. Write a sensible one for a home cook.

Title: ${title}
Description: ${text(body.description, 600) || "none"}
Serves: ${Number(body.servings) || "unknown"}
Ingredients:
${ingredients.map((i: string) => `- ${i}`).join("\n")}

- Use these ingredients and amounts. You may add only water, salt, pepper or cooking oil
- 3 to 8 steps, one action or stage each, in cooking order, in English
- Metric units and °C. Give a time and how to tell it is done for every step that cooks
- Meat, poultry, fish and eggs must be cooked to a safe temperature

Return ONLY JSON: {"steps":["..."],"prepMinutes":number,"cookMinutes":number}`;

  try {
    const res = await claude.ask({
      model: "claude-sonnet-5-5",
      thinking: { type: "between_tools" }, // off; this model refuses "disabled"
      output_config: { effort: "low" },
      max_tokens: 1500,
      messages: [{ role: "user", content: prompt }],
    }, AbortSignal.timeout(20_000));
    if (!res.ok) return Response.json({ error: "Couldn't suggest a method. Try again." }, { status: 502 });
    const data = await res.json();
    logUsage("method", data);
    const answer = data.content?.find((block: { text?: string }) => typeof block.text === "string")?.text;
    const json = JSON.parse(answer?.match(/\{[\s\S]+\}/)?.[0] ?? "null");
    const lines = Array.isArray(json?.steps) ? json.steps.filter((s: unknown) => typeof s === "string" && s.trim()) : [];
    const { steps } = buildRecipeFromSchema({ name: title, recipeInstructions: lines }, "", "method"); // timers and temperatures too
    if (!steps.length) return Response.json({ error: "Couldn't suggest a method for this one." }, { status: 422 });
    const minutes = (value: unknown) => (typeof value === "number" && value > 0 && value < 6000 ? Math.round(value) : 0);
    return Response.json({ steps, prepTimeMinutes: minutes(json.prepMinutes), cookTimeMinutes: minutes(json.cookMinutes) });
  } catch {
    return Response.json({ error: "That took too long. Try again." }, { status: 504 });
  }
});
