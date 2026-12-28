// Links made on this device, so sharing an unchanged recipe again doesn't store another copy.
import { textKey } from "@/lib/recipeIdentity";
import type { StepFact } from "@/lib/cookPlan";
import { recipeForSharing, SHARE_ID } from "@/lib/recipeShare";
import { loadPhoto } from "@/lib/photoStore";
import { makeRecipePhoto } from "@/lib/recipePhoto";
import type { Recipe } from "@/types/recipe";

const KEY = "cooked-share-links";
type Links = Record<string, { id: string; content: string }>;

function readLinks(): Links {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return typeof stored === "object" && stored !== null ? stored as Links : {};
  } catch {
    return {};
  }
}

const linkTo = (id: string) => new URL(`/share/recipe/${id}`, window.location.origin).href;

/** The link for this version of the recipe: the earlier one if nothing changed, else a new one. */
export async function getShareLink(
  recipe: Recipe,
  timings?: StepFact[],
  getToken: () => Promise<string | null> = async () => null,
): Promise<string> {
  let heroImageUrl = recipe.heroImageUrl;
  if (recipe.heroImageDropboxPath) {
    const photo = await loadPhoto(recipe.heroImageDropboxPath, 1200, getToken);
    if (!photo && !heroImageUrl) throw new Error("Recipe photo is unavailable");
    if (photo) heroImageUrl = await makeRecipePhoto(await (await fetch(photo)).blob());
  }
  const snapshot = recipeForSharing({ ...recipe, heroImageUrl, timings });
  if (!snapshot) throw new Error("Invalid recipe");
  if (snapshot.heroImageUrl.startsWith("https:")) {
    // Use the same image pipeline as the cookbook, including sources that don't allow hotlinking.
    const src = "/_next/image?" + new URLSearchParams({ url: snapshot.heroImageUrl, w: "1200", q: "75" });
    try {
      const result = await fetch(src, { signal: AbortSignal.timeout(5_000) });
      if (result.ok) snapshot.heroImageUrl = await makeRecipePhoto(await result.blob());
    } catch {} // Keep the original URL when an external source is unavailable.
  }
  const body = JSON.stringify(snapshot);
  const content = textKey(body);
  const known = readLinks()[recipe.id];
  if (known?.content === content && SHARE_ID.test(known.id)) return linkTo(known.id);

  const response = await fetch("/api/shared-recipes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  if (!response.ok) throw new Error("Share unavailable");
  const { id } = await response.json();
  if (typeof id !== "string" || !SHARE_ID.test(id)) throw new Error("Invalid link");
  try { localStorage.setItem(KEY, JSON.stringify({ ...readLinks(), [recipe.id]: { id, content } })); } catch {}
  return linkTo(id);
}
