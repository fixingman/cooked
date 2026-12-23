import { describe, it, expect } from "vitest";
import { recentlyCooked } from "@/lib/recentlyCooked";

describe("recentlyCooked", () => {
  it("lists a recipe once, at its latest cook, keeping the latest rating", () => {
    const list = recentlyCooked([
      { recipeId: "a", cookedAt: "2026-12-01T10:00:00Z", rating: 4 },
      { recipeId: "b", cookedAt: "2026-12-02T10:00:00Z" },
      { recipeId: "a", cookedAt: "2026-12-03T10:00:00Z" },
    ]);
    expect(list.map((e) => [e.recipeId, e.cookedAt.slice(8, 10), e.rating])).toEqual([["a", "03", 4], ["b", "02", undefined]]);
  });
});
