"use client";
import { useEffect, useState } from "react";
import { Check, Copy, Timer } from "lucide-react";
import { useMounted } from "@/hooks/useMounted";
import { useTimingLog } from "@/hooks/useTimingLog";
import { describeTimes, formatTimingLog } from "@/lib/timingLog";

/** Step timings the user corrected, to copy as a report. Shown only once there is one. */
export function TimingLogSection() {
  const { items } = useTimingLog();
  const mounted = useMounted();
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 3000);
    return () => clearTimeout(t);
  }, [copied]);

  if (!mounted || items.length === 0) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(formatTimingLog(items));
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  }

  return (
    <div className="border-t border-parchment-300 py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <Timer size={16} className="shrink-0 text-ink-500 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-ink-800">Timing fixes</p>
            <p className="text-xs text-ink-400 mt-0.5">
              {copied === "no"
                ? "Couldn't copy. Open the list below and copy it by hand."
                : `${items.length} step${items.length !== 1 ? "s" : ""} you corrected. Saved with your recipes, never sent to anyone.`}
            </p>
          </div>
        </div>
        <button
          onClick={copy}
          className="shrink-0 flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-ink-900 text-parchment-100"
        >
          {copied === "yes" ? <Check size={12} /> : <Copy size={12} />}
          {copied === "yes" ? "Copied" : "Copy"}
        </button>
      </div>
      <details className="mt-2 text-xs text-ink-500">
        <summary className="cursor-pointer">Show them</summary>
        <ul className="mt-1.5 space-y-1.5">
          {items.map((e) => (
            <li key={e.id}>
              <span className="font-medium text-ink-700">{e.title}, step {e.step}</span>
              <span className="block">{describeTimes(e.was)} → {describeTimes(e.now)}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
