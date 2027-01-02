import { keyClaude } from "@/lib/claude/server";
import { describe, it, expect, vi, afterEach } from "vitest";
import { buildStepMatcher, ingredientsForStep, stem } from "@/lib/stepIngredients";
import { formatIngredientAmount, groupIngredients } from "@/lib/ingredientDisplay";
import {
  COOK_SESSION_KEY, SESSION_TTL_MS, clearSession, isRunning, loadSession, newTimer, pauseTimer,
  saveSession, settleTimers, startTimer, stepTimerSeconds, timerRemaining,
} from "@/lib/cookSession";
import { matchesQuery, foldText } from "@/lib/recipeSearch";
import { applyTranslation, carryThermomix, similarity, diffEditedFields, freshFromDraft, isRefreshable, mergeEditedFields, needsRefresh, planRefresh, type FreshRecipeData } from "@/lib/recipeRefresh";
import { offerUndo, takeUndo } from "@/lib/pendingUndo";
import { PARSER_VERSION } from "@/lib/parserVersion";
import type { CookingStep, Ingredient, Recipe } from "@/types/recipe";

const ing = (id: string, name: string, quantity = 1, unit = "", extra: Partial<Ingredient> = {}): Ingredient =>
  ({ id, name, quantity, unit, ...extra });

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    raw: m,
  };
}

const seq = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("step ingredient matching", () => {
  const names = (list: Ingredient[]) => list.map((i) => i.name);

  it("matches whole words, plurals and accents", () => {
    const m = buildStepMatcher([ing("1", "tomatoes"), ing("2", "Crème fraîche"), ing("3", "onion")]);
    expect(names(m("Chop the tomato and onions."))).toEqual(["tomatoes", "onion"]);
    expect(names(m("Stir in the creme fraiche"))).toEqual(["Crème fraîche"]);
  });

  it("does not match substrings (boil ≠ oil)", () => {
    const m = buildStepMatcher([ing("1", "oil")]);
    expect(m("Bring the water to a boil")).toEqual([]);
  });

  it("a shared word is ambiguous: bare 'oil' matches neither olive nor sesame oil", () => {
    const m = buildStepMatcher([ing("1", "olive oil"), ing("2", "sesame oil")]);
    expect(m("Heat the oil in a pan")).toEqual([]);
    expect(names(m("Heat the olive oil"))).toEqual(["olive oil"]);
  });

  it("a bare word matches when it is unique to one ingredient", () => {
    const m = buildStepMatcher([ing("1", "olive oil"), ing("2", "parmesan cheese"), ing("3", "cream cheese")]);
    expect(names(m("Heat the oil"))).toEqual(["olive oil"]);
    expect(m("Top with cheese")).toEqual([]);
    expect(names(m("Fold in the parmesan"))).toEqual(["parmesan cheese"]);
  });

  it("ignores prep words, parentheses and comma clauses in names", () => {
    const m = buildStepMatcher([ing("1", "finely chopped fresh parsley, to garnish"), ing("2", "butter (unsalted)")]);
    expect(names(m("Scatter parsley over"))).toEqual(["finely chopped fresh parsley, to garnish"]);
    expect(names(m("Melt the butter"))).toEqual(["butter (unsalted)"]);
  });

  it("explicit step ingredient ids win over text", () => {
    const all = [ing("a", "flour"), ing("b", "milk")];
    const m = buildStepMatcher(all);
    expect(names(ingredientsForStep({ ingredients: ["b"], instruction: "add flour" }, all, m))).toEqual(["milk"]);
  });

  it("uses extra (Thermomix) text too", () => {
    const all = [ing("a", "flour")];
    const m = buildStepMatcher(all);
    expect(ingredientsForStep({ instruction: "Mix." }, all, m, "Add flour, 10 sec/speed 4")).toHaveLength(1);
  });

  it("stems common plurals", () => {
    expect(stem("tomatoes")).toBe("tomato");
    expect(stem("berries")).toBe("berry");
    expect(stem("glass")).toBe("glass");
    expect(stem("dishes")).toBe("dish");
  });
});

describe("ingredient display (shared by recipe page and cook mode)", () => {
  it("scales, abbreviates and hides whole/pinch units", () => {
    expect(formatIngredientAmount(ing("1", "flour", 100, "g"), 2)).toEqual({ qty: "200", unit: "g", hasAmount: true });
    expect(formatIngredientAmount(ing("1", "oil", 1, "tablespoon"), 1).unit).toBe("tbsp");
    expect(formatIngredientAmount(ing("1", "egg", 2, "whole"), 1)).toEqual({ qty: "2", unit: "", hasAmount: true });
  });

  it("honours the imperial setting (the cook-mode bug)", () => {
    const a = formatIngredientAmount(ing("1", "flour", 454, "g"), 1, "imperial");
    expect(a.unit).toBe("lb");
    expect(a.qty).toBe("1");
    expect(formatIngredientAmount(ing("1", "flour", 454, "g"), 1, "metric").unit).toBe("g");
  });

  it("groups ingredients and sinks no-amount rows", () => {
    const g = groupIngredients([
      ing("1", "salt", 0, "", { group: "Sauce" }),
      ing("2", "cream", 2, "dl", { group: "Sauce" }),
      ing("3", "pasta", 200, "g"),
    ]);
    expect(Array.from(g.keys())).toEqual(["Sauce", ""]);
    expect(g.get("Sauce")!.map((i) => i.name)).toEqual(["cream", "salt"]);
  });
});

