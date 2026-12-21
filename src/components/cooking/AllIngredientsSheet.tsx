"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import type { Ingredient } from "@/types/recipe";
import type { UnitSystem } from "@/lib/ingredientDisplay";
import { IngredientList } from "@/components/recipe-detail/IngredientList";

interface AllIngredientsSheetProps {
  ingredients: Ingredient[];
  scale: number;
  units: UnitSystem;
  onClose: () => void;
  done: string[];
  onToggleDone: (id: string) => void;
}

export function AllIngredientsSheet({ ingredients, scale, units, onClose, done, onToggleDone }: AllIngredientsSheetProps) {
  const [hideDone, setHideDone] = useState(false);
  const doneSet = new Set(done);
  const count = ingredients.filter((i) => doneSet.has(i.id)).length;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-30 bg-ink-900/30 flex items-end md:items-center md:justify-center"
      onClick={onClose}
      // The sheet sits inside the swipeable cook screen: keep its touches from changing step.
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <motion.div
        role="dialog"
        aria-label="All ingredients"
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-md max-h-[80vh] bg-parchment-100 rounded-t-3xl md:rounded-3xl border border-parchment-300 shadow-card-lg flex flex-col"
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-parchment-300">
          <p className="font-display text-label uppercase tracking-widest text-ink-400">All ingredients</p>
          <div className="flex items-center gap-3">
            {count > 0 && (
              <button
                onClick={() => setHideDone((h) => !h)}
                className="text-xs font-medium px-3 py-1.5 rounded-full border border-parchment-300 bg-parchment-200 text-ink-700 hover:bg-parchment-300 transition-colors"
              >
                {hideDone ? "Show all" : `Hide done (${count})`}
              </button>
            )}
            <button onClick={onClose} aria-label="Close" className="p-1 -mr-1 text-ink-500 hover:text-ink-900">
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="overflow-y-auto px-5 py-4 pb-safe-bottom">
          <IngredientList
            ingredients={ingredients}
            scale={scale}
            units={units}
            done={doneSet}
            onToggleDone={onToggleDone}
            hideDone={hideDone}
          />
          {hideDone && count === ingredients.length && (
            <p className="text-sm text-ink-500 text-center py-4">Everything&apos;s ready.</p>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
