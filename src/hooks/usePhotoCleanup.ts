"use client";
import { useEffect } from "react";
import { prunePhotos } from "@/lib/photoStore";
import type { Recipe } from "@/types/recipe";

/** Once per visit, well after opening: drop kept photos that no recipe uses any more. */
export function usePhotoCleanup() {
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        // Expired links from before photos were kept on the device (up to v0.48).
        Object.keys(localStorage).filter((k) => k.startsWith("cooked-img-cache:")).forEach((k) => localStorage.removeItem(k));
        const stored = localStorage.getItem("cooked-user-recipes");
        if (!stored) return;
        const live = (JSON.parse(stored) as Recipe[]).filter((r) => !r.deletedAt);
        void prunePhotos(live.flatMap((r) => r.heroImageDropboxPath ?? [])).catch(() => {});
      } catch {}
    }, 20_000);
    return () => clearTimeout(timer);
  }, []);
}
