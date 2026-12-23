import { describe, expect, it } from "vitest";
import {
  collapseRepeatedIds, dropUntouchedStarters, findDuplicate, findSameTitle,
  normalizeSourceUrl, resolveRecipeCopy, stableImportId,
} from "@/lib/recipeIdentity";
import { buildImportResponse } from "@/lib/recipeImport";
import { mergeLww } from "@/lib/syncMerge";
import type { Recipe } from "@/types/recipe";

const recipe = (id: string, title: string, names: string[], extra: Partial<Recipe> = {}) =>
  ({ id, title, ingredients: names.map((name, i) => ({ id: `${i}`, name, quantity: 1, unit: "" })), ...extra }) as Recipe;

const CARBONARA = ["spaghetti", "guanciale", "eggs", "pecorino", "black pepper"];

describe("source links and stable ids", () => {
  it("ignores scheme, www, slash, anchor and tracking, but not meaningful parameters", () => {
    expect(normalizeSourceUrl("https://www.a.se/pie/?utm_source=x#top")).toBe(normalizeSourceUrl("http://a.se/pie"));
    expect(normalizeSourceUrl("https://youtube.com/watch?v=1")).not.toBe(normalizeSourceUrl("https://youtube.com/watch?v=2"));
  });

  it("gives the same page the same id, and another page or dish a different one", () => {
    const id = stableImportId("https://a.se/pie", "Apple Pie");
    expect(stableImportId("https://www.a.se/pie/?fbclid=1", "apple  pie")).toBe(id);
    expect(stableImportId("https://a.se/cake", "Apple Pie")).not.toBe(id);
    expect(stableImportId("https://a.se/pie", "Custard")).not.toBe(id);
  });
});

describe("findDuplicate", () => {
  const saved = recipe("1", "Carbonara", CARBONARA, { sourceUrl: "https://a.se/carbonara" });

  it("blocks the same page, also after a rename", () => {
    expect(findDuplicate(recipe("2", "Carbonara", CARBONARA, { sourceUrl: "https://www.a.se/carbonara/" }), [saved])).toBe(saved);
    expect(findDuplicate(recipe("2", "My carbonara", CARBONARA, { sourceUrl: saved.sourceUrl }), [saved])).toBe(saved);
  });

  it("allows the same name from another page, or with other ingredients", () => {
    const other = recipe("2", "Carbonara", CARBONARA, { sourceUrl: "https://b.se/carbonara" });
    expect(findDuplicate(other, [saved])).toBeNull();
    expect(findSameTitle(other, [saved])).toBe(saved);
    expect(findDuplicate(recipe("2", "Carbonara", ["spaghetti", "cream", "bacon", "peas"]), [saved])).toBeNull();
  });

  it("allows another dish listed on the same page", () => {
    expect(findDuplicate(recipe("2", "Pesto", ["basil", "pine nuts"], { sourceUrl: saved.sourceUrl }), [saved])).toBeNull();
  });

  it("blocks a pasted copy with the same name and ingredients", () => {
    expect(findDuplicate(recipe("2", "carbonara", CARBONARA), [saved])).toBe(saved);
  });

  it("never lets an import overwrite a saved recipe with the same id", () => {
    expect(findDuplicate(recipe("1", "Something else", ["rice"]), [saved])).toBe(saved);
  });
});

describe("merging copies", () => {
  const first = recipe("x", "Pie", ["apple"], { importedAt: "2026-01-01", updatedAt: "2026-01-03", editedFields: ["ingredients"] });
  const later = recipe("x", "Pie", ["apple"], { importedAt: "2026-01-02", updatedAt: "2026-01-04" });

  it("keeps hand edits over a later re-import from a stale device", () => {
    expect(mergeLww([later], [first], Date.parse("2026-01-05"), resolveRecipeCopy)).toEqual([first]);
  });

  it("otherwise the newer copy wins (e.g. an undone ingredient swap)", () => {
    const undone = { ...first, editedFields: undefined, updatedAt: "2026-01-04" };
    expect(mergeLww([undone], [first], Date.parse("2026-01-05"), resolveRecipeCopy)).toEqual([undone]);
  });

  it("shows one entry for a repeated id", () => {
    expect(collapseRepeatedIds([first, later])).toEqual([later]);
  });
});

describe("starter recipes on a fresh device", () => {
  const starters = new Set(["s1", "s2", "s3"]);
  const local = [recipe("s1", "A", []), recipe("s2", "B", []), recipe("s3", "C", [], { updatedAt: "2026-01-01" }), recipe("u", "Mine", [])];

  it("drops only untouched starters that the synced library no longer has", () => {
    const kept = dropUntouchedStarters(local, [recipe("s1", "A", [])], starters);
    expect(kept.map(r => r.id)).toEqual(["s1", "s3", "u"]);
  });

  it("keeps a starter this device has favourited or cooked", () => {
    expect(dropUntouchedStarters(local, [], starters, id => id === "s2").map(r => r.id)).toEqual(["s2", "s3", "u"]);
  });
});

describe("imports use the stable id", () => {
  // Without this, losing the line in buildImportResponse would bring duplicates back unnoticed.
  it("gives the same page the same id, slug and Dropbox identity each time", async () => {
    const noServices = { apiKey: undefined, unsplashKey: undefined };
    const imported = (randomId: string) => buildImportResponse(
      { ...recipe(randomId, "Apple Pie", ["apple"], { sourceUrl: "https://a.se/pie" }), description: "", steps: [], tags: [], dietaryTags: [], mealTimes: [] },
      "",
      noServices,
    );
    const [first, second] = [await imported("random-1"), await imported("random-2")];
    expect(second.recipe.id).toBe(first.recipe.id);
    expect(second.recipe.slug).toBe(first.recipe.slug);
    expect(first.recipe.id).toBe(stableImportId("https://a.se/pie", "Apple Pie"));
    expect(first.recipe.importedAt).toBeTruthy();
  });
});
