"use client";
import { useState } from "react";
import { AlertTriangle, ArrowUpDown, ChevronDown, ChevronUp } from "lucide-react";
import type { NutrientKey, Recipe } from "@/types/recipe";
import { RollingNumber } from "@/components/ui/RollingNumber";

type NutritionKeys = "calories" | "protein" | "fat" | "carbs" | "fiber" | "sugar" | "sodium" | "saturatedFat" | "cholesterol" | "transFat" | "servings" | "ingredients";
type NutritionPanelProps = {
  recipe: Pick<Recipe, NutritionKeys | "beforeAdjust">;
  /** When given, every value can be tapped to ask for more or less of it. */
  onAdjust?: (key: NutrientKey) => void;
  onRestore?: () => void;
};

const WEIGHT_TO_GRAMS: Record<string, number> = {
  g: 1, gram: 1, grams: 1,
  kg: 1000,
  oz: 28.35, ounce: 28.35, ounces: 28.35,
  lb: 453.6, lbs: 453.6, pound: 453.6, pounds: 453.6,
};

function estimateServingGrams(recipe: Pick<Recipe, "ingredients" | "servings">): number | null {
  let total = 0;
  for (const ing of recipe.ingredients) {
    const factor = WEIGHT_TO_GRAMS[ing.unit?.toLowerCase() ?? ""];
    if (factor && ing.quantity > 0) total += ing.quantity * factor;
  }
  if (total === 0 || recipe.servings <= 0) return null;
  return Math.round(total / recipe.servings);
}

type WarningLevel = "amber" | "red";

const WARNINGS: Record<string, { amber: number; red?: number; unit: string }> = {
  sugar:        { amber: 10,  red: 20,  unit: "g"  },
  sodium:       { amber: 460, red: 920, unit: "mg" },
  saturatedFat: { amber: 4,   red: 8,   unit: "g"  },
  cholesterol:  { amber: 60,  red: 120, unit: "mg" },
  transFat:     { amber: 0.5,           unit: "g"  },
};

function getWarning(key: string, value: number | undefined): WarningLevel | null {
  if (!value) return null;
  const t = WARNINGS[key];
  if (!t) return null;
  if (t.red !== undefined && value >= t.red) return "red";
  if (value >= t.amber) return "amber";
  return null;
}

function Stat({
  label, value, unit, warning, estimated, onAdjust,
}: {
  label: string; value: number; unit: string;
  estimated?: boolean;
  onAdjust?: () => void;
  warning?: WarningLevel | null;
}) {
  const bg    = warning === "red"   ? "bg-red-50 border-red-200"
              : warning === "amber" ? "bg-amber-50 border-amber-200"
              : "bg-parchment-200 border-parchment-300";
  const valCl = warning === "red"   ? "text-red-700"
              : warning === "amber" ? "text-amber-700"
              : "text-ink-900";
  const iconCl = warning === "red" ? "text-red-500" : "text-amber-500";

  const Tile = onAdjust ? "button" : "div";
  return (
    <Tile
      onClick={onAdjust}
      aria-label={onAdjust ? `${label === unit ? "Calories" : label} ${value} ${unit}, adjust` : undefined}
      className={`group relative flex flex-col items-center border rounded-2xl px-1.5 sm:px-3 py-3 min-w-0 flex-1 ${bg} ${onAdjust ? "hover:border-saffron-400 transition-colors" : ""}`}
    >
      {onAdjust && (
        // Always visible on touch screens, where there is no hover to reveal it.
        <ArrowUpDown
          size={10}
          className="absolute top-1.5 right-1.5 text-ink-300 group-hover:text-saffron-600 [@media(hover:hover)]:opacity-0 group-hover:!opacity-100 group-focus-visible:!opacity-100"
        />
      )}
      {/* In the corner, so the number keeps the whole width on a phone. */}
      {warning && <AlertTriangle size={11} className={`absolute top-1.5 left-1.5 ${iconCl}`} />}
      <span className={`whitespace-nowrap font-serif text-lg max-[359px]:text-base font-medium ${valCl}`}>
        {estimated && "~"}<RollingNumber value={value} />{unit !== label && <span className="text-sm font-sans font-normal text-ink-400 ml-0.5">{unit}</span>}
      </span>
      <span className="text-[10px] uppercase tracking-widest text-ink-400 font-semibold">{label}</span>
    </Tile>
  );
}