describe("cook session & timers", () => {
  it("timers use absolute end times and survive 'reload'", () => {
    const t0 = 1_000_000;
    let t = startTimer(newTimer(60), t0);
    expect(isRunning(t)).toBe(true);
    expect(timerRemaining(t, t0 + 20_000)).toBe(40);
    t = pauseTimer(t, t0 + 20_000);
    expect(isRunning(t)).toBe(false);
    expect(timerRemaining(t, t0 + 999_000)).toBe(40);
    t = startTimer(t, t0 + 30_000);
    expect(timerRemaining(t, t0 + 40_000)).toBe(30);
  });

  it("settleTimers finishes only timers that are due", () => {
    const now = 5_000_000;
    const due = { total: 10, endsAt: now - 1, remaining: 3 };
    const later = { total: 10, endsAt: now + 5_000, remaining: 10 };
    const { timers, finished } = settleTimers({ a: due, b: later }, now);
    expect(finished).toEqual(["a"]);
    expect(timers.a).toEqual({ total: 10, endsAt: null, remaining: 0 });
    expect(timers.b).toBe(later);
    const untouched = { b: later };
    expect(settleTimers(untouched, now).timers).toBe(untouched);
  });

  it("a finished timer restarts from its full length", () => {
    const done = { total: 90, endsAt: null, remaining: 0 };
    expect(timerRemaining(startTimer(done, 0), 0)).toBe(90);
  });

  it("keeps ticked ingredients, even on the first step", () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    saveSession("r1", { stepIndex: 0, timers: {}, done: ["i2"] }, 1000, store);
    expect(loadSession("r1", seq(3), 2000, store)!.done).toEqual(["i2"]);
    saveSession("r1", { stepIndex: 0, timers: {}, done: [] }, 3000, store);
    expect(loadSession("r1", seq(3), 4000, store)).toBeNull();
  });

  it("saves, loads and clears a session; trivial state is not stored", () => {
    const s = memoryStorage();
    const now = 10_000_000;
    saveSession("r1", { stepIndex: 0, timers: {} }, now, s);
    expect(loadSession("r1", seq(5), now, s)).toBeNull();

    saveSession("r1", { stepIndex: 3, timers: { s3: startTimer(newTimer(300), now) } }, now, s);
    const back = loadSession("r1", seq(5), now + 60_000, s)!;
    expect(back.stepIndex).toBe(3);
    expect(timerRemaining(back.timers.s3, now + 60_000)).toBe(240);

    clearSession("r1", s);
    expect(loadSession("r1", seq(5), now, s)).toBeNull();
  });

  it("drops expired sessions and clamps the step to the recipe length", () => {
    const s = memoryStorage();
    const now = 10_000_000;
    saveSession("r1", { stepIndex: 9, timers: {} }, now, s);
    expect(loadSession("r1", seq(4), now, s)!.stepIndex).toBe(3);
    expect(loadSession("r1", seq(4), now + SESSION_TTL_MS + 1, s)).toBeNull();
  });

  it("survives corrupt storage and bad timer entries", () => {
    const s = memoryStorage();
    s.setItem(COOK_SESSION_KEY, "{not json");
    expect(loadSession("r1", seq(3), 1, s)).toBeNull();
    s.setItem(COOK_SESSION_KEY, JSON.stringify({ r1: { stepIndex: 1, savedAt: 1, timers: { a: "x", b: { total: 5, endsAt: null, remaining: 5 } } } }));
    const l = loadSession("r1", seq(3), 2, s)!;
    expect(Object.keys(l.timers)).toEqual(["b"]);
  });

  it("thermomix mode prefers the machine time for the step timer", () => {
    const step = { durationSeconds: 600, thermomix: { timeSeconds: 90 } };
    expect(stepTimerSeconds(step, true)).toBe(90);
    expect(stepTimerSeconds(step, false)).toBe(600);
    expect(stepTimerSeconds({ thermomix: { timeSeconds: 0 }, durationSeconds: 45 }, true)).toBe(45);
    expect(stepTimerSeconds({}, false)).toBe(0);
  });
});


describe("recipe search", () => {
  const recipe = {
    title: "Gräddsås med svartvinbär", subtitle: undefined, description: "Creamy sauce", cuisine: "swedish",
    tags: ["sauce"], ingredients: [ing("1", "Crème fraîche"), ing("2", "kalvfond")],
  } as unknown as Recipe;

  it("ignores accents and case", () => {
    expect(matchesQuery(recipe, "gradd")).toBe(true);
    expect(matchesQuery(recipe, "GRADDSAS")).toBe(true);
    expect(foldText("Smörgåsbord Ærø")).toBe("smorgasbord aero");
  });

  it("searches ingredients", () => {
    expect(matchesQuery(recipe, "creme fraiche")).toBe(true);
    expect(matchesQuery(recipe, "kalvfond")).toBe(true);
  });

  it("requires every word, in any order", () => {
    expect(matchesQuery(recipe, "sauce kalvfond")).toBe(true);
    expect(matchesQuery(recipe, "sauce chocolate")).toBe(false);
    expect(matchesQuery(recipe, "   ")).toBe(true);
  });
});


