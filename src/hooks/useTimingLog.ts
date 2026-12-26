"use client";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { useSyncedCollection } from "@/hooks/useSyncedCollection";
import type { TimingFix } from "@/lib/timingLog";

export function useTimingLog() {
  const { getValidAccessToken } = useDropboxAuth();
  return useSyncedCollection<TimingFix>({
    dropboxPath: "/timing-log.json",
    localStorageKey: "cooked-timing-log",
    getValidAccessToken,
  });
}
