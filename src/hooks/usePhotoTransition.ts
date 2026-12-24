"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { growPhoto } from "@/lib/growPhoto";

/** The radius of the box that clips the photo: the image itself has square corners. */
function clippedRadius(from: HTMLElement, to: HTMLElement) {
  for (let el: HTMLElement | null = from; el; el = el === to ? null : el.parentElement) {
    const s = getComputedStyle(el);
    const corners = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius];
    if (corners.some((c) => parseFloat(c) > 0)) return corners.join(" ");
  }
  return "0px";
}

/**
 * Tapping a recipe's photo card grows that photo into the top of the recipe page (lib/growPhoto).
 * Reduced motion and offline taps navigate as before.
 * Must run after useOfflineLinks, which claims offline taps first.
 */
export function usePhotoTransition() {
  const router = useRouter();

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = e.target as Element | null;
      if (target?.closest("button")) return; // buttons inside a card keep their own job
      const a = target?.closest("a");
      const img = a?.querySelector<HTMLImageElement>('img[data-nimg="fill"]');
      if (!a || !img?.complete || !img.naturalWidth) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname !== "/recipe") return;

      e.preventDefault();
      e.stopPropagation();
      const frame = img.parentElement as HTMLElement; // the clipped box, not the zoomed image
      growPhoto({
        rect: frame.getBoundingClientRect(),
        src: img.currentSrc,
        radius: clippedRadius(frame, a),
        navigate: () => router.push(url.pathname + url.search),
      });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [router]);
}
