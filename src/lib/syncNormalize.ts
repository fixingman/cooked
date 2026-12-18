// Normalisers that lift older stored shapes into last-write-wins items (see lib/syncMerge).
//
// Favourites used to be a plain string[], history rows had no id, recipe states were keyed by
// recipeId. Each is given an `id` so `useSyncedCollection` can stamp edits and tombstone deletes.
// Mixed arrays are tolerated: an older app build that still writes bare strings into a newer file
// is read back correctly instead of crashing.
import type { CookingHistoryEntry, RecipeState } from "@/types/recipe";
import type { Syncable } from "@/lib/syncMerge";

export interface FavouriteItem extends Syncable {
  id: string; // recipe id
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

export function normalizeFavourites(raw: unknown[]): FavouriteItem[] {
  const seen = new Set<string>();
  const out: FavouriteItem[] = [];
  for (const v of raw) {
    const item: FavouriteItem | null =
      typeof v === "string" ? { id: v } :
      isRecord(v) && typeof v.id === "string" ? (v as unknown as FavouriteItem) : null;
    if (item && !seen.has(item.id)) { seen.add(item.id); out.push(item); }
  }
  return out;
}

export type HistoryItem = CookingHistoryEntry & Syncable;

export function normalizeHistory(raw: unknown[]): HistoryItem[] {
  const out: HistoryItem[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (!isRecord(v) || typeof v.cookedAt !== "string" || typeof v.recipeId !== "string") continue;
    const e = v as unknown as CookingHistoryEntry;
    const id = typeof e.id === "string" ? e.id : e.cookedAt;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ ...e, id });
  }
  return out;
}

export type StateItem = RecipeState & Syncable;

export function normalizeStates(raw: unknown[]): StateItem[] {
  const out: StateItem[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (!isRecord(v) || typeof v.recipeId !== "string") continue;
    const s = v as unknown as RecipeState;
    const id = typeof s.id === "string" ? s.id : s.recipeId;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ ...s, id });
  }
  return out;
}
