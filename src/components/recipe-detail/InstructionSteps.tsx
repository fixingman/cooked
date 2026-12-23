import type { CookingStep } from "@/types/recipe";
import { Thermometer } from "lucide-react";
import { hideMachineSettings } from "@/lib/stepDisplayText";
import { formatTemperature, withStepsSignals } from "@/lib/stepSignals";
import type { UnitSystem } from "@/lib/ingredientDisplay";

interface InstructionStepsProps {
  steps: CookingStep[];
  units?: UnitSystem;
}

export function InstructionSteps({ steps: rawSteps, units = "metric" }: InstructionStepsProps) {
  const steps = withStepsSignals(rawSteps);
  return (
    <ol className="space-y-4">
      {steps.map((step) => (
        <li key={step.id} className="flex gap-4 group">
          <div className="flex flex-col items-center">
            <div className="w-7 h-7 rounded-full bg-saffron-500 text-white flex items-center justify-center text-xs font-bold shrink-0">
              {step.order}
            </div>
            {step.order < steps.length && (
              <div className="w-px flex-1 border-l border-dashed border-parchment-400 mt-2" />
            )}
          </div>
          <div className="flex-1 pb-4 px-3 py-2 -mx-3 rounded-xl hover:bg-parchment-200/60 transition-colors duration-200">
            <p className="text-ink-700 text-sm leading-relaxed">{hideMachineSettings(step.instruction)}</p>
            {/* The text already states times and temperatures; imperial cooks get the conversion. */}
            {units === "imperial" && step.temperature && (
              <span className="inline-flex items-center gap-1.5 mt-2.5 text-xs text-saffron-600 bg-saffron-300/30 px-2.5 py-1 rounded-full">
                <Thermometer size={11} />
                {formatTemperature(step.temperature, units)}
              </span>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
