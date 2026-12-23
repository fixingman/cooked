"use client";

// One tappable segment per step, so any step is one tap away. Steps with a
// running (or just finished) timer are saffron.
export function StepProgress({
  total,
  current,
  timerSteps,
  onGo,
}: {
  total: number;
  current: number;
  timerSteps: Set<number>;
  onGo: (stepIndex: number) => void;
}) {
  return (
    <nav aria-label="Steps" className="shrink-0 flex px-4 border-b border-parchment-300">
      {Array.from({ length: total }, (_, i) => {
        const timed = timerSteps.has(i);
        return (
          <button
            key={i}
            type="button"
            onClick={() => onGo(i)}
            aria-label={`Step ${i + 1} of ${total}${timed ? ", timer on" : ""}`}
            aria-current={i === current ? "step" : undefined}
            className="group flex-1 min-w-0 h-7 flex items-center px-px"
          >
            <span
              className={`w-full rounded-full transition-all duration-300 motion-reduce:transition-none ${
                i === current ? "h-2" : "h-1 group-hover:h-2"
              } ${timed ? "bg-saffron-500" : i <= current ? "bg-sage-500" : "bg-parchment-300"}`}
            />
          </button>
        );
      })}
    </nav>
  );
}