describe("refresh imported recipes", () => {
  const base = (over: Partial<Recipe> = {}): Recipe => ({
    id: "r", slug: "user-r", title: "T", servings: 4, prepTimeMinutes: 10, cookTimeMinutes: 20, totalTimeMinutes: 30,
    sourceType: "url", sourceUrl: "https://example.com/r", ingredients: [ing("1", "flour", 100, "g")],
    steps: [{ id: "s1", order: 1, shortLabel: "a", instruction: "Mix." }], ...over,
  } as unknown as Recipe);
  const fresh = (over: Partial<FreshRecipeData> = {}): FreshRecipeData => ({
    ingredients: [ing("1", "flour", 100, "g")], steps: [{ id: "s1", order: 1, shortLabel: "a", instruction: "Mix." }],
    servings: 4, prepTimeMinutes: 10, cookTimeMinutes: 20, totalTimeMinutes: 30, hasTimes: true, nutrition: {}, nonEnglish: false, ...over,
  });

  it("only URL imports with an older parser are eligible", () => {
    expect(needsRefresh(base())).toBe(true);
    expect(needsRefresh(base({ parserVersion: PARSER_VERSION }))).toBe(false);
    expect(needsRefresh(base({ sourceType: "image" }))).toBe(false);
    expect(needsRefresh(base({ sourceType: "ai" }))).toBe(false);
    expect(needsRefresh(base({ deletedAt: "2026-01-01" }))).toBe(false);
    expect(isRefreshable(base({ sourceUrl: "https://www.youtube.com/watch?v=x" }))).toBe(false);
    expect(isRefreshable(base({ sourceUrl: "https://foo.notion.site/x" }))).toBe(false);
    expect(isRefreshable(base({ sourceUrl: "not a url" }))).toBe(false);
  });

  it("reports current when nothing differs", () => {
    expect(planRefresh(base(), fresh()).kind).toBe("current");
  });

  it("picks up better ingredients, steps and servings (the koket/2.5 dl class)", () => {
    const out = planRefresh(base({ servings: 2 }), fresh({
      ingredients: [ing("1", "flour", 100, "g"), ing("2", "salt", 1, "tsp")],
      steps: [{ id: "a", order: 1, shortLabel: "a", instruction: "Mix." }, { id: "b", order: 2, shortLabel: "b", instruction: "Bake." }],
      servings: 4,
    }));
    expect(out.kind).toBe("updated");
    if (out.kind !== "updated") return;
    expect(out.patch.ingredients).toHaveLength(2);
    expect(out.patch.steps).toHaveLength(2);
    expect(out.patch.servings).toBe(4);
    expect(out.summary).toEqual(["Ingredients 1 → 2", "Steps 1 → 2", "Servings 2 → 4"]);
  });

  it("never overwrites fields the user edited", () => {
    const out = planRefresh(base({ editedFields: ["ingredients", "servings"], servings: 6 }), fresh({
      ingredients: [ing("1", "flour", 999, "g")], servings: 4,
      steps: [{ id: "a", order: 1, shortLabel: "a", instruction: "New step." }],
    }));
    expect(out.kind).toBe("updated");
    if (out.kind !== "updated") return;
    expect(out.patch.ingredients).toBeUndefined();
    expect(out.patch.servings).toBeUndefined();
    expect(out.patch.steps).toHaveLength(1);
    expect(out.kept.join(" ")).toMatch(/ingredients.*edited/);
  });

  it("keeps the servings when the ingredients are the user's own", () => {
    const out = planRefresh(base({ editedFields: ["ingredients"], servings: 2 }), fresh({ servings: 8 }));
    expect(out.kind).toBe("current");
  });

  it("updates a saved recipe from a pasted import without touching anything else (F-22)", () => {
    const saved = base({ ingredients: [ing("1", "flour", 100, "g")], prepTimeMinutes: 15, calories: 400 });
    const draft = base({
      id: "other", title: "Another name", prepTimeMinutes: 0, cookTimeMinutes: 30, calories: 999, protein: 12,
      ingredients: [ing("1", "flour", 200, "g"), ing("2", "salt", 1, "tsp")],
      steps: [{ id: "a", order: 1, shortLabel: "a", instruction: "Bake." }],
    });
    const out = planRefresh(saved, freshFromDraft(draft)!);
    expect(out.kind).toBe("updated");
    if (out.kind !== "updated") return;
    expect(Object.keys(out.patch).sort()).toEqual(["ingredients", "protein", "steps"]);
    expect(out.summary).toEqual(["Ingredients 1 → 2", "Steps reworded", "Nutrition details"]);
  });

  it("hands the Undo to the updated recipe's page once, and to no other", () => {
    offerUndo({ recipeId: "r", label: "Recipe updated", before: { servings: 2 } });
    expect(takeUndo("r")?.before).toEqual({ servings: 2 });
    expect(takeUndo("r")).toBeNull();
    offerUndo({ recipeId: "r", label: "Recipe updated", before: {} });
    expect(takeUndo("x")).toBeNull();
    expect(takeUndo("r")).toBeNull();
  });

  it("offers no update from an untranslated or incomplete import", () => {
    expect(freshFromDraft(base(), true)).toBeNull();
    expect(freshFromDraft(base({ steps: [] }))).toBeNull();
    expect(freshFromDraft(base({ ingredients: [] }))).toBeNull();
  });

  it("keeps Thermomix settings only on steps whose wording is unchanged", () => {
    const tm = { speed: 4, tempC: 0 as const, timeSeconds: 10, instruction: "x" };
    const out = planRefresh(base({
      thermomixAvailable: true,
      steps: [
        { id: "1", order: 1, shortLabel: "a", instruction: "Chop.", thermomix: tm },
        { id: "2", order: 2, shortLabel: "b", instruction: "Cook.", thermomix: tm },
      ],
    }), fresh({
      steps: [
        { id: "1", order: 1, shortLabel: "a", instruction: "Chop." },
        { id: "2", order: 2, shortLabel: "b", instruction: "Cook gently for 10 minutes." },
      ],
    }));
    expect(out.kind).toBe("updated");
    if (out.kind !== "updated") return;
    expect(out.patch.steps![0].thermomix).toEqual(tm);
    expect(out.patch.steps![1].thermomix).toBeUndefined();
    expect(out.patch.thermomixAvailable).toBe(true);
  });

  it("Thermomix settings follow a step that moved or was lightly reworded", () => {
    const tm = { speed: 5, tempC: 0 as const, timeSeconds: 20, instruction: "x" };
    const oldSteps: CookingStep[] = [
      { id: "1", order: 1, shortLabel: "a", instruction: "Add the onions and garlic to the bowl and chop.", thermomix: tm },
      { id: "2", order: 2, shortLabel: "b", instruction: "Pour in the cream and simmer gently.", thermomix: { ...tm, speed: 1 } },
    ];
    const newSteps: CookingStep[] = [
      { id: "a", order: 1, shortLabel: "a", instruction: "Pour in the cream and simmer gently until thick." },
      { id: "b", order: 2, shortLabel: "b", instruction: "Add onions and garlic to the bowl, then chop." },
      { id: "c", order: 3, shortLabel: "c", instruction: "Serve with rice." },
    ];
    const c = carryThermomix(oldSteps, newSteps);
    expect(c.carried).toBe(2);
    expect(c.lost).toBe(0);
    expect(c.steps[0].thermomix?.speed).toBe(1);
    expect(c.steps[1].thermomix?.speed).toBe(5);
    expect(c.steps[2].thermomix).toBeUndefined();
    expect(similarity("Chop onions", "Whisk eggs")).toBe(0);
  });

  it("reports honestly when Thermomix settings had to be dropped", () => {
    const tm = { speed: 5, tempC: 0 as const, timeSeconds: 20, instruction: "x" };
    const out = planRefresh(base({ thermomixAvailable: true, steps: [{ id: "1", order: 1, shortLabel: "a", instruction: "Blend the soup smooth.", thermomix: tm }] }),
      fresh({ steps: [{ id: "a", order: 1, shortLabel: "a", instruction: "Roast the vegetables in the oven for forty minutes." }] }));
    expect(out.kind).toBe("updated");
    if (out.kind !== "updated") return;
    expect(out.patch.thermomixAvailable).toBe(false);
    expect(out.kept.join(" ")).toMatch(/dropped/);
  });

  it("only fills missing nutrition and never replaces existing values", () => {
    const out = planRefresh(base({ calories: 500 } as Partial<Recipe>), fresh({ nutrition: { calories: 111, protein: 20 } }));
    expect(out.kind).toBe("updated");
    if (out.kind !== "updated") return;
    expect(out.patch.calories).toBeUndefined();
    expect(out.patch.protein).toBe(20);
  });

  it("only touches times when the page states them", () => {
    expect(planRefresh(base(), fresh({ hasTimes: false, prepTimeMinutes: 0, cookTimeMinutes: 0, totalTimeMinutes: 30 })).kind).toBe("current");
    const out = planRefresh(base(), fresh({ prepTimeMinutes: 5, cookTimeMinutes: 45, totalTimeMinutes: 50 }));
    expect(out.kind === "updated" && out.patch.cookTimeMinutes).toBe(45);
  });

  const swedish = () => fresh({
    nonEnglish: true, servings: 6, ingredients: [ing("1", "mjöl", 1, "dl"), ing("2", "salt", 1, "tsk")],
    steps: [{ id: "a", order: 1, shortLabel: "a", instruction: "Blanda." }, { id: "b", order: 2, shortLabel: "b", instruction: "Grädda." }],
  });

  it("non-English pages change nothing until the user opts into translation", () => {
    const out = planRefresh(base({ servings: 2 }), swedish());
    expect(out.kind).toBe("needs-translation");
  });

  it("after translation the page refreshes like any other (all fields, consistently)", () => {
    const translated = applyTranslation(swedish(), { ingredientNames: ["flour", "salt"], stepInstructions: ["Mix.", "Bake."] })!;
    expect(translated.nonEnglish).toBe(false);
    const out = planRefresh(base({ servings: 2 }), translated);
    expect(out.kind).toBe("updated");
    if (out.kind !== "updated") return;
    expect(out.patch.ingredients!.map((i) => i.name)).toEqual(["flour", "salt"]);
    expect(out.patch.steps!.map((s) => s.instruction)).toEqual(["Mix.", "Bake."]);
    expect(out.patch.servings).toBe(6);
  });

  it("rejects a translation whose lengths don't line up", () => {
    expect(applyTranslation(swedish(), { ingredientNames: ["flour"], stepInstructions: ["Mix.", "Bake."] })).toBeNull();
    expect(applyTranslation(swedish(), { ingredientNames: ["flour", "salt"], stepInstructions: ["Mix."] })).toBeNull();
  });

  it("skips pages with nothing readable", () => {
    expect(planRefresh(base(), fresh({ steps: [] })).kind).toBe("skipped");
  });

  it("records manual edits by diffing before/after", () => {
    const a = base();
    const b = { ...a, servings: 6, ingredients: [ing("1", "flour", 200, "g")] } as Recipe;
    expect(diffEditedFields(a, b)).toEqual(["ingredients", "servings"]);
    expect(diffEditedFields(a, { ...a, title: "New title" } as Recipe)).toEqual([]);
    expect(mergeEditedFields(["steps"], ["servings", "steps"])).toEqual(["steps", "servings"]);
    expect(mergeEditedFields(undefined, [])).toBeUndefined();
  });
});

