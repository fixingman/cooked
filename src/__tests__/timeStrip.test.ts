import { describe, expect, it } from "vitest";
import { blockWidths } from "@/lib/blockWidths";

const used = (minutes: number[], width: number) => {
  const { gap, widths } = blockWidths(minutes, width);
  return widths.reduce((n, w) => n + w, 0) + gap * minutes.length;
};

describe("blockWidths", () => {
  it("fills the strip and never overflows, however many blocks", () => {
    for (const n of [1, 6, 25, 60, 90]) {
      const minutes = Array.from({ length: n }, (_, i) => (i % 7) * 5 + 1);
      expect(used(minutes, 284)).toBeCloseTo(284);
    }
  });

  it("gives short blocks a minimum and counts it against the long ones", () => {
    const { min, widths } = blockWidths([1, 1, 98], 300);
    expect(widths[0]).toBe(min);
    expect(widths[2]).toBeCloseTo(300 - 3 * 3 - 2 * 9);
  });
});
