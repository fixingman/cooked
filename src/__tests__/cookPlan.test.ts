import { describe, expect, it } from "vitest";
import {
  describeSegment, extraCost, formatSpan, guessFacts, planKey, planPair, sanitizeFacts, segments,
  thermomixIsEasier, worthPlanning, type PlanView, type StepFact,
} from "@/lib/cookPlan";
import { STARTER_PLANS } from "@/data/starterPlans";
import { STARTER_RECIPES } from "@/data/starterRecipes";
import type { CookingStep } from "@/types/recipe";

const step = (instruction: string, extra: Partial<CookingStep> = {}): CookingStep =>
  ({ id: instruction, order: 1, shortLabel: "", instruction, ...extra });
const starter = (id: string) => STARTER_RECIPES.find((r) => r.id === id)!;

/** No step starts before what it needs is finished, and you never do two things at once. */
function expectValid(view: PlanView, facts: StepFact[]) {
  const start = new Map<number, number>();
  const end = new Map<number, number>();
  for (const p of view.parts) {
    const i = view.order[p.step];
    start.set(i, Math.min(start.get(i) ?? Infinity, p.start));
    end.set(i, Math.max(end.get(i) ?? 0, p.start + p.minutes));
  }
  facts.forEach((f, i) => f.needs.forEach((d) => expect(start.get(i)!).toBeGreaterThanOrEqual(end.get(d)!)));
  const on = view.parts.filter((p) => p.kind === "on").sort((a, b) => a.start - b.start);
  on.slice(1).forEach((p, i) => expect(p.start).toBeGreaterThanOrEqual(on[i].start + on[i].minutes));
}

describe("starter plans", () => {
  it.each(STARTER_RECIPES.map((r) => [r.id, r] as const))("%s has valid hand-written facts", (id, recipe) => {
    const facts = STARTER_PLANS[id];
    expect(facts).toHaveLength(recipe.steps.length);
    facts.forEach((f, i) => f.needs.forEach((d) => expect(d).toBeLessThan(i)));
    const { original, faster } = planPair(recipe.steps, facts);
    expect(original.order).toEqual(recipe.steps.map((_, i) => i));
    expectValid(original, facts);
    if (faster) expectValid(faster, facts);
    expect(segments(original).reduce((n, s) => n + s.minutes, 0)).toBe(original.total);
  });

  it("tikka: the sauce moves into the marinade", () => {
    const { original, faster } = planPair(starter("starter-tikka-masala").steps, STARTER_PLANS["starter-tikka-masala"]);
    expect(faster!.order).toEqual([0, 2, 3, 1, 4, 5]);
    expect(original.total - faster!.total).toBeGreaterThanOrEqual(10);
  });
});

describe("planPair", () => {
  const f = (on: number, off: number, needs: number[], fresh?: boolean): StepFact => ({ on, off, label: "x", needs, fresh });

  it("doesn't cook the pasta while the sauce still has an hour to go", () => {
    const facts = [f(5, 60, []), f(2, 10, [], true), f(20, 0, []), f(3, 0, [0, 1])];
    const steps = ["a", "b", "c", "d"].map((x) => step(x));
    const { faster, original } = planPair(steps, facts);
    const view = faster ?? original;
    const pasta = view.parts.find((p) => view.order[p.step] === 1 && p.kind === "off");
    if (faster) expect(pasta!.start + pasta!.minutes).toBe(65);
  });

  it("two fresh steps that go together still get scheduled", () => {
    const facts = [f(2, 10, [], true), f(2, 10, [], true), f(1, 0, [0, 1])];
    expect(planPair(["a", "b", "c"].map((x) => step(x)), facts).original.total).toBeGreaterThan(0);
  });

  it("the last step always comes last", () => {
    const facts = [f(5, 60, []), f(5, 0, [0]), f(5, 0, [])];
    const { original, faster } = planPair(["a", "b", "serve"].map((x) => step(x)), facts);
    expect((faster ?? original).order[2]).toBe(2);
  });

  it("no switch without known facts, or when the text points at step numbers", () => {
    const facts = [f(5, 60, []), f(5, 0, [0]), f(30, 0, []), f(1, 0, [1, 2])];
    expect(planPair(["a", "b", "c", "d"].map((x) => step(x)), facts).faster).not.toBeNull();
    expect(planPair(["a", "b", "c", "d"].map((x) => step(x)), null).faster).toBeNull();
    expect(planPair(["a", "use the oil from step 1", "c", "d"].map((x) => step(x)), facts).faster).toBeNull();
  });

  it("the Thermomix bowl does one thing at a time", () => {
    const tm = { speed: 1, tempC: 100, timeSeconds: 1200, instruction: "" };
    const steps = [step("a", { thermomix: tm }), step("b", { thermomix: tm }), step("c")];
    const { original } = planPair(steps, [f(2, 20, []), f(2, 20, []), f(1, 0, [0, 1])], true);
    const cook = original.parts.filter((p) => p.kind === "off");
    expect(cook[1].start).toBeGreaterThanOrEqual(cook[0].start + cook[0].minutes);
  });

  it("dough kneaded in the machine still has to rise", () => {
    const steps = [step("knead", { thermomix: { speed: 0, tempC: 0, timeSeconds: 180, instruction: "", dough: true } }), step("bake")];
    expect(planPair(steps, [f(12, 720, []), f(1, 40, [0])], true).original.total).toBeGreaterThan(760);
  });
});

