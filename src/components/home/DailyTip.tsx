"use client";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { TIPS } from "@/data/tips";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { useSyncedCollection } from "@/hooks/useSyncedCollection";
import { localDay, pickTip, type SeenTip } from "@/lib/dailyTip";
import type { DietaryTag } from "@/types/recipe";

/** How long the line has to be on screen before it counts as seen. */
const SEEN_AFTER_MS = 1000;

export function DailyTip({ diets }: { diets: DietaryTag[] }) {
  const { getValidAccessToken } = useDropboxAuth();
  const { items: seen, commit } = useSyncedCollection<SeenTip>({
    dropboxPath: "/tips-seen.json",
    localStorageKey: "cooked-tips-seen",
    getValidAccessToken,
  });

  const [today, setToday] = useState(() => localDay());
  const [shown, setShown] = useState(false);
  const ref = useRef<HTMLParagraphElement>(null);
  const reducedMotion = useReducedMotion();
  const tip = pickTip(TIPS, seen, today, diets);
  const tipId = tip?.id;
  const alreadySeen = seen.some((s) => s.id === tipId && s.seenOn === today);

  // The app can stay open past midnight: look at the date again when it comes back.
  useEffect(() => {
    const refresh = () => setToday(localDay());
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || !tipId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (!entry.isIntersecting) return;
        setShown(true);
        if (alreadySeen) return;
        timer = setTimeout(() => {
          if (document.visibilityState !== "visible") return;
          commit((prev) => [...prev.filter((s) => s.id !== tipId), { id: tipId, seenOn: today }]);
        }, SEEN_AFTER_MS);
      },
      // the bottom strip sits behind the floating nav, so it doesn't count as on screen
      { threshold: 1, rootMargin: "0px 0px -80px 0px" },
    );
    observer.observe(el);
    return () => { clearTimeout(timer); observer.disconnect(); };
  }, [tipId, today, alreadySeen, commit]);

  if (!tip) return null;
  const [before, after] = tip.text.split(tip.mark);

  return (
    <p ref={ref} className="mx-auto max-w-[19rem] md:max-w-xl py-4 text-center text-balance font-serif text-lg leading-relaxed text-ink-900">
      {before}
      <span
        style={{
          background: "linear-gradient(transparent 56%, #FBD79B 56%, #FBD79B 94%, transparent 94%) no-repeat",
          backgroundSize: shown ? "100% 100%" : "0% 100%",
          transition: reducedMotion ? "none" : "background-size 0.8s cubic-bezier(.4,0,.2,1) 0.35s",
          WebkitBoxDecorationBreak: "clone",
          boxDecorationBreak: "clone",
        }}
      >
        {tip.mark}
      </span>
      {after}
    </p>
  );
}
