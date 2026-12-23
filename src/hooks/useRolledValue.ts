"use client";
import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

/** Follows `value` by counting from the old one to the new, so a change is seen. Still on mount. */
export function useRolledValue(value: number, duration: number, delay = 0): number {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (current.current === value) return;
    const show = (v: number) => { current.current = v; setShown(v); };
    if (reduceMotion) { show(value); return; }
    const run = animate(current.current, value, { duration, delay, ease: "easeOut", onUpdate: show });
    return () => run.stop();
  }, [value, duration, delay, reduceMotion]);

  return shown;
}
