import { recipeHref } from "@/lib/recipeLinks";

const STUCK_MS = 5000;

/**
 * Go from a save window to the recipe. The window stays up until the recipe page replaces it:
 * closing it first shows the page behind for a moment. `close` is only for when the page doesn't come.
 */
export function openSaved(router: { push: (href: string) => void }, slug: string, close: () => void) {
  const from = window.location.href;
  router.push(recipeHref(slug));
  setTimeout(() => { if (window.location.href === from) close(); }, STUCK_MS);
}
