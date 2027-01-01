import { withStepSignals } from "@/lib/stepSignals";
import { decodeEntities } from "@/lib/htmlEntities";
import type { Recipe, Ingredient, CookingStep, MealTime, DietaryTag, Difficulty, RecipeSource } from "@/types/recipe";

function cleanText(s: string): string {
  return decodeEntities(s.replace(/<[^>]+>/g, " "))                   // strip inline HTML tags, then entities
    .replace(/&[a-z]+;/gi, " ")                                        // any remaining unknown named entity → space
    .replace(/\s{2,}/g, " ")
    .trim();
}

function parseDuration(iso: string | number | undefined): number {
  if (!iso && iso !== 0) return 0;
  if (typeof iso === "number") return Math.round(iso);
  const s = String(iso).trim().toUpperCase();

  // ISO 8601: split at T to avoid confusing date-part M (months) with time-part M (minutes).
  // Handles PT10M, PT1H30M, P0DT10M, P0Y0M0DT0H10M0.000S, etc.
  if (s.includes("P")) {
    const tIdx = s.indexOf("T");
    const timePart = tIdx >= 0 ? s.slice(tIdx + 1) : (s.startsWith("PT") ? s.slice(2) : "");
    const h = timePart.match(/(\d+)H/)?.[1];
    const m = timePart.match(/(\d+)M/)?.[1];
    const total = (h ? parseInt(h) : 0) * 60 + (m ? parseInt(m) : 0);
    if (total > 0) return total;
  }

  // Plain number string: "10"
  if (/^\d+$/.test(s)) return parseInt(s);

  // Natural language: "10 minutes", "1 hour 30 minutes", "1h30m"
  const hours = s.match(/(\d+)\s*H(?:OUR)?S?/);
  const mins  = s.match(/(\d+)\s*M(?:IN(?:UTE)?S?)?(?:\b|$)/);
  if (hours || mins) {
    return (hours ? parseInt(hours[1]) : 0) * 60 + (mins ? parseInt(mins[1]) : 0);
  }
  return 0;
}

// JSON-LD fields like recipeCuisine/recipeCategory/suitableForDiet can be a string, an array,
// an empty array, or objects ({"@type":"DefinedTerm","name":"Dinner"}). Normalise to non-empty strings.
function toStrings(v: unknown): string[] {
  if (typeof v === "string") return v.trim() ? [v.trim()] : [];
  if (Array.isArray(v)) return v.flatMap(toStrings);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return toStrings(o.name ?? o.text ?? o["@id"]);
  }
  return [];
}

function mapCuisine(values: unknown): string {
  // Empty arrays are common (koket.se sends `recipeCuisine: []`). Use the first non-empty entry
  // that we recognise, so `["", "Italian"]` still resolves.
  for (const raw of toStrings(values)) {
    const c = cuisineFromString(raw.toLowerCase());
    if (c !== "any") return c;
  }
  return "any";
}

function cuisineFromString(s: string): string {
  if (s.includes("italian")) return "italian";
  if (s.includes("japanese") || s.includes("sushi")) return "japanese";
  if (s.includes("mexican") || s.includes("tex-mex")) return "mexican";
  if (s.includes("french")) return "french";
  if (s.includes("mediterr") || s.includes("greek")) return "mediterranean";
  if (s.includes("american") || s.includes("southern")) return "american";
  if (s.includes("indian") || s.includes("punjabi")) return "indian";
  if (s.includes("thai")) return "thai";
  if (s.includes("chinese") || s.includes("cantonese") || s.includes("sichuan") || s.includes("szechuan")) return "chinese";
  if (s.includes("korean")) return "korean";
  if (s.includes("vietnamese")) return "vietnamese";
  if (s.includes("middle east") || s.includes("lebanese") || s.includes("persian") || s.includes("arabic")) return "middle eastern";
  if (s.includes("turkish")) return "turkish";
  if (s.includes("moroccan") || s.includes("north african")) return "moroccan";
  if (s.includes("british") || s.includes("english") || s.includes("irish") || s.includes("scottish")) return "british";
  if (s.includes("spanish") || s.includes("catalan")) return "spanish";
  if (s.includes("german") || s.includes("austrian") || s.includes("deutsch")) return "german";
  if (s.includes("brazilian") || s.includes("peruvian") || s.includes("latin")) return "latin american";
  if (s.includes("caribbean")) return "caribbean";
  if (s.includes("african")) return "african";
  if (s.includes("swedish") || s.includes("svensk") || s.includes("nordic") || s.includes("scandinavian") || s.includes("nordisk") || s.includes("norsk") || s.includes("dansk")) return "scandinavian";
  if (s.includes("portuguese") || s.includes("portugues")) return "portuguese";
  if (s.includes("russian") || s.includes("russkiy")) return "russian";
  if (s.includes("polish") || s.includes("polski")) return "polish";
  // Unknown / non-English — return "any" so classifyRecipe can infer from recipe content
  return "any";
}

