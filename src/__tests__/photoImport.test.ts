import { afterEach, describe, expect, it, vi } from "vitest";
import { POST as importPhoto } from "@/app/api/recipes/import-photo/route";
import { POST as importText } from "@/app/api/recipes/import-text/route";
import { POST as suggestMethod } from "@/app/api/recipes/suggest-method/route";
import { planRefresh, freshFromDraft } from "@/lib/recipeRefresh";
import { recipeForSharing } from "@/lib/recipeShare";
import { recipeFromShare } from "@/lib/saveShared";
import type { Recipe } from "@/types/recipe";

/** Claude answers with `json`; returns what it was asked. */
function claude(json: unknown) {
  vi.stubEnv("NEXT_PUBLIC_CLAUDE_CLIENT_ID", "");
  vi.stubEnv("ANTHROPIC_API_KEY", "key");
  const ask = vi.fn(async (_url: string, init: RequestInit) => {
    void init;
    return Response.json({ content: [{ type: "thinking" }, { type: "text", text: JSON.stringify(json) }] });
  });
  vi.stubGlobal("fetch", ask);
  return ask;
}
const post = (route: (r: Request) => Promise<Response>, body: object) =>
  route(new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));
const photo = { imageBase64: "aGk=", mimeType: "image/jpeg" };

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

const dulce = {
  name: "Dulce de Leche", description: "Thick caramel.", prepTime: "PT5M", cookTime: "PT15H", timesStated: true,
  recipeYield: 8, servingsStated: false, cuisine: "argentinian", mealTimes: ["dessert"],
  recipeIngredient: ["1 can (400 g) sweetened condensed milk", "1 cinnamon stick (8 cm) (optional)", "Salt, optional"],
  recipeInstructions: ["Heat the water bath to 85°C.", "Cook for 15 hours."],
  chefNotes: "Keeps 2 weeks in the fridge. Makes about 350 ml.",
};

describe("importing a picture", () => {
  it("keeps the page's tips, portions and optional ingredients, with one request", async () => {
    const ask = claude(dulce);
    const { recipe, enrichments } = await (await post(importPhoto, photo)).json();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(recipe).toMatchObject({
      chefNotes: dulce.chefNotes, servings: 8, servingsEstimated: true, cuisine: "argentinian",
      mealTimes: ["dessert"], cookTimeMinutes: 900, sourceType: "image",
    });
    expect(recipe.timesEstimated).toBeUndefined();
    expect(recipe.ingredients.map((i: { name: string; optional?: boolean }) => [i.name, !!i.optional])).toEqual([
      ["sweetened condensed milk (400 g)", false], ["cinnamon stick (8 cm)", true], ["Salt", true],
    ]);
    expect(enrichments.nutritionSource).toBe("none"); // estimated after saving
  });

  it("imports a picture without a method, with estimated times", async () => {
    claude({ ...dulce, recipeInstructions: [], prepTime: "PT10M", cookTime: "PT30M", timesStated: false });
    const { recipe } = await (await post(importPhoto, photo)).json();
    expect(recipe).toMatchObject({ steps: [], totalTimeMinutes: 40, timesEstimated: true });
  });

  it("says so when there is no recipe", async () => {
    claude({});
    expect((await post(importPhoto, photo)).status).toBe(422);
  });
});

describe("several pictures", () => {
  const two = { images: [{ data: "aGk=", mimeType: "image/jpeg" }, { data: "aG8=", mimeType: "image/png" }] };
  const sent = (ask: ReturnType<typeof claude>) => JSON.parse(ask.mock.calls[0][1].body as string).messages[0].content;

  it("are read together in one request, naming the other recipe and the picture of the dish", async () => {
    const ask = claude({ ...dulce, otherRecipes: ["Alfajores", "dulce de leche", "Alfajores", " "], dishPicture: 2 });
    const answer = await (await post(importPhoto, two)).json();
    expect(ask).toHaveBeenCalledTimes(1);
    const content = sent(ask);
    expect(content.map((c: { type: string }) => c.type)).toEqual(["image", "image", "text"]);
    expect(content[1].source).toEqual({ type: "base64", media_type: "image/png", data: "aG8=" });
    expect(content[2].text).toContain("parts of one recipe");
    expect(answer).toMatchObject({ otherRecipes: ["Alfajores"], dishPicture: 1 });
    expect(answer.heroImageBase64).toBeUndefined(); // the app has the photos already
  });

  it("can read one recipe by name, and a picture number that doesn't exist is ignored", async () => {
    const ask = claude({ ...dulce, otherRecipes: ["Flan"], dishPicture: 7 });
    const answer = await (await post(importPhoto, { ...two, only: "Alfajores" })).json();
    expect(sent(ask)[2].text).toContain('Extract only the recipe called "Alfajores"');
    expect(answer).toMatchObject({ otherRecipes: [], dishPicture: null });
  });

  it("are refused when there are none, too many, or the wrong kind", async () => {
    const ask = claude(dulce);
    for (const images of [[], Array(6).fill(two.images[0]), [{ data: "aGk=", mimeType: "image/heic" }], [null]]) {
      expect((await post(importPhoto, { images })).status).toBe(400);
    }
    expect(ask).not.toHaveBeenCalled();
  });

  it("an app from before still gets its one photo back", async () => {
    claude(dulce);
    expect((await (await post(importPhoto, photo)).json()).heroImageBase64).toBe("data:image/jpeg;base64,aGk=");
  });
});

it("plain notes without the word ingredients are read", async () => {
  claude({ ...dulce, name: "Tahini sauce" });
  const res = await post(importText, { text: "Tahini sauce: Tahini 300g, Lemon juice 3, Olive oil 20ml, Salt, 3 ice cubes. Speed 6" });
  expect((await res.json()).recipe.title).toBe("Tahini sauce");
});

describe("a suggested method", () => {
  const carrots = { title: "Harissa carrots", ingredients: ["1 bunch carrots", "1 tbsp harissa"] };

  it("has steps with their timers", async () => {
    claude({ steps: ["Heat the oven to 200°C.", "Roast for 25 minutes."], prepMinutes: 10, cookMinutes: 25 });
    const answer = await (await post(suggestMethod, carrots)).json();
    expect(answer).toMatchObject({ prepTimeMinutes: 10, cookTimeMinutes: 25, steps: [{ temperature: 200 }, { durationSeconds: 1500 }] });
  });

  it("is refused without ingredients, and an empty answer isn't saved", async () => {
    const ask = claude({ steps: [] });
    expect((await post(suggestMethod, { title: "Carrots", ingredients: [] })).status).toBe(400);
    expect(ask).not.toHaveBeenCalled();
    expect((await post(suggestMethod, carrots)).status).toBe(422);
  });

  const step = (instruction: string) => ({ id: instruction, order: 1, instruction, shortLabel: "" });
  const saved = { title: "Carrots", servings: 4, servingsEstimated: true, ingredients: [{ id: "1", name: "carrots", quantity: 1, unit: "" }], steps: [step("Roast.")], methodSuggested: true } as Recipe;

  it("stays marked when shared and saved by someone else", () => {
    expect(recipeFromShare(recipeForSharing(saved)!)).toMatchObject({ methodSuggested: true, servingsEstimated: true });
  });

  it("loses the mark when the real method replaces it", () => {
    const plan = planRefresh(saved, freshFromDraft({ ...saved, methodSuggested: undefined, steps: [step("Boil.")] })!);
    expect(plan).toMatchObject({ kind: "updated", patch: { methodSuggested: false } });
  });
});
