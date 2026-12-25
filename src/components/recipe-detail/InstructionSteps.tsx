import type { CookingStep } from "@/types/recipe";
import { Thermometer } from "lucide-react";
import { cn } from "@/lib/cn";
import { hideMachineSettings } from "@/lib/stepDisplayText";
import { formatTemperature, withStepsSignals } from "@/lib/stepSignals";
import type { UnitSystem } from "@/lib/ingredientDisplay";

interface InstructionStepsProps {
  /** In the order to cook them: they are numbered as listed. */
  steps: CookingStep[];
  units?: UnitSystem;
  thermomix?: boolean;
  /** Steps in the block picked on the strip: you do it, or it cooks. The others step back. */
  lit?: Map<number, "on" | "off">;
}

export function InstructionSteps({ steps: rawSteps, units = "metric", thermomix = false, lit }: InstructionStepsProps) {
  const steps = withStepsSignals(rawSteps);
  return (
    <ol className="space-y-4">
      {steps.map((step, i) => {
        const now = lit?.get(i);
        const tm = thermomix ? step.thermomix : undefined;
        return (
          <li key={step.id} className="flex gap-4 group">
            <div className="flex flex-col items-center">
              <div className={cn(
                "w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors motion-reduce:transition-none",
                now === "on" ? "bg-saffron-500 text-ink-900" : now === "off" ? "bg-sage-600 text-white" : "bg-saffron-300/50 text-saffron-700",
              )}>
                {i + 1}
              </div>
              {i < steps.length - 1 && (
                <div className="w-px flex-1 border-l border-dashed border-parchment-400 mt-2" />
              )}
            </div>
            <div className={cn(
              "flex-1 pb-4 px-3 py-2 -mx-3 rounded-xl hover:bg-parchment-200/60 transition duration-200 motion-reduce:transition-none",
              lit && !now && "opacity-55",
            )}>
              {/* The Thermomix version keeps its settings: they are what you cook by. */}
              <p className="text-ink-700 text-sm leading-relaxed">{tm ? tm.instruction || step.instruction : hideMachineSettings(step.instruction)}</p>
              {/* The text already states times and temperatures; imperial cooks get the conversion. */}
              {!tm && units === "imperial" && step.temperature && (
                <span className="inline-flex items-center gap-1.5 mt-2.5 text-xs text-saffron-600 bg-saffron-300/30 px-2.5 py-1 rounded-full">
                  <Thermometer size={11} />
                  {formatTemperature(step.temperature, units)}
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
