"use client";
import { useEffect, useState } from "react";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { keptPhoto, loadPhoto, peekPhoto, type PhotoSize } from "@/lib/photoStore";

/** Longest a photo's place stays empty before the original site's photo is shown instead. */
const HOLD_MS = 4000;

/**
 * A recipe's own photo from Dropbox (kept on the device, see lib/photoStore).
 * `pending` = still finding out; show a placeholder, not another photo that would then be swapped.
 * The full-width photo (1200) starts as the card's copy when only that is on the device. It is replaced by the
 * sharper one when that arrives, or with `upgrade: false` on the next visit.
 * `url: null` and not pending = there is none to show now, use the recipe's external photo.
 */
export function useDropboxImage(
  path: string | undefined,
  size: PhotoSize,
  { enabled = true, upgrade = true }: { enabled?: boolean; upgrade?: boolean } = {},
): { url: string | null; pending: boolean } {
  const { getValidAccessToken } = useDropboxAuth();
  const key = path ? `${size}:${path}` : null;
  const [settled, setSettled] = useState<{ key: string; url: string | null } | null>(null);

  const isSettled = settled?.key === key;
  const url = !path ? null : isSettled ? settled!.url : peekPhoto(path, size) ?? (size === 1200 ? peekPhoto(path, 750) : null);

  useEffect(() => {
    if (!path || !key || !enabled || peekPhoto(path, size)) return;
    let done = false;
    // Once the placeholder has given way to another photo, a late arrival waits for the next visit.
    const settle = (found: string | null, last = true) => {
      if (done) return;
      done = last;
      clearTimeout(timer);
      setSettled({ key, url: found });
    };
    const timer = setTimeout(() => settle(null), HOLD_MS);
    const full = loadPhoto(path, size, getValidAccessToken);
    void (async () => {
      const small = size === 1200 && !(await keptPhoto(path, 1200)) ? await keptPhoto(path, 750) : null;
      if (small) settle(small, !upgrade);
      const photo = await full;
      if (photo && small && !done) {
        const img = new Image();
        img.src = photo;
        await img.decode().catch(() => {}); // ready to paint, so the change doesn't blink
      }
      settle(photo ?? small);
    })();
    return () => { done = true; clearTimeout(timer); };
  }, [path, key, size, enabled, upgrade, getValidAccessToken]);

  return { url, pending: !!path && !url && !isSettled };
}