export function NutritionPanel({ recipe, onAdjust, onRestore }: NutritionPanelProps) {
  const estimated = !!recipe.beforeAdjust;
  const adjust = (key: NutrientKey) => (onAdjust ? () => onAdjust(key) : undefined);
  const { calories, protein, fat, carbs, fiber, sugar, sodium, saturatedFat, cholesterol, transFat } = recipe;
  const [expanded, setExpanded] = useState(false);
  const servingGrams = estimateServingGrams(recipe);

  if (!calories && !protein && !fat && !carbs) return null;

  const secondary: Array<{ key: string; label: string; value: number | undefined; unit: string }> = [
    { key: "fiber",        label: "Fiber",    value: fiber,        unit: "g"  },
    { key: "sugar",        label: "Sugar",    value: sugar,        unit: "g"  },
    { key: "sodium",       label: "Sodium",   value: sodium,       unit: "mg" },
    { key: "saturatedFat", label: "Sat. fat", value: saturatedFat, unit: "g"  },
    { key: "cholesterol",  label: "Chol.",    value: cholesterol,  unit: "mg" },
    { key: "transFat",     label: "Trans fat",value: transFat,     unit: "g"  },
  ].filter(s => s.value !== undefined && s.value !== null);

  const flagCount = secondary.filter(s => getWarning(s.key, s.value)).length;
  const hasSecondary = secondary.length > 0;

  return (
    <div className="py-5 border-b border-parchment-300">
      <div className="flex items-baseline gap-2 mb-3">
        <p className="font-display text-label uppercase tracking-widest text-ink-400">Nutrition per serving</p>
        {servingGrams ? <span className="text-[10px] text-ink-300">~{servingGrams}g per serving</span> : null}
      </div>

      <div className="flex gap-2">
        {!!calories && <Stat label="kcal"    value={calories} unit="kcal" estimated={estimated} onAdjust={adjust("calories")} />}
        {!!protein  && <Stat label="Protein" value={protein}  unit="g"    estimated={estimated} onAdjust={adjust("protein")} />}
        {!!carbs    && <Stat label="Carbs"   value={carbs}    unit="g"    estimated={estimated} onAdjust={adjust("carbs")} />}
        {!!fat      && <Stat label="Fat"     value={fat}      unit="g"    estimated={estimated} onAdjust={adjust("fat")} />}
      </div>

      {(hasSecondary || estimated) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {hasSecondary && (
            <button
              onClick={() => setExpanded(e => !e)}
              className="flex items-center gap-1.5 text-xs font-medium text-ink-400 hover:text-ink-600 transition-colors"
            >
              {flagCount > 0 && !expanded && (
                <AlertTriangle size={12} className="text-amber-500" />
              )}
              {expanded ? "Less" : "Show full breakdown"}
              {flagCount > 0 && !expanded && (
                <span className="text-amber-600">· {flagCount} to review</span>
              )}
              {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          )}
          {estimated && (
            <span className="ml-auto text-xs text-ink-400">
              {/* "~" on the values says it too, so phones keep just the link */}
              <span className={onRestore ? "hidden sm:inline" : ""}>Adjusted{onRestore && " · "}</span>
              {onRestore && (
                <><button onClick={onRestore} className="font-medium text-saffron-600 hover:text-saffron-500">Restore original</button></>
              )}
            </span>
          )}
        </div>
      )}
      {hasSecondary && expanded && (
        <div className="grid grid-cols-3 gap-2 mt-2 sm:flex">
          {secondary.map(s => (
            <Stat
              key={s.key}
              label={s.label}
              value={s.value!}
              unit={s.unit}
              warning={getWarning(s.key, s.value)}
              estimated={estimated}
              onAdjust={adjust(s.key as NutrientKey)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