import { translateRecipe } from "@/lib/recipeEnrichment";

describe("translateRecipe reliability", () => {
  afterEach(() => vi.unstubAllGlobals());
  const recipe = { title: "Gräddsås", description: "d", ingredients: [{ name: "grädde" }, { name: "lök" }], steps: [{ instruction: "Stek." }] };
  const reply = (obj: unknown) => vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ content: [{ text: JSON.stringify(obj) }] }) })));

  it("accepts a well-formed translation", async () => {
    reply({ title: "Cream sauce", description: "d", ingredientNames: ["cream", "onion"], stepInstructions: ["Fry."] });
    expect((await translateRecipe(recipe, keyClaude("k")))?.ingredientNames).toEqual(["cream", "onion"]);
  });

  it("rejects mismatched lengths instead of shifting names out of place", async () => {
    reply({ title: "Cream sauce", description: "d", ingredientNames: ["cream"], stepInstructions: ["Fry."] });
    expect(await translateRecipe(recipe, keyClaude("k"))).toBeNull();
    reply({ title: "Cream sauce", description: "d", ingredientNames: ["cream", "onion"], stepInstructions: [] });
    expect(await translateRecipe(recipe, keyClaude("k"))).toBeNull();
  });

  it("rejects non-string entries", async () => {
    reply({ title: "x", description: "d", ingredientNames: ["cream", 5], stepInstructions: ["Fry."] });
    expect(await translateRecipe(recipe, keyClaude("k"))).toBeNull();
  });

  it("scales max_tokens with recipe size", async () => {
    const f = vi.fn(async () => ({ ok: true, json: async () => ({ content: [{ text: "{}" }] }) }));
    vi.stubGlobal("fetch", f);
    const big = { ...recipe, steps: Array.from({ length: 30 }, () => ({ instruction: "Stek lök och grädde i en stor panna länge. ".repeat(6) })) };
    await translateRecipe(big, keyClaude("k"));
    const sent = JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    expect(sent.max_tokens).toBeGreaterThan(1500);
    expect(sent.max_tokens).toBeLessThanOrEqual(6000);
  });
});

