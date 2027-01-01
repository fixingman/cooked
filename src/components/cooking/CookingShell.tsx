"use client";
import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { X, ListChecks } from "lucide-react";
import type { Recipe } from "@/types/recipe";
import { useCookSession } from "@/hooks/useCookSession";
import { useSwipeGesture } from "@/hooks/useSwipeGesture";
import { useSettings } from "@/hooks/useSettings";
import { buildStepMatcher, ingredientsForStep } from "@/lib/stepIngredients";
import { isRunning, stepTimerSeconds, timerRemaining } from "@/lib/cookSession";
import { withStepsSignals, formatTemperature } from "@/lib/stepSignals";
import { Thermometer } from "lucide-react";
import { TimerBlock } from "./TimerBlock";
import { StepDisplay } from "./StepDisplay";
import { hideRepeatedSettings } from "@/lib/stepDisplayText";
import { StepIngredients } from "./StepIngredients";
import { useCookingHistory } from "@/hooks/useCookingHistory";
import { lastNote } from "@/lib/cookNotes";
import { formatSpan } from "@/lib/cookPlan";
import { StepNavControls } from "./StepNavControls";
import { CompletionScreen } from "./CompletionScreen";
import { CookStrip } from "./CookStrip";
import { useCookPlan } from "@/hooks/useCookPlan";
import { AllIngredientsSheet } from "./AllIngredientsSheet";
import { RunningTimersStrip, TimerDoneBanner } from "./TimerBanners";

interface CookingShellProps {
  recipe: Recipe;
  thermomixMode?: boolean;
  scale?: number;
  /** Follow the recipe's own order although a faster one exists. */
  originalOrder?: boolean;
}

