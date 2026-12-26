import { parseRecipeFromHtml } from "@/lib/parseJsonLd";
import { fetchPage, friendlyFetchError, streamFetch, GOOGLEBOT_UA, BASE_HEADERS } from "@/lib/fetchPage";
import { looksNonEnglish } from "@/lib/recipeEnrichment";
import type { FreshRecipeData } from "@/lib/recipeRefresh";

export const maxDuration = 30;

/**
 * Re-read a saved URL import with the current parser. Deliberately cheap: one page fetch + the
 * JSON-LD parser — no AI, no image work, no translation (those cost money and are not needed to
 * pick up parser fixes). Used only by the manual "Refresh imported recipes" action in Settings.
 */
export async function POST(req: Request) {
  let url: unknown;
  try {
    ({ url } = await req.json());
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (typeof url !== "string") return Response.json({ error: "URL is required" }, { status: 400 });

  let parsed: URL;
  try { parsed = new URL(url); } catch { return Response.json({ error: "Invalid URL" }, { status: 400 }); }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return Response.json({ error: "Only HTTP/HTTPS URLs are supported" }, { status: 400 });
  }

  let html: string;
  try {
    html = await fetchPage(url);
  } catch (err) {
    const message = friendlyFetchError(err instanceof Error ? err.message : "Network error");
    // The import wording ("paste the text here") doesn't fit: Settings shows its own "Paste its text" button.
    const error = message.startsWith("This site blocks") ? "This site blocks re-reading, so your copy is unchanged." : message;
    return Response.json({ error, code: "fetch" }, { status: 422 });
  }

  let recipe = parseRecipeFromHtml(html, url, "refresh");
  if (!recipe) {
    // SPA sites that prerender JSON-LD for crawlers only (same fallback as import)
    try {
      recipe = parseRecipeFromHtml(await streamFetch(url, { "User-Agent": GOOGLEBOT_UA, ...BASE_HEADERS }), url, "refresh");
    } catch {}
  }
  if (!recipe) {
    return Response.json({ error: "No machine-readable recipe on this page (it may have needed AI to import).", code: "no-recipe-data" }, { status: 422 });
  }

  const data: FreshRecipeData = {
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    servings: recipe.servings,
    prepTimeMinutes: recipe.prepTimeMinutes,
    cookTimeMinutes: recipe.cookTimeMinutes,
    totalTimeMinutes: recipe.totalTimeMinutes,
    hasTimes: recipe.prepTimeMinutes + recipe.cookTimeMinutes > 0,
    nutrition: {
      calories: recipe.calories, protein: recipe.protein, fat: recipe.fat, carbs: recipe.carbs, fiber: recipe.fiber,
      sugar: recipe.sugar, sodium: recipe.sodium, saturatedFat: recipe.saturatedFat,
      cholesterol: recipe.cholesterol, transFat: recipe.transFat,
    },
    nonEnglish: looksNonEnglish(recipe),
  };
  return Response.json(data);
}
