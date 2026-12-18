"use client";
import { useEffect } from "react";

/** How long a tapped link may take before we assume the connection is not really working. */
const STUCK_AFTER_MS = 4500;

function hardNavigate(href: string) {
  // Next's router re-syncs history (replaceState to the *current* URL) around a failed
  // navigation, which cancels a pending page load. The page is about to be replaced, so freeze it.
  const noop = () => undefined;
  window.history.pushState = noop;
  window.history.replaceState = noop;
  window.location.assign(href);
}

/**
 * BUG-018: without a connection Next's client router can't fetch the RSC payload for a tapped
 * link, falls back to a "browser navigation" and the tap appears to do nothing. A normal page
 * load is served from the service-worker document cache, so:
 *  - while the browser says it is offline, plain same-origin link taps navigate that way at once;
 *  - "lie-fi" (browser says online, nothing loads): the tap goes through the router as usual, and
 *    if the URL hasn't changed after STUCK_AFTER_MS we fall back to the same page load (the SW's
 *    3 s network timeout then serves the cached document).
 * Normal online taps are untouched: they finish long before the timer fires.
 */
export function useOfflineLinks() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;

      if (!navigator.onLine) {
        e.preventDefault();
        e.stopPropagation(); // capture phase: keep Next's <Link> handler from also running
        hardNavigate(url.href);
        return;
      }

      const from = window.location.href;
      window.setTimeout(() => {
        if (window.location.href === from) hardNavigate(url.href);
      }, STUCK_AFTER_MS);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}
