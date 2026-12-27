"use client";
import { useEffect } from "react";

/** On the "You're offline" page only: load the page that was asked for once the connection is back. */
export function RetryWhenOnline() {
  useEffect(() => {
    const retry = () => window.location.reload();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);
  return null;
}
