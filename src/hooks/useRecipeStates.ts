"use client";
import { useCallback } from "react";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { useSyncedCollection } from "@/hooks/useSyncedCollection";
import { normalizeStates, type StateItem } from "@/lib/syncNormalize";
import { resolveRecipeState } from "@/lib/syncMerge";

// One item per recipe (`id` = recipeId). Last-write-wins on the whole record + delete markers:
// un-wanting or un-cooking a recipe on one device is no longer undone by a stale copy elsewhere.
// `cookedAt` merges like a set (resolveRecipeState): two devices cooking the same recipe offline
// both keep their entries; an undo is recorded in `uncookedAt` so it is not undone by a stale copy.
export function useRecipeStates() {
  const { getValidAccessToken } = useDropboxAuth();
  const { items: states, commit } = useSyncedCollection<StateItem>({
    dropboxPath:     "/recipe-states.json",
    localStorageKey: "cooked-recipe-states",
    getValidAccessToken,
    normalize:       normalizeStates,
    resolve:         resolveRecipeState,
  });

  const getState = useCallback((recipeId: string) =>
    states.find(s => s.recipeId === recipeId), [states]);

  const isWantToCook = useCallback((recipeId: string) =>
    states.some(s => s.recipeId === recipeId && s.wantToCook), [states]);

  const hasCooked = useCallback((recipeId: string) =>
    states.some(s => s.recipeId === recipeId && (s.cookedAt?.length ?? 0) > 0), [states]);

  const toggleWantToCook = useCallback((recipeId: string) => {
    commit(prev => {
      const existing = prev.find(s => s.recipeId === recipeId);
      if (existing) {
        return prev.map(s => s.recipeId === recipeId ? { ...s, wantToCook: !s.wantToCook } : s);
      }
      return [...prev, { id: recipeId, recipeId, wantToCook: true }];
    });
  }, [commit]);

  const markCooked = useCallback((recipeId: string, cookedAt: string) => {
    commit(prev => {
      const existing = prev.find(s => s.recipeId === recipeId);
      if (existing) {
        return prev.map(s => s.recipeId === recipeId
          ? { ...s, wantToCook: false, cookedAt: [...(s.cookedAt ?? []), cookedAt] }
          : s
        );
      }
      return [...prev, { id: recipeId, recipeId, wantToCook: false, cookedAt: [cookedAt] }];
    });
  }, [commit]);

  const updateRating = useCallback((recipeId: string, rating: number) => {
    commit(prev => prev.map(s => s.recipeId === recipeId ? { ...s, rating } : s));
  }, [commit]);

  const unmarkCooked = useCallback((recipeId: string) => {
    commit(prev => prev.map(s => {
      if (s.recipeId !== recipeId) return s;
      const all = s.cookedAt ?? [];
      const remaining = all.slice(0, -1);
      const removed = all.slice(-1);
      return {
        ...s,
        cookedAt: remaining,
        // remember what was undone so a merge with a device that still lists it can't bring it back
        uncookedAt: [...(s.uncookedAt ?? []), ...removed],
        rating: remaining.length === 0 ? undefined : s.rating,
      };
    }));
  }, [commit]);

  const deleteState = useCallback((recipeId: string) => {
    commit(prev => prev.filter(s => s.recipeId !== recipeId));
  }, [commit]);

  /** Undo a delete. */
  const restoreState = useCallback((state: StateItem) => {
    commit(prev => [...prev.filter(s => s.id !== state.id), state]);
  }, [commit]);

  return { states, getState, isWantToCook, hasCooked, toggleWantToCook, markCooked, unmarkCooked, updateRating, deleteState, restoreState };
}
