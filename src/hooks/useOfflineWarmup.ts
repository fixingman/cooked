"use client";
import { useEffect } from "react";
import { changelog } from "@/data/changelog";
import { liveOnly } from "@/lib/syncMerge";
import { pendingWarmRoutes, pruneWarmed } from "@/lib/offlineWarmup";
import type { Recipe } from "@/types/recipe";

const WARMED_KEY = "cooked-warmed-routes";
const RECIPES_KEY = "cooked-user-recipes";
const VERSION = changelog[0].version;

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * While online, quietly fetch every saved recipe's detail + cook document (and the main app
 * routes) once per release so the service worker has cached them — saved recipes then open and
 * cook offline even if they were never visited on this device.
 *
 * Gentle by design: needs an active service worker (otherwise the fetch wouldn't be cached),
 * skips Data Saver, runs 2 at a time after the page has settled, stops at the first failure
 * (offline), and only marks a route warmed once it is verifiably in the cache.
 */
export function useOfflineWarmup() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("caches" in window)) return;

    let running = false;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function warm() {
      if (running || cancelled) return;
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      if (!navigator.onLine || conn?.saveData || !navigator.serviceWorker.controller) return;
      running = true;
      try {
        // Newest recipes first (new items are prepended in the stored list).
        const slugs = liveOnly(readJson<Recipe[]>(RECIPES_KEY, [])).map(r => r.slug).filter(Boolean);
        const warmed = pruneWarmed(slugs, readJson<Record<string, string>>(WARMED_KEY, {}));
        const queue = pendingWarmRoutes(slugs, warmed, VERSION);

        const worker = async () => {
          for (let path = queue.shift(); path && !cancelled; path = queue.shift()) {
            try {
              const res = await fetch(path, { credentials: "same-origin" });
              if (!res.ok) continue;
              await res.arrayBuffer(); // drain so the SW can finish writing its copy
              await sleep(120);        // the SW stores the response just after handing it over
              if (await caches.match(path)) {
                warmed[path] = VERSION;
                localStorage.setItem(WARMED_KEY, JSON.stringify(warmed));
              }
            } catch {
              queue.length = 0; // network gone — stop; retried on the next trigger
              return;
            }
          }
        };
        await Promise.all([worker(), worker()]);
      } finally {
        running = false;
      }
    }

    // Debounced trigger: after load, when back online, when recipes change, when a sync finishes.
    const schedule = (delay = 3000) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void warm(); }, delay);
    };
    const onSync = (e: Event) => {
      if (!(e as CustomEvent<{ syncing?: boolean }>).detail?.syncing) schedule();
    };

    const onTrigger = () => schedule();
    const recipesEvent = `cooked-ls:${RECIPES_KEY}`;

    schedule(1500);
    window.addEventListener("online", onTrigger);
    window.addEventListener(recipesEvent, onTrigger);
    window.addEventListener("dropbox-sync", onSync);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener("online", onTrigger);
      window.removeEventListener(recipesEvent, onTrigger);
      window.removeEventListener("dropbox-sync", onSync);
    };
  }, []);
}
