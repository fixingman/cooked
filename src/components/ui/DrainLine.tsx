"use client";
import { motion, useReducedMotion } from "framer-motion";

// Time left on an Undo toast. The parent must be `relative overflow-hidden`;
// give it a new `key` when the countdown restarts.
export function DrainLine({ ms }: { ms: number }) {
  if (useReducedMotion()) return null;
  return (
    <motion.span
      aria-hidden
      className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-saffron-400"
      initial={{ scaleX: 1 }}
      animate={{ scaleX: 0 }}
      transition={{ duration: ms / 1000, ease: "linear" }}
    />
  );
}
