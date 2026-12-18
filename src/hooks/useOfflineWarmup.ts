"use client";
import { useEffect } from "react";
import { changelog } from "@/data/changelog";
import { connectionAllowsWarmup, pendingWarmRoutes, pruneWarmed } from "@/lib/offlineWarmup";

const WARMED_KEY = "cooked-warmed-routes";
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
 * While online, quietly fetch the app's shell documents once per release so the service worker has
 * cached them. Saved recipes render inside the two static recipe shells (`/recipe`, `/recipe/cook`),
 * so this is a fixed handful of static requests — independent of how many recipes are saved — and
 * every saved recipe then opens and cooks offline, even one never visited on this device.
 *
 * Gentle: needs an active service worker, skips Data Saver / cellular / slow connections, runs when
 * the browser is idle, stops at the first failure (offline), and only marks a route warmed once it
 * is verifiably in the cache.
 */
export function useOfflineWarmup() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("caches" in window)) return;

    let running = false;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function warm() {
      if (running || cancelled) return;
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean; type?: string; effectiveType?: string } }).connection;
      if (!navigator.onLine || !connectionAllowsWarmup(conn) || !navigator.serviceWorker.controller) return;
      running = true;
      try {
        const warmed = pruneWarmed(readJson<Record<string, string>>(WARMED_KEY, {}));
        const queue = pendingWarmRoutes(warmed, VERSION);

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

    // Debounced trigger: after load, when back online.
    const schedule = (delay = 3000) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
        if (ric) ric(() => { void warm(); }, { timeout: 10000 });
        else void warm();
      }, delay);
    };

    const onTrigger = () => schedule();

    schedule(1500);
    window.addEventListener("online", onTrigger);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener("online", onTrigger);
    };
  }, []);
}
