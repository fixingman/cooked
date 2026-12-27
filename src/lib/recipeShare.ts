import type { Recipe } from "@/types/recipe";
import { decodeEntities } from "@/lib/htmlEntities";
import { scaleQuantity } from "@/lib/scaleIngredient";

export interface SharedRecipe {
  title: string;
  ingredients: string[];
  steps: string[];
  servings: number;
  source?: string;
}

const MAX_LINK_LENGTH = 8000;
const MAX_RECIPE_BYTES = 100_000;
const PREFIX = "#recipe-v1=";

function webUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
}

export function recipeForSharing(recipe: Recipe): SharedRecipe {
  return {
    title: decodeEntities(recipe.title),
    servings: recipe.servings,
    ingredients: recipe.ingredients.map(item => {
      const quantity = scaleQuantity(item.quantity, 1);
      const maximum = item.quantityMax ? scaleQuantity(item.quantityMax, 1) : "";
      return [
        item.group ? `${decodeEntities(item.group)}:` : "",
        quantity && maximum ? `${quantity}–${maximum}` : quantity,
        item.unit === "whole" ? "" : item.unit,
        decodeEntities(item.name),
        item.optional ? "(optional)" : "",
      ].filter(Boolean).join(" ");
    }),
    steps: recipe.steps.map(step => decodeEntities(step.instruction)),
    source: webUrl(recipe.sourceUrl),
  };
}

export function sharedRecipeText(recipe: SharedRecipe): string {
  return [
    recipe.title,
    recipe.servings > 0 ? `Serves ${recipe.servings}` : "",
    ["Ingredients", ...recipe.ingredients].join("\n"),
    ["Method", ...recipe.steps.map((step, index) => `${index + 1}. ${step}`)].join("\n"),
    recipe.source ? `Source: ${recipe.source}` : "",
  ].filter(Boolean).join("\n\n");
}

async function readLimited(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
  const reader = stream.getReader();
  const buffer = new Uint8Array(limit);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return buffer.subarray(0, length);
      if (length + value.length > limit) throw new Error("Recipe is too large");
      buffer.set(value, length);
      length += value.length;
    }
  } finally {
    await reader.cancel();
  }
}

export async function makeRecipeShareLink(recipe: SharedRecipe, origin: string): Promise<string | null> {
  const json = JSON.stringify(recipe);
  try {
    const bytes = new TextEncoder().encode(json);
    if (bytes.length > MAX_RECIPE_BYTES) return null;
    const compressed = await readLimited(
      new Blob([json]).stream().pipeThrough(new CompressionStream("gzip")), MAX_LINK_LENGTH,
    );
    const encoded = btoa(String.fromCharCode(...Array.from(compressed))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
    const url = new URL("/share/recipe", origin);
    url.hash = PREFIX + encoded;
    return url.href.length <= MAX_LINK_LENGTH ? url.href : null;
  } catch {
    return null;
  }
}

export async function readRecipeShareLink(hash: string): Promise<SharedRecipe | null> {
  if (!hash.startsWith(PREFIX) || hash.length > MAX_LINK_LENGTH) return null;
  const encoded = hash.slice(PREFIX.length);
  if (!/^[a-zA-Z0-9_-]+$/.test(encoded)) return null;
  try {
    const compressed = Uint8Array.from(atob(encoded.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
    const bytes = await readLimited(
      new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip")), MAX_RECIPE_BYTES,
    );
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof parsed !== "object" || parsed === null) return null;
    const { title, ingredients, steps, servings, source } = parsed as Partial<SharedRecipe>;
    const strings = (value: unknown): value is string[] =>
      Array.isArray(value) && value.every(item => typeof item === "string");
    if (typeof title !== "string" || !title.trim() || !strings(ingredients) || !strings(steps) ||
        typeof servings !== "number" || !Number.isFinite(servings)) return null;
    return { title, ingredients, steps, servings, source: webUrl(source) };
  } catch {
    return null;
  }
}