import { extractDurationSeconds, extractTemperatureC, withStepSignals, formatTemperature } from "@/lib/stepSignals";

describe("step signals (timers + temperatures from text)", () => {
  it("reads durations in the common phrasings", () => {
    expect(extractDurationSeconds("Bake for 20 minutes until golden.")).toBe(1200);
    expect(extractDurationSeconds("Simmer 10 min.")).toBe(600);
    expect(extractDurationSeconds("Whisk for 30 seconds")).toBe(30);
    expect(extractDurationSeconds("Rest 1 hour")).toBe(3600);
    expect(extractDurationSeconds("Bake 1 hour 15 minutes")).toBe(4500);
    expect(extractDurationSeconds("Cook 1.5 hours")).toBe(5400);
    expect(extractDurationSeconds("Koka i 15 minuter")).toBe(900);
    expect(extractDurationSeconds("Backen Sie 25 Minuten")).toBe(1500);
  });

  it("uses the lower bound of a range", () => {
    expect(extractDurationSeconds("Roast 25–30 minutes")).toBe(1500);
    expect(extractDurationSeconds("Bake 10 to 12 min")).toBe(600);
  });

  it("ignores things that are not countdowns", () => {
    expect(extractDurationSeconds("Stir until thickened.")).toBeUndefined();
    expect(extractDurationSeconds("Make ahead up to 3 days")).toBeUndefined();
    expect(extractDurationSeconds("Add 200 g flour")).toBeUndefined();
    expect(extractDurationSeconds("Serves 4 hungry people")).toBeUndefined();
    expect(extractDurationSeconds("Marinate for 24 hours")).toBeUndefined(); // > 12 h is not a countdown
    expect(extractDurationSeconds("Use a 9x13 inch pan")).toBeUndefined();
  });

  it("reads temperatures and converts °F and gas marks", () => {
    expect(extractTemperatureC("Preheat the oven to 180°C.")).toBe(180);
    expect(extractTemperatureC("Bake at 350°F")).toBe(177);
    expect(extractTemperatureC("Roast at 200 °C (fan 180 °C)")).toBe(200);
    expect(extractTemperatureC("Heat oven to 425 degrees F")).toBe(218);
    expect(extractTemperatureC("Bake at gas mark 4")).toBe(180);
    expect(extractTemperatureC("Bake at 180-200°C")).toBe(180); // lower bound
    expect(extractTemperatureC("Bake at 350 F")).toBeUndefined(); // bare " F" is too ambiguous without a degree sign
  });

  it("rejects implausible temperatures", () => {
    expect(extractTemperatureC("Chill to 5°C")).toBeUndefined();
    expect(extractTemperatureC("Heat to 900°C")).toBeUndefined();
  });

  it("fills missing fields without overwriting existing ones", () => {
    const base: CookingStep = { id: "s", order: 1, shortLabel: "s", instruction: "Bake 20 minutes at 180°C." };
    const filled = withStepSignals(base);
    expect(filled.durationSeconds).toBe(1200);
    expect(filled.temperature).toBe(180);
    const kept = withStepSignals({ ...base, durationSeconds: 60, temperature: 100 });
    expect(kept.durationSeconds).toBe(60);
    expect(kept.temperature).toBe(100);
    expect(withStepSignals(kept)).toBe(kept);
    const none = { ...base, instruction: "Stir." };
    expect(withStepSignals(none)).toBe(none);
  });

  it("formats per unit system", () => {
    expect(formatTemperature(180, "metric")).toBe("180°C");
    expect(formatTemperature(180, "imperial")).toBe("356°F");
  });
});

import { renderBlocks, fetchNotionPageData } from "@/lib/notionImport";

