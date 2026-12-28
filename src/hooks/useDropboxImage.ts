"use client";
import { useEffect, useState } from "react";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { loadPhoto, peekPhoto, type PhotoSize } from "@/lib/photoStore";

/** Longest a photo's place stays empty before the original site's photo is shown instead. */
const HOLD_MS = 4000;

/**
 * A recipe's own photo from Dropbox (kept on the device, see lib/photoStore).
 * `pending` = still finding out; show a placeholder, not another photo that would then be swapped.
 * `url: null` and not pending = there is none to show now, use the recipe's external photo.
 */
export function useDropboxImage(
  path: string | undefined,
  size: PhotoSize,
  enabled = true,
): { url: string | null; pending: boolean } {
  const { getValidAccessToken } = useDropboxAuth();
  const key = path ? `${size}:${path}` : null;
  const [settled, setSettled] = useState<{ key: string; url: string | null } | null>(null);

  const isSettled = settled?.key === key;
  const url = !path ? null : isSettled ? settled!.url : peekPhoto(path, size);

  useEffect(() => {
    if (!path || !key || !enabled || peekPhoto(path, size)) return;
    let done = false;
    // Once the placeholder has given way to another photo, a late arrival waits for the next visit.
    const settle = (found: string | null) => {
      if (done) return;
      done = true;
      setSettled({ key, url: found });
    };
    const timer = setTimeout(() => settle(null), HOLD_MS);
    void loadPhoto(path, size, getValidAccessToken).then(async photo => {
      // The card may already have the photo even if the full-width copy was never opened.
      settle(photo ?? (size === 1200 ? await loadPhoto(path, 750, async () => null) : null));
    });
    return () => { done = true; clearTimeout(timer); };
  }, [path, key, size, enabled, getValidAccessToken]);

  return { url, pending: !!path && !url && !isSettled };
}
