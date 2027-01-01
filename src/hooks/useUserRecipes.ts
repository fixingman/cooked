"use client";
import { useCallback } from "react";
import { useDropboxAuth } from "./useDropboxAuth";
import { useSyncedCollection } from "./useSyncedCollection";
import { STARTER_RECIPES } from "@/data/starterRecipes";
import { normalizeRecipeText } from "@/lib/syncNormalize";
import { collapseRepeatedIds, dropUntouchedStarters, resolveRecipeCopy } from "@/lib/recipeIdentity";
import type { Recipe } from "@/types/recipe";

const STARTER_IDS = new Set(STARTER_RECIPES.map(r => r.id));

// Favourited / cooked / bookmarked on this device (checked as raw text: erring towards keeping).
function isReferenced(id: string): boolean {
  return ["cooked-favourites", "cooked-recipe-states", "cooked-history"]
    .some(key => localStorage.getItem(key)?.includes(`"${id}"`));
}

// Merge starter recipes into the library on first ever launch — runs synchronously
// so useDropboxSync picks up the merged value as its initial state.
// Existing user recipes are preserved; starters are appended at the end.
// The cooked-seeded flag prevents re-seeding on subsequent loads.
if (typeof window !== "undefined" && !localStorage.getItem("cooked-seeded")) {
  try {
    const raw = localStorage.getItem("cooked-user-recipes");
    const existing: Recipe[] = raw ? JSON.parse(raw) : [];
    const existingIds = new Set(existing.map((r: Recipe) => r.id));
    const newStarters = STARTER_RECIPES.filter(r => !existingIds.has(r.id));
    const merged = [...existing, ...newStarters];
    localStorage.setItem("cooked-user-recipes", JSON.stringify(merged));
  } catch {}
  localStorage.setItem("cooked-seeded", "1");
}

export function useUserRecipes() {
  const { getValidAccessToken } = useDropboxAuth();
  // Last-write-wins + delete markers: an offline edit or delete is no longer overwritten by the
  // older remote copy on reconnect. `recipes` is live-only; mutate through `commit`.
  const { items: recipes, commit: setValue, syncing } = useSyncedCollection<Recipe>({
    dropboxPath: "/recipes/index.json",
    localStorageKey: "cooked-user-recipes",
    getValidAccessToken,
    normalize: normalizeRecipeText<Recipe>,
    prepareLocal: (local, remote) => dropUntouchedStarters(local, remote, STARTER_IDS, isReferenced),
    resolve: resolveRecipeCopy,
    postMerge: collapseRepeatedIds,
  });

  const addRecipe = useCallback((recipe: Recipe) => {
    setValue(prev => [recipe, ...prev.filter(r => r.id !== recipe.id)]);
  }, [setValue]);

  const updateRecipe = useCallback((id: string, patch: Partial<Recipe>) => {
    setValue(prev => prev.map(r => r.id === id ? { ...r, ...patch } : r));
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("cooked:recipe-updated", { detail: { id } }));
    }
  }, [setValue]);

  const removeRecipe = useCallback((id: string) => {
    setValue(prev => prev.filter(r => r.id !== id));
  }, [setValue]);

  /** Undo a delete: back in its old place. */
  const restoreRecipe = useCallback((recipe: Recipe, index: number) => {
    setValue(prev => {
      const others = prev.filter(r => r.id !== recipe.id);
      return [...others.slice(0, index), recipe, ...others.slice(index)];
    });
  }, [setValue]);

  const getUserRecipe = useCallback((slug: string): Recipe | undefined => {
    return recipes.find(r => r.slug === slug);
  }, [recipes]);

  return { recipes, addRecipe, updateRecipe, removeRecipe, restoreRecipe, getUserRecipe, syncing };
}
