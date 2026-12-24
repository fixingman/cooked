import { describe, expect, it } from "vitest";
import { TIPS } from "@/data/tips";
import { localDay, pickTip, type SeenTip } from "@/lib/dailyTip";

const today = "2026-12-24";
const pick = (seen: SeenTip[] = [], day = today) => pickTip(TIPS, seen, day, [])!;

describe("tips list", () => {
  it("has unique ids and a markable part in every line", () => {
    expect(new Set(TIPS.map((t) => t.id)).size).toBe(TIPS.length);
    for (const tip of TIPS) expect(tip.text.split(tip.mark), tip.id).toHaveLength(2);
  });
});

describe("pickTip", () => {
  it("keeps a line that was never seen", () => {
    expect(pick([], "2026-12-25")).toBe(pick([], today));
  });

  it("stays all day once seen, then moves on", () => {
    const first = pick();
    const seen = [{ id: first.id, seenOn: today }];
    expect(pick(seen)).toBe(first);
    expect(pick(seen, "2026-12-25")).not.toBe(first);
  });

  it("starts again with the line seen longest ago", () => {
    const seen = TIPS.map((t) => ({ id: t.id, seenOn: t.id === "ginger" ? "2026-01-01" : "2026-06-01" }));
    expect(pick(seen).id).toBe("ginger");
  });

  it("leaves out lines that don't fit the diet", () => {
    const seen: SeenTip[] = [];
    for (let i = 0; i < TIPS.length; i++) {
      const day = `2027-${String(1 + Math.floor(i / 28)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`;
      const tip = pickTip(TIPS, seen, day, ["vegan", "gluten-free"])!;
      expect(tip.has ?? [], tip.id).toEqual([]);
      seen.push({ id: tip.id, seenOn: day });
    }
  });

  it("uses the local day", () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});
