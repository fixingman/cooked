"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { Minus, Plus, X } from "lucide-react";
import { APP_VERSION } from "@/lib/version";
import { useTimingLog } from "@/hooks/useTimingLog";
import type { useCookPlan } from "@/hooks/useCookPlan";
import { MAX_OFF, MAX_ON, nudgeMinutes } from "@/lib/cookPlan";
import { logCorrection, sameTimes, type StepTimes } from "@/lib/timingLog";
import type { Recipe } from "@/types/recipe";

interface Row extends StepTimes {
  waits: boolean;
}

const toTimes = (r: Row): StepTimes => ({ on: Math.max(1, r.on), off: r.waits ? Math.max(1, r.off) : 0 });

function Minutes({ label, name, value, max, onChange }: {
  label: string; name: string; value: number; max: number; onChange: (n: number) => void;
}) {
  const button = "w-9 h-9 shrink-0 flex items-center justify-center rounded-full bg-parchment-300 text-ink-700 active:bg-parchment-400 disabled:opacity-40";
  return (
    <div className="flex items-center justify-between gap-2 mt-2">
      <span className="text-sm text-ink-700 whitespace-nowrap">{label}</span>
      <span className="flex items-center gap-1 min-[360px]:gap-1.5">
        <button type="button" aria-label={`Less, ${name}`} disabled={value <= 1} onClick={() => onChange(nudgeMinutes(value, -1, max))} className={button}>
          <Minus size={14} />
        </button>
        <input
          type="number"
          inputMode="numeric"
          aria-label={`Minutes ${name}`}
          value={value || ""}
          onChange={(e) => onChange(Math.min(max, Math.max(0, Math.round(Number(e.target.value)) || 0)))}
          className="w-11 min-[360px]:w-14 h-9 text-center text-base font-bold tabular-nums text-ink-900 bg-parchment-50 border border-parchment-300 rounded-lg [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        <button type="button" aria-label={`More, ${name}`} disabled={value >= max} onClick={() => onChange(nudgeMinutes(value, 1, max))} className={button}>
          <Plus size={14} />
        </button>
        <span className="text-sm text-ink-500">min</span>
      </span>
    </div>
  );
}

/** Correct a step's timing by hand. The fix stays with the recipe and goes into the timing log. */
export function TimingSheet({ recipe, plan, thermomix, onClose }: {
  recipe: Recipe;
  plan: ReturnType<typeof useCookPlan>;
  /** The Thermomix version is on screen: its steps are timed by their machine settings. */
  thermomix: boolean;
  onClose: () => void;
}) {
  const { commit: commitLog } = useTimingLog();
  const [start] = useState<Row[]>(() => plan.facts.map((f) => ({ on: f.on, off: f.off, waits: f.off > 0 })));
  const [rows, setRows] = useState(start);
  const changed = rows.some((r, i) => !sameTimes(toTimes(r), start[i]));

  const setRow = (i: number, change: Partial<Row>) => setRows((all) => all.map((r, j) => (j === i ? { ...r, ...change } : r)));

  function setWaits(i: number, waits: boolean) {
    const r = rows[i];
    if (r.waits === waits) return;
    if (start[i].waits === waits) return setRow(i, start[i]);
    // Same time in total; only who does it changes.
    setRow(i, waits ? { waits, on: Math.min(2, r.on), off: Math.max(1, r.on - 2) } : { waits, on: Math.min(MAX_ON, r.on + r.off), off: 0 });
  }

  function save(now: StepTimes[]) {
    const { key, was, source } = plan;
    commitLog((log) => logCorrection(log, {
      recipeId: recipe.id, title: recipe.title, key, texts: recipe.steps.map((s) => s.instruction), source, was, now,
      at: new Date().toISOString(), version: APP_VERSION,
    }));
    plan.fix(now);
    onClose();
  }

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 bg-ink-900/40 backdrop-blur-sm"
      />
      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0, transition: { type: "spring", stiffness: 340, damping: 38 } }}
        exit={{ x: "100%", transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
        role="dialog"
        aria-label="Correct the timing"
        className="fixed top-0 pt-[var(--window-titlebar-bottom)] right-0 bottom-0 z-50 w-full max-w-sm bg-parchment-100 flex flex-col shadow-[-8px_0_48px_rgba(0,0,0,0.14)] rounded-tl-[1.5rem] rounded-bl-[1.5rem]"
      >
        <div className="shrink-0 px-5 pt-5 pb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-lg font-semibold text-ink-900">Correct the timing</h2>
            <p className="text-sm text-ink-500 mt-0.5">Which steps keep you busy, and which cook by themselves?</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="shrink-0 w-8 h-8 flex items-center justify-center rounded-full text-ink-400 hover:bg-parchment-200 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <ol className="flex-1 overflow-y-auto min-h-0 px-5 pb-5 space-y-2.5">
          {rows.map((r, i) => {
            const machine = thermomix && !!recipe.steps[i].thermomix;
            return (
              <li key={i} className={`bg-parchment-200 border rounded-xl px-4 py-3 ${sameTimes(toTimes(r), start[i]) ? "border-parchment-300" : "border-saffron-400"}`}>
                <p className="text-sm font-medium text-ink-900">{i + 1}. {plan.facts[i].label}</p>
                <p className="text-xs text-ink-500 mt-0.5 line-clamp-2">{recipe.steps[i].instruction}</p>
                {machine ? (
                  <p className="text-xs text-ink-500 mt-2">Timed by its Thermomix settings.</p>
                ) : (
                  <>
                    <div role="group" aria-label={`Step ${i + 1}`} className="flex mt-2.5 p-1 bg-parchment-300 rounded-xl">
                      {[false, true].map((w) => (
                        <button
                          key={String(w)}
                          type="button"
                          aria-pressed={r.waits === w}
                          onClick={() => setWaits(i, w)}
                          className={`flex-1 text-sm font-medium rounded-lg py-1.5 transition-colors ${
                            r.waits !== w ? "text-ink-500" : w ? "bg-sage-200 text-sage-700" : "bg-saffron-300 text-ink-900"
                          }`}
                        >
                          {w ? "Cooks by itself" : "Busy"}
                        </button>
                      ))}
                    </div>
                    <Minutes label="Busy" name={`busy, step ${i + 1}`} value={r.on} max={MAX_ON} onChange={(on) => setRow(i, { on })} />
                    {r.waits && (
                      <Minutes label="By itself" name={`by itself, step ${i + 1}`} value={r.off} max={MAX_OFF} onChange={(off) => setRow(i, { off })} />
                    )}
                  </>
                )}
              </li>
            );
          })}
        </ol>

        <div className="shrink-0 px-5 pt-3 pb-5 border-t border-parchment-300">
          <button
            onClick={() => save(rows.map(toTimes))}
            disabled={!changed}
            className="w-full bg-sage-500 hover:bg-sage-600 text-white text-sm font-medium rounded-xl py-3 transition-colors disabled:opacity-40"
          >
            Save timing
          </button>
          {plan.fixed && (
            <button onClick={() => save(plan.was)} className="w-full mt-1 py-2 text-sm text-ink-500 hover:text-ink-900">
              Undo my corrections
            </button>
          )}
        </div>
      </motion.div>
    </>
  );
}
