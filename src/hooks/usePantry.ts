"use client";
import { useCallback, useEffect } from "react";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { useSyncedCollection } from "@/hooks/useSyncedCollection";
import { inferCategory, CATEGORY_ORDER } from "@/data/ingredientCategories";
import { cleanForPantry, normalizeForMatch } from "@/lib/ingredientUtils";
import { dedupePantryItems, resolvePantryStock } from "@/lib/pantryMerge";
import type { PantryItem } from "@/types/pantry";

const VALID_CATS = new Set<string>(CATEGORY_ORDER);
const FRESH_PREFIX = /^(fresh|baby|young)\s+/i;

function changeStock(item: PantryItem, low: boolean, now: string): PantryItem {
  const previous = Date.parse(item.stockUpdatedAt ?? item.updatedAt ?? item.addedAt);
  const stockUpdatedAt = previous >= Date.parse(now) ? new Date(previous + 1).toISOString() : now;
  return { ...item, low, stockUpdatedAt };
}

export function usePantry() {
  const { getValidAccessToken } = useDropboxAuth();
  // Last-write-wins + delete markers (lib/syncMerge): removals and edits survive an offline
  // restart and multi-device merges. `items` is live-only; mutate through `commit`.
  const { items, commit: setValue } = useSyncedCollection<PantryItem>({
    dropboxPath:     "/pantry.json",
    localStorageKey: "cooked-pantry",
    getValidAccessToken,
    resolve: resolvePantryStock,
    postMerge: dedupePantryItems,
  });

  // Migrate stale categories on load:
  // 1. Removed category keys (e.g. old "produce") → re-infer
  // 2. Catch-all "other"/"pantry" where inference now gives something specific → re-infer
  // 3. Fresh herbs stored as "spices" (pre-vegetables split) → re-infer
  // Runs whenever items change (not once): after a first Dropbox download on another device the
  // merged list can contain legacy categories. needsMigration is idempotent, so this converges.
  useEffect(() => {
    function needsMigration(i: PantryItem): boolean {
      if (i.category && !VALID_CATS.has(i.category)) return true;
      if (i.category === "other" || i.category === "pantry") {
        const inf = inferCategory(i.name);
        return inf !== "other" && inf !== "pantry";
      }
      if (i.category === "spices" && FRESH_PREFIX.test(i.name)) {
        return inferCategory(i.name) !== "spices";
      }
      return false;
    }
    if (!items.some(needsMigration)) return;
    setValue(prev => prev.map(i => needsMigration(i) ? {
      ...i,
      category: inferCategory(i.name),
      stockUpdatedAt: i.stockUpdatedAt ?? i.updatedAt ?? i.addedAt,
    } : i));
  }, [items, setValue]);

  const setStock = useCallback((name: string, low: boolean, category?: PantryItem["category"]) => {
    const clean = cleanForPantry(name);
    const key = normalizeForMatch(name);
    if (!key) return;
    const now = new Date().toISOString();
    setValue(prev => {
      if (prev.some(i => normalizeForMatch(i.name) === key)) {
        return prev.map(i =>
          normalizeForMatch(i.name) === key && Boolean(i.low) !== low ? changeStock(i, low, now) : i
        );
      }
      return [{
        id: crypto.randomUUID(),
        name: clean,
        addedAt: now,
        stockUpdatedAt: now,
        category: category && VALID_CATS.has(category) ? category : inferCategory(clean),
        low,
      }, ...prev];
    });
  }, [setValue]);

  const addItem = useCallback((name: string, category?: PantryItem["category"]) => {
    setStock(name, false, category);
  }, [setStock]);

  const addItemLow = useCallback((name: string) => {
    setStock(name, true);
  }, [setStock]);

  // Undo for addItem: `before` is what the pantry held for this name beforehand.
  const restoreStock = useCallback((name: string, before: PantryItem[]) => {
    const key = normalizeForMatch(name);
    if (!key) return;
    const now = new Date().toISOString();
    setValue(prev => before.length
      ? prev.map(i => before.some(b => b.id === i.id && b.low) ? changeStock(i, true, now) : i)
      : prev.filter(i => normalizeForMatch(i.name) !== key));
  }, [setValue]);

  const removeItem = useCallback((id: string) => {
    setValue(prev => prev.filter(i => i.id !== id));
  }, [setValue]);

  const toggleLow = useCallback((id: string) => {
    const now = new Date().toISOString();
    setValue(prev => prev.map(i => i.id === id ? changeStock(i, !i.low, now) : i));
  }, [setValue]);

  const updateCategory = useCallback((id: string, category: PantryItem["category"]) => {
    setValue(prev => prev.map(i => i.id === id && i.category !== category ? {
      ...i,
      category,
      stockUpdatedAt: i.stockUpdatedAt ?? i.updatedAt ?? i.addedAt,
    } : i));
  }, [setValue]);

  // Keep existing entries and accept at most one imported entry per ingredient.
  const importItems = useCallback((incoming: PantryItem[]) => {
    setValue(prev => {
      const existingNames = new Set(prev.map(i => normalizeForMatch(i.name)));
      const now = new Date().toISOString();
      const fresh: PantryItem[] = [];
      for (const item of incoming) {
        const key = normalizeForMatch(item.name);
        if (!key || existingNames.has(key)) continue;
        existingNames.add(key);
        fresh.push({
          id: crypto.randomUUID(),
          name: item.name.trim(),
          addedAt: item.addedAt ?? now,
          category: item.category ?? inferCategory(item.name),
          low: item.low,
          stockUpdatedAt: now,
        });
      }
      return [...fresh, ...prev];
    });
  }, [setValue]);

  return { items, addItem, addItemLow, restoreStock, removeItem, toggleLow, updateCategory, importItems };
}
