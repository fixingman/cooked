import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/recipes/ai-suggest/route";

const { ask } = vi.hoisted(() => ({ ask: vi.fn() }));
vi.mock("@/lib/claude/server", () => ({
  withClaude: (handler: (request: Request, claude: { ask: typeof ask }) => Promise<Response>) =>
    (request: Request) => handler(request, { ask }),
}));
vi.mock("@/lib/imageUtils", () => ({ resolveRecipeImage: async () => null }));

afterEach(() => ask.mockReset());

const recipe = {
  id: "saved-1", title: "Lentil stew", description: "", mealTimes: [],
  tags: [], dietaryTags: ["vegan"], totalTimeMinutes: 25,
};
const reply = (value: object) => Response.json({
  content: [{ type: "text", text: JSON.stringify(value) }],
});
const submit = (body: object) => POST(new Request("https://example.com/api/recipes/ai-suggest", {
  method: "POST",
  body: JSON.stringify({ prompt: "What can I cook?", recipes: [recipe], ...body }),
}));

it("uses Haiku to suggest only distinct saved recipes", async () => {
  ask.mockResolvedValueOnce(reply({ mode: "suggest", results: [
    { id: "1", reason: "A vegan dinner" }, { id: "1", reason: "Duplicate" },
    { id: "2", reason: "Unknown" }, { id: true, reason: "Invalid" },
  ] }));
  expect(await (await submit({})).json()).toEqual({
    mode: "suggest", results: [{ id: "saved-1", reason: "A vegan dinner" }],
  });
  expect(ask).toHaveBeenCalledTimes(1);
  expect(ask.mock.calls[0][0]).toMatchObject({ model: "claude-haiku-5-5" });
  expect(ask.mock.calls[0][0].messages[0].content).toContain('"minutes":25');
});

it("returns a library-only no-match result without generating", async () => {
  ask.mockResolvedValueOnce(reply({ mode: "suggest", results: [] }));
  expect(await (await submit({ prompt: "Only from my library, in under 5 minutes" })).json())
    .toEqual({ mode: "suggest", results: [] });
  expect(ask).toHaveBeenCalledTimes(1);
});

it.each([true, false])("uses Sonnet for generation (forced: %s)", async forceGenerate => {
  if (!forceGenerate) ask.mockResolvedValueOnce(reply({ mode: "generate" }));
  ask.mockResolvedValueOnce(reply({ mode: "generate", recipe: {
    name: "Rice with lemon", recipeIngredient: ["200 g rice"], recipeInstructions: ["Cook the rice."],
  } }));
  expect(await (await submit({ forceGenerate })).json()).toMatchObject({ mode: "generate" });
  expect(ask.mock.calls.map(([body]) => body.model)).toEqual(
    forceGenerate ? ["claude-sonnet-5-5"] : ["claude-haiku-5-5", "claude-sonnet-5-5"],
  );
  expect(ask.mock.calls.at(-1)?.[0].messages[0].content).not.toContain(recipe.title);
});
