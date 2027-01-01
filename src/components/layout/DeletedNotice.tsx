"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DrainLine } from "@/components/ui/DrainLine";
import { useCookingHistory } from "@/hooks/useCookingHistory";
import { useCookPlan } from "@/hooks/useCookPlan";
import { useRecipeStates } from "@/hooks/useRecipeStates";
import { useUserRecipes } from "@/hooks/useUserRecipes";
import { DELETED_EVENT, deletedRecipe, forgetDeleted, type DeletedRecipe } from "@/lib/deletedRecipe";

/** "Recipe deleted · Undo". Lives outside the pages, because the recipe's own page is gone by then. */
export function DeletedNotice() {
  const [deleted, setDeleted] = useState<DeletedRecipe | null>(null);

  useEffect(() => {
    const show = () => setDeleted(deletedRecipe());
    show();
    window.addEventListener(DELETED_EVENT, show);
    return () => window.removeEventListener(DELETED_EVENT, show);
  }, []);

  function close() {
    forgetDeleted();
    setDeleted(null);
  }

  useEffect(() => {
    if (!deleted) return;
    const id = setTimeout(close, deleted.until - Date.now());
    return () => clearTimeout(id);
  }, [deleted]);

  return (
    <AnimatePresence>
      {deleted && <Notice key={deleted.until} deleted={deleted} onClose={close} />}
    </AnimatePresence>
  );
}

function Notice({ deleted, onClose }: { deleted: DeletedRecipe; onClose: () => void }) {
  const { restoreRecipe } = useUserRecipes();
  const { restoreEntries } = useCookingHistory();
  const { restoreState } = useRecipeStates();
  const { patch: restorePlan } = useCookPlan(deleted.recipe);
  const [left] = useState(() => Math.max(0, deleted.until - Date.now()));

  function undo() {
    restoreEntries(deleted.history);
    if (deleted.state) restoreState(deleted.state);
    if (deleted.plan) restorePlan(deleted.plan);
    restoreRecipe(deleted.recipe, deleted.index);
    onClose();
  }

  return (
    <div className="fixed bottom-24 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
      <motion.div
        role="status"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.2 }}
        className="pointer-events-auto flex items-center gap-3 bg-ink-900 text-parchment-100 text-sm px-4 py-2.5 rounded-xl shadow-card-md whitespace-nowrap relative overflow-hidden"
      >
        <DrainLine ms={left} />
        <span>Recipe deleted</span>
        <button onClick={undo} className="text-saffron-400 font-semibold hover:text-saffron-300 transition-colors">
          Undo
        </button>
      </motion.div>
    </div>
  );
}
