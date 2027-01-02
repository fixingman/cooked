"use client";
import { useCallback, useEffect } from "react";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { useSyncedCollection } from "@/hooks/useSyncedCollection";
import { usePantry } from "@/hooks/usePantry";
import { normalizeForMatch, cleanForPantry } from "@/lib/ingredientUtils";
import type { ShoppingItem, ShoppingSource } from "@/types/shoppingList";
import type { Ingredient } from "@/types/recipe";
import type { PantryItem } from "@/types/pantry";

// After the id-level last-write-wins merge, collapse lines for the same ingredient added on two
// devices (two UUIDs). The survivor combines sources/flags; the loser is tombstoned so it can't
// come back from another copy. Lines whose name normalises to "" are never grouped.
export function dedupeShoppingItems(merged: ShoppingItem[]): ShoppingItem[] {
  const winners = new Map<string, ShoppingItem>();
  const out: ShoppingItem[] = [];
  const replaceAt = new Map<string, number>();

  for (const item of merged) {
    if (item.deletedAt) { out.push(item); continue; }
    const key = normalizeForMatch(item.name);
    const existing = key ? winners.get(key) : undefined;
    if (!key || !existing) {
      if (key) { winners.set(key, item); replaceAt.set(key, out.length); }
      out.push(item);
      continue;
    }
    const sources = [...existing.sources];
    for (const s of item.sources) {
      if (!sources.some(e => e.recipeId === s.recipeId && e.unit === s.unit)) sources.push(s);
    }
    const stamp = [existing.updatedAt, item.updatedAt, existing.addedAt, item.addedAt]
      .filter((x): x is string => !!x).sort().pop();
    const survivor: ShoppingItem = {
      ...existing,
      sources,
      checked:    existing.checked && item.checked,
      fromPantry: existing.fromPantry || item.fromPantry,
      manual:     existing.manual     || item.manual,
      category:   existing.category   ?? item.category,
      addedAt:    existing.addedAt > item.addedAt ? existing.addedAt : item.addedAt,
      updatedAt:  stamp,
    };
    winners.set(key, survivor);
    out[replaceAt.get(key)!] = survivor;
    out.push({ ...item, deletedAt: stamp, updatedAt: stamp });
  }
  return out;
}

export function stockedShoppingNames(list: ShoppingItem[], pantry: PantryItem[]): string[] {
  const stock = new Map(pantry.map(item => [normalizeForMatch(item.name), Boolean(item.low)]));
  const names: string[] = [];
  for (const item of list) {
    const key = normalizeForMatch(item.name);
    if (key && stock.get(key) === false) {
      names.push(item.name);
      stock.set(key, true);
    }
  }
  return names;
}

