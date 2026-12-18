/**
 * Offline warm-up planning. Saved recipes live in localStorage and are rendered by two STATIC
 * shell documents (`/recipe`, `/recipe/cook`; the slug is a query parameter the service worker's
 * cache key ignores — see lib/recipeLinks). Warming therefore costs a CONSTANT number of requests
 * per release, however many recipes are saved, and the shells are static files (no function
 * invocations). Before v0.36.0 it was 2 server-rendered requests per recipe per release.
 *
 * `warmed` maps path → app version it was warmed at: a new release invalidates entries (cached
 * documents reference that build's JS chunks).
 */

export const STATIC_ROUTES = ["/", "/recipes", "/shopping", "/settings", "/recipe", "/recipe/cook"];

/** Routes that still need warming for this version. */
export function pendingWarmRoutes(warmed: Record<string, string>, version: string): string[] {
  return STATIC_ROUTES.filter(path => warmed[path] !== version);
}

/** Drop warmed entries that are no longer warm-up routes (e.g. the per-recipe paths of v0.32–0.35). */
export function pruneWarmed(warmed: Record<string, string>): Record<string, string> {
  const keep = new Set(STATIC_ROUTES);
  return Object.fromEntries(Object.entries(warmed).filter(([path]) => keep.has(path)));
}

interface ConnectionInfo { saveData?: boolean; type?: string; effectiveType?: string }

/** Background pre-caching is skipped on Data Saver, cellular and slow connections (cost + battery). */
export function connectionAllowsWarmup(conn: ConnectionInfo | undefined): boolean {
  if (!conn) return true; // Safari/Firefox don't expose it — assume fine
  if (conn.saveData) return false;
  if (conn.type === "cellular") return false;
  if (conn.effectiveType && conn.effectiveType !== "4g") return false;
  return true;
}
