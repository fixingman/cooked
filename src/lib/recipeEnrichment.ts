import { goalPromptLine } from "@/lib/goals";
import { reconcileThermomix } from "@/lib/thermomixNotation";
import type { CookingStep, DietaryTag, MealTime, ThermomixAccessory, ThermomixMode, ThermomixStep } from "@/types/recipe";
import { logUsage } from "@/lib/aiUsage";
import { sanitizeFacts, type StepFact } from "@/lib/cookPlan";

const TYPE_TAGS = ["soup", "pasta", "bake", "salad", "freezable"] as const;

const API_BASE = "https://api.anthropic.com/v1/messages";
const HEADERS = (key: string) => ({
  "x-api-key": key,
  "anthropic-version": "2023-06-01",
  "content-type": "application/json",
});

// Detects non-English content by checking for diacritics common in European languages
// but rare in English. Free, instant — only fires the translation call when needed.
//
// Accented words that are normal in ENGLISH recipes (jalapeño, crème fraîche, sauté, purée…) are
// stripped first — otherwise "Jalapeño Poppers" would trigger a paid translation call that can
// reword the user's English recipe and eats into the 30s function budget.
const ENGLISH_ACCENTED_WORDS = new RegExp(
  String.raw`(?<![\p{L}])(?:jalape[ñn]os?|cr[èe]me|fra[îi]che|saut[ée](?:ed|s|ing)?|pur[ée]e(?:d|s)?|caf[ée]s?|p[âa]t[ée]s?|flamb[ée](?:ed)?|souffl[ée]s?|ros[ée]|entr[ée]es?|br[ûu]l[ée]e|gruy[èe]re|ch[èe]vre|proven[çc]al(?:e)?|fa[çc]on|pi[ñn]a|a[çc]a[íi]|cr[êe]pes?|m[ée]lange|d[ée]j[àa]|touch[ée]|fianc[ée]|r[ée]moulade|roul[ée]|ni[çc]oise|bearnaise|b[ée]chamel|vol-au-vent|[àa] la|au gratin|ma[îi]tre d|pi[ñn]ata)(?![\p{L}])`,
  "giu",
);

export function looksNonEnglish(recipe: { title: string; ingredients: { name: string }[] }): boolean {
  const sample = (recipe.title + " " + recipe.ingredients.slice(0, 6).map(i => i.name).join(" "))
    .replace(ENGLISH_ACCENTED_WORDS, " ");
  return /[åäöéèêëàâùûôîïçüßñøæœğşı]/i.test(sample);
}