export function useShoppingList() {
  const { getValidAccessToken } = useDropboxAuth();
  const { items: pantryItems, addItem: addToPantry, addItemLow: addToPantryLow, restoreStock } = usePantry();
  const { items: list, commit: setValue } = useSyncedCollection<ShoppingItem>({
    dropboxPath:     "/shopping-list.json",
    localStorageKey: "cooked-shopping-list",
    getValidAccessToken,
    postMerge:       dedupeShoppingItems,
  });

  // Repair older lists where an existing matching pantry item was left stocked.
  useEffect(() => {
    for (const name of stockedShoppingNames(list, pantryItems)) addToPantryLow(name);
  }, [list, pantryItems, addToPantryLow]);

  // Add a single item by hand (no recipe source).
  const addManual = useCallback((name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const key = normalizeForMatch(clean);
    if (!key) return;
    setValue(prev => {
      const existing = prev.find(i => normalizeForMatch(i.name) === key);
      if (existing) {
        if (existing.manual && !existing.checked) return prev;
        return prev.map(i => i.id === existing.id ? { ...i, manual: true, checked: false } : i);
      }
      const item: ShoppingItem = {
        id: crypto.randomUUID(),
        name: clean.charAt(0).toUpperCase() + clean.slice(1),
        checked: false,
        addedAt: new Date().toISOString(),
        sources: [],
        manual: true,
      };
      return [item, ...prev];
    });
    addToPantryLow(clean);
  }, [setValue, addToPantryLow]);

  // Add selected ingredients from a recipe. An ingredient used more than once in
  // the same recipe (e.g. garam masala in marinade + sauce) is summed into a
  // single source first; adding the same recipe again is idempotent (deduped by
  // recipeId). Quantities across different recipes are summed at display time.
  const addFromRecipe = useCallback((ingredients: Ingredient[], recipeId: string, recipeTitle: string) => {
    // Aggregate within this recipe, keyed by normalized name + unit.
    const perKey = new Map<string, { name: string; source: ShoppingSource }>();
    for (const ing of ingredients) {
      const norm = normalizeForMatch(ing.name);
      if (!norm) continue;
      const key = `${norm}|${ing.unit}`;
      const hit = perKey.get(key);
      if (hit) {
        hit.source.quantity += ing.quantityMax ?? ing.quantity;
      } else {
        perKey.set(key, { name: ing.name, source: { recipeId, recipeTitle, quantity: ing.quantityMax ?? ing.quantity, unit: ing.unit } });
      }
    }

    const entries = Array.from(perKey.values());
    setValue(prev => {
      const next = prev.map(i => ({ ...i, sources: [...i.sources] }));
      for (const { name, source } of entries) {
        const norm = normalizeForMatch(name);
        const existing = next.find(i => normalizeForMatch(i.name) === norm);
        if (existing) {
          // Idempotent re-add: skip if this recipe+unit already contributed.
          if (!existing.sources.some(s => s.recipeId === recipeId && s.unit === source.unit)) {
            existing.sources.push(source);
            existing.checked = false; // re-surface a line you'd already ticked off
          }
        } else {
          next.unshift({
            id: crypto.randomUUID(),
            name: cleanForPantry(name),
            checked: false,
            addedAt: new Date().toISOString(),
            sources: [source],
          });
        }
      }
      return next;
    });
    // Mark matching pantry entries low, creating them when needed.
    for (const { name } of entries) {
      addToPantryLow(cleanForPantry(name));
    }
  }, [setValue, addToPantryLow]);

  // Check off: add to pantry and remove from the list immediately. Returns an undo.
  const toggleChecked = useCallback((id: string) => {
    const item = list.find(i => i.id === id);
    if (!item) return;
    const key = normalizeForMatch(item.name);
    const before = pantryItems.filter(p => normalizeForMatch(p.name) === key);
    addToPantry(item.name, item.category);
    setValue(prev => prev.filter(i => i.id !== id));
    return () => {
      restoreStock(item.name, before);
      setValue(prev => prev.some(i => i.id === id) ? prev : [item, ...prev]);
    };
  }, [list, pantryItems, setValue, addToPantry, restoreStock]);

  // Pantry → shopping: a pantry item ran low. Add it (deduped by name); if it's
  // already on the list from a recipe, just flag it as also-low and un-check it.
  // The pantry item's category is carried over so grouping matches the pantry.
  const addFromPantry = useCallback((name: string, category?: ShoppingItem["category"]) => {
    const clean = name.trim();
    if (!clean) return;
    const key = normalizeForMatch(clean);
    if (!key) return;
    setValue(prev => {
      const existing = prev.find(i => normalizeForMatch(i.name) === key);
      if (existing) {
        return prev.map(i => i === existing
          ? { ...i, fromPantry: true, checked: false, ...(category ? { category } : {}) }
          : i);
      }
      const item: ShoppingItem = {
        id: crypto.randomUUID(),
        name: cleanForPantry(clean),
        checked: false,
        addedAt: new Date().toISOString(),
        sources: [],
        fromPantry: true,
        ...(category ? { category } : {}),
      };
      return [item, ...prev];
    });
  }, [setValue]);

  // AI categorise (pantry modal button) writes shopping categories through this.
  const updateCategory = useCallback((id: string, category: ShoppingItem["category"]) => {
    setValue(prev => prev.map(i => i.id === id ? { ...i, category } : i));
  }, [setValue]);

  // Marking an ingredient stocked in the pantry clears its shopping line.
  const removeFromPantry = useCallback((name: string) => {
    const key = normalizeForMatch(name);
    if (!key) return;
    setValue(prev => prev.filter(item => normalizeForMatch(item.name) !== key));
  }, [setValue]);

  const removeItem = useCallback((id: string) => {
    setValue(prev => prev.filter(i => i.id !== id));
  }, [setValue]);

  const clearChecked = useCallback(() => {
    setValue(prev => prev.filter(i => !i.checked));
  }, [setValue]);

  const clearAll = useCallback(() => {
    setValue(() => []);
  }, [setValue]);

  return { list, addManual, addFromRecipe, addFromPantry, removeFromPantry, toggleChecked, removeItem, clearChecked, clearAll, updateCategory };
}
