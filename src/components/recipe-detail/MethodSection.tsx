"use client";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { TmIcon } from "@/components/ui/TmIcon";
import { TimeStrip } from "@/components/cooking/TimeStrip";
import { InstructionSteps } from "@/components/recipe-detail/InstructionSteps";
import { describeSegment, formatSpan, segments, type PlanPair } from "@/lib/cookPlan";
import type { UnitSystem } from "@/lib/ingredientDisplay";
import type { CookingStep } from "@/types/recipe";

interface Props {
  steps: CookingStep[];
  /** Written by Cooked, because the source had no method. */
  suggested?: boolean;
  units: UnitSystem;
  pair: PlanPair;
  faster: boolean;
  onFaster: (faster: boolean) => void;
  /** undefined = this recipe has no Thermomix version */
  thermomix?: boolean;
  onThermomix: (on: boolean) => void;
  /** The times include corrections made by hand. */
  corrected?: boolean;
  onCorrect?: () => void;
}

function Stat({ value, label, saved }: { value: string; label: string; saved?: boolean }) {
  return (
    <div className="text-sm leading-tight text-ink-500">
      <strong className={cn("block text-base font-bold whitespace-nowrap", saved ? "text-sage-700" : "text-ink-900")}>{value}</strong>
      {label}
    </div>
  );
}

export function MethodSection({ steps, suggested, units, pair, faster, onFaster, thermomix, onThermomix, corrected, onCorrect }: Props) {
  const view = faster && pair.faster ? pair.faster : pair.original;
  const blocks = useMemo(() => segments(view), [view]);
  // A picked block belongs to one version of the strip: another version starts with none.
  const [picked, setPicked] = useState<{ view: typeof view; index: number } | null>(null);
  const index = picked?.view === view ? picked.index : -1;
  const block = blocks[index];
  const said = block && describeSegment(block);

  const lit = useMemo(() => {
    if (!block) return undefined;
    const map = new Map<number, "on" | "off">();
    block.off.forEach((p) => map.set(p.step, "off"));
    block.on.forEach((p) => map.set(p.step, "on"));
    return map;
  }, [block]);

  const shown = view.order.map((i) => steps[i]).filter(Boolean);

  return (
    <div className="py-5">
      <div className="flex items-center justify-between gap-2 min-h-10 mb-4">
        <h2 className="font-serif text-lg font-semibold text-ink-900">Method</h2>
        <div className="flex items-center gap-1.5 min-[360px]:gap-2">
          {thermomix !== undefined && (
            <button
              type="button"
              aria-pressed={thermomix}
              aria-label="Thermomix version"
              title="Thermomix version"
              onClick={() => onThermomix(!thermomix)}
              className={cn(
                "relative w-9 h-9 rounded-full flex items-center justify-center transition-colors after:absolute after:-inset-1",
                thermomix ? "bg-sage-600 text-white" : "bg-parchment-300 text-ink-700",
              )}
            >
              <TmIcon size={19} />
            </button>
          )}
          {pair.faster && (
            <div role="group" aria-label="Step order" className="flex bg-parchment-300 rounded-full p-[3px]">
              {([true, false] as const).map((f) => (
                <button
                  key={String(f)}
                  type="button"
                  aria-pressed={faster === f}
                  onClick={() => onFaster(f)}
                  className={cn(
                    "relative rounded-full px-2.5 min-[360px]:px-3 py-1 text-sm font-bold transition-colors after:absolute after:-inset-y-2 after:inset-x-0",
                    faster === f ? "bg-parchment-50 text-ink-900 shadow-sm" : "text-ink-700",
                  )}
                >
                  {f ? "Faster" : "Original"}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {steps.length === 0 && <p className="text-sm text-ink-500">This recipe has no method.</p>}
      {suggested && steps.length > 0 && (
        <p className="-mt-2 mb-4 text-sm text-ink-600">Method suggested by Cooked, not from the original recipe.</p>
      )}

      {steps.length > 1 && (
        <div className="mb-5">
          <div className="flex gap-6 mb-3">
            <Stat value={formatSpan(view.total)} label="about, in total" />
            <Stat value={formatSpan(view.hands)} label="hands-on" />
            {view === pair.faster && <Stat saved value={formatSpan(pair.original.total - view.total)} label="saved" />}
          </div>
          <TimeStrip
            slide
            className="h-11"
            segments={blocks}
            isCurrent={(i) => i === index}
            onPick={(i, sliding) => setPicked(!sliding && i === index ? null : { view, index: i })}
          />
          <p className="mt-2 min-h-[2.75rem] text-sm leading-snug text-ink-700" aria-live="polite">
            {said
              ? <><strong className="text-ink-900">{said.lead}</strong>{said.rest}</>
              : blocks.some((b) => b.on.length && b.off.length)
                ? "Where it splits, do the top part while the bottom one cooks."
                : blocks.some((b) => b.off.length) ? "Orange is hands-on, green cooks by itself." : "Hands-on all the way."}
          </p>
          {onCorrect && <button
            type="button"
            onClick={onCorrect}
            className="relative text-xs text-ink-500 hover:text-ink-900 underline underline-offset-2 after:absolute after:-inset-2.5"
          >
            {corrected ? "Timing corrected by you" : "Timing off?"}
          </button>}
        </div>
      )}

      <InstructionSteps steps={shown} units={units} thermomix={thermomix} lit={lit} />
    </div>
  );
}
