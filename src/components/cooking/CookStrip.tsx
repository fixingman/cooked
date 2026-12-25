"use client";
import { useMemo } from "react";
import { TimeStrip } from "./TimeStrip";
import { formatSpan, segments, type PlanView } from "@/lib/cookPlan";

/** Where you are in the dish, and when you can next walk away. Tap a block to go to that step. */
export function CookStrip({ view, current, onGo }: { view: PlanView; current: number; onGo: (step: number) => void }) {
  const blocks = useMemo(() => segments(view, true), [view]);
  const start = view.parts.find((p) => p.step === current)?.start ?? 0;
  const pause = blocks.find((b) => b.start >= start && !b.on.length);

  return (
    <nav aria-label="Steps" className="shrink-0 px-4 pt-2.5 pb-2 border-b border-parchment-300">
      <TimeStrip
        className="h-9"
        segments={blocks}
        isCurrent={(i) => blocks[i].on.some((p) => p.step === current)}
        isPast={(i) => blocks[i].start + blocks[i].minutes <= start}
        onPick={(i) => onGo(blocks[i].on[0]?.step ?? Math.max(...blocks[i].off.map((p) => p.step)))}
      />
      <p className="mt-1.5 text-[13px] leading-snug text-ink-700">
        <strong className="text-ink-900">About {formatSpan(view.total - start)} left.</strong>{" "}
        {pause ? `Next break: ${formatSpan(pause.minutes)}.` : "No more waiting."}
      </p>
    </nav>
  );
}
