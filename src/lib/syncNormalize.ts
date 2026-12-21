// Normalisers that lift older stored shapes into last-write-wins items (see lib/syncMerge).
//
// Favourites used to be a plain string[], history rows had no id, recipe states were keyed by
// recipeId. Each is given an `id` so `useSyncedCollection` can stamp edits and tombstone deletes.
// Mixed arrays are tolerated: an older app build that still writes bare strings into a newer file
// is read back correctly instead of crashing.
import type { CookingHistoryEntry, RecipeState } from "@/types/recipe";
import type { Syncable } from "@/lib/syncMerge";
import { decodeEntities } from "@/lib/htmlEntities";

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

/**
 * Recipes saved before HTML entities were decoded at import carry literal "&quot;" / "&amp;" in
 * their title, description and author. Decode them on every read (lazy migration — nothing is
 * rewritten until the recipe is next saved) so every screen shows clean text, not just the ones
 * that remember to decode. Objects that need no change are returned as-is.
 */
const STARTER_PHOTO = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=800&q=80`;
/** Starter photos that were wrong (a curry for Shakshuka) or are gone (Greek Salad); libraries seeded earlier still hold them. */
const REPLACED_PHOTOS: Record<string, string> = {
  [STARTER_PHOTO("photo-1588166524941-3bf61a9c41db")]: STARTER_PHOTO("photo-1582492710145-d723e0a219f8"),
  [STARTER_PHOTO("photo-1540189549336-e6e99eb4b1a0")]: STARTER_PHOTO("photo-1657195721656-8254f104f289"),
};

export function normalizeRecipeText<T extends { title?: unknown; description?: unknown; authorName?: unknown; chefNotes?: unknown; heroImageUrl?: unknown }>(raw: unknown[]): T[] {
  const out: T[] = [];
  for (const v of raw) {
    if (!isRecord(v)) continue;
    const r = v as unknown as T;
    let patch: Record<string, string> | null = null;
    for (const k of ["title", "description", "authorName", "chefNotes"] as const) {
      const val = r[k];
      if (typeof val === "string" && val.includes("&")) {
        const decoded = decodeEntities(val);
        if (decoded !== val) (patch ??= {})[k] = decoded;
      }
    }
    const photo = typeof r.heroImageUrl === "string" ? REPLACED_PHOTOS[r.heroImageUrl] : undefined;
    if (photo) (patch ??= {}).heroImageUrl = photo;
    out.push(patch ? { ...r, ...patch } : r);
  }
  return out;
}
