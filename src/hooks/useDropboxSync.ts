"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { downloadFile, uploadFile } from "@/lib/dropbox/client";

interface UseDropboxSyncOptions<T> {
  dropboxPath:         string;
  localStorageKey:     string;
  defaultValue:        T;
  getValidAccessToken: () => Promise<string | null>;
  // Called when both local and remote data exist. If omitted, remote wins.
  merge?:              (local: T, remote: T) => T;
  onRemoteOnly?:       (remote: T) => T;
}

const RESYNC_MS = 15 * 60 * 1000;
const lastDownloadedAt = new Map<string, number>();

function shouldDownload(path: string): boolean {
  const last = lastDownloadedAt.get(path) ?? 0;
  return Date.now() - last > RESYNC_MS;
}

function markDownloaded(path: string) {
  lastDownloadedAt.set(path, Date.now());
}

/** This device may hold changes Dropbox hasn't seen: compare again at the next chance. */
function needsCatchUp(path: string) {
  lastDownloadedAt.delete(path);
}

const reconciling = new Set<string>(); // several components can use one file; one download serves all
const RETRY_MS = 5000;

// Registered before any component's own listener, so each of them (and each page opened later)
// compares with Dropbox again after a drop. This replaces reloading the page.
if (typeof window !== "undefined") window.addEventListener("online", () => lastDownloadedAt.clear());

let activeSyncs = 0;

function dispatchSyncEvent(syncing: boolean) {
  if (typeof window === "undefined") return;
  const lastSync = localStorage.getItem("dropbox-last-sync") ?? undefined;
  window.dispatchEvent(new CustomEvent("dropbox-sync", { detail: { syncing, lastSync } }));
}

function recordLastSync() {
  const ts = new Date().toISOString();
  localStorage.setItem("dropbox-last-sync", ts);
  dispatchSyncEvent(activeSyncs > 0);
}

function beginSync() { activeSyncs++; dispatchSyncEvent(true); }

function endSync(success: boolean) {
  if (success) recordLastSync();
  activeSyncs = Math.max(0, activeSyncs - 1);
  if (activeSyncs === 0) dispatchSyncEvent(false);
}