function mapMealTimes(categories: unknown): MealTime[] {
  const s = toStrings(categories).join(" ").toLowerCase();
  const out: MealTime[] = [];
  if (s.includes("breakfast") || s.includes("brunch")) out.push("breakfast");
  if (s.includes("lunch")) out.push("lunch");
  if (s.includes("dinner") || s.includes("main course") || s.includes("entree") || s.includes("supper")) out.push("dinner");
  if (s.includes("snack") || s.includes("appetizer") || s.includes("side")) out.push("snack");
  if (s.includes("dessert") || s.includes("sweet") || s.includes("cake") || s.includes("cookie")) out.push("dessert");
  return out.length > 0 ? out : ["dinner"];
}

function mapDietaryTags(diet: unknown): DietaryTag[] {
  const values = toStrings(diet);
  const tags: DietaryTag[] = [];
  for (const v of values) {
    const s = v.toLowerCase();
    if (s.includes("vegetarian") && !s.includes("non")) tags.push("vegetarian");
    if (s.includes("vegan")) tags.push("vegan");
    if (s.includes("glutenfree") || s.includes("gluten-free") || s.includes("gluten free")) tags.push("gluten-free");
    if (s.includes("dairyfree") || s.includes("dairy-free") || s.includes("dairy free")) tags.push("dairy-free");
    if (s.includes("pescatarian")) tags.push("pescatarian");
  }
  return tags.filter((t, i) => tags.indexOf(t) === i);
}

const UNIT_WORDS = new Set([
  "cup", "cups", "tbsp", "tsp", "tablespoon", "tablespoons", "teaspoon", "teaspoons",
  "g", "gr", "gram", "grams", "kg", "ml", "l", "liter", "liters", "oz", "ounce", "ounces",
  "lb", "lbs", "pound", "pounds", "clove", "cloves", "slice", "slices", "piece",
  "pieces", "bunch", "bunches", "can", "cans", "package", "packages", "pinch", "dash",
  "sprig", "sprigs", "head", "heads", "stalk", "stalks",
  // Swedish (koket.se, ica.se, …): volume/weight, spoons, counts
  "dl", "cl", "hg", "msk", "tsk", "krm", "förp", "burk", "burkar", "klyfta", "klyftor",
  "nypa", "knippe", "kvist", "kvistar", "skiva", "skivor", "näve",
  // Finnish / Norwegian / Danish / German / Dutch spoons & packs (valio.fi, matprat.no, chefkoch.de, …)
  "rkl", "tl", "ripaus", "prk", "ss", "ts", "fedd", "el", "prise", "bund", "pck", "päckchen",
]);

// Normalise verbose/non-standard units to canonical abbreviations
const UNIT_NORMALISE: Record<string, string> = {
  gr: "g",
  tablespoon: "tbsp", tablespoons: "tbsp",
  teaspoon: "tsp",   teaspoons: "tsp",
  msk: "tbsp", tsk: "tsp", // Swedish matskedar / teskedar — same measures
  rkl: "tbsp", ss: "tbsp", el: "tbsp", // Finnish ruokalusikka, Norwegian/Danish spiseskje, German/Dutch Esslöffel
  tl: "tsp", ts: "tsp",                // Teelöffel / teskje / teelepel
};

