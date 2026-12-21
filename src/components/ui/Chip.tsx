"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

interface ChipProps {
  label: string;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  /** Show a check while active. Off for chips like "All" that are a reset, not a selection. */
  check?: boolean;
}

export function Chip({ label, active, onClick, className, check = true }: ChipProps) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.button
      type="button"
      aria-pressed={!!active}
      whileTap={reduceMotion ? undefined : { scale: 0.95 }}
      onClick={onClick}
      className={cn(
        "inline-flex items-center px-4 py-1.5 rounded-chip text-sm font-medium transition-colors duration-200 select-none whitespace-nowrap border",
        active
          ? "bg-ink-900 text-parchment-100 border-ink-900"
          : "bg-parchment-200 text-ink-700 border-parchment-300 hover:bg-parchment-300 hover:border-parchment-400",
        className
      )}
    >
      <AnimatePresence initial={false}>
        {check && active && (
          // The wrapper grows from zero width, so the chip springs wider to make room.
          <motion.span
            aria-hidden
            className="inline-flex overflow-hidden"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: "auto", opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 30, mass: 0.5 }}
          >
            <Check size={12} strokeWidth={3} className="mr-1.5 shrink-0" />
          </motion.span>
        )}
      </AnimatePresence>
      {label}
    </motion.button>
  );
}
