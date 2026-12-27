"use client";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { useDropboxSync } from "@/hooks/useDropboxSync";
import { LINK_KEY, NO_LINK, type ClaudeLink } from "@/lib/claude/client";
import { mergeSettings } from "@/lib/syncMerge";

/** The link to the cook's Claude account, the same on all devices that share a Dropbox. */
export function useClaudeLink() {
  const { getValidAccessToken } = useDropboxAuth();
  const { value: link, setValue } = useDropboxSync<ClaudeLink>({
    dropboxPath: "/claude-link.json",
    localStorageKey: LINK_KEY,
    defaultValue: NO_LINK,
    getValidAccessToken,
    merge: mergeSettings, // the newest wins, as for settings
  });
  return { link, setLink: (next: Omit<ClaudeLink, "updatedAt">) => setValue({ ...next, updatedAt: new Date().toISOString() }) };
}
