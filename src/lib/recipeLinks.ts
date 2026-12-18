// Recipe URLs. Recipes live in localStorage, so every recipe is rendered by the same client-side
// page; the slug travels in the query string. That makes `/recipe` and `/recipe/cook` two STATIC
// documents (served from the CDN, cached once by the service worker with the query dropped) instead
// of one server-rendered document per recipe — offline coverage no longer scales with library size
// (BACKLOG F-18). The old `/recipes/<slug>` routes still work for bookmarks and shared links.

export function recipeHref(slug: string): string {
  return `/recipe?slug=${encodeURIComponent(slug)}`;
}

export function cookHref(slug: string, extra?: Record<string, string>): string {
  const p = new URLSearchParams({ slug });
  for (const [k, v] of Object.entries(extra ?? {})) p.set(k, v);
  return `/recipe/cook?${p.toString()}`;
}
