"use client";
import { useEffect, useRef, useState } from "react";
import { blockWidths } from "@/lib/blockWidths";
import { cn } from "@/lib/cn";
import { describeSegment, formatSpan, type Segment } from "@/lib/cookPlan";

const LONG_WAIT = 150; // an overnight rise would squash everything else: drawn shorter, with a break mark
const LONG_AS = 110;

const drawn = (s: Segment) => (!s.on.length && s.minutes > LONG_WAIT ? LONG_AS : s.minutes);
/** Two neighbours that belong to one wait are drawn as one unbroken shape. */
const sameWait = (a?: Segment, b?: Segment) => !!a && !!b && a.off.some((p) => b.off.includes(p));

function blockLabel(s: Segment, width: number): { on: string; off: string } {
  const long = s.minutes >= 90;
  const short = long && width > 62 ? formatSpan(s.minutes) : `${s.minutes}`;
  const fits = width > (s.minutes > 99 ? 28 : 18);
  const plain = fits ? short : "";
  if (s.on.length) return { on: plain, off: "" };
  return { on: "", off: width > (long ? 86 : 50) ? `${short} free` : plain };
}

/** Orange is you, green cooks by itself. Two rows only where both happen at once. */
export function TimeStrip({
  segments,
  isCurrent,
  isPast,
  onPick,
  slide = false,
  className,
}: {
  segments: Segment[];
  isCurrent: (index: number) => boolean;
  isPast?: (index: number) => boolean;
  onPick: (index: number, sliding: boolean) => void;
  /** Slide a finger along it to read blocks too short to show a number. */
  slide?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const slid = useRef(false);
  const last = useRef(-1);
  const down = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { gap, min, widths } = blockWidths(segments.map(drawn), width);

  const indexAt = (e: React.PointerEvent) => {
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-block]");
    return hit && ref.current?.contains(hit) ? Number(hit.dataset.block) : -1;
  };

  return (
    <div
      ref={ref}
      role="group"
      aria-label="Cooking time"
      className={cn("flex select-none", slide && "touch-pan-y", className)}
      onPointerDown={slide ? (e) => { down.current = true; slid.current = false; last.current = indexAt(e); } : undefined}
      onPointerMove={slide ? (e) => {
        if (!down.current || (e.pointerType === "mouse" && !e.buttons)) return;
        const i = indexAt(e);
        if (i < 0 || i === last.current) return;
        if (!slid.current && last.current >= 0) slid.current = true;
        last.current = i;
        onPick(i, true);
      } : undefined}
      onPointerUp={slide ? () => { down.current = false; } : undefined}
      onPointerCancel={slide ? () => { down.current = false; slid.current = false; } : undefined}
    >
      {segments.map((s, i) => {
        const both = s.on.length > 0 && s.off.length > 0;
        const current = isCurrent(i);
        const label = blockLabel(s, widths[i]);
        const joinLeft = sameWait(segments[i - 1], s);
        const joinRight = sameWait(s, segments[i + 1]);
        const said = describeSegment(s);
        return (
          <button
            key={`${s.start}-${s.minutes}`}
            type="button"
            data-block={i}
            aria-label={`${said.lead}${said.rest}`}
            aria-pressed={current}
            onClick={() => {
              if (slid.current) { slid.current = false; return; } // the slide already picked
              onPick(i, false);
            }}
            style={{ flexGrow: drawn(s), minWidth: width ? min : undefined, marginLeft: i > 0 && !joinLeft ? gap : undefined }}
            className={cn(
              "basis-0 min-w-0 h-full flex flex-col text-sm font-bold leading-none whitespace-nowrap rounded-lg",
              "transition-opacity duration-200 motion-reduce:transition-none",
              isPast?.(i) && "opacity-35",
            )}
          >
            {s.on.length > 0 && (
              <span className={cn(
                "flex-1 min-h-0 flex items-center justify-center overflow-hidden transition-colors motion-reduce:transition-none",
                both ? "rounded-md mb-0.5 text-[13px]" : "rounded-lg",
                both && joinLeft && "ml-0.5",
                both && joinRight && "mr-0.5",
                current ? "bg-saffron-500 text-ink-900" : "bg-saffron-300/50 text-saffron-700",
              )}>
                {label.on}
              </span>
            )}
            {s.off.length > 0 && (
              <span
                className={cn(
                  "flex-1 min-h-0 flex items-center justify-center overflow-hidden transition-colors motion-reduce:transition-none",
                  both ? "rounded-md" : "rounded-lg",
                  joinLeft && "rounded-l-none",
                  joinRight && "rounded-r-none",
                  current && !both ? "bg-sage-600 text-white" : "bg-sage-200 text-sage-700",
                )}
                style={drawn(s) < s.minutes ? {
                  backgroundImage: "linear-gradient(105deg, transparent 40%, #FAF7F2 40%, #FAF7F2 46%, transparent 46%, transparent 54%, #FAF7F2 54%, #FAF7F2 60%, transparent 60%)",
                  backgroundSize: "28px 100%",
                  backgroundRepeat: "no-repeat",
                } : undefined}
              >
                {label.off}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