export function CookingShell({ recipe: rawRecipe, thermomixMode = false, scale = 1, originalOrder = false }: CookingShellProps) {
  const router = useRouter();
  // Recipes saved before step signals existed get timers/temperatures derived from the text here.
  // The order is fixed when cook mode opens; a sync can't reshuffle a dish that is on the stove.
  const plan = useCookPlan(rawRecipe);
  const [view] = useState(() => {
    const pair = (thermomixMode && plan.thermomix) || plan.standard;
    return (!originalOrder && !plan.prefersOriginal && pair.faster) || pair.original;
  });
  const recipe = useMemo(
    () => ({ ...rawRecipe, steps: withStepsSignals(view.order.map((i) => rawRecipe.steps[i])) }),
    [rawRecipe, view],
  );
  const { settings } = useSettings();
  const units = settings.units;
  const session = useCookSession(recipe.id, view.order);
  const { history } = useCookingHistory();
  const note = useMemo(() => lastNote(history, recipe.id), [history, recipe.id]);
  const { stepIndex } = session;
  const [direction, setDirection] = useState(1);
  const [completed, setCompleted] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const step = recipe.steps[stepIndex];
  const hasTmStep = thermomixMode && !!step.thermomix;
  const timerTotal = stepTimerSeconds(step, thermomixMode);
  const hasTimer = timerTotal > 0;
  const remaining = session.remainingFor(step.id, timerTotal);
  const running = session.isTimerRunning(step.id);

  const matcher = useMemo(() => buildStepMatcher(recipe.ingredients), [recipe.ingredients]);
  const stepIngredients = useMemo(
    () => ingredientsForStep(step, recipe.ingredients, matcher, step.thermomix?.instruction ?? ""),
    [step, recipe.ingredients, matcher]
  );

  const goNext = useCallback(() => {
    if (stepIndex < recipe.steps.length - 1) {
      setDirection(1);
      session.goTo(stepIndex + 1);
    }
  }, [stepIndex, recipe.steps.length, session]);

  const goPrev = useCallback(() => {
    if (stepIndex > 0) {
      setDirection(-1);
      session.goTo(stepIndex - 1);
    }
  }, [stepIndex, session]);

  const jumpTo = useCallback((i: number) => {
    setDirection(i >= stepIndex ? 1 : -1);
    session.goTo(i);
  }, [stepIndex, session]);

  // Finishing the cook (marks it cooked) takes a deliberate tap — a stray
  // swipe or arrow key on the last step must not log a cook.
  const finish = useCallback(() => {
    session.finish();
    setCompleted(true);
  }, [session]);
  const onNextButton = stepIndex < recipe.steps.length - 1 ? goNext : finish;

  const swipe = useSwipeGesture({ onSwipeLeft: goNext, onSwipeRight: goPrev });

  const toggleStepTimer = useCallback(
    () => session.toggleTimer(step.id, timerTotal),
    [session, step.id, timerTotal]
  );

  // Wake lock — re-acquired when the tab becomes visible again (browsers drop it on hide).
  const lockRef = useRef<WakeLockSentinel | null>(null);
  useEffect(() => {
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    const wl = (navigator as Navigator & { wakeLock: { request(type: "screen"): Promise<WakeLockSentinel> } }).wakeLock;
    let cancelled = false;
    const acquire = () => {
      wl.request("screen").then((l) => {
        if (cancelled) { void l.release(); return; }
        lockRef.current = l;
      }).catch(() => {});
    };
    const onVisible = () => { if (document.visibilityState === "visible") acquire(); };
    acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lockRef.current?.release();
      lockRef.current = null;
    };
  }, []);

  // A new step starts at its instruction, not where the last one was scrolled to.
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => { contentRef.current?.scrollTo(0, 0); }, [stepIndex]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (showAll) { if (e.key === "Escape") setShowAll(false); return; }
      if (e.key === "ArrowRight") { e.preventDefault(); goNext(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); goPrev(); }
      else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (hasTimer) toggleStepTimer();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, hasTimer, toggleStepTimer, showAll]);

  // Timers running on other steps (current step's timer is shown big).
  const otherRunning = Object.entries(session.timers)
    .filter(([id, t]) => isRunning(t) && id !== step.id)
    .map(([id, t]) => ({
      stepIndex: recipe.steps.findIndex((s) => s.id === id),
      remaining: timerRemaining(t, Date.now()),
    }))
    .filter((c) => c.stepIndex >= 0);

  // What is cooking by itself while you do this step. A running timer knows better than the plan.
  const startsAt = view.parts.find((p) => p.step === stepIndex)?.start ?? 0;
  const meanwhile = view.parts.flatMap((p) => {
    if (p.kind !== "off" || p.step === stepIndex || p.start > startsAt || p.start + p.minutes <= startsAt) return [];
    const timer = session.timers[recipe.steps[p.step].id];
    if (timer && !isRunning(timer) && timer.remaining <= 0) return [];
    const minutes = timer && isRunning(timer)
      ? Math.max(1, Math.ceil(timerRemaining(timer, Date.now()) / 60))
      : p.start + p.minutes - startsAt;
    return [{ wait: p.wait, minutes }];
  });

  const alert = session.alerts[0];
  const alertStepIndex = alert ? recipe.steps.findIndex((s) => s.id === alert.stepId) : -1;

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 pt-[var(--window-titlebar-bottom)] bg-parchment-100 z-50 flex flex-col overflow-hidden"
      {...swipe}
    >
      {/* Header — safe-area inset on the wrapper, padding on the row (pt-safe-top and py-* on one
          element conflict: the later utility wins and the row loses its top padding). */}
      <div className="pt-safe-top border-b border-parchment-300">
        <div className="flex items-center justify-between px-5 py-3">
          <button
            onClick={() => router.back()}
            aria-label="Close cook mode"
            className="-ml-2.5 w-10 h-10 flex items-center justify-center text-ink-500 hover:text-ink-900 transition-colors"
          >
            <motion.div whileTap={{ scale: 0.92 }} className="flex items-center justify-center">
              <X size={20} />
            </motion.div>
          </button>
          <div className="text-center">
            <p className="font-serif text-sm font-medium text-ink-900 flex items-baseline max-w-[200px] md:max-w-md">
              <span className="truncate">{recipe.title}</span>
              {thermomixMode && <span className="ml-1.5 shrink-0 text-sage-600 font-sans text-xs">· TM</span>}
            </p>
          </div>
          <button
            onClick={() => setShowAll(true)}
            aria-label="All ingredients"
            className="-mr-2.5 w-10 h-10 flex items-center justify-center text-ink-500 hover:text-ink-900 transition-colors"
          >
            <ListChecks size={20} />
          </button>
        </div>
      </div>

      {recipe.steps.length > 1 && <CookStrip view={view} current={stepIndex} onGo={jumpTo} />}

      <RunningTimersStrip chips={otherRunning} onGo={jumpTo} />

      {/* Resume notice */}
      <AnimatePresence>
        {session.resumed && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-b border-parchment-300 bg-parchment-200"
          >
            <div className="flex items-center justify-between gap-3 px-5 py-2 text-xs text-ink-600">
              <span>Picked up where you left off — step {stepIndex + 1}</span>
              <span className="flex gap-3 shrink-0">
                <button className="font-medium underline underline-offset-2" onClick={() => { session.startOver(); setDirection(-1); }}>
                  Start over
                </button>
                <button className="opacity-70" onClick={session.dismissResumed}>OK</button>
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {recipe.methodSuggested && stepIndex === 0 && (
        <p className="shrink-0 px-5 pt-3 text-center text-sm text-ink-600">Method suggested by Cooked, not from the original recipe.</p>
      )}

      {/* What you told yourself last time — shown before anything is added or measured */}
      {note && stepIndex === 0 && (
        <div className="shrink-0 px-5 pt-3">
          <p className="md:max-w-xl md:mx-auto max-h-24 overflow-y-auto rounded-xl bg-saffron-300/30 border border-saffron-300 px-4 py-2.5 text-sm text-ink-700 leading-relaxed">
            <span className="font-medium">Last time</span> · {note}
          </p>
        </div>
      )}

      {/* Main content — two columns from md. On a phone it is one scrolling column with the
          instruction first, so ingredients and timer can never push it off screen. */}
      <div ref={contentRef} className="flex-1 min-h-0 flex flex-col md:flex-row overflow-x-hidden overflow-y-auto md:overflow-hidden">
        {/* Left panel: ingredients + optional timer (below the instruction on a phone) */}
        <div className={`${stepIngredients.length > 0 || hasTimer || (!hasTmStep && step.temperature) ? "flex" : "hidden md:flex"} order-2 md:order-none shrink-0 md:shrink md:w-1/2 flex-col items-center justify-center p-6 gap-6 border-t md:border-t-0 md:border-r border-parchment-300`}>
          <StepIngredients
            ingredients={stepIngredients}
            stepId={step.id}
            direction={direction}
            scale={scale}
            units={units}
            heading={hasTmStep ? "Add to the bowl" : undefined}
          />
          {!hasTmStep && step.temperature && (
            <p className="flex items-center gap-1.5 text-sm font-medium text-saffron-600 bg-saffron-300/30 px-3 py-1.5 rounded-full">
              <Thermometer size={14} />
              {formatTemperature(step.temperature, units)}
            </p>
          )}
          {hasTimer && (
            <div className="order-first md:order-none">
              <TimerBlock remaining={remaining} label={hasTmStep ? undefined : step.timerLabel} /* the Thermomix panel already names the step */ />
            </div>
          )}
        </div>

        {/* Right panel: step instruction */}
        <div className="order-1 md:order-none grow shrink-0 md:flex-1 flex flex-col justify-center md:justify-start p-6 md:p-8">
          {meanwhile.length > 0 && (
            <p className="self-center mb-5 text-sm font-medium text-center text-balance text-sage-700 bg-sage-100 rounded-2xl px-3.5 py-1.5">
              While {meanwhile.map((m) => m.wait).join(" and ")}, about {formatSpan(Math.min(...meanwhile.map((m) => m.minutes)))} left
            </p>
          )}
          <div className="md:flex-1 md:overflow-hidden">
            <StepDisplay
              step={step}
              direction={direction}
              overrideInstruction={thermomixMode && step.thermomix ? hideRepeatedSettings(step.thermomix.instruction, step.thermomix) : undefined}
            />
          </div>
        </div>
      </div>

      {/* Bottom controls */}
      <div className="border-t border-parchment-300 bg-parchment-100/95 backdrop-blur-sm py-4">
        <StepNavControls
          currentStep={stepIndex + 1}
          totalSteps={recipe.steps.length}
          isRunning={running}
          hasTimer={hasTimer}
          onPrev={goPrev}
          onNext={onNextButton}
          onToggleTimer={toggleStepTimer}
          onAddMinute={() => session.addMinute(step.id, timerTotal)}
        />
        <div className="pb-safe-bottom" />
      </div>

      <AnimatePresence>
        {alert && !completed && (
          <TimerDoneBanner
            key={alert.stepId}
            stepNumber={alertStepIndex + 1}
            silent={alert.silent}
            onAddMinute={() => {
              const s = recipe.steps[alertStepIndex];
              if (s) session.addMinute(s.id, stepTimerSeconds(s, thermomixMode));
            }}
            onGo={() => { if (alertStepIndex >= 0) jumpTo(alertStepIndex); session.dismissAlert(alert.stepId); }}
            onDismiss={() => session.dismissAlert(alert.stepId)}
          />
        )}
        {showAll && (
          <AllIngredientsSheet
            ingredients={recipe.ingredients}
            scale={scale}
            units={units}
            onClose={() => setShowAll(false)}
            done={session.done}
            onToggleDone={session.toggleDone}
          />
        )}
      </AnimatePresence>

      {/* Completion overlay */}
      <AnimatePresence>
        {completed && <CompletionScreen recipe={recipe} />}
      </AnimatePresence>
    </motion.div>
  );
}
