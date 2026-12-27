import { describe, expect, it } from "vitest";
import { STARTER_RECIPES } from "@/data/starterRecipes";
import { makeRecipeShareLink, readRecipeShareLink, recipeForSharing, sharedRecipeText } from "@/lib/recipeShare";

describe("account-free recipe sharing", () => {
  it("round-trips an explicit recipe snapshot with no library or private image data", async () => {
    const saved = {
      ...STARTER_RECIPES[0],
      title: "Crème &amp; lemon",
      heroImageDropboxPath: "/private/photo",
      sourceUrl: "https://example.com/recipe",
      chefNotes: "Private notes",
    };
    const snapshot = recipeForSharing(saved);
    const link = new URL((await makeRecipeShareLink(snapshot, "https://example.com"))!);
    expect(link.pathname).toBe("/share/recipe");
    expect(link.search).toBe("");
    expect(await readRecipeShareLink(link.hash)).toEqual(snapshot);
    expect(snapshot.title).toBe("Crème & lemon");
    expect(snapshot.ingredients.length).toBeGreaterThan(0);
    expect(snapshot.steps.length).toBeGreaterThan(0);
    expect(JSON.stringify(snapshot)).not.toMatch(/Private notes|private\/photo|starter-/);
  });

  it("rejects malformed links and falls back to readable text for large recipes", async () => {
    const snapshot = recipeForSharing(STARTER_RECIPES[0]);
    const big = { ...snapshot, steps: ["x".repeat(110000)] };
    expect(await makeRecipeShareLink(big, "https://example.com")).toBeNull();
    expect(sharedRecipeText(big)).toContain("Ingredients");
    expect(await readRecipeShareLink("#recipe-v1=bad")).toBeNull();
    expect(await readRecipeShareLink("")).toBeNull();
  });

  it("rejects unsafe source URLs in incoming payloads", async () => {
    const snapshot = { ...recipeForSharing(STARTER_RECIPES[0]), source: "javascript:alert(1)" };
    const link = new URL((await makeRecipeShareLink(snapshot, "https://example.com"))!);
    expect((await readRecipeShareLink(link.hash))?.source).toBeUndefined();
  });
});