// "st" (styck) is a count word, not a measure: "2 st ägg" → 2 × "ägg".
// Spelled-out spoon measures (French/German) → abbreviations the unit parser knows.
const SPOON_PHRASES: [RegExp, string][] = [
  [/(\d)\s*(?:cuill[èe]res?|c\.?)\s*à\s*(?:soupe|s\.?)(?=\s|$)/i, "$1 tbsp"],
  [/(\d)\s*(?:cuill[èe]res?|c\.?)\s*à\s*(?:café|c\.?)(?=\s|$)/i, "$1 tsp"],
  [/(\d)\s*(?:Esslöffel|EL)(?=\s|$)/, "$1 tbsp"],
  [/(\d)\s*(?:Teelöffel|TL)(?=\s|$)/, "$1 tsp"],
];
// "300 g de farine", "2 cups of flour" — the linking particle is not part of the ingredient name.
const LINK_PARTICLE_RE = /^(?:(?:of|de|du|des|van|af|av|von)\s+|d['’])/i;

const COUNT_WORDS = new Set(["st", "stycken", "styck", "kpl", "stk", "stück"]);

// Number token for an ingredient line: fractions, decimals with "." or "," (Swedish "0,5"),
// slash fractions, and ranges ("1-2", "1–2", "2 to 3") — both ends are kept (quantity, quantityMax).
// Comma followed by exactly three digits after a non-zero integer is a thousands
// separator only for small units ("1,000 g", "1,500 ml"). For kg/l/dl/spoons/no unit it is a
// decimal ("1,250 kg" = 1.25 kg) — 1000+ of those is implausible.
const QTY_TOKEN = String.raw`[½¼¾⅓⅔⅛\d]+(?:[.,/]\d+)?`;
const RANGE_SEP = String.raw`(?:\s?[-–—]\s?|\s(?:to|till)\s)`;
const INGREDIENT_RE = new RegExp(
  String.raw`^(${QTY_TOKEN})(?:${RANGE_SEP}(${QTY_TOKEN}))?\s*(?:([\p{L}]+)\.?)?(?:\s+(.+))?$`,
  "u",
);

const THOUSANDS_UNITS = new Set(["g", "gr", "mg", "ml"]);

const TRAILING_QTY_RE = new RegExp(
  String.raw`^(.+?[\p{L})])\s+(\d+(?:[.,]\d+)?)\s*(g|gr|kg|ml|cl|dl|l)?\.?\s*$`,
  "iu",
);

function parseQuantityToken(raw: string, unit: string): number {
  const thousands = raw.match(/^([1-9]\d*),(\d{3})$/);
  if (thousands && THOUSANDS_UNITS.has(unit)) return parseInt(thousands[1] + thousands[2]);
  return parseMixedNumber(raw.replace(",", "."));
}

const FRACTION_MAP: Record<string, number> = {
  "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 0.3333, "⅔": 0.6667, "⅛": 0.125,
};

// Some sites (e.g. BBC Food) give a dual metric/imperial measure joined by a slash
// with no space: "400ml/14fl oz chicken stock", "50g/1¾oz pasta". The imperial half
// breaks the quantity regex, so keep the metric measure and drop the imperial one.
function stripDualUnit(s: string): string {
  return s.replace(
    /(\d[\d.,]*\s?(?:g|kg|mg|ml|l|cm))\/\s?[\d¼½¾⅓⅔⅛.\s]*\s?(?:fl\s?oz|oz|lb|lbs|pint|pints|in|inch|inches)\b\.?/gi,
    "$1 ",
  );
}

function parseIngredients(strs: string[]): Ingredient[] {
  return strs.map((str, i) => {
    // Normalise space-separated mixed numbers before regex: "1 ½ cups" → "1½ cups"
    let s = stripDualUnit(cleanText(str))
      .replace(/(\d)\s+([½¼¾⅓⅔⅛])/g, "$1$2")
      // Leading mixed number with a slash fraction: "1 1/2 cups" → "1.5 cups" (was qty 1, name "1/2 cups …")
      .replace(/^(\d+)\s+(\d+)\/(\d+)\b/, (whole, w, n, d) =>
        Number(d) ? String(Math.round((Number(w) + Number(n) / Number(d)) * 1000) / 1000) : whole)
      .replace(/^([\d.,½¼¾⅓⅔⅛]+(?:\s?[-–—]\s?|\s(?:to|till)\s))(\d+)\s+(\d+)\/(\d+)\b/, (whole, head, w, n, d) =>
        Number(d) ? head + String(Math.round((Number(w) + Number(n) / Number(d)) * 1000) / 1000) : whole);
    s = SPOON_PHRASES.reduce((acc, [re, to]) => acc.replace(re, to), s);
    let quantity = 0;
    let quantityMax = 0;
    let unit = "";
    let name = s;

    const m = s.match(INGREDIENT_RE);
    if (m) {
      const potentialUnit = (m[3] ?? "").toLowerCase().replace(/[.,]$/, "");
      if (UNIT_WORDS.has(potentialUnit)) {
        unit = UNIT_NORMALISE[potentialUnit] ?? potentialUnit;
        name = m[4] ? m[4].replace(LINK_PARTICLE_RE, "") || m[4] : potentialUnit;
      } else if (COUNT_WORDS.has(potentialUnit) && m[4]) {
        name = m[4];
      } else {
        name = [m[3], m[4]].filter(Boolean).join(" ") || s;
      }
    }

    if (m) {
      quantity = parseQuantityToken(m[1], unit);
      if (m[2]) quantityMax = parseQuantityToken(m[2], unit);
    }

    // Quantity AFTER the name (giallozafferano.it: "Spaghetti 320 g", "Tuorli (di uova medie) 6").
    // Only when there is no leading quantity.
    if (!m) {
      const t = s.match(TRAILING_QTY_RE);
      if (t) {
        const tu = (t[3] ?? "").toLowerCase();
        unit = UNIT_NORMALISE[tu] ?? tu;
        quantity = parseQuantityToken(t[2], unit);
        name = t[1];
      }
    }

    // "¾ tsp. (4 g) baking soda" → name "baking soda (4 g)": keep the metric weight, off the front.
    const lead = name.match(/^\(([^)]*)\)\s+(.+)$/);
    if (lead) name = `${lead[2]} (${lead[1]})`;

    const required = name.replace(/\s*\(optional\)|,\s*optional$/gi, "").trim();
    const optional = !!required && required !== name.trim() ? { optional: true } : {};
    if (optional.optional) name = required;

    // "1-1/2 cups" and other descending pairs are not ranges: keep the first number only.
    const range = quantity > 0 && quantityMax > quantity ? { quantityMax } : {};
    return { id: `ing-${i}`, name: name.trim() || s, quantity, ...range, unit, ...optional };
  });
}

// Some sites (e.g. Food Network) give the whole method as ONE long paragraph. Cooking mode needs
// steps, so split on sentence boundaries — but only in that exact case (a single step over
// ~300 chars), so well-formed recipes are never touched. Sentences are grouped to ~2 per step
// when the paragraph is very long so a step never becomes a one-liner "Season with salt."
const SENTENCE_BOUNDARY = new RegExp(String.raw`(?<=[.!?])\s+(?=[\p{Lu}\d])`, "u");
const SINGLE_PARAGRAPH_MIN = 300;

function splitSingleParagraph(texts: string[]): string[] {
  if (texts.length !== 1 || texts[0].length < SINGLE_PARAGRAPH_MIN) return texts;
  const sentences = texts[0].split(SENTENCE_BOUNDARY).map(t => t.trim()).filter(Boolean);
  if (sentences.length < 3) return texts;
  const steps: string[] = [];
  for (const sentence of sentences) {
    // Merge a very short sentence into the previous step ("Season with salt and pepper.").
    if (steps.length > 0 && sentence.length < 40) steps[steps.length - 1] += " " + sentence;
    else steps.push(sentence);
  }
  return steps;
}

function parseSteps(instructions: unknown[]): CookingStep[] {
  const texts: string[] = [];

  function extract(items: unknown[]) {
    for (const item of items) {
      if (typeof item === "string") {
        texts.push(cleanText(item));
      } else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        if (obj["@type"] === "HowToSection" && Array.isArray(obj.itemListElement)) {
          extract(obj.itemListElement as unknown[]);
        } else if (typeof obj.text === "string") {
          texts.push(cleanText(obj.text));
        } else if (typeof obj.name === "string" && obj.name.length > 10) {
          texts.push(cleanText(obj.name));
        }
      }
    }
  }
  extract(instructions);

  return splitSingleParagraph(texts.filter(t => t.trim().length > 0))
    .map((instruction, i) => withStepSignals({
      id: `step-${i}`,
      order: i + 1,
      instruction: instruction.trim(),
      shortLabel: `Step ${i + 1}`,
    }));
}

