"use client";
import { useMemo } from "react";
import { Check, Replace } from "lucide-react";
import { formatIngredientAmount, groupIngredients, type UnitSystem } from "@/lib/ingredientDisplay";
import { normalizeForMatch } from "@/lib/ingredientUtils";
import type { Ingredient } from "@/types/recipe";
import { cn } from "@/lib/cn";
import { Tick } from "@/components/ui/Tick";
import { useRolledValue } from "@/hooks/useRolledValue";

interface IngredientListProps {
  ingredients: Ingredient[];
  scale: number;
  units?: UnitSystem;
  pantryNames?: Set<string>;
  onSubstitute?: (ing: Ingredient) => void;
  /** Makes rows tickable (cooking mode). */
  onToggleDone?: (id: string) => void;
  done?: Set<string>;
  hideDone?: boolean;
}

export function IngredientList({ ingredients, scale, units = "metric", pantryNames, onSubstitute, onToggleDone, done, hideDone }: IngredientListProps) {
  // Amounts count to their new values when servings change.
  const shownScale = useRolledValue(scale, 0.45);
  const groups = useMemo(
    () => groupIngredients(hideDone ? ingredients.filter((i) => !done?.has(i.id)) : ingredients),
    [ingredients, hideDone, done]
  );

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
              const { qty, unit: displayUnit, hasAmount } = formatIngredientAmount(ing, shownScale, units);

              const isDone = !!done?.has(ing.id);
              const content = (
                <>
                  {onToggleDone && <Tick checked={isDone} className="self-center" />}
                  <span className={cn("shrink-0 text-right text-sm tabular-nums", onToggleDone ? "w-16" : "w-20")}>
                    {hasAmount && (
                      <>
                        <span className="font-medium text-ink-900">{qty}</span>
                        {displayUnit && (
                          <em className="italic font-normal text-ink-400 ml-1">{displayUnit}</em>
                        )}
                      </>
                    )}
                  </span>
                  <span className={cn("text-ink-700 text-sm flex-1", isDone && "line-through")}>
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
                </>
              );

              return (
                <li
                  key={ing.id}
                  className={cn(
                    "group flex items-baseline gap-3 py-2 border-b border-parchment-300/60 last:border-0 -mx-2 px-2 rounded-lg hover:bg-parchment-200/50 transition-colors duration-150",
                    ing.optional && "opacity-70"
                  )}
                >
                  {onToggleDone ? (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isDone}
                      onClick={() => onToggleDone(ing.id)}
                      className={cn("flex-1 flex items-baseline gap-3 text-left min-h-[1.75rem] transition-opacity", isDone && "opacity-50")}
                    >
                      {content}
                    </button>
                  ) : content}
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