describe("Notion import", () => {
  const rt = (s: string) => [[s]] as [string][];
  const block = (id: string, type: string, title?: string, extra: Record<string, unknown> = {}) =>
    ({ value: { value: { id, type, ...(title !== undefined ? { properties: { title: rt(title) } } : {}), ...extra } } });

  it("renders tables row by row, in column order", () => {
    const blocks: Record<string, any> = { // eslint-disable-line @typescript-eslint/no-explicit-any
      page: block("page", "page", "Pancakes", { content: ["h", "t"] }),
      h: block("h", "header", "Ingredients"),
      t: block("t", "table", undefined, { content: ["r1", "r2"], format: { table_block_column_order: ["b", "a"] } }),
      r1: { value: { value: { id: "r1", type: "table_row", properties: { a: rt("flour"), b: rt("200 g") } } } },
      r2: { value: { value: { id: "r2", type: "table_row", properties: { a: rt("milk"), b: rt("3 dl") } } } },
    };
    const { text } = renderBlocks("page", blocks);
    expect(text).toContain("- 200 g | flour");
    expect(text).toContain("- 3 dl | milk");
  });

  it("keeps numbering through nested blocks", () => {
    const blocks: Record<string, any> = { // eslint-disable-line @typescript-eslint/no-explicit-any
      page: block("page", "page", "Soup", { content: ["s1", "s2", "s3"] }),
      s1: block("s1", "numbered_list", "Chop onions", { content: ["n1"] }),
      n1: block("n1", "bulleted_list", "use a sharp knife"),
      s2: block("s2", "numbered_list", "Fry"),
      s3: block("s3", "numbered_list", "Simmer"),
    };
    const lines = renderBlocks("page", blocks).text.split("\n");
    expect(lines.filter((l) => /^\d+\./.test(l))).toEqual(["1. Chop onions", "2. Fry", "3. Simmer"]);
  });

  it("restarts numbering after a break in the list", () => {
    const blocks: Record<string, any> = { // eslint-disable-line @typescript-eslint/no-explicit-any
      page: block("page", "page", "x", { content: ["a", "b", "p", "c"] }),
      a: block("a", "numbered_list", "one"), b: block("b", "numbered_list", "two"),
      p: block("p", "text", "Then:"), c: block("c", "numbered_list", "again"),
    };
    expect(renderBlocks("page", blocks).text.split("\n").filter((l) => /^\d+\./.test(l))).toEqual(["1. one", "2. two", "1. again"]);
  });

  it("follows the cursor across chunks and merges blocks", async () => {
    const chunks = [
      { cursor: { stack: [["more"]] }, recordMap: { block: { page: block("page", "page", "Long", { content: ["a", "b"] }), a: block("a", "text", "first part") } } },
      { cursor: { stack: [] }, recordMap: { block: { b: block("b", "text", "second part") } } },
    ];
    let n = 0;
    const bodies: any[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
    const fake = (async (_u: unknown, init: { body: string }) => {
      bodies.push(JSON.parse(init.body));
      return { ok: true, json: async () => chunks[n++] };
    }) as unknown as typeof fetch;
    const data = await fetchNotionPageData("page", fake);
    expect(data?.text).toContain("first part");
    expect(data?.text).toContain("second part");
    expect(bodies.map((b) => b.chunkNumber)).toEqual([0, 1]);
    expect(bodies[1].cursor).toEqual({ stack: [["more"]] });
  });

  it("stops when a chunk adds nothing (no infinite loop) and keeps earlier chunks if a later one fails", async () => {
    const same = { cursor: { stack: [["x"]] }, recordMap: { block: { page: block("page", "page", "P", { content: ["a"] }), a: block("a", "text", "hello") } } };
    let calls = 0;
    const looping = (async () => { calls++; return { ok: true, json: async () => same }; }) as unknown as typeof fetch;
    expect((await fetchNotionPageData("page", looping))?.text).toContain("hello");
    expect(calls).toBe(2);

    let k = 0;
    const flaky = (async () => { if (k++ === 0) return { ok: true, json: async () => same }; throw new Error("net"); }) as unknown as typeof fetch;
    expect((await fetchNotionPageData("page", flaky))?.text).toContain("hello");
  });

  it("returns null when the first chunk fails", async () => {
    const down = (async () => { throw new Error("net"); }) as unknown as typeof fetch;
    expect(await fetchNotionPageData("page", down)).toBeNull();
  });
});

import { parseThermomixNotation, reconcileThermomix } from "@/lib/thermomixNotation";
import { sanitizeThermomixItem } from "@/lib/recipeEnrichment";
import type { ThermomixStep } from "@/types/recipe";

describe("Thermomix notation + model", () => {
  it("reads Cookidoo-style settings", () => {
    expect(parseThermomixNotation("Chop 10 sec/speed 7.")).toEqual({ speed: 7, timeSeconds: 10 });
    expect(parseThermomixNotation("Cook 5 min/100°C/speed 1.")).toEqual({ speed: 1, tempC: 100, timeSeconds: 300 });
    expect(parseThermomixNotation("Steam 20 min/Varoma/speed 2")).toMatchObject({ tempC: "Varoma", speed: 2, timeSeconds: 1200 });
    expect(parseThermomixNotation("Cook 1 min 30 sec/90°C/reverse/speed 1")).toMatchObject({ timeSeconds: 90, reverse: true, tempC: 90 });
    expect(parseThermomixNotation("Mix 3 sec/speed 0.5")).toMatchObject({ speed: 0.5 });
    expect(parseThermomixNotation("Knead 2 min/dough mode")).toMatchObject({ dough: true, timeSeconds: 120 });
    expect(parseThermomixNotation("Pulse 1 sec/Turbo")).toMatchObject({ turbo: true, speed: 10 });
  });

  it("detects accessories and the open measuring cup", () => {
    const p = parseThermomixNotation("Place the simmering basket in. Cook 10 min/100°C/speed 3 without measuring cup.");
    expect(p?.accessories).toEqual(["simmering-basket"]);
    expect(p?.noCup).toBe(true);
    expect(parseThermomixNotation("Fill the Varoma tray with fish. Cook 20 min/Varoma/speed 1")?.accessories).toEqual(["varoma-tray"]);
    expect(parseThermomixNotation("Insert the butterfly. Whip 3 min/speed 4")?.accessories).toEqual(["butterfly"]);
  });

  it("returns null when the text states no machine settings", () => {
    expect(parseThermomixNotation("Chop the onions finely.")).toBeNull();
    expect(parseThermomixNotation("")).toBeNull();
  });

  const ai: ThermomixStep = { speed: 4, tempC: 100, timeSeconds: 30, instruction: "x" };

  it("explicit text beats the model's numbers and is not flagged inferred", () => {
    const r = reconcileThermomix(ai, "Cook 5 min/90°C/speed 1.");
    expect(r).toMatchObject({ speed: 1, tempC: 90, timeSeconds: 300, inferred: false });
  });

  it("flags AI-invented settings as inferred", () => {
    expect(reconcileThermomix(ai, "Simmer the sauce until thick.").inferred).toBe(true);
    expect(reconcileThermomix(ai, "Blend on speed 5.").inferred).toBe(true); // no time stated
  });

  it("sanitize accepts the new fields and rejects bad ones", () => {
    const ok = sanitizeThermomixItem({ stepNumber: 1, speed: 0.5, tempC: 90, timeSeconds: 60, reverse: true, accessories: ["simmering-basket", "bogus"], noCup: true, turbo: "yes" }, 3);
    expect(ok?.step).toMatchObject({ speed: 0.5, reverse: true, noCup: true, accessories: ["simmering-basket"] });
    expect(ok?.step.turbo).toBeUndefined();
    expect(sanitizeThermomixItem({ stepNumber: 1, speed: 2.5, tempC: 0, timeSeconds: 10 }, 3)).toBeNull();
    expect(sanitizeThermomixItem({ stepNumber: 1, speed: 11, tempC: 0, timeSeconds: 10 }, 3)).toBeNull();
  });
});

import { normalizeForMatch, cleanForPantry } from "@/lib/ingredientUtils";

describe("pantry matching keeps identity-bearing words", () => {
  it("ground beef is not beef; roasted red peppers are not fresh peppers", () => {
    expect(normalizeForMatch("ground beef")).toBe("ground beef");
    expect(normalizeForMatch("Ground turkey, browned")).toBe("ground turkey");
    expect(normalizeForMatch("roasted red peppers (jarred)")).toBe("roasted red pepper");
    expect(normalizeForMatch("beef")).not.toBe(normalizeForMatch("ground beef"));
  });

  it("keeps ground spices, canned and toasted products apart from the plain ingredient", () => {
    for (const name of ["ground coriander", "ground ginger", "ground almonds", "crushed tomatoes", "chopped tomatoes", "toasted sesame oil", "shredded coconut", "crushed red pepper"]) {
      expect(normalizeForMatch(name)).not.toBe(normalizeForMatch(name.replace(/^(ground|crushed|chopped|toasted|shredded) /, "")));
    }
    expect(normalizeForMatch("minced beef")).toBe(normalizeForMatch("ground beef"));
    expect(cleanForPantry("finely crushed tomatoes")).toBe("Crushed tomatoes");
    expect(normalizeForMatch("tomatoes, chopped")).toBe("tomato");
  });

  it("still strips genuine prep words", () => {
    expect(normalizeForMatch("freshly ground black pepper")).toBe("black pepper");
    expect(normalizeForMatch("ground cinnamon")).toBe("cinnamon");
    expect(normalizeForMatch("roasted almonds")).toBe("almond");
    expect(normalizeForMatch("garlic, minced")).toBe("garlic");
    expect(normalizeForMatch("melted butter")).toBe("butter");
    expect(cleanForPantry("finely chopped onion")).toBe("Onion");
    expect(cleanForPantry("ground pork")).toBe("Ground pork");
  });
});

describe("Thermomix special modes", () => {
  it("parses slow cook / sous vide with hours-long times", () => {
    expect(parseThermomixNotation("Slow cook 4 hours/90°C/speed 1")).toMatchObject({ mode: "slow-cook", timeSeconds: 14400, tempC: 90, speed: 1 });
    expect(parseThermomixNotation("Sous vide 2 h/60°C")).toMatchObject({ mode: "sous-vide", timeSeconds: 7200, tempC: 60 });
    expect(parseThermomixNotation("Use Thermo-serve mode to keep warm")).toMatchObject({ mode: "thermo-serve" });
  });

  it("ordinary steps still cap at 3 h", () => {
    expect(parseThermomixNotation("Cook 5 hours/100°C/speed 1")?.timeSeconds).toBeUndefined();
  });

  it("sanitize allows long times only with a long-run mode", () => {
    expect(sanitizeThermomixItem({ stepNumber: 1, speed: 1, tempC: 80, timeSeconds: 14400, mode: "slow-cook" }, 2)?.step.mode).toBe("slow-cook");
    expect(sanitizeThermomixItem({ stepNumber: 1, speed: 1, tempC: 80, timeSeconds: 14400 }, 2)).toBeNull();
    expect(sanitizeThermomixItem({ stepNumber: 1, speed: 1, tempC: 80, timeSeconds: 100000, mode: "slow-cook" }, 2)).toBeNull();
    expect(sanitizeThermomixItem({ stepNumber: 1, speed: 1, tempC: 80, timeSeconds: 60, mode: "bogus" }, 2)?.step.mode).toBeUndefined();
  });
});


import { decodeEntities } from "@/lib/htmlEntities";
import { parseRecipeFromHtml } from "@/lib/parseJsonLd";

describe("HTML entities in scraped text", () => {
  it("decodes quotes, apostrophes and common named/numeric entities", () => {
    expect(decodeEntities("&quot;I pat the spices&quot; /Tommy Myllym&auml;ki")).toBe('"I pat the spices" /Tommy Myllymäki');
    expect(decodeEntities("Tom &amp; Jerry&#8217;s &#x26; co")).toBe("Tom & Jerry\u2019s & co");
    expect(decodeEntities("200&deg;C &ndash; 10 min&hellip;")).toBe("200°C – 10 min…");
  });
  it("handles double-escaped text once more, but not endlessly or wrongly", () => {
    expect(decodeEntities("&amp;quot;hi&amp;quot;")).toBe('"hi"');
    expect(decodeEntities("a &amp;lt; b")).toBe("a < b");
    expect(decodeEntities("fish &amp; chips")).toBe("fish & chips");
  });
  it("leaves unknown entities and plain text alone", () => {
    expect(decodeEntities("no entities here")).toBe("no entities here");
    expect(decodeEntities("&notanentity; stays")).toBe("&notanentity; stays");
    expect(decodeEntities("AT&T and R&D")).toBe("AT&T and R&D");
  });
  it("parseRecipeFromHtml decodes description, title and author", () => {
    const ld = JSON.stringify({ "@context": "https://schema.org", "@type": "Recipe", name: "Salmon &amp; spice", description: "&quot;I pat the spices into the raw salmon.&quot; /Tommy", author: { "@type": "Person", name: "Tommy Myllym&auml;ki" }, recipeIngredient: ["1 salmon"], recipeInstructions: ["Fry it."] });
    const r = parseRecipeFromHtml(`<html><head><script type="application/ld+json">${ld}</script></head></html>`, "https://example.com/r", "t1");
    expect(r?.title).toBe("Salmon & spice");
    expect(r?.description).toBe('"I pat the spices into the raw salmon." /Tommy');
    expect(r?.authorName).toBe("Tommy Myllymäki");
  });
});

import { normalizeRecipeText } from "@/lib/syncNormalize";

describe("entity clean-up of stored recipes and attribute URLs", () => {
  it("decodes an og:image attribute URL's query string", () => {
    expect(decodeEntities("https://cdn.example.com/p.jpg?w=800&amp;h=600&amp;q=80")).toBe("https://cdn.example.com/p.jpg?w=800&h=600&q=80");
  });
  it("normalizeRecipeText fixes title/description/author/notes and keeps untouched recipes identical", () => {
    const clean = { id: "a", title: "Soup", description: "Fine", authorName: "Cook" };
    const dirty = { id: "b", title: "Fish &amp; chips", description: "&quot;Crisp&quot;", authorName: "M&auml;ki", chefNotes: "Use &frac12; tsp", steps: [1] };
    const [a, b] = normalizeRecipeText<typeof dirty & typeof clean>([clean, dirty]);
    expect(a).toBe(clean); // same object — no needless re-render / rewrite
    expect(b).toMatchObject({ id: "b", title: "Fish & chips", description: '"Crisp"', authorName: "Mäki", chefNotes: "Use ½ tsp", steps: [1] });
    expect(b).not.toBe(dirty);
  });
  it("normalizeRecipeText drops non-objects and tolerates missing fields", () => {
    expect(normalizeRecipeText<{ id: string; title?: string }>(["x", null, 3, { id: "ok" }] as unknown[])).toEqual([{ id: "ok" }]);
  });
});

import { swapIngredient } from "@/lib/ingredientSwap";

describe("ingredient substitution (F-12b)", () => {
  const mkIng = (id: string, name: string, extra: Partial<Ingredient> = {}): Ingredient => ({ id, name, quantity: 500, unit: "g", ...extra });
  const recipe = { id: "r1", ingredients: [mkIng("a", "ground pork"), mkIng("b", "fish sauce")], editedFields: undefined } as unknown as Recipe;

  it("renames in place, keeps quantity/unit, matches the row's casing and marks ingredients edited", () => {
    const p = swapIngredient(recipe, "a", { name: "Ground chicken", ratio: "1:1", note: "Leaner." })!;
    expect(p.ingredients[0]).toMatchObject({ id: "a", name: "ground chicken", quantity: 500, unit: "g", substitution: { from: "ground pork", note: "Leaner." } });
    expect(p.ingredients[0].substitution?.ratio).toBeUndefined(); // "1:1" is not worth showing
    expect(p.ingredients[1]).toBe(recipe.ingredients[1]);
    expect(p.editedFields).toEqual(["ingredients"]);
  });
  it("keeps a non-1:1 ratio for display and keeps the ORIGINAL name across repeated swaps", () => {
    const first = swapIngredient(recipe, "a", { name: "Crumbled tofu (firm)", ratio: "¾ cup per 500g", note: "" })!;
    expect(first.ingredients[0].substitution).toEqual({ from: "ground pork", ratio: "¾ cup per 500g" });
    const second = swapIngredient({ ...recipe, ingredients: first.ingredients, editedFields: first.editedFields } as Recipe, "a", { name: "Ground turkey", ratio: "1:1", note: "" })!;
    expect(second.ingredients[0].substitution?.from).toBe("ground pork");
    expect(second.editedFields).toEqual(["ingredients"]);
  });
  it("does not lower-case acronyms/proper starts and returns null for unknown ids", () => {
    expect(swapIngredient(recipe, "b", { name: "MSG", ratio: "", note: "" })!.ingredients[1].name).toBe("MSG");
    expect(swapIngredient(recipe, "zzz", { name: "x", ratio: "", note: "" })).toBeNull();
  });
  it("a swapped ingredient still attaches to steps that use its original name", () => {
    const swapped = swapIngredient(recipe, "a", { name: "Ground chicken", ratio: "1:1", note: "" })!.ingredients;
    const match = buildStepMatcher(swapped);
    expect(match("Brown the ground pork in a hot pan").map(i => i.id)).toContain("a");
    expect(match("Stir in the ground chicken").map(i => i.id)).toContain("a");
    expect(match("Add the fish sauce").map(i => i.id)).toEqual(["b"]);
  });
});

import { pickFeatured } from "@/lib/rankRecipes";

describe("homepage highlight rotation", () => {
  const list = ["a", "b", "c", "d", "e", "f", "g"].map((id) => ({ id }) as Recipe);
  const day = (d: number, h = 12) => new Date(2026, 11, d, h);

  it("is stable within a day, changes the next, and only uses the top 5", () => {
    expect(pickFeatured(list, [], day(21, 0))).toBe(pickFeatured(list, [], day(21, 23)));
    const week = [21, 22, 23, 24, 25].map((d) => pickFeatured(list, [], day(d))!.id);
    expect(week.slice().sort()).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("skips recently cooked, but still shows something if all were", () => {
    const cooked = (id: string) => ({ recipeId: id, wantToCook: false, cookedAt: [day(20).toISOString()] });
    for (const d of [21, 22]) expect(pickFeatured(list.slice(0, 2), [cooked("a")], day(d))!.id).toBe("b");
    expect(pickFeatured(list.slice(0, 1), [cooked("a")], day(21))!.id).toBe("a");
    expect(pickFeatured([], [], day(21))).toBeNull();
  });
});

describe("resuming in another order", () => {
  it("returns to the same step, not the same position", () => {
    const map = new Map<string, string>();
    const store = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
    saveSession("r1", { stepIndex: 1, timers: {}, order: [0, 2, 3, 1] }, 1000, store); // on step 3 as written
    expect(loadSession("r1", [0, 1, 2, 3], 2000, store)!.stepIndex).toBe(2);
    expect(loadSession("r1", [0, 2, 3, 1], 2000, store)!.stepIndex).toBe(1);
  });
});
