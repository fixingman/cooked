"use client";
import { motion } from "framer-motion";
import { BellRing, Timer } from "lucide-react";
import { pad } from "@/lib/formatTime";

export interface RunningTimerChip {
  stepIndex: number;
  remaining: number;
}

export function RunningTimersStrip({
  chips,
  onGo,
}: {
  chips: RunningTimerChip[];
  onGo: (stepIndex: number) => void;
}) {
  if (chips.length === 0) return null;
  return (
    <div className="flex items-center gap-2 px-5 py-2 border-b border-parchment-300 overflow-x-auto">
      <Timer size={13} className="text-ink-400 shrink-0" />
      {chips.map((c) => (
        <button
          key={c.stepIndex}
          onClick={() => onGo(c.stepIndex)}
          className="shrink-0 text-xs font-medium tabular-nums text-ink-700 bg-parchment-200 border border-parchment-300 rounded-full px-2.5 py-1"
        >
          Step {c.stepIndex + 1} · {pad(Math.floor(c.remaining / 60))}:{pad(c.remaining % 60)}
        </button>
      ))}
    </div>
  );
}

export function TimerDoneBanner({
  stepNumber,
  silent,
  onGo,
  onAddMinute,
  onDismiss,
}: {
  stepNumber: number;
  silent: boolean;
  onGo: () => void;
  onAddMinute: () => void;
  onDismiss: () => void;
}) {
  return (
    <motion.div
      role="alert"
      initial={{ y: -16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: -16, opacity: 0 }}
      className="absolute top-40 inset-x-4 z-20 mx-auto max-w-md flex items-center gap-3 bg-saffron-500 text-white rounded-2xl px-4 py-3 shadow-card-lg"
    >
      <BellRing size={18} className="shrink-0" />
      <p className="flex-1 text-sm font-medium">
        {silent ? `Step ${stepNumber} timer finished while you were away` : `Step ${stepNumber} timer is done`}
      </p>
      <button onClick={onAddMinute} className="shrink-0 text-sm font-semibold bg-white/20 rounded-full px-2.5 py-1">+1 min</button>
      <button onClick={onGo} className="text-sm font-semibold underline underline-offset-2">Go</button>
      <button onClick={onDismiss} className="text-sm opacity-80">Dismiss</button>
    </motion.div>
  );
}
