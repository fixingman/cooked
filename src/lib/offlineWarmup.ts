/**
 * Offline warm-up planning (BUG-016). Saved recipes live in localStorage, but their page
 * DOCUMENTS (/recipes/<slug>, /recipes/<slug>/cook) only reach the service-worker cache if the
 * user happens to visit them online — so a recipe imported on one device, or never opened,
 * failed offline. The app warms every saved recipe's documents once per release while online.
 *
 * `warmed` maps path → app version it was warmed at: a new release invalidates entries (cached
 * documents reference that build's JS chunks), and recipes that were removed are forgotten.
 */

export const STATIC_ROUTES = ["/", "/recipes", "/shopping", "/settings"];

export function recipeRoutes(slug: string): string[] {
  const s = encodeURIComponent(slug);
  return [`/recipes/${s}`, `/recipes/${s}/cook`];
}

/** Routes that still need warming for this version, app routes first, then recipes in the given order. */
export function pendingWarmRoutes(
  slugs: string[],
  warmed: Record<string, string>,
  version: string,
): string[] {
  const all = [...STATIC_ROUTES, ...slugs.flatMap(recipeRoutes)];
  return all.filter(path => warmed[path] !== version);
}

/** Drop warmed entries for recipes that no longer exist (keeps the stored map bounded). */
export function pruneWarmed(slugs: string[], warmed: Record<string, string>): Record<string, string> {
  const keep = new Set([...STATIC_ROUTES, ...slugs.flatMap(recipeRoutes)]);
  return Object.fromEntries(Object.entries(warmed).filter(([path]) => keep.has(path)));
}