export async function translateRecipe(
  recipe: {
    title: string;
    description: string;
    ingredients: { name: string }[];
    steps: { instruction: string }[];
    chefNotes?: string;
  },
  apiKey: string,
  { timeoutMs = 12_000 }: { timeoutMs?: number } = {},
): Promise<{
  title: string;
  description: string;
  ingredientNames: string[];
  stepInstructions: string[];
  chefNotes?: string;
} | null> {
  const payload = {
    title: recipe.title,
    description: recipe.description,
    ingredientNames: recipe.ingredients.map(i => i.name),
    stepInstructions: recipe.steps.map(s => s.instruction),
    ...(recipe.chefNotes ? { chefNotes: recipe.chefNotes } : {}),
  };

  const prompt = `Translate the following recipe fields to English. Keep ingredient quantities and units as-is (e.g. "2 dl" stays "2 dl"). Return ONLY a JSON object with the same structure.

${JSON.stringify(payload, null, 2)}

Return ONLY valid JSON matching the input structure exactly.`;

  try {
    const res = await fetch(API_BASE, {
      method: "POST",
      headers: HEADERS(apiKey),
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        // Scale with the recipe: a fixed 1500 truncated long recipes mid-JSON → parse failure →
        // silently untranslated. ~1 token per 3 chars of output, with headroom, capped.
        max_tokens: Math.min(6000, Math.max(1500, Math.ceil(JSON.stringify(payload).length / 2))),
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = await res.json();
    logUsage("translate", data);
    const text = (data?.content?.[0]?.text as string | undefined) ?? "";
    const raw = text.match(/\{[\s\S]+\}/)?.[0] ?? text.trim();
    const json = JSON.parse(raw);
    if (!json.title || !Array.isArray(json.ingredientNames) || !Array.isArray(json.stepInstructions)) return null;
    // Positional merge below — a list of a different length would shift every name after the gap.
    if (json.ingredientNames.length !== recipe.ingredients.length ||
        json.stepInstructions.length !== recipe.steps.length) return null;
    if (![...json.ingredientNames, ...json.stepInstructions].every((v: unknown) => typeof v === "string")) return null;
    return {
      title: json.title,
      description: json.description ?? recipe.description,
      ingredientNames: json.ingredientNames,
      stepInstructions: json.stepInstructions,
      chefNotes: typeof json.chefNotes === "string" ? json.chefNotes : undefined,
    };
  } catch {
    return null;
  }
}

export async function estimateTimeSplit(
  recipe: { title: string; steps: { instruction: string }[] },
  totalTimeMinutes: number,
  apiKey: string,
): Promise<{ prepTimeMinutes: number; cookTimeMinutes: number } | null> {
  const prompt = `Recipe: "${recipe.title}" — total time ${totalTimeMinutes} min, ${recipe.steps.length} steps.
Estimate prep time vs cook/bake time. Return ONLY JSON: {"prepTimeMinutes": number, "cookTimeMinutes": number}
Both must sum close to ${totalTimeMinutes}. Use multiples of 5.`;

  try {
    const res = await fetch(API_BASE, {
      method: "POST",
      headers: HEADERS(apiKey),
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 50,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    logUsage("time-split", data);
    const text = (data?.content?.[0]?.text as string | undefined) ?? "";
    const raw = text.match(/\{[\s\S]+\}/)?.[0] ?? text.trim();
    const json = JSON.parse(raw);
    const prep = typeof json.prepTimeMinutes === "number" ? Math.round(json.prepTimeMinutes) : null;
    const cook = typeof json.cookTimeMinutes === "number" ? Math.round(json.cookTimeMinutes) : null;
    if (prep !== null && cook !== null && prep >= 0 && cook >= 0) {
      return { prepTimeMinutes: prep, cookTimeMinutes: cook };
    }
    return null;
  } catch {
    return null;
  }
}

export async function estimateAllTimes(
  recipe: { title: string; servings: number; ingredients: { name: string }[]; steps: { instruction: string }[] },
  apiKey: string,
): Promise<{ prepTimeMinutes: number; cookTimeMinutes: number; totalTimeMinutes: number } | null> {
  const prompt = `Estimate realistic home-cooking prep and cook times for this recipe.
Title: "${recipe.title}"
Ingredients: ${recipe.ingredients.length}
Steps: ${recipe.steps.length}
Serves: ${recipe.servings}

Return ONLY JSON: {"prepTimeMinutes": number, "cookTimeMinutes": number, "totalTimeMinutes": number}
Use multiples of 5. totalTimeMinutes should equal prep + cook (plus any passive time like resting/chilling if applicable).`;

  try {
    const res = await fetch(API_BASE, {
      method: "POST",
      headers: HEADERS(apiKey),
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 64,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    logUsage("times", data);
    const text = (data?.content?.[0]?.text as string | undefined) ?? "";
    const raw = text.match(/\{[\s\S]+\}/)?.[0] ?? text.trim();
    const json = JSON.parse(raw);
    const prep = typeof json.prepTimeMinutes === "number" ? Math.round(json.prepTimeMinutes) : null;
    const cook = typeof json.cookTimeMinutes === "number" ? Math.round(json.cookTimeMinutes) : null;
    const total = typeof json.totalTimeMinutes === "number" ? Math.round(json.totalTimeMinutes) : null;
    if (prep !== null && cook !== null && total !== null && prep >= 0 && cook >= 0 && total > 0) {
      return { prepTimeMinutes: prep, cookTimeMinutes: cook, totalTimeMinutes: total };
    }
    return null;
  } catch {
    return null;
  }
}

export async function estimateNutrition(
  recipe: { title: string; servings: number; ingredients: { quantity: number; unit: string; name: string }[] },
  apiKey: string,
): Promise<{ calories?: number; protein?: number; fat?: number; carbs?: number; fiber?: number; sugar?: number; sodium?: number; saturatedFat?: number; cholesterol?: number; transFat?: number; servings?: number }> {
  const ingredientList = recipe.ingredients
    .map(i => `${i.quantity > 0 ? i.quantity : ""} ${i.unit} ${i.name}`.trim())
    .join(", ");

  const unknownServings = recipe.servings <= 0;
  const servingsLine = unknownServings
    ? `Servings: unknown — estimate how many servings this recipe makes`
    : `Servings: ${recipe.servings}`;
  const extraField = unknownServings
    ? `, "servings": number`
    : "";

  const prompt = `Estimate nutrition per serving for this recipe.
Title: ${recipe.title}
${servingsLine}
Ingredients: ${ingredientList}

Return ONLY a JSON object with numeric values per serving (integers except transFat which can be a decimal):
{"calories": number, "protein": number, "fat": number, "carbs": number, "fiber": number, "sugar": number, "sodium": number, "saturatedFat": number, "cholesterol": number, "transFat": number${extraField}}
Use 0 for transFat if negligible. sodium is in mg, cholesterol is in mg, all others in g except calories in kcal.`;

  try {
    const res = await fetch(API_BASE, {
      method: "POST",
      headers: HEADERS(apiKey),
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 160,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return {};
    const data = await res.json();
    logUsage("nutrition", data);
    const text = (data?.content?.[0]?.text as string | undefined) ?? "";
    const raw = text.match(/\{[\s\S]+\}/)?.[0] ?? text.trim();
    const json = JSON.parse(raw);
    const num = (k: string) => (typeof json[k] === "number" && json[k] > 0 ? Math.round(json[k]) : undefined);
    const dec = (k: string) => (typeof json[k] === "number" && json[k] > 0 ? Math.round(json[k] * 10) / 10 : undefined);
    return {
      calories: num("calories"), protein: num("protein"), fat: num("fat"),
      carbs: num("carbs"), fiber: num("fiber"), sugar: num("sugar"),
      sodium: num("sodium"), saturatedFat: num("saturatedFat"),
      cholesterol: num("cholesterol"), transFat: dec("transFat"),
      ...(unknownServings && num("servings") ? { servings: num("servings") } : {}),
    };
  } catch {
    return {};
  }
}

// Sentinel: distinguishes "Claude found no TM steps" (null) from API/parse error (throws).
export async function generateThermomixSteps(
  steps: CookingStep[],
  apiKey: string,
  { timeoutMs = 20_000 }: { timeoutMs?: number } = {},
): Promise<CookingStep[] | null> {
  if (steps.length === 0) return null;

  const stepLines = steps.map((s, i) => `${i + 1}. ${s.instruction}`).join("\n");

  const prompt = `You are adapting a recipe for the Thermomix TM6. For each numbered step below, provide Thermomix parameters if the step involves any mechanical or thermal operation: mixing, blending, chopping, cooking, steaming, sautéing, emulsifying, kneading. Skip ONLY steps that are purely manual with no machine equivalent: plating, resting, marinating, chilling, seasoning to taste, serving.

If a step already describes a Thermomix operation (e.g. "Blend 10 sec/speed 7" or "Cook 5 min/100°C/speed 1"), extract the parameters directly from the text — do not skip it.

Steps:
${stepLines}

Return ONLY a JSON array for steps that CAN use the Thermomix:
[
  {
    "stepNumber": 1,
    "speed": 0,
    "tempC": 0,
    "timeSeconds": 0,
    "instruction": "Thermomix-specific instruction",
    "label": "one word e.g. Blend/Simmer/Steam/Chop/Sauté",
    "reverse": false,
    "turbo": false,
    "dough": false,
    "noCup": false,
    "accessories": []
  }
]

Optional fields — include them ONLY when the step genuinely needs them, otherwise omit:
"reverse": true for gentle stirring that must not cut (counter-clockwise blade); "turbo": true for Turbo pulses (then speed 10); "dough": true for Dough/kneading mode; "noCup": true when the measuring cup must be removed (reducing, steam escape); "accessories": any of "simmering-basket", "varoma-tray", "butterfly"; "mode": "slow-cook" or "sous-vide" for hours-long low-temperature cooking (timeSeconds may then be up to 12 h), "thermo-serve" for keeping food warm.

Speed guide: 0.5=spoon/stir speed (gentle, with reverse for chunky food), 0=no mixing (heat only), 1=gentle stir, 3=mix, 5=blend, 7=chop, 10=crush.
tempC guide: 0=no heat, 37-100=cooking, "Varoma"=steaming (~115°C).
timeSeconds: extract from text (e.g. "5 sec" → 5, "2 min" → 120). Use 30 if unspecified but the step clearly uses the machine.
Return [] only if truly no steps involve the Thermomix.`;

  const res = await fetch(API_BASE, {
    method: "POST",
    headers: HEADERS(apiKey),
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 2048,
      messages: [{ role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Claude API error ${res.status}`);
  const data = await res.json();
  logUsage("thermomix", data);
  const text = (data?.content?.[0]?.text as string | undefined) ?? "";
  const raw = text.match(/\[[\s\S]*\]/)?.[0] ?? text.trim();
  const items: unknown = JSON.parse(raw);
  if (!Array.isArray(items) || items.length === 0) return null;

  // Never trust model output: validate every field so a bad value (speed 15, "100C", "2 min",
  // a null element) is dropped here instead of reaching the cook-mode panel and timer.
  const byIndex = new Map<number, ThermomixStep>();
  for (const raw of items as unknown[]) {
    const tm = sanitizeThermomixItem(raw, steps.length);
    if (tm && !byIndex.has(tm.index)) byIndex.set(tm.index, tm.step);
  }
  const updated = steps.map((s, i) => {
    const tm = byIndex.get(i);
    if (!tm) return s;
    // Settings the original text states explicitly beat the model's numbers; the rest is flagged `inferred`.
    const adapted = reconcileThermomix({ ...tm, instruction: tm.instruction || s.instruction }, s.instruction);
    return { ...s, thermomix: adapted };
  });
  if (!updated.some(s => s.thermomix)) return null;
  return updated;
}

/** Thermomix TM6 limits: speed 0–10, 37–120°C (or Varoma), up to 3 h. Returns null for anything else. */
export function sanitizeThermomixItem(
  raw: unknown,
  stepCount: number,
): { index: number; step: ThermomixStep } | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const num = (v: unknown): number => {
    if (typeof v === "number") return v;
    if (typeof v === "string" && /^\s*\d+(?:[.,]\d+)?\s*(?:°?\s*c)?\s*$/i.test(v)) return parseFloat(v.replace(",", "."));
    return NaN;
  };

  const stepNumber = num(o.stepNumber);
  if (!Number.isInteger(stepNumber) || stepNumber < 1 || stepNumber > stepCount) return null;

  const speed = num(o.speed);
  if (!Number.isFinite(speed) || speed < 0 || speed > 10) return null;
  if (!Number.isInteger(speed) && speed !== 0.5) return null; // TM speeds: 0.5, then whole steps 1–10

  let tempC: number | "Varoma";
  if (typeof o.tempC === "string" && /^\s*varoma\s*$/i.test(o.tempC)) tempC = "Varoma";
  else {
    const t = num(o.tempC);
    if (!Number.isFinite(t) || !(t === 0 || (t >= 37 && t <= 120))) return null;
    tempC = t;
  }

  const mode: ThermomixMode | undefined =
    o.mode === "slow-cook" || o.mode === "sous-vide" || o.mode === "thermo-serve" ? o.mode : undefined;
  const longRun = mode === "slow-cook" || mode === "sous-vide";
  const timeSeconds = num(o.timeSeconds);
  if (!Number.isFinite(timeSeconds) || timeSeconds < 0 || timeSeconds > (longRun ? 43_200 : 10_800)) return null;

  return {
    index: stepNumber - 1,
    step: {
      speed,
      tempC,
      timeSeconds: Math.round(timeSeconds),
      instruction: typeof o.instruction === "string" ? o.instruction.trim() : "",
      ...(typeof o.label === "string" && o.label.trim() ? { label: o.label.trim().slice(0, 24) } : {}),
      ...(o.reverse === true ? { reverse: true } : {}),
      ...(o.turbo === true ? { turbo: true } : {}),
      ...(o.dough === true ? { dough: true } : {}),
      ...(o.noCup === true ? { noCup: true } : {}),
      ...(mode ? { mode } : {}),
      ...(Array.isArray(o.accessories)
        ? (() => {
            const acc = (o.accessories as unknown[]).filter(
              (a): a is ThermomixAccessory => a === "simmering-basket" || a === "varoma-tray" || a === "butterfly",
            );
            return acc.length ? { accessories: Array.from(new Set(acc)) } : {};
          })()
        : {}),
    },
  };
}

export async function classifyRecipe(
  recipe: { title: string; description: string; tags: string[]; dietaryTags: DietaryTag[]; mealTimes: MealTime[]; ingredients: { name: string }[]; cuisine?: string },
  apiKey: string,
  pageText?: string,
): Promise<{ typeTags: string[]; dietaryTags: DietaryTag[]; mealTimes: MealTime[]; chefNotes?: string; cuisine?: string; thermomixSuitable: boolean }> {
  const ingredientSample = recipe.ingredients.slice(0, 8).map(i => i.name).join(", ");
  const context = pageText ? `\n\nPage text excerpt:\n${pageText.slice(0, 2500)}` : "";
  const needsCuisine = !recipe.cuisine || recipe.cuisine === "any";

  const prompt = `Analyse this recipe and return a JSON object with five fields.

Recipe: "${recipe.title}"
Description: ${recipe.description}
Ingredients (sample): ${ingredientSample}${context}

1. "typeTags": array of applicable type tags from this list only — ["soup","pasta","bake","salad","freezable"]. Include a tag only if it clearly describes the dish. Use "freezable" only if the recipe explicitly says it freezes well. Can be empty.

2. "dietaryTags": array of applicable tags from ["vegetarian","vegan","gluten-free","dairy-free","pescatarian"]. Only include if clearly true based on ingredients.

3. "mealTimes": array of applicable meal times from ["breakfast","lunch","dinner","snack","dessert"]. A salad or light dish → lunch. A hearty main → dinner. Sweet dish → dessert. Snack/finger food → snack. Can include multiple. Must include at least one.

4. "chefNotes": any chef tips, notes, variations, or serving suggestions found in the text. Concise prose (2–4 sentences). null if none.

5. "cuisine": ${needsCuisine ? 'the cuisine of this dish as a single lowercase word or short phrase (e.g. "italian", "mexican", "middle eastern", "british"). Infer from the dish name, ingredients, and context. Use "any" only if truly impossible to determine.' : 'null (cuisine already known)'}.

6. "thermomixSuitable": true if this recipe has steps involving mechanical or thermal operations a Thermomix could perform (mixing, blending, chopping, cooking, steaming, sautéing, kneading). false if it is purely assembly, a salad, or has no cooking operations.

Return ONLY valid JSON: {"typeTags": [...], "dietaryTags": [...], "mealTimes": [...], "chefNotes": "..." or null, "cuisine": "..." or null, "thermomixSuitable": true or false}`;

  try {
    const res = await fetch(API_BASE, {
      method: "POST",
      headers: HEADERS(apiKey),
      body: JSON.stringify({
        model: "claude-haiku-5-5",
        max_tokens: 512,
        // Haiku 5.5 thinks by default: that would use up the limit before any JSON is written.
        thinking: { type: "disabled" },
        output_config: { effort: "low" },
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return { typeTags: [], dietaryTags: [], mealTimes: [], thermomixSuitable: true };
    const data = await res.json();
    logUsage("classify", data);
    const text = (data?.content as { type: string; text?: string }[] | undefined)?.find(c => c.type === "text")?.text ?? "";
    const raw = text.match(/\{[\s\S]+\}/)?.[0] ?? text.trim();
    const json = JSON.parse(raw);
    const MEAL_TIMES = ["breakfast", "lunch", "dinner", "snack", "dessert"] as const;
    const typeTags = (json.typeTags as unknown[])?.filter((t): t is string => TYPE_TAGS.includes(t as never)) ?? [];
    const dietary = (json.dietaryTags as unknown[])?.filter((t): t is DietaryTag =>
      ["vegetarian","vegan","gluten-free","dairy-free","pescatarian"].includes(t as string)) ?? [];
    const mealTimes = (json.mealTimes as unknown[])?.filter((t): t is MealTime => MEAL_TIMES.includes(t as never)) ?? [];
    const chefNotes = typeof json.chefNotes === "string" && json.chefNotes.trim() ? json.chefNotes.trim() : undefined;
    const cuisine = needsCuisine && typeof json.cuisine === "string" && json.cuisine.trim() && json.cuisine !== "null"
      ? json.cuisine.trim().toLowerCase().slice(0, 25)
      : undefined;
    const thermomixSuitable = json.thermomixSuitable !== false;
    return { typeTags, dietaryTags: dietary, mealTimes, chefNotes, cuisine, thermomixSuitable };
  } catch {
    return { typeTags: [], dietaryTags: [], mealTimes: [], thermomixSuitable: true };
  }
}

export interface Substitute {
  name: string;
  ratio: string;
  note: string;
}

// Suggest 2–3 ingredient substitutes via Haiku. Recipe context sharpens the
// suggestion; dietary constraints are only added when the caller passes them.
export async function suggestSubstitutes(
  input: { ingredient: string; quantity?: number; unit?: string; recipeTitle?: string; cuisine?: string; dietaryPreferences?: string[]; goal?: string },
  apiKey: string,
): Promise<Substitute[] | null> {
  const amount = input.quantity && input.quantity > 0
    ? `${input.quantity}${input.unit ? ` ${input.unit}` : ""} `
    : "";
  const context = input.recipeTitle
    ? ` as used in "${input.recipeTitle}"${input.cuisine ? ` (${input.cuisine})` : ""}`
    : "";
  const dietary = input.dietaryPreferences?.length
    ? `\nEvery substitute must be ${input.dietaryPreferences.join(" and ")}-friendly.`
    : "";

  const prompt = `Suggest 2-3 practical substitutes for ${amount}${input.ingredient}${context}.
For each: a swap "ratio" (e.g. "1:1", "¾ cup per cup") and a one-line "note" on how it changes the result or how to use it.${dietary}${goalPromptLine(input.goal)}

Return ONLY JSON: {"substitutes":[{"name":"...","ratio":"...","note":"..."}]}`;

  try {
    const res = await fetch(API_BASE, {
      method: "POST",
      headers: HEADERS(apiKey),
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 256,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    logUsage("substitutes", data);
    const text = (data?.content?.[0]?.text as string | undefined) ?? "";
    const raw = text.match(/\{[\s\S]+\}/)?.[0] ?? text.trim();
    const json = JSON.parse(raw);
    if (!Array.isArray(json.substitutes)) return null;
    const subs: Substitute[] = json.substitutes
      .filter((s: unknown): s is Substitute => !!s && typeof (s as Substitute).name === "string")
      .map((s: Substitute) => ({
        name: String(s.name).trim(),
        ratio: typeof s.ratio === "string" ? s.ratio.trim() : "",
        note: typeof s.note === "string" ? s.note.trim() : "",
      }))
      .slice(0, 3);
    return subs;
  } catch {
    return null;
  }
}

export async function suggestAdjustments(
  input: {
    recipeTitle: string;
    servings: number;
    ingredients: { name: string; quantity: number; unit: string }[];
    steps: string[];
    nutrition: Record<string, number>;
    target: string;
    direction: "more" | "less";
    dietaryPreferences?: string[];
    goal?: string;
  },
  apiKey: string,
): Promise<unknown[] | null> {
  const dietary = input.dietaryPreferences?.length
    ? `\nEvery change must be ${input.dietaryPreferences.join(" and ")}-friendly.`
    : "";
  const prompt = `Recipe "${input.recipeTitle}", serves ${input.servings}.
Ingredients:
${input.ingredients.map((i, n) => `${n + 1}. ${i.quantity || ""} ${i.unit} ${i.name}`.replace(/ +/g, " ")).join("\n")}
Steps:
${input.steps.map((s, n) => `${n + 1}. ${s}`).join("\n")}
Nutrition per serving: ${JSON.stringify(input.nutrition)}

Suggest 2-3 alternative ways to get ${input.direction} ${input.target} per serving while the dish stays itself.${dietary}${goalPromptLine(input.goal)}
Each suggestion is used on its own. "changes" use the ingredient numbers above:
{"op":"update","index":2,"name":"...","quantity":100,"unit":"g"} to replace or re-measure,
{"op":"add","name":"...","quantity":150,"unit":"g"}, or {"op":"remove","index":3}.
"steps": every step whose text must change, rewritten in full, keeping any machine settings it contains.
"perServing": the estimated change (negative for less) in calories, protein, carbs, fat and any other value given above.
"title": a short instruction, e.g. "Add 150 g chickpeas". "note": one line on how the dish changes.

Return ONLY JSON: {"suggestions":[{"title":"","note":"","changes":[],"steps":[],"perServing":{}}]}`;

  try {
    const res = await fetch(API_BASE, {
      method: "POST",
      headers: HEADERS(apiKey),
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 2000,
        messages: [{ role: "user", content: prompt }],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    logUsage("adjust-nutrition", data);
    const text = (data?.content?.[0]?.text as string | undefined) ?? "";
    const json = JSON.parse(text.match(/\{[\s\S]+\}/)?.[0] ?? text);
    return Array.isArray(json.suggestions) ? json.suggestions : null;
  } catch {
    return null;
  }
}

/**
 * Timing facts for the cooking strip (lib/cookPlan), one small call per recipe. The model only says
 * how long each step takes and what it needs; the order is worked out in code. Returns null when the
 * answer is unusable, throws when the call itself failed (worth trying again later).
 */
export async function estimateCookPlan(
  recipe: { title: string; steps: { instruction: string }[] },
  apiKey: string,
): Promise<StepFact[] | null> {
  const prompt = `For each numbered step of this recipe, estimate the timing for one home cook.

Recipe: "${recipe.title}"
Steps:
${recipe.steps.map((s, i) => `${i + 1}. ${s.instruction}`).join("\n")}

Return ONLY a JSON array with exactly ${recipe.steps.length} objects, one per step, in order:
[{"n":1,"on":10,"off":30,"do":"Cut and mix the chicken","wait":"the chicken marinates","needs":[],"fresh":false}]

"on": minutes the cook is busy, including chopping the step implies. Frying, stirring constantly, kneading and assembling are busy time. At least 1.
"off": minutes it then goes on by itself while the cook can do something else: simmering, baking, marinating, resting, water coming to a boil. 0 if none. Use the lower end of a stated range.
"do": what the cook does, 2 to 5 English words, sentence case.
"wait": what happens during "off", as a short English clause that can follow "while" ("the sauce simmers"). "" when off is 0.
"needs": numbers of the earlier steps whose result this step uses, or that must be finished first. Include a step when it uses the same pan or oven at another temperature. Leave out steps that are independent.
"fresh": true only if the result must be used right away and cannot wait (boiled pasta, warm tortillas, dressed salad).`;

  const res = await fetch(API_BASE, {
    method: "POST",
    headers: HEADERS(apiKey),
    body: JSON.stringify({
      model: "claude-haiku-5-5",
      max_tokens: 3000,
      thinking: { type: "disabled" },
      output_config: { effort: "low" },
      messages: [{ role: "user", content: prompt }],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Claude API error ${res.status}`);
  const data = await res.json();
  logUsage("cook-plan", data);
  const text = (data?.content as { type: string; text?: string }[] | undefined)?.find((c) => c.type === "text")?.text ?? "";
  try {
    return sanitizeFacts(JSON.parse(text.match(/\[[\s\S]*\]/)?.[0] ?? ""), recipe.steps.length);
  } catch {
    return null;
  }
}
