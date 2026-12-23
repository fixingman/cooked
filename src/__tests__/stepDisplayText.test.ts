import { describe, expect, it } from "vitest";
import { hideMachineSettings as hide } from "@/lib/stepDisplayText";

describe("recipe page step text", () => {
  it("leaves out Thermomix settings", () => {
    expect(hide("Place cumin seeds in mixing bowl then grind | 15 sec | Speed 8 |.")).toBe("Place cumin seeds in mixing bowl then grind.");
    expect(hide("Sauté |5 min|Varoma|Speed 1|, then add rice.")).toBe("Sauté, then add rice.");
    expect(hide("Chop 5 sec/speed 5. Scrape down.")).toBe("Chop. Scrape down.");
  });

  it("keeps the text when removing them would break the sentence", () => {
    for (const text of ["Cook for | 5 min | 100°C | Speed 1 |.", "| 10 sec | Speed 7 |", "Bake for 20 min at 200°C."]) {
      expect(hide(text)).toBe(text);
    }
  });
});
