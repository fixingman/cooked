"use client";
import { recipeHref } from "@/lib/recipeLinks";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { Star } from "lucide-react";
import { useState, useEffect } from "react";
import type { Recipe } from "@/types/recipe";
import { useCookingHistory } from "@/hooks/useCookingHistory";
import { useRecipeStates } from "@/hooks/useRecipeStates";
import { finishLine } from "@/lib/finishLine";

interface CompletionScreenProps {
  recipe: Recipe;
}

export function CompletionScreen({ recipe }: CompletionScreenProps) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [notes, setNotes] = useState("");
  const { history, addEntry } = useCookingHistory();
  const { getState, markCooked, updateRating } = useRecipeStates();
  const reduceMotion = useReducedMotion();
  // Taken on first render, so it describes the cooks before this one.
  const [line] = useState(() => finishLine(history, getState(recipe.id), recipe.id, new Date()));
  const [cookedAt] = useState(() => new Date().toISOString());

  useEffect(() => {
    addEntry({ recipeId: recipe.id, cookedAt });
    markCooked(recipe.id, cookedAt);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleRating(star: number) {
    setRating(star);
    addEntry({ recipeId: recipe.id, cookedAt, rating: star, notes: notes || undefined });
    updateRating(recipe.id, star);
  }

  function handleNotesBlur() {
    if (!notes) return;
    addEntry({ recipeId: recipe.id, cookedAt, rating: rating || undefined, notes });
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="absolute inset-0 bg-parchment-100 flex flex-col items-center justify-center p-8 z-10"
    >
      <motion.div
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ delay: 0.2, type: "spring", stiffness: 200, damping: 18 }}
        className="mb-6"
      >
        <Image src="/illustrations/bowl_4.svg?v=2" width={457} height={411} unoptimized alt="" className="h-32 w-auto" />
      </motion.div>

      <motion.h2
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="font-display text-3xl text-ink-900 mb-2 text-center"
      >
        You cooked it!
      </motion.h2>
      <motion.p
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="text-ink-500 text-center mb-8"
      >
        {recipe.title} — {line}
      </motion.p>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className="flex items-center gap-2 mb-5"
      >
        {[1, 2, 3, 4, 5].map((star) => (
          <motion.button
            key={star}
            whileTap={{ scale: 0.8 }}
            onClick={() => handleRating(star)}
            aria-label={`${star} star${star === 1 ? "" : "s"}`}
            className={star <= rating ? "text-saffron-500" : "text-parchment-300"}
          >
            {/* Stars fill one after another */}
            <motion.span
              className="block"
              animate={{ scale: star <= rating && !reduceMotion ? [1, 1.35, 1] : 1 }}
              transition={{ duration: 0.3, delay: (star - 1) * 0.07 }}
            >
              <Star size={32} fill={star <= rating ? "currentColor" : "none"} strokeWidth={1.5} />
            </motion.span>
          </motion.button>
        ))}
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="w-full max-w-xs mb-6"
      >
        <textarea
          value={notes}
          onChange={e => setNotes(e.target.value)}
          onBlur={handleNotesBlur}
          placeholder="Any notes? (e.g. added extra garlic)"
          rows={2}
          className="w-full px-3 py-2.5 bg-parchment-200 border border-parchment-300 rounded-xl text-sm text-ink-700 placeholder:text-ink-300 resize-none focus:outline-none focus:ring-2 focus:ring-saffron-400/50"
        />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7 }}
        className="flex gap-3 w-full max-w-xs"
      >
        <button onClick={() => router.replace("/recipes")} className="flex-1">
          <div className="w-full py-3 px-4 bg-parchment-200 border border-parchment-300 rounded-xl text-center text-sm font-medium text-ink-700">
            Back to recipes
          </div>
        </button>
        <button onClick={() => router.replace(recipeHref(recipe.slug))} className="flex-1">
          <div className="w-full py-3 px-4 bg-sage-500 rounded-xl text-center text-sm font-medium text-white">
            View Recipe
          </div>
        </button>
      </motion.div>
    </motion.div>
  );
}
