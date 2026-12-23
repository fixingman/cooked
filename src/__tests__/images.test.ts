import { describe, expect, it } from "vitest";
import { hasLargerOriginal, tryFullResUrl } from "@/lib/imageUtils";
import { fitWithin, shrinkImage } from "@/lib/shrinkImage";

describe("recipe photos", () => {
  it("asks Cookidoo's image host for the original, not a named small size", () => {
    const path = "img/recipe/ras/Assets/A/Derivates/B.jpg";
    for (const size of ["t_web_rdp_recipe_584x480", "t_web_rdp_recipe_584x480_1_5x"]) {
      expect(tryFullResUrl(`https://assets.tmecosys.com/image/upload/${size}/${path}`))
        .toBe(`https://assets.tmecosys.com/image/upload/${path}`);
    }
  });

  it("offers already-imported small Cookidoo photos to Settings, once", () => {
    const small = "https://assets.tmecosys.com/image/upload/t_web_rdp_recipe_584x480/img/a.jpg";
    expect(hasLargerOriginal(small)).toBe(true);
    expect(hasLargerOriginal(tryFullResUrl(small))).toBe(false);
    expect(hasLargerOriginal("https://example.com/a.jpg?w=300")).toBe(false);
  });

  it("scales large photos down to 1600 px and leaves small ones alone", async () => {
    expect(fitWithin(3357, 3358, 1600)).toEqual({ width: 1600, height: 1600 });
    expect(fitWithin(876, 720, 1600)).toEqual({ width: 876, height: 720 });
    expect(await shrinkImage("data:image/jpeg;base64,AAAA")).toBe("data:image/jpeg;base64,AAAA");
  });
});
