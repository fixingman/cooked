import { describe, expect, it } from "vitest";
import { detectImport, parseLink, unfetchableReason } from "./detectImport";

const recipe = "Tomato soup\n\nIngredients\n500 g tomatoes\n1 onion\n\nSimmer for 20 minutes and blend.";

describe("parseLink", () => {
  it("accepts full and protocol-less addresses", () => {
    expect(parseLink(" https://a.com/x ")).toBe("https://a.com/x");
    expect(parseLink("www.bbcgoodfood.com/recipes/soup")).toBe("https://www.bbcgoodfood.com/recipes/soup");
    expect(parseLink("koket.se/soppa")).toBe("https://koket.se/soppa");
    expect(parseLink("https://a.com/x).")).toBe("https://a.com/x");
  });
  it("rejects words, amounts and half-typed addresses", () => {
    for (const v of ["soup", "1.5kg", "e.g.", "https://bbc", "ftp://a.com/x", "two words.com/x"]) expect(parseLink(v)).toBeNull();
  });
});

describe("detectImport", () => {
  it("treats a share-sheet title plus link as a link", () => {
    expect(detectImport("Best tomato soup https://a.com/soup")).toEqual({ kind: "link", url: "https://a.com/soup" });
  });
  it("treats a recipe as text, taking a lone first or last line link as its source", () => {
    expect(detectImport(recipe)).toEqual({ kind: "text", ready: true, source: null });
    expect(detectImport(`${recipe}\nhttps://a.com/soup`)).toMatchObject({ kind: "text", source: "https://a.com/soup" });
  });
  it("ignores links buried in or scattered through a copied page", () => {
    expect(detectImport(`${recipe}\nSee https://ads.com/x for more.\nEnjoy`)).toMatchObject({ source: null });
    expect(detectImport(`https://a.com/1\n${recipe}\nhttps://a.com/2`)).toMatchObject({ source: null });
  });
  it("knows when there is too little", () => {
    expect(detectImport("  ")).toEqual({ kind: "empty" });
    expect(detectImport("tomato soup")).toMatchObject({ kind: "text", ready: false });
  });
  it("names sites that need another way in", () => {
    expect(unfetchableReason("https://cookidoo.co.uk/r/1")).toContain("Cookidoo");
    expect(unfetchableReason("https://koket.se/x")).toBeNull();
  });
});
