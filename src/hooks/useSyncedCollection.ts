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
  /** Lift older stored shapes (e.g. string[] favourites) into items with an `id`. Applied to local, remote and every read. */
  normalize?: (raw: unknown[]) => T[];
  /** Adjust the local copy before it is merged with a downloaded one. */
  prepareLocal?: (local: T[], remote: T[]) => T[];
  /** Field-level merge when both copies are live (see mergeLww). */
  resolve?: (winner: T, loser: T) => T;
  /** Value for a brand-new install (default: empty). */
  defaultValue?: T[];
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
  normalize,
  prepareLocal,
  resolve,
  defaultValue = [],
}: Options<T>) {
  const norm = (raw: T[]): T[] => (normalize ? normalize(raw as unknown[]) : raw);
  const { value: stored, setValue, syncing } = useDropboxSync<T[]>({
    dropboxPath,
    localStorageKey,
    defaultValue,
    getValidAccessToken,
    onRemoteOnly: postMerge ? remote => postMerge(norm(remote)) : undefined,
    merge: (local, remote) => {
      const theirs = norm(remote);
      const ours = prepareLocal ? prepareLocal(norm(local), theirs) : norm(local);
      const merged = mergeLww(ours, theirs, Date.now(), resolve);
      return postMerge ? postMerge(merged) : merged;
    },
  });

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items = useMemo(() => liveOnly(norm(stored)), [stored]);

  const commit = useCallback(
    (updater: (live: T[]) => T[]) => {
      setValue(prev => { const base = norm(prev); return reconcile(base, updater(liveOnly(base))); });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setValue],
  );

  return { items, commit, syncing };
}
