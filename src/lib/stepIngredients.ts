// Which ingredients does a cooking step mention?
//
// Whole-word matching on accent-folded, lightly stemmed tokens. A single shared
// word ("oil", "cheese") only matches when exactly one ingredient in the recipe
// carries it — with "olive oil" + "sesame oil" a bare "oil" is ambiguous and
// matches neither (the "All ingredients" sheet covers those).
import type { Ingredient } from "@/types/recipe";

const NON_WORD = new RegExp("[^\\p{L}\\p{N}]+", "gu");
const COMBINING = new RegExp("\\p{M}+", "gu");

// Words that describe preparation/quality, never identity.
const STOP = new Set([
  "fresh", "freshly", "dried", "large", "small", "medium", "extra", "finely", "thinly",
  "roughly", "coarsely", "chopped", "sliced", "diced", "grated", "minced", "ground",
  "whole", "ripe", "raw", "cooked", "frozen", "canned", "boneless", "skinless",
  "and", "or", "of", "the", "for", "plus", "good", "quality", "optional",
  "about", "approx", "to", "taste", "more", "some", "your", "choice",
]);

function fold(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(COMBINING, "");
}

export function tokenize(text: string): string[] {
  return fold(text).split(NON_WORD).filter(Boolean);
}

/** Cheap plural folding: tomatoes→tomato, berries→berry, onions→onion. */
export function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && word.endsWith("oes")) return word.slice(0, -2);
  if (word.length > 4 && /(ch|sh|x|z|ss)es$/.test(word)) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

function significantTokens(name: string): string[] {
  const core = name.replace(/\([^)]*\)/g, " ").split(",")[0];
  const out: string[] = [];
  for (const t of tokenize(core)) {
    if (t.length < 3 || STOP.has(t)) continue;
    const s = stem(t);
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

export type StepMatcher = (instruction: string) => Ingredient[];

export function buildStepMatcher(ingredients: Ingredient[]): StepMatcher {
  const entries = ingredients.map((ing) => ({ ing, tokens: significantTokens(ing.name) }));

  // Document frequency: how many ingredients carry each token.
  const df = new Map<string, number>();
  for (const { tokens } of entries) {
    for (const t of tokens) df.set(t, (df.get(t) ?? 0) + 1);
  }

  // A swapped ingredient ("ground pork" → "ground chicken") is still called by its ORIGINAL name in
  // the step text, so that name matches it too. Aliases are extra match candidates only — they do
  // not change the document frequency used to judge uniqueness of the current names.
  const aliases = ingredients.flatMap((ing) =>
    ing.substitution?.from ? [{ ing, tokens: significantTokens(ing.substitution.from) }] : []);

  return (instruction: string) => {
    if (!instruction) return [];
    const words = new Set(tokenize(instruction).map(stem));
    const hits: Ingredient[] = [];
    for (const { ing, tokens } of entries) {
      if (tokens.length === 0) continue;
      const all = tokens.every((t) => words.has(t));
      const unique = tokens.some((t) => words.has(t) && df.get(t) === 1);
      if (all || unique) hits.push(ing);
    }
    for (const { ing, tokens } of aliases) {
      if (tokens.length > 0 && !hits.includes(ing) && tokens.every((t) => words.has(t))) hits.push(ing);
    }
    return hits;
  };
}

/** Ingredients a step shows: explicit ids win, otherwise text matching. */
export function ingredientsForStep(
  step: { ingredients?: string[]; instruction: string },
  allIngredients: Ingredient[],
  matcher: StepMatcher,
  extraText = ""
): Ingredient[] {
  if (step.ingredients?.length) {
    return allIngredients.filter((i) => step.ingredients!.includes(i.id));
  }
  return matcher(`${step.instruction} ${extraText}`);
}
