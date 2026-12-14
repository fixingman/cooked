"use client";
import { useCallback, useMemo } from "react";
import { useDropboxSync } from "@/hooks/useDropboxSync";
import { liveOnly, mergeLww, reconcile, type Syncable } from "@/lib/syncMerge";

interface Options<T extends Syncable> {
  dropboxPath: string;
  localStorageKey: string;
  getValidAccessToken: () => Promise<string | null>;
  /** Optional extra pass after the id-level merge (e.g. shopping-list name de-duplication). */
  postMerge?: (merged: T[]) => T[];
}

/**
 * `useDropboxSync` for item collections with last-write-wins merging and delete markers.
 * - `items`  — live items only (what the UI should render)
 * - `commit` — mutate the live items with plain array code; edits are stamped and removals
 *              become tombstones so they survive offline restarts and multi-device merges.
 */
export function useSyncedCollection<T extends Syncable>({
  dropboxPath,
  localStorageKey,
  getValidAccessToken,
  postMerge,
}: Options<T>) {
  const { value: stored, setValue, syncing } = useDropboxSync<T[]>({
    dropboxPath,
    localStorageKey,
    defaultValue: [],
    getValidAccessToken,
    merge: (local, remote) => {
      const merged = mergeLww(local, remote);
      return postMerge ? postMerge(merged) : merged;
    },
  });

  const items = useMemo(() => liveOnly(stored), [stored]);

  const commit = useCallback(
    (updater: (live: T[]) => T[]) => {
      setValue(prev => reconcile(prev, updater(liveOnly(prev))));
    },
    [setValue],
  );

  return { items, commit, syncing };
}
