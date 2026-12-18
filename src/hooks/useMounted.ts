"use client";
import { useEffect, useState } from "react";

/**
 * False on the server and during hydration, true afterwards. Use to gate UI that depends on
 * client-only data (localStorage-backed recipes, settings, clock) so server HTML and the first
 * client render match — otherwise React logs #418/#422 and re-renders the page (BUG-014, BUG-017).
 */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}
