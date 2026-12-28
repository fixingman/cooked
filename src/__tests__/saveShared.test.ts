import { beforeEach, describe, expect, it, vi } from "vitest";
import { STARTER_RECIPES } from "@/data/starterRecipes";
import { planKey } from "@/lib/cookPlan";
import { recipeForSharing, type SharedRecipe } from "@/lib/recipeShare";
import { getShareLink } from "@/lib/shareLinks";
import { isAlreadySaved, saveShared, wasJustSaved } from "@/lib/saveShared";
import type { Recipe } from "@/types/recipe";

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
}
const library = (): Recipe[] => JSON.parse(localStorage.getItem("cooked-user-recipes") ?? "[]");
const shared = (over: Partial<Recipe> = {}): SharedRecipe =>
  recipeForSharing({ ...STARTER_RECIPES[0], title: "Aunt's curry", sourceUrl: "https://example.com/curry", ...over })!;

beforeEach(() => {
  vi.stubGlobal("localStorage", memory());
  vi.stubGlobal("sessionStorage", memory());
});

describe("saving a shared recipe", () => {
  it("adds it once and opens the saved one after that", async () => {
    expect(isAlreadySaved(shared())).toBe(false);
    const slug = await saveShared(shared());
    expect(slug).toMatch(/^user-/);
    expect(library()).toHaveLength(1);
    expect(library()[0]).toMatchObject({ slug, title: "Aunt's curry", updatedAt: expect.any(String) });
    expect(wasJustSaved(library()[0].id)).toBe(true);
    expect(isAlreadySaved(shared())).toBe(true);
    expect(await saveShared(shared())).toBe(slug);
    expect(library()).toHaveLength(1);
  });

  it("brings the cooking times along, checked, so the AI isn't asked again", async () => {
    const steps = STARTER_RECIPES[0].steps;
    const timings = steps.map((_, i) => ({ on: 5, off: i ? 0 : 20, label: `Job ${i + 1}`, needs: i ? [i - 1] : [] }));
    const withTimings = recipeForSharing({ ...shared(), timings })!;
    expect(withTimings.timings).toEqual(timings);
    await saveShared(withTimings);
    expect(library()[0]).not.toHaveProperty("timings");
    expect(JSON.parse(localStorage.getItem("cooked-cook-plans")!)).toEqual([
      { id: library()[0].id, updatedAt: library()[0].updatedAt, key: planKey(library()[0].steps), facts: timings },
    ]);
    for (const bad of [timings.slice(1), [null], "x", timings.map(t => ({ ...t, on: -1 }))]) {
      expect(recipeForSharing({ ...shared(), timings: bad })!.timings).toBeUndefined();
    }
  });

  it("brings back a recipe that was deleted before", async () => {
    await saveShared(shared());
    localStorage.setItem("cooked-user-recipes", JSON.stringify([{ ...library()[0], deletedAt: "2026-01-01T00:00:00.000Z" }]));
    expect(isAlreadySaved(shared())).toBe(false);
    await saveShared(shared());
    expect(library()).toHaveLength(1);
    expect(library()[0].deletedAt).toBeUndefined();
  });

  it("doesn't double a starter recipe for a newcomer", async () => {
    expect(await saveShared(recipeForSharing(STARTER_RECIPES[2])!)).toBe(STARTER_RECIPES[2].slug);
    expect(library()).toHaveLength(0);
  });

  it("keeps two recipes with one name and no link apart", async () => {
    const plain = { sourceUrl: undefined };
    await saveShared(shared(plain));
    await saveShared(shared({ ...plain, ingredients: STARTER_RECIPES[4].ingredients }));
    expect(library()).toHaveLength(2);
  });
});

describe("share links", () => {
  it("reuses the link until the recipe changes, and doesn't remember a failure", async () => {
    vi.stubGlobal("window", { location: { origin: "https://example.com" } });
    let ok = false;
    const post = vi.fn(async () => ({ ok, json: async () => ({ id: crypto.randomUUID() }) }));
    vi.stubGlobal("fetch", post);
    const recipe = { ...STARTER_RECIPES[0], heroImageUrl: "data:image/jpeg;base64,/9j/2Q==" };
    await expect(getShareLink(recipe)).rejects.toThrow();
    ok = true;
    const link = await getShareLink(recipe);
    expect(await getShareLink({ ...recipe, chefNotes: "private" })).toBe(link);
    expect(await getShareLink({ ...recipe, title: "New name" })).not.toBe(link);
    expect(post).toHaveBeenCalledTimes(3);
  });
});
