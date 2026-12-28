import { describe, expect, it } from "vitest";
import { sharedImport } from "@/lib/sharedImport";

const url = "https://example.com/recipes/soup";
const text = "Lentil soup\nIngredients: 200 g lentils, 1 onion\nMethod: Simmer until tender.";

describe("browser share target", () => {
  it("keeps the selection and source link", () => {
    expect(sharedImport({ url, text })).toEqual({ url, text });
    expect(sharedImport({ text: text + "\n" + url })).toEqual({ url, text: text + "\n" + url });
  });

  it("keeps the link-only import for browsers that share a title and address", () => {
    expect(sharedImport({ url, text: "Lentil soup" })).toEqual({ url });
    expect(sharedImport({ text: "Lentil soup\n" + url })).toEqual({ url });
  });

  it("ignores invalid and repeated source parameters", () => {
    expect(sharedImport({ url: "javascript:alert(1)", text })).toEqual({ url: "", text });
    expect(sharedImport({ url: [url, url], text: ["x", "y"] })).toBeNull();
  });
});
