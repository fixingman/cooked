"use client";
import { useEffect } from "react";

/**
 * BUG-018: offline, Next's client router can't fetch the RSC payload for a tapped link, falls
 * back to a "browser navigation" and the tap appears to do nothing. A normal page load is served
 * from the service-worker document cache, so while offline we let plain same-origin link taps
 * navigate that way instead. Online behaviour is untouched.
 */
export function useOfflineLinks() {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (navigator.onLine) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation(); // capture phase: keep Next's <Link> handler from also running
      // Next's router re-syncs history (replaceState to the *current* URL) right after the tap,
      // which cancels a pending page load. The page is about to be replaced, so freeze history.
      const noop = () => undefined;
      window.history.pushState = noop;
      window.history.replaceState = noop;
      window.location.assign(url.href);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
}