function extractImage(image: unknown): string {
  if (!image) return "";
  if (typeof image === "string") return image;
  if (Array.isArray(image) && image.length > 0) {
    const first = image[0];
    if (typeof first === "string") return first;
    if (first && typeof first === "object") return (first as Record<string, string>).url ?? "";
  }
  if (typeof image === "object") return (image as Record<string, string>).url ?? "";
  return "";
}

function extractAuthor(author: unknown): string {
  if (!author) return "";
  if (typeof author === "string") return author;
  if (Array.isArray(author)) return extractAuthor(author[0]);
  if (typeof author === "object") return (author as Record<string, string>).name ?? "";
  return "";
}

export function slugifyTitle(title: string, id: string): string {
  return `user-${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)}-${id.slice(0, 8)}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function findRecipeSchema(data: any): any | null {
  if (!data) return null;
  if (Array.isArray(data)) {
    for (const item of data) {
      const found = findRecipeSchema(item);
      if (found) return found;
    }
    return null;
  }
  const type = data["@type"];
  if (type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"))) return data;
  if (Array.isArray(data["@graph"])) return findRecipeSchema(data["@graph"]);
  return null;
}

const SERVING_WORD_RE = new RegExp(
  "(\\d+)\\s*(?:servings?|portions?|portioner|portion|personer|persons?|people|pers\\b|pax|porzioni|personnes|portionen|annosta)" +
  "|(?:serves|makes|feeds|yields?|f\\u00f6r|pour|f\\u00fcr)\\s*(\\d+)", "i");
// A yield that is a quantity of liquid/weight ("2.5 dl", "1 litre") is not a serving count.
const MEASURE_RE = /^\s*[\d.,/½¼¾⅓⅔⅛\s-]+\s*(?:ml|cl|dl|l|litres?|liters?|g|kg|oz|lbs?|pounds?|cups?|quarts?|pints?|gallons?)\b/i;

// recipeYield is a string, a number, or an array mixing both (["4", "4 servings"], ["2.5 dl", "10 portioner"]).
function parseServings(raw: unknown): number {
  const candidates = (Array.isArray(raw) ? raw : [raw])
    .map((v) => (v == null ? "" : String(v)))
    .filter((v) => v.trim() !== "");

  for (const c of candidates) {
    const m = c.match(SERVING_WORD_RE);
    if (m) return parseInt(m[1] ?? m[2]);
  }
  for (const c of candidates) {
    if (MEASURE_RE.test(c)) continue;
    // Descriptive strings like "Makes 20" / "Cuts into 10 slices": first number wins.
    const m = c.match(/\d+/);
    if (m) return parseInt(m[0]);
  }
  return 0;
}

// Handles plain fractions ("½"), mixed numbers ("1½"), slash fractions ("1/2"), and plain numbers.
function parseMixedNumber(s: string): number {
  if (FRACTION_MAP[s] != null) return FRACTION_MAP[s];
  // Integer immediately followed by a fraction char: "1½", "2¾"
  const mixed = s.match(/^(\d+)([½¼¾⅓⅔⅛])$/);
  if (mixed) return parseInt(mixed[1]) + (FRACTION_MAP[mixed[2]] ?? 0);
  if (s.includes("/")) {
    const [num, denom] = s.split("/");
    const d = parseInt(denom);
    return d ? parseInt(num) / d : 0;
  }
  return parseFloat(s) || 0;
}

// Some sites (e.g. Food Network) return all instructions as one HTML string with
// numbered steps inline: "1) Preheat...<br><br>2) Mix...". Split into individual steps.
// Splitting must happen BEFORE cleanText because cleanText collapses \n\n → single space.
// Regex uses [.):] (not \s) to avoid false splits on numbers inside step text ("30 min").
function splitInstructionString(raw: string): unknown[] {
  const withBreaks = raw.replace(/<br\s*\/?>/gi, "\n");
  // Split on numbered list patterns: "1) ", "1. ", "Step 1: "
  const byNumber = withBreaks.split(/\n?\s*(?:step\s*)?\d+[.):\-]\s+/i).filter(t => t.trim());
  if (byNumber.length > 1) return byNumber.map(t => cleanText(t));
  // Split on double newlines
  const byPara = withBreaks.split(/\n{2,}/).filter(t => t.trim());
  if (byPara.length > 1) return byPara.map(t => cleanText(t));
  return [cleanText(withBreaks)].filter(t => t.trim());
}

function parseNutrient(v: unknown): number | undefined {
  // JSON-LD nutrition values are often bare numbers ("calories": 250), not strings.
  if (typeof v !== "string" && typeof v !== "number") return undefined;
  // "1,5 g" (decimal comma) → 1.5, not 15
  const n = typeof v === "number" ? v : parseFloat(v.replace(/(\d),(\d)/g, "$1.$2").replace(/[^\d.]/g, ""));
  const rounded = Math.round(n);
  return isNaN(n) || rounded === 0 ? undefined : rounded;
}

export interface RecipeDraft extends Recipe {
  sourceUrl: string;
  sourceType: RecipeSource;
}

export function buildRecipeFromSchema(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  schema: Record<string, any>,
  sourceUrl: string,
  id: string,
): RecipeDraft {
  const title = typeof schema.name === "string" && cleanText(schema.name) ? cleanText(schema.name) : "Imported Recipe";
  const prepTimeMinutes = parseDuration(schema.prepTime as string | undefined);
  const cookTimeMinutes = parseDuration(schema.cookTime as string | undefined);
  const totalFromSchema  = parseDuration(schema.totalTime as string | undefined);
  const totalTimeMinutes = totalFromSchema || (prepTimeMinutes + cookTimeMinutes) || 30;

  const servings = parseServings(schema.recipeYield);

  const rawIngredients: string[] = Array.isArray(schema.recipeIngredient)
    ? (schema.recipeIngredient as unknown[]).map(s => String(s))
    : [];
  // Some sites (e.g. barefootcontessa.com) pack all ingredients into one array element separated by \n
  const flatIngredients = rawIngredients.flatMap(s => s.split(/\r?\n/)).filter(s => s.trim());
  const ingredients = parseIngredients(flatIngredients);
  const steps = parseSteps(
    Array.isArray(schema.recipeInstructions)
      ? (schema.recipeInstructions as unknown[])
      : typeof schema.recipeInstructions === "string"
      ? splitInstructionString(schema.recipeInstructions)
      : []
  );

  const difficulty: Difficulty =
    totalTimeMinutes <= 20 ? "easy" : totalTimeMinutes >= 90 ? "hard" : "medium";

  let hostname = "";
  try { hostname = new URL(sourceUrl).hostname.replace(/^www\./, ""); } catch {}

  const schemaTypeTags = (schema.typeTags as string[] | undefined) ?? [];
  const baseDietaryTags = mapDietaryTags(schema.suitableForDiet as string | string[] | undefined);

  return {
    id,
    slug: slugifyTitle(title, id),
    title,
    heroImageUrl: extractImage(schema.image),
    authorName: cleanText(extractAuthor(schema.author)) || hostname,
    cuisine: mapCuisine(schema.recipeCuisine as string | string[] | undefined),
    mealTimes: mapMealTimes(schema.recipeCategory as string | string[] | undefined),
    difficulty,
    prepTimeMinutes,
    cookTimeMinutes,
    totalTimeMinutes,
    servings,
    calories:     parseNutrient((schema.nutrition as Record<string, string> | undefined)?.calories),
    protein:      parseNutrient((schema.nutrition as Record<string, string> | undefined)?.proteinContent),
    fat:          parseNutrient((schema.nutrition as Record<string, string> | undefined)?.fatContent),
    carbs:        parseNutrient((schema.nutrition as Record<string, string> | undefined)?.carbohydrateContent),
    fiber:        parseNutrient((schema.nutrition as Record<string, string> | undefined)?.fiberContent),
    sugar:        parseNutrient((schema.nutrition as Record<string, string> | undefined)?.sugarContent),
    sodium:       parseNutrient((schema.nutrition as Record<string, string> | undefined)?.sodiumContent),
    saturatedFat: parseNutrient((schema.nutrition as Record<string, string> | undefined)?.saturatedFatContent),
    cholesterol:  parseNutrient((schema.nutrition as Record<string, string> | undefined)?.cholesterolContent),
    transFat:     parseNutrient((schema.nutrition as Record<string, string> | undefined)?.transFatContent),
    rating: 0,
    reviewCount: 0,
    tags: schemaTypeTags,
    dietaryTags: baseDietaryTags,
    description: (typeof schema.description === "string" && cleanText(schema.description)) || `Imported from ${hostname}`,
    chefNotes: typeof schema.chefNotes === "string" && schema.chefNotes ? cleanText(schema.chefNotes) : undefined,
    isFeatured: false,
    ingredients,
    steps,
    thermomixAvailable: false,
    sourceType: "url",
    sourceUrl,
  };
}

// The "+" in application/ld+json is sometimes HTML-entity encoded (arla.se: `ld&#x2B;json`).
const LD_JSON_OPEN = String.raw`<script[^>]+type=["']application\/ld(?:\+|&#x2B;|&#43;)json["'][^>]*>`;
const RECIPE_TYPE_RE = /"@type"\s*:\s*(?:\[[^\]]*)?"(?:https?:\/\/schema\.org\/)?Recipe"/;

/**
 * Streaming helper: scan the HTML received so far for a COMPLETE JSON-LD block that declares a
 * Recipe. Exiting on the first complete JSON-LD block of any kind is wrong — many pages put a
 * VideoObject/Organization/Breadcrumb block before the Recipe (bbcgoodfood.com: Recipe at byte
 * 178K, VideoObject at 60K). Returns where to resume scanning on the next chunk.
 */
export function scanForRecipeJsonLd(html: string, from: number): { found: boolean; next: number } {
  const re = new RegExp(LD_JSON_OPEN, "gi");
  re.lastIndex = from;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const bodyStart = m.index + m[0].length;
    const close = html.indexOf("</script>", bodyStart);
    if (close === -1) return { found: false, next: m.index }; // block still streaming in
    if (RECIPE_TYPE_RE.test(html.slice(bodyStart, close))) return { found: true, next: close };
    re.lastIndex = close;
  }
  // Back up a little so an opening tag split across chunks is still matched next time.
  return { found: false, next: Math.max(from, html.length - 300) };
}

export function parseRecipeFromHtml(html: string, sourceUrl: string, id: string): RecipeDraft | null {
  const jsonLdBlocks: string[] = [];
  const re = new RegExp(`${LD_JSON_OPEN}([\\s\\S]*?)<\\/script>`, "gi");
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) !== null) jsonLdBlocks.push(match[1]);

  let lastError: string | null = null;
  for (const block of jsonLdBlocks) {
    try {
      const parsed = JSON.parse(block);
      const schema = findRecipeSchema(parsed);
      if (schema) return buildRecipeFromSchema(schema, sourceUrl, id);
    } catch (e) {
      lastError = e instanceof Error ? e.message : "unknown";
    }
  }
  // Don't fail silently: no recipe out of the JSON-LD sends the import to the (lossy) Claude
  // fallback. Warn only if a block actually threw; log the message only, never recipe content.
  if (lastError) console.warn("[import] JSON-LD block threw, no recipe parsed:", lastError);
  return null;
}

export function stripHtmlToText(html: string): string {
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleanText(stripped);
}