describe("choosing the easier way", () => {
  const v = (total: number, hands: number): PlanView => ({ order: [], parts: [], total, hands });
  it("weighs total and hands-on time; a near tie is standard", () => {
    expect(thermomixIsEasier(v(61, 30), v(62, 19))).toBe(true);
    expect(thermomixIsEasier(v(7, 7), v(14, 4))).toBe(false);
    expect(thermomixIsEasier(v(30, 10), v(28, 10))).toBe(false);
  });
  it("names the difference that decides it", () => {
    expect(extraCost(v(34, 8), v(48, 23))).toBe("+14 min");
    expect(extraCost(v(62, 19), v(61, 30))).toBe("+11 min hands-on");
    expect(extraCost(v(30, 10), v(28, 10))).toBe("About the same");
  });
});

describe("facts", () => {
  it("reads waits from the text and assumes no overlap", () => {
    const g = guessFacts([step("Chop the onion."), step("Simmer for 20 minutes."), step("Refrigerate overnight."), step("Fry for 8 minutes.")]);
    expect(g.map((x) => x.off)).toEqual([0, 20, 480, 0]);
    expect(g.map((x) => x.needs)).toEqual([[], [0], [1], [2]]);
  });
  it("only asks the AI when there is a wait to fill or two ways to compare", () => {
    const quick = ["Chop.", "Fry for 5 minutes.", "Serve."].map((x) => step(x));
    expect(worthPlanning(quick, false)).toBe(false);
    expect(worthPlanning(quick, true)).toBe(true);
    expect(worthPlanning([...quick, step("Bake for 40 minutes.")], false)).toBe(true);
  });
  it("rejects incomplete or odd model output, and drops impossible needs", () => {
    const ok = [{ n: 1, on: 5, off: 0, do: "Chop.", needs: [] }, { n: 2, on: 0, off: 20, do: "Simmer", wait: "it simmers", needs: [1, 2, 5, "1"] }];
    expect(sanitizeFacts(ok, 2)).toEqual([
      { on: 5, off: 0, label: "Chop", needs: [] },
      { on: 1, off: 20, label: "Simmer", wait: "it simmers", needs: [0] },
    ]);
    expect(sanitizeFacts(ok, 3)).toBeNull();
    expect(sanitizeFacts([{ ...ok[0], on: "5" }, ok[1]], 2)).toBeNull();
    expect(sanitizeFacts([{ ...ok[0], on: 9000 }, ok[1]], 2)).toBeNull();
    expect(sanitizeFacts({}, 2)).toBeNull();
  });
  it("the key changes with the text only", () => {
    const a = [step("Chop."), step("Fry.")];
    expect(planKey(a)).toBe(planKey(a.map((s) => ({ ...s, thermomix: undefined, order: 9 }))));
    expect(planKey(a)).not.toBe(planKey([a[1], a[0]]));
  });
});

it("describes a split block and a free one", () => {
  const { faster } = planPair(starter("starter-tikka-masala").steps, STARTER_PLANS["starter-tikka-masala"]);
  const s = segments(faster!);
  const split = s.find((x) => x.on.length && x.off.length)!;
  const said = describeSegment(split);
  expect(said.lead + said.rest).toContain("while the chicken marinates (30 min)");
  expect(formatSpan(120)).toBe("2 h");
});
