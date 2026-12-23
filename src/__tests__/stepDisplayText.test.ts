import { describe, expect, it } from "vitest";
import { hideMachineSettings as hide, hideRepeatedSettings } from "@/lib/stepDisplayText";

describe("recipe page step text", () => {
  it("leaves out Thermomix settings", () => {
    expect(hide("Place cumin seeds in mixing bowl then grind | 15 sec | Speed 8 |.")).toBe("Place cumin seeds in mixing bowl then grind.");
    expect(hide("Sauté |5 min|Varoma|Speed 1|, then add rice.")).toBe("Sauté, then add rice.");
    expect(hide("Chop 5 sec/speed 5. Scrape down.")).toBe("Chop. Scrape down.");
  });

  it("keeps the words between two sets of settings", () => {
    expect(hide("Chop | 5 sec | Speed 5 |, then cook | 3 min | 100°C | Speed 1 |.")).toBe("Chop, then cook.");
    expect(hide("Mix |10 sec|Reverse|Speed 3| and add milk |Varoma|Speed 1|.")).toBe("Mix and add milk.");
  });

  it("keeps the text when removing them would break the sentence", () => {
    for (const text of ["Cook for | 5 min | 100°C | Speed 1 |.", "| 10 sec | Speed 7 |", "Bake for 20 min at 200°C."]) {
      expect(hide(text)).toBe(text);
    }
  });
});

describe("cooking mode step text", () => {
  const stated = { timeSeconds: 15 };
  const text = "Grind the seeds | 15 sec | Speed 8 |.";

  it("drops settings the slots already show", () => {
    expect(hideRepeatedSettings(text, stated)).toBe("Grind the seeds.");
  });

  it("keeps them when the slots can't be trusted to say it all", () => {
    expect(hideRepeatedSettings(text, { ...stated, inferred: true })).toBe(text);
    expect(hideRepeatedSettings(text, { timeSeconds: 0 })).toBe(text);
    const two = "Chop | 5 sec | Speed 5 |, then cook | 3 min | 100°C | Speed 1 |.";
    expect(hideRepeatedSettings(two, stated)).toBe(two);
  });
});
