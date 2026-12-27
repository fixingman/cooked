// What makes two library entries "the same recipe" (BUG-012). Pure functions, shared by the import
// review (duplicate warning), the import routes (stable id) and the recipe sync merge.
import { normalizeForMatch } from "@/lib/ingredientUtils";
import type { Recipe } from "@/types/recipe";

const TRACKING_PARAM = /^(utm_\w+|fbclid|gclid|mc_cid|mc_eid|igshid)$/i;

/** Compare source links without scheme, "www.", trailing slash, anchor or tracking parameters. */
export function normalizeSourceUrl(url: string | undefined): string {
  if (!url) return "";
  try {
    const u = new URL(url);
    for (const key of Array.from(u.searchParams.keys())) if (TRACKING_PARAM.test(key)) u.searchParams.delete(key);
    u.searchParams.sort();
    const query = u.searchParams.toString();
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}${query ? `?${query}` : ""}`;
  } catch {
    return url.trim();
  }
}

const normTitle = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();

function fnv1a(s: string, seed: number): string {
  let h = seed >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

/** Short key for a text: the same text always gives the same key. */
export const textKey = (text: string) => `${fnv1a(text, 0x811c9dc5)}-${fnv1a(text, 0x1000193)}`;

/**
 * The same page imported on two devices before they sync must produce the same id, so the merge
 * sees one recipe (and favourites / history keyed by id stay together).
 */
export function stableImportId(sourceUrl: string, title: string): string {
  return textKey(`${normalizeSourceUrl(sourceUrl)}\n${normTitle(title)}`);
}

/** Share of ingredient names two recipes have in common (0–1). */
function ingredientOverlap(a: Recipe, b: Recipe): number {
  const names = (r: Recipe) => new Set((r.ingredients ?? []).map(i => normalizeForMatch(i.name)).filter(Boolean));
  const x = names(a);
  const y = names(b);
  const shared = Array.from(x).filter(n => y.has(n)).length;
  const total = x.size + y.size - shared;
  return total ? shared / total : 0;
}

/**
 * The saved recipe that blocks saving `draft`, if any. A shared name alone is not enough: two
 * different carbonaras are both welcome.
 */
export function findDuplicate(draft: Recipe, library: Recipe[]): Recipe | null {
  const source = normalizeSourceUrl(draft.sourceUrl);
  return library.find(r => {
    if (r.id === draft.id) return true; // saving would overwrite it
    const other = normalizeSourceUrl(r.sourceUrl);
    const sameTitle = normTitle(r.title) === normTitle(draft.title);
    if (source && other) return source === other && (sameTitle || ingredientOverlap(r, draft) >= 0.5);
    // No link to compare (photo, pasted text, typed): need the name and nearly the same ingredients.
    return sameTitle && ingredientOverlap(r, draft) >= 0.8;
  }) ?? null;
}

export function findSameTitle(draft: Recipe, library: Recipe[]): Recipe | null {
  return library.find(r => normTitle(r.title) === normTitle(draft.title)) ?? null;
}

/**
 * Merge rule for two live copies with the same id. Normally the newer one wins. The exception: a
 * later re-import (stale device) must not wipe edits made by hand on the earlier import.
 */
export function resolveRecipeCopy(winner: Recipe, loser: Recipe): Recipe {
  const reimported = !!winner.importedAt && !!loser.importedAt && winner.importedAt > loser.importedAt;
  return reimported && loser.editedFields?.length && !winner.editedFields?.length ? loser : winner;
}

/** A list holding one id twice can only ever show one of them: keep the newest, else the first. */
export function collapseRepeatedIds<T extends { id: string; updatedAt?: string }>(items: T[]): T[] {
  const byId = new Map<string, T>();
  for (const item of items) {
    const kept = byId.get(item.id);
    if (!kept || (item.updatedAt ?? "") > (kept.updatedAt ?? "")) byId.set(item.id, item);
  }
  return byId.size === items.length ? items : Array.from(byId.values());
}

/**
 * A fresh device seeds the starter recipes before it has seen the synced library. Don't push ones
 * that library no longer has back into it — unless this device already did something with them.
 */
export function dropUntouchedStarters<T extends { id: string; updatedAt?: string; deletedAt?: string }>(
  local: T[],
  remote: T[],
  starterIds: Set<string>,
  isReferenced: (id: string) => boolean = () => false,
): T[] {
  const remoteIds = new Set(remote.map(r => r.id));
  return local.filter(r =>
    !starterIds.has(r.id) || remoteIds.has(r.id) || !!r.updatedAt || !!r.deletedAt || isReferenced(r.id));
}
