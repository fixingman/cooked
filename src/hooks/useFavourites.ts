"use client";
import { useCallback, useMemo } from "react";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { useSyncedCollection } from "@/hooks/useSyncedCollection";
import { normalizeFavourites, type FavouriteItem } from "@/lib/syncNormalize";

// Favourites are last-write-wins items with delete markers: un-favouriting on one device is no
// longer undone by another device that still lists the recipe.
export function useFavourites() {
  const { getValidAccessToken } = useDropboxAuth();
  const { items, commit } = useSyncedCollection<FavouriteItem>({
    dropboxPath:     "/favourites.json",
    localStorageKey: "cooked-favourites",
    getValidAccessToken,
    normalize: normalizeFavourites,
  });

  const ids = useMemo(() => items.map((i) => i.id), [items]);

  const toggle = useCallback((id: string) => {
    commit((prev) => prev.some((x) => x.id === id) ? prev.filter((x) => x.id !== id) : [...prev, { id }]);
  }, [commit]);

  const isFavourite = useCallback((id: string) => ids.includes(id), [ids]);

  return { toggle, isFavourite, favouriteIds: ids };
}