export function useDropboxSync<T>({
  dropboxPath,
  localStorageKey,
  defaultValue,
  getValidAccessToken,
  merge,
  onRemoteOnly,
}: UseDropboxSyncOptions<T>) {
  const [value, setValueState] = useState<T>(() => {
    if (typeof window === "undefined") return defaultValue;
    try {
      const stored = localStorage.getItem(localStorageKey);
      if (stored) return JSON.parse(stored) as T;
    } catch {}
    return defaultValue;
  });

  // Keep a ref that's always current so setValue can write to localStorage
  // synchronously without relying on the setValueState updater executing.
  const valueRef = useRef<T>(value);
  valueRef.current = value;

  // A background result (import enrichment, cooking times) can arrive after its page is gone. That
  // instance no longer hears about other changes, so it has to look again before it writes.
  const goneRef = useRef(false);
  useEffect(() => {
    goneRef.current = false;
    return () => { goneRef.current = true; };
  }, []);

  const [syncing, setSyncing] = useState(false);
  const debounceRef    = useRef<NodeJS.Timeout | null>(null);
  const mergeRef       = useRef(merge);
  const getTokenRef    = useRef(getValidAccessToken);
  mergeRef.current     = merge;
  getTokenRef.current  = getValidAccessToken;

  // Compare with Dropbox when opened (once per 15 min per path) and when the connection returns.
  // Always merge, never just upload: another device may have written while this one was offline.
  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined;

    const reconcile = async (): Promise<void> => {
      if (!shouldDownload(dropboxPath) || reconciling.has(dropboxPath)) return;
      reconciling.add(dropboxPath);
      let started = false;
      let ok = false;
      try {
        const token = await getTokenRef.current();
        if (!token) return;
        started = true;
        setSyncing(true);
        beginSync();
        const remote = await downloadFile(token, dropboxPath);
        if (remote !== null) {
          const parsed = JSON.parse(remote) as T;
          const localRaw = localStorage.getItem(localStorageKey);
          const local = localRaw ? (JSON.parse(localRaw) as T) : null;

          // Merge local additions into remote rather than overwriting
          const resolved = local !== null && mergeRef.current
            ? mergeRef.current(local, parsed)
            : onRemoteOnly?.(parsed) ?? parsed;

          valueRef.current = resolved;
          setValueState(resolved);
          const resolvedStr = JSON.stringify(resolved);
          localStorage.setItem(localStorageKey, resolvedStr);
          window.dispatchEvent(new CustomEvent(`cooked-ls:${localStorageKey}`, { detail: resolved }));

          // Push merged result back if it differs from remote (local had new items)
          if (resolvedStr !== remote) await uploadFile(token, dropboxPath, resolvedStr);
        } else {
          // File doesn't exist yet — bootstrap Dropbox with local data
          const local = localStorage.getItem(localStorageKey);
          await uploadFile(token, dropboxPath, local ?? JSON.stringify(defaultValue));
        }
        markDownloaded(dropboxPath);
        ok = true;
      } catch {
      } finally {
        reconciling.delete(dropboxPath);
        if (started) {
          endSync(ok);
          setSyncing(false);
        }
      }
    };

    const onOnline = () => {
      void reconcile();
      // "online" often fires a moment before anything loads. Does nothing if the first try worked.
      clearTimeout(retry);
      retry = setTimeout(() => void reconcile(), RETRY_MS);
    };

    void reconcile();
    window.addEventListener("online", onOnline);
    return () => {
      clearTimeout(retry);
      window.removeEventListener("online", onOnline);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Broadcast same-tab writes so sibling instances (different React component
  // trees using the same key — e.g. PantryModal + ShoppingPage) stay in sync.
  // The native "storage" event only fires in other tabs, not the current one.
  useEffect(() => {
    const eventName = `cooked-ls:${localStorageKey}`;
    const handleExternalWrite = (e: Event) => {
      const next = (e as CustomEvent<T>).detail;
      valueRef.current = next;
      setValueState(next);
    };
    window.addEventListener(eventName, handleExternalWrite);
    // Another hook instance may have written after this instance rendered but
    // before its listener was installed. Catch up without broadcasting again.
    try {
      const current = localStorage.getItem(localStorageKey);
      if (current && current !== JSON.stringify(valueRef.current)) {
        const next = JSON.parse(current) as T;
        valueRef.current = next;
        setValueState(next);
      }
    } catch {}
    return () => window.removeEventListener(eventName, handleExternalWrite);
  }, [localStorageKey]);

  const setValue = useCallback(
    (updater: T | ((prev: T) => T)) => {
      // Compute next synchronously from the ref (always current) so we can
      // write to localStorage immediately — before React processes the state
      // update. This prevents data loss when the calling component unmounts
      // (e.g. modal closing) before React runs the setValueState updater.
      if (goneRef.current) {
        try {
          const stored = localStorage.getItem(localStorageKey);
          if (stored) valueRef.current = JSON.parse(stored) as T;
        } catch {}
      }
      const next = typeof updater === "function" ? (updater as (p: T) => T)(valueRef.current) : updater;
      valueRef.current = next;

      try { localStorage.setItem(localStorageKey, JSON.stringify(next)); } catch {}

      // Notify sibling instances on this page before React batches the state update
      window.dispatchEvent(new CustomEvent(`cooked-ls:${localStorageKey}`, { detail: next }));

      setValueState(next);

      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(async () => {
        const token = await getTokenRef.current();
        if (!token) return needsCatchUp(dropboxPath);
        // What is stored now, not `next`: a merge may have landed in the meantime.
        const stored = goneRef.current ? localStorage.getItem(localStorageKey) : null;
        beginSync();
        let ok = false;
        try {
          await uploadFile(token, dropboxPath, stored ?? JSON.stringify(valueRef.current));
          ok = true;
        } catch {
          needsCatchUp(dropboxPath);
        }
        endSync(ok);
      }, 1500);
    },
    [dropboxPath, localStorageKey]
  );

  return { value, setValue, syncing };
}
