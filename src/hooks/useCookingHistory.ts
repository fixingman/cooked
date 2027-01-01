"use client";
import { useCallback, useMemo } from "react";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { useSyncedCollection } from "@/hooks/useSyncedCollection";
import { cookingHistory as mockHistory } from "@/data/cookingHistory";
import { normalizeHistory, type HistoryItem } from "@/lib/syncNormalize";
import type { CookingHistoryEntry } from "@/types/recipe";

// Entries are keyed by `cookedAt` (their `id`). Last-write-wins + delete markers, so a removed
// entry (undo "mark as cooked") stays removed after syncing with another device.
export function useCookingHistory() {
  const { getValidAccessToken } = useDropboxAuth();
  const { items, commit } = useSyncedCollection<HistoryItem>({
    dropboxPath:     "/history.json",
    localStorageKey: "cooked-history",
    getValidAccessToken,
    normalize:       normalizeHistory,
    defaultValue:    normalizeHistory(mockHistory),
  });

  const history: HistoryItem[] = useMemo(
    () => [...items].sort((a, b) => b.cookedAt.localeCompare(a.cookedAt)),
    [items],
  );

  const addEntry = useCallback((entry: CookingHistoryEntry) => {
    // Replace the entry with the same cookedAt — handles rating/note updates without duplicates
    commit((prev) => [{ ...entry, id: entry.cookedAt }, ...prev.filter((e) => e.id !== entry.cookedAt)]);
  }, [commit]);

  const clearHistory = useCallback(() => commit(() => []), [commit]);

  const deleteLastEntry = useCallback((recipeId: string) => {
    commit((prev) => {
      const last = prev
        .filter((e) => e.recipeId === recipeId)
        .sort((a, b) => b.cookedAt.localeCompare(a.cookedAt))[0];
      return last ? prev.filter((e) => e.id !== last.id) : prev;
    });
  }, [commit]);

  const deleteRecipeHistory = useCallback((recipeId: string) => {
    commit((prev) => prev.filter((e) => e.recipeId !== recipeId));
  }, [commit]);

  /** Undo a delete. */
  const restoreEntries = useCallback((entries: HistoryItem[]) => {
    const ids = new Set(entries.map((e) => e.id));
    commit((prev) => [...prev.filter((e) => !ids.has(e.id)), ...entries]);
  }, [commit]);

  return { history, addEntry, clearHistory, deleteLastEntry, deleteRecipeHistory, restoreEntries };
}
