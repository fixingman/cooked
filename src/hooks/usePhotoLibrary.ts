"use client";
import { useEffect } from "react";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { connectionAllowsWarmup } from "@/lib/offlineWarmup";
import { keepPhotos, prunePhotos } from "@/lib/photoStore";
import type { Recipe } from "@/types/recipe";

function photosInUse(): string[] | null {
  try {
    const stored = localStorage.getItem("cooked-user-recipes");
    if (!stored) return null;
    return (JSON.parse(stored) as Recipe[]).filter((r) => !r.deletedAt).flatMap((r) => r.heroImageDropboxPath ?? []);
  } catch {
    return null;
  }
}

/**
 * Once per visit: fetch the recipe photos this device doesn't have yet (each one once, not on mobile
 * data where the browser tells us), and well after opening, drop those no recipe uses any more.
 */
export function usePhotoLibrary() {
  const { status, getValidAccessToken } = useDropboxAuth();

  useEffect(() => {
    if (status !== "connected") return;
    // After the photos on screen, and after new recipes have come in from Dropbox.
    const timer = setTimeout(() => {
      const { connection } = navigator as Navigator & { connection?: Parameters<typeof connectionAllowsWarmup>[0] };
      if (navigator.onLine && connectionAllowsWarmup(connection)) void keepPhotos(photosInUse() ?? [], getValidAccessToken).catch(() => {});
    }, 4000);
    return () => clearTimeout(timer);
  }, [status, getValidAccessToken]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const paths = photosInUse();
      if (paths) void prunePhotos(paths).catch(() => {});
      try {
        // Expired links from before photos were kept on the device (up to v0.48).
        Object.keys(localStorage).filter((k) => k.startsWith("cooked-img-cache:")).forEach((k) => localStorage.removeItem(k));
      } catch {}
    }, 20_000);
    return () => clearTimeout(timer);
  }, []);
}
