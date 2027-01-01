"use client";
import { useEffect } from "react";
import { watchTap } from "@/lib/tapGuard";

/** Opens a page with a normal page load. `replace`: Back must not return to the current one. */
export function hardNavigate(href: string, replace = false) {
  // Next's router re-syncs history (replaceState to the *current* URL) around a failed
  // navigation, which cancels a pending page load. The page is about to be replaced, so freeze it.
  const noop = () => undefined;
  window.history.pushState = noop;
  window.history.replaceState = noop;
  if (replace) window.location.replace(href);
  else window.location.assign(href);
}

/**
 * BUG-018: without a connection Next's client router can't fetch the RSC payload for a tapped
 * link, falls back to a "browser navigation" and the tap appears to do nothing. A normal page
 * load is served from the service-worker document cache, so:
 *  - while the browser says it is offline, plain same-origin link taps navigate that way at once;
 *  - "lie-fi" (browser says online, nothing loads): the tap goes through the router as usual, and
 *    if the URL never changed within STUCK_AFTER_MS (lib/tapGuard) we fall back to the same page load (the SW's
 *    3 s network timeout then serves the cached document).
 * Normal online taps are untouched: they finish long before the timer fires.
 */
export function useOfflineLinks() {
  useEffect(() => {
    let stopWatching = () => {};
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      stopWatching(); // only the latest tap counts
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      if (!navigator.onLine) {
        e.preventDefault();
        e.stopPropagation(); // capture phase: keep Next's <Link> handler from also running
        hardNavigate(url.href);
        return;
      }

      stopWatching = watchTap(() => window.location.href, () => hardNavigate(url.href));
    };
    const onBack = () => stopWatching();
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onBack);
    return () => {
      stopWatching();
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onBack);
    };
  }, []);
}
