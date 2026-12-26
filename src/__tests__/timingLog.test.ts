import { describe, expect, it } from "vitest";
import { resolvePlan } from "@/hooks/useCookPlan";
import { nudgeMinutes, type StepFact } from "@/lib/cookPlan";
import { formatTimingLog, logCorrection, type StepTimes } from "@/lib/timingLog";

const was: StepTimes[] = [{ on: 10, off: 0 }, { on: 20, off: 0 }];
const correction = (now: StepTimes[], at = "2026-12-26T12:00:00.000Z") => ({
  recipeId: "r", title: "Curry", key: "k", texts: ["Chop.", "Simmer\n20 min."], source: "ai" as const, was, now, at, version: "1.0.0",
});
const fixed = [was[0], { on: 2, off: 18 }];

describe("timing log", () => {
  it("keeps one entry per corrected step, always against the first answer", () => {
    const one = logCorrection([], correction(fixed));
    expect(one).toHaveLength(1);
    expect(one[0]).toMatchObject({ step: 2, text: "Simmer\n20 min.", was: was[1], now: { on: 2, off: 18 } });
    const again = logCorrection(one, correction([{ on: 5, off: 0 }, { on: 2, off: 25 }]));
    expect(again.map((e) => [e.step, e.was.on, e.now.off])).toEqual([[1, 10, 0], [2, 20, 25]]);
  });

  it("leaves an unchanged entry and other recipes alone, and drops a step that was put back", () => {
    const other = { ...logCorrection([], correction(fixed))[0], id: "x:k:1", recipeId: "x" };
    const log = logCorrection([other], correction(fixed));
    expect(logCorrection(log, correction(fixed, "2027-01-01T00:00:00.000Z"))).toEqual(log);
    expect(logCorrection(log, correction(was))).toEqual([other]);
  });

  it("reads as a report", () => {
    expect(formatTimingLog(logCorrection([], correction(fixed)))).toBe(
      'Cooked: 1 timing fix\n\nCurry, step 2 (AI, v1.0.0, 2026-12-26)\n  "Simmer 20 min."\n  was: 20 min busy\n  should be: 2 min busy + 18 min by itself',
    );
  });
});

describe("corrected plans", () => {
  const facts = (on: number): StepFact[] => [{ on, off: 0, label: "x", needs: [] }];
  const mine = { id: "r", key: "k", facts: facts(5), fixed: true, was: facts(9), source: "ai" as const };

  it("survive a newer AI answer from another device, unless taken back or for other steps", () => {
    expect(resolvePlan({ id: "r", key: "k", facts: facts(9), order: "original" }, mine)).toEqual({ ...mine, order: "original" });
    const back = { ...mine, facts: facts(9), fixed: false };
    expect(resolvePlan(back, mine)).toBe(back);
    const edited = { id: "r", key: "k2", facts: facts(1) };
    expect(resolvePlan(edited, mine)).toBe(edited);
  });

  it("+ and − move in sensible steps and stay in range", () => {
    expect([3, 10, 12, 60, 170].map((n) => nudgeMinutes(n, 1, 240))).toEqual([4, 15, 15, 75, 180]);
    expect([1, 10, 12, 60, 75, 240].map((n) => nudgeMinutes(n, -1, 240))).toEqual([1, 9, 10, 55, 60, 180]);
    expect(nudgeMinutes(240, 1, 240)).toBe(240);
  });
});
