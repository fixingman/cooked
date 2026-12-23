"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const NAME = "recipe-photo";
/** Longest we hold the old screen waiting for the recipe page to appear. */
const WAIT_MS = 800;

type TransitionDocument = Document & {
  startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void> };
};

function waitForHero(): Promise<HTMLElement | null> {
  const started = Date.now();
  return new Promise((resolve) => {
    // Timers, not animation frames: frames are paused while the browser holds the old screen.
    const check = () => {
      const hero = document.querySelector<HTMLElement>("[data-hero-photo]");
      if (hero || Date.now() - started > WAIT_MS) resolve(hero);
      else window.setTimeout(check, 16);
    };
    check();
  });
}

/**
 * Tapping a recipe's photo card grows that photo into the top of the recipe page (View
 * Transitions). Browsers without it, reduced motion and offline taps navigate as before.
 * Must run after useOfflineLinks, which claims offline taps first.
 */
export function usePhotoTransition() {
  const router = useRouter();

  useEffect(() => {
    const doc = document as TransitionDocument;
    const onClick = (e: MouseEvent) => {
      if (!doc.startViewTransition || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const target = e.target as Element | null;
      if (target?.closest("button")) return; // buttons inside a card keep their own job
      const a = target?.closest("a");
      const img = a?.querySelector<HTMLImageElement>('img[data-nimg="fill"]');
      if (!a || !img?.complete || !img.naturalWidth) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname !== "/recipe") return;

      e.preventDefault();
      e.stopPropagation();
      const loaded = img.currentSrc;
      const frame = img.parentElement as HTMLElement; // the clipped box, not the zoomed image
      let hero: HTMLElement | null = null;
      frame.style.viewTransitionName = NAME;
      // Lets CSS lift the title and buttons above the growing photo (globals.css).
      document.documentElement.dataset.photoTransition = "true";

      const transition = doc.startViewTransition(async () => {
        frame.style.viewTransitionName = "";
        router.push(url.pathname + url.search);
        hero = await waitForHero();
        if (!hero) return;
        hero.style.viewTransitionName = NAME;
        // The card's copy is already loaded: show it until the large one arrives.
        hero.style.backgroundImage = `url("${loaded}")`;
        hero.dataset.placeholder = "true";
      });

      void transition.finished.finally(() => {
        delete document.documentElement.dataset.photoTransition;
        frame.style.viewTransitionName = "";
        if (hero) hero.style.viewTransitionName = "";
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);
}
