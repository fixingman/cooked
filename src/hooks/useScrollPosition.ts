"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { setArrivedByBack } from "@/lib/arrival";

const HOLD_MS = 1000;
const USER_EVENTS = ["touchstart", "wheel", "keydown", "pointerdown"] as const;

const here = () => window.location.pathname + window.location.search;

/**
 * Scrolls to `y` and stays there while the page fills in: it may still be too short to scroll that
 * far, and iOS Safari puts an old offset back once it grows. The first touch, wheel or key hands
 * control back.
 */
function holdAt(y: number, done: () => void): () => void {
  const go = () => {
    if (Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, behavior: "instant" });
  };
  const grown = new ResizeObserver(go);
  let timer = 0;
  const release = () => {
    window.clearTimeout(timer);
    grown.disconnect();
    window.removeEventListener("scroll", go);
    USER_EVENTS.forEach((e) => window.removeEventListener(e, release));
    done();
  };
  go();
  grown.observe(document.body);
  window.addEventListener("scroll", go, { passive: true });
  USER_EVENTS.forEach((e) => window.addEventListener(e, release, { passive: true }));
  timer = window.setTimeout(release, HOLD_MS);
  return release;
}

/**
 * A tapped page opens at the top; back/forward returns to where you were on it.
 * Next's router does neither reliably here: pages fill in after mount (so the browser's own restore
 * finds nothing to scroll), and the iPhone notch padding makes it skip the scroll to top.
 */
export function useScrollPosition(pathname: string) {
  const previous = useRef(pathname);
  const positions = useRef(new Map<string, number>());
  const returnTo = useRef<number | null>(null); // set by back/forward
  const holding = useRef(false);

  useEffect(() => {
    const remember = () => {
      if (!holding.current) positions.current.set(here(), window.scrollY);
    };
    const onPop = () => {
      // a popstate on the same path (query or hash only) must not count against the next tap
      const samePage = window.location.pathname === previous.current;
      returnTo.current = samePage ? null : positions.current.get(here()) ?? 0;
      setArrivedByBack(!samePage);
    };
    window.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("scroll", remember);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  useLayoutEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    const y = returnTo.current ?? 0;
    const toSection = !!window.location.hash && returnTo.current === null; // that section scrolls to itself
    returnTo.current = null;
    setArrivedByBack(false); // the new page has rendered by now
    if (toSection) return;
    holding.current = true;
    return holdAt(y, () => { holding.current = false; });
  }, [pathname]);
}
