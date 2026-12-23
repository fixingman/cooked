"use client";
import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

/** A number that counts from its old value to the new one, so a change is seen. Still on mount. */
export function RollingNumber({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (current.current === value) return;
    const show = (v: number) => { current.current = v; setShown(v); };
    if (reduceMotion) { show(value); return; }
    // the delay lets a side panel finish sliding away first
    const run = animate(current.current, value, { duration: 0.9, delay: 0.25, ease: "easeOut", onUpdate: show });
    return () => run.stop();
  }, [value, reduceMotion]);

  // keep the precision of the target (trans fat has one decimal)
  const decimals = Number.isInteger(value) ? 0 : 1;
  return <>{Number(shown.toFixed(decimals))}</>;
}
