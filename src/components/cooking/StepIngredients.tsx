"use client";
import { motion, AnimatePresence } from "framer-motion";
import type { Ingredient } from "@/types/recipe";
import { formatIngredientAmount, groupIngredients, type UnitSystem } from "@/lib/ingredientDisplay";

interface StepIngredientsProps {
  ingredients: Ingredient[];
  stepId: string;
  direction: number;
  scale?: number;
  units?: UnitSystem;
  heading?: string; // "Add to the bowl" in Thermomix mode
}

const variants = {
  enter: (dir: number) => ({ x: dir > 0 ? 40 : -40, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -40 : 40, opacity: 0 }),
};

function IngredientRow({ ing, scale, units }: { ing: Ingredient; scale: number; units: UnitSystem }) {
  const { qty, unit, hasAmount } = formatIngredientAmount(ing, scale, units);
  return (
    <div className="flex items-baseline justify-between gap-3 bg-parchment-200 border border-parchment-300 rounded-xl px-3.5 py-2.5">
      <span className="font-serif text-ink-900 text-sm leading-snug flex-1">
        {ing.name}
        {ing.optional && <span className="text-ink-400 text-xs ml-1.5 font-sans">(optional)</span>}
      </span>
      {hasAmount && (
        <span className="text-xs font-medium text-ink-500 shrink-0 tabular-nums">
          {qty}{unit && <em className="italic font-normal text-ink-400 ml-1">{unit}</em>}
        </span>
      )}
    </div>
  );
}

export function StepIngredients({
  ingredients: raw,
  stepId,
  direction,
  scale = 1,
  units = "metric",
  heading = "You'll need",
}: StepIngredientsProps) {
  if (raw.length === 0) return null;

  // Same grouping as the recipe page. A group heading ("For the sauce") only earns
  // its space when the step draws from two or more named groups.
  const groups = Array.from(groupIngredients(raw).entries());
  const showGroups = groups.filter(([name]) => name !== "").length > 1;

  return (
    <AnimatePresence mode="wait" custom={direction}>
      <motion.div
        key={stepId}
        custom={direction}
        variants={variants}
        initial="enter"
        animate="center"
        exit="exit"
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-[300px]"
      >
        <p className="text-label text-ink-400 uppercase tracking-widest text-[10px] mb-3">
          {heading}
        </p>
        <div className="flex flex-col gap-2 md:overflow-y-auto md:max-h-[40vh]">
          {groups.map(([name, items]) => (
            <div key={name} className="contents">
              {showGroups && name && (
                <p className="text-label text-ink-400 uppercase tracking-widest text-[10px] mt-1">
                  <span className="text-saffron-500/50 mr-1.5">◆</span>{name}
                </p>
              )}
              {items.map((ing) => (
                <IngredientRow key={ing.id} ing={ing} scale={scale} units={units} />
              ))}
            </div>
          ))}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
