"use client";
import { useMemo } from "react";
import { Check, Replace } from "lucide-react";
import { formatIngredientAmount, groupIngredients, type UnitSystem } from "@/lib/ingredientDisplay";
import { normalizeForMatch } from "@/lib/ingredientUtils";
import type { Ingredient } from "@/types/recipe";
import { cn } from "@/lib/cn";

interface IngredientListProps {
  ingredients: Ingredient[];
  scale: number;
  units?: UnitSystem;
  pantryNames?: Set<string>;
  onSubstitute?: (ing: Ingredient) => void;
}

export function IngredientList({ ingredients, scale, units = "metric", pantryNames, onSubstitute }: IngredientListProps) {
  const groups = useMemo(() => groupIngredients(ingredients), [ingredients]);

  return (
    <div className="space-y-5">
      {Array.from(groups.entries()).map(([group, items]) => (
        <div key={group}>
          {group && (
            <h4 className="text-label uppercase tracking-widest text-ink-400 mb-3">
              <span className="text-saffron-500/50 mr-1.5">◆</span>{group}
            </h4>
          )}
          <ul className="space-y-2.5">
            {items.map((ing) => {
              const { qty, unit: displayUnit, hasAmount } = formatIngredientAmount(ing, scale, units);

              return (
                <li
                  key={ing.id}
                  className={cn(
                    "group flex items-baseline gap-3 py-2 border-b border-parchment-300/60 last:border-0 -mx-2 px-2 rounded-lg hover:bg-parchment-200/50 transition-colors duration-150",
                    ing.optional && "opacity-70"
                  )}
                >
                  <span className="w-20 shrink-0 text-right text-sm tabular-nums">
                    {hasAmount && (
                      <>
                        <span className="font-medium text-ink-900">{qty}</span>
                        {displayUnit && (
                          <em className="italic font-normal text-ink-400 ml-1">{displayUnit}</em>
                        )}
                      </>
                    )}
                  </span>
                  <span className="text-ink-700 text-sm flex-1">
                    {ing.name}
                    {ing.optional && (
                      <span className="text-ink-400 text-xs ml-1.5">(optional)</span>
                    )}
                    {ing.substitution && (
                      <span className="block text-ink-400 text-xs mt-0.5">
                        swapped for {ing.substitution.from}
                        {ing.substitution.ratio && <> · {ing.substitution.ratio}</>}
                      </span>
                    )}
                  </span>
                  {pantryNames?.has(normalizeForMatch(ing.name))
                    && ing.unit !== "pinch" && ing.unit !== "handful" && (
                    <Check size={13} className="text-sage-500 shrink-0 self-center" strokeWidth={2.5} />
                  )}
                  {onSubstitute && (
                    <button
                      onClick={() => onSubstitute(ing)}
                      title="Find a substitute"
                      aria-label={`Find a substitute for ${ing.name}`}
                      className="shrink-0 self-center p-1 -mr-1 rounded-md text-ink-300 hover:text-saffron-600 hover:bg-parchment-200 transition-all opacity-100 md:opacity-0 md:group-hover:opacity-100"
                    >
                      <Replace size={13} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
