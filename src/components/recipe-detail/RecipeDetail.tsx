"use client";
import { Tick } from "@/components/ui/Tick";
import { formatQuantityRange } from "@/lib/ingredientDisplay";
import React from "react";
import { notFound, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Clock, Users, BarChart2, Star, CheckCircle, X, Archive, ShoppingCart, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { RecipeHero } from "@/components/recipe-detail/RecipeHero";
import { ImagePickerModal } from "@/components/recipe-detail/ImagePickerModal";
import { ServingsAdjuster } from "@/components/recipe-detail/ServingsAdjuster";
import { IngredientList } from "@/components/recipe-detail/IngredientList";
import { SubstituteSheet } from "@/components/recipe-detail/SubstituteSheet";
import { swapIngredient } from "@/lib/ingredientSwap";
import { AdjustSheet } from "@/components/recipe-detail/AdjustSheet";
import { applyAdjustment, restoreOriginal, snapshotFields, type Adjustment, type AdjustPatch } from "@/lib/nutritionAdjust";
import type { NutrientKey } from "@/types/recipe";
import type { Substitute } from "@/lib/recipeEnrichment";
import { MethodSection } from "@/components/recipe-detail/MethodSection";
import { StartCookingButton } from "@/components/recipe-detail/StartCookingButton";
import { NutritionPanel } from "@/components/recipe-detail/NutritionPanel";
import { CookedStatus } from "@/components/recipe-detail/CookedStatus";
import { ImportRecipeModal } from "@/components/recipes/ImportRecipeModal";
import { SuggestMethod } from "@/components/recipes/SuggestMethod";
import { Badge } from "@/components/ui/Badge";
import { Divider } from "@/components/ui/Divider";
import { useServingsScale } from "@/hooks/useServingsScale";
import { useSettings } from "@/hooks/useSettings";
import { useUserRecipes } from "@/hooks/useUserRecipes";
import { useCookingHistory } from "@/hooks/useCookingHistory";
import { useRecipeStates } from "@/hooks/useRecipeStates";
import { useAskForPlan, useCookPlan } from "@/hooks/useCookPlan";
import { thermomixIsEasier } from "@/lib/cookPlan";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { useDropboxImage } from "@/hooks/useDropboxImage";
import { usePantry } from "@/hooks/usePantry";
import { useShoppingList } from "@/hooks/useShoppingList";
import { PantryModal } from "@/components/pantry/PantryModal";
import { getRecipe } from "@/lib/recipes";
import { formatMinutes } from "@/lib/formatTime";
import { normalizeForMatch, cleanForPantry } from "@/lib/ingredientUtils";
import type { Recipe, Ingredient } from "@/types/recipe";
import { decodeEntities } from "@/lib/htmlEntities";
import { TimingSheet } from "@/components/recipe-detail/TimingSheet";
import { SavedNotice } from "@/components/recipe-detail/SavedNotice";
import { takeUndo } from "@/lib/pendingUndo";
import { DrainLine } from "@/components/ui/DrainLine";

const UNDO_CHANGE_MS = 7000;
const UNDO_DELETE_MS = 5000;

/** A recipe by slug, built-in or from the library. Used by /recipe?slug=… and /recipes/<slug>. */
export function RecipeDetail({ slug }: { slug: string }) {
  const builtIn = getRecipe(slug);
  const isUserSlug = slug.startsWith("user-");

  // For user recipes: undefined = still loading, null = not found
  const [userRecipe, setUserRecipe] = useState<Recipe | null | undefined>(
    isUserSlug ? undefined : null
  );

  // Before the first paint, so the placeholder doesn't flash when the page is opened inside the app.
  useLayoutEffect(() => {
    if (!isUserSlug) return;
    try {
      const stored = localStorage.getItem("cooked-user-recipes");
      const found = stored
        ? (JSON.parse(stored) as Recipe[]).find(r => r.slug === slug && !r.deletedAt) ?? null
        : null;
      setUserRecipe(found);
    } catch {
      setUserRecipe(null);
    }
  }, [isUserSlug, slug]);

  // Still waiting for user recipe lookup
  if (isUserSlug && userRecipe === undefined) {
    return <RecipeDetailSkeleton />;
  }

  const recipe = builtIn ?? userRecipe;
  if (!recipe) notFound();

  return <RecipeDetailClient recipe={recipe} isUserRecipe={isUserSlug} />;
}

function RecipeDetailSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-[55vw] max-h-[480px] min-h-[260px] bg-parchment-200" />
      <div className="px-4 md:px-6 pb-6 max-w-2xl mx-auto pt-6 space-y-4">
        <div className="h-4 bg-parchment-200 rounded-full w-2/3" />
        <div className="h-4 bg-parchment-200 rounded-full w-1/2" />
        <div className="h-20 bg-parchment-200 rounded-xl" />
      </div>
    </div>
  );
}

function NutritionSkeleton() {
  return (
    <div className="py-5 border-b border-parchment-300">
      <div className="flex items-center gap-2 mb-3">
        <p className="font-display text-label uppercase tracking-widest text-ink-400">Nutrition per serving</p>
        <div className="flex items-center gap-1.5 text-xs text-ink-300">
          <Loader2 size={11} className="animate-spin shrink-0" />
          Estimating macros…
        </div>
      </div>
      <div className="flex gap-2">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className="flex-1 h-[68px] bg-parchment-200 rounded-2xl animate-pulse" />
        ))}
      </div>
    </div>
  );
}

function RecipeDetailClient({ recipe: initialRecipe, isUserRecipe }: { recipe: Recipe; isUserRecipe: boolean }) {
  const router = useRouter();
  const [recipe, setRecipe] = useState(initialRecipe);
  const [showEdit, setShowEdit] = useState(false);
  const [showImagePicker, setShowImagePicker] = useState(false);

  // Enrichment pending state — initialised from sessionStorage flag set by ImportRecipeModal
  const [enriching, setEnriching] = useState(() => {
    if (!isUserRecipe || typeof window === "undefined") return false;
    try { return !!sessionStorage.getItem(`cooked-enriching-${initialRecipe.id}`); } catch { return false; }
  });

  // Subscribe to background enrichment updates from useUserRecipes.updateRecipe
  useEffect(() => {
    if (!isUserRecipe) return;

    function applyEnrichment(id: string) {
      try {
        const stored = localStorage.getItem("cooked-user-recipes");
        const updated = stored ? (JSON.parse(stored) as Recipe[]).find(r => r.id === id && !r.deletedAt) : null;
        if (!updated) return;
        setRecipe(updated);
        const nutritionDone = !!(updated.calories || updated.protein);
        const tmDone = updated.thermomixAvailable || updated.steps.length === 0;
        if (nutritionDone && tmDone) {
          setEnriching(false);
          try { sessionStorage.removeItem(`cooked-enriching-${id}`); } catch {}
        }
      } catch {}
    }

    // Check immediately — enrichment may have completed before this listener attached
    applyEnrichment(initialRecipe.id);

    const handler = (e: Event) => {
      const { id } = (e as CustomEvent<{ id: string }>).detail;
      if (id === initialRecipe.id) applyEnrichment(id);
    };
    window.addEventListener("cooked:recipe-updated", handler);
    return () => window.removeEventListener("cooked:recipe-updated", handler);
  }, [isUserRecipe, initialRecipe.id]);

  // Fallback: clear skeletons after 90s in case enrichment silently failed
  useEffect(() => {
    if (!enriching) return;
    const t = setTimeout(() => {
      setEnriching(false);
      try { sessionStorage.removeItem(`cooked-enriching-${initialRecipe.id}`); } catch {}
    }, 90_000);
    return () => clearTimeout(t);
  }, [enriching, initialRecipe.id]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(false);
  const deleteTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { removeRecipe, updateRecipe } = useUserRecipes();
  const { addEntry, deleteLastEntry, deleteRecipeHistory } = useCookingHistory();
  const { deleteState, markCooked, unmarkCooked, hasCooked, getState } = useRecipeStates();
  const { settings } = useSettings();

  // Timing strip: one plan per recipe, in up to four versions (standard/Thermomix × original/faster).
  const plan = useCookPlan(recipe);
  const tmPair = settings.thermomixEnabled && recipe.thermomixAvailable ? plan.thermomix : null;
  // Decided once, when the page opens: steps never reorder under someone who is reading them.
  const [faster, setFaster] = useState(() => plan.known && !plan.prefersOriginal);
  const [tmView, setTmView] = useState(() => {
    const pick = (p: typeof plan.standard) => (faster && p.faster) || p.original;
    return !!tmPair && thermomixIsEasier(pick(plan.standard), pick(tmPair));
  });
  const pair = tmView && tmPair ? tmPair : plan.standard;
  const shownPlan = (p: typeof plan.standard) => (faster && p.faster) || p.original;
  useAskForPlan(recipe, plan, {
    enabled: isUserRecipe && settings.aiEnabled,
    thermomix: !!tmPair,
    onNew: () => setFaster(false),
  });

  const { servings, scale, increment, decrement } = useServingsScale(recipe.servings);
  const { items: pantryItems, addItem: addToPantry } = usePantry();
  const { addFromRecipe } = useShoppingList();
  const { url: dropboxImage } = useDropboxImage(recipe.heroImageDropboxPath, 1200);
  const [pantryOpen, setPantryOpen] = useState(false);
  const [showAddToPantry, setShowAddToPantry] = useState(false);
  const [showAddToList, setShowAddToList] = useState(false);
  const [listAdded, setListAdded] = useState(false);
  const [subIngredient, setSubIngredient] = useState<Ingredient | null>(null);
  const [timingOpen, setTimingOpen] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<NutrientKey | null>(null);
  // Last change to the recipe (swap, adjustment or restore), so a toast can undo it.
  const [swapUndo, setSwapUndo] = useState<{ label: string; before: AdjustPatch; at: number } | null>(null);

  useEffect(() => {
    const undo = takeUndo(initialRecipe.id); // updated from the import review just now
    if (undo) setSwapUndo({ label: undo.label, before: undo.before, at: Date.now() });
  }, [initialRecipe.id]);

  useEffect(() => {
    if (!swapUndo) return;
    const t = setTimeout(() => setSwapUndo(null), UNDO_CHANGE_MS);
    return () => clearTimeout(t);
  }, [swapUndo]);

  function changeRecipe(patch: AdjustPatch, label: string) {
    const before = snapshotFields(recipe, patch);
    setRecipe(r => ({ ...r, ...patch }));
    updateRecipe(recipe.id, patch);
    setSwapUndo({ label, before, at: Date.now() });
  }

  function handleApplySubstitute(sub: Substitute) {
    if (!subIngredient) return;
    const patch = swapIngredient(recipe, subIngredient.id, sub);
    if (patch) {
      const newName = patch.ingredients.find(i => i.id === subIngredient.id)?.name ?? sub.name;
      changeRecipe(patch, `Swapped ${subIngredient.name} → ${newName}`);
    }
    setSubIngredient(null);
  }

  function handleApplyAdjustment(adjustment: Adjustment) {
    changeRecipe(applyAdjustment(recipe, adjustment), adjustment.title);
    setAdjustTarget(null);
  }

  function handleRestoreOriginal() {
    const patch = restoreOriginal(recipe);
    if (patch) changeRecipe(patch, "Original restored");
  }

  function handleUndoSwap() {
    if (!swapUndo) return;
    setRecipe(r => ({ ...r, ...swapUndo.before }));
    updateRecipe(recipe.id, swapUndo.before);
    setSwapUndo(null);
  }

  const cooked = hasCooked(recipe.id);
  const state = getState(recipe.id);
  const cookCount = state?.cookedAt?.length ?? 0;
  const personalRating = state?.rating ?? 0;
  const markingRef = useRef(false);

  function handleMarkCooked() {
    if (markingRef.current) return;
    markingRef.current = true;
    setTimeout(() => { markingRef.current = false; }, 1000);
    const cookedAt = new Date().toISOString();
    markCooked(recipe.id, cookedAt);
    addEntry({ recipeId: recipe.id, cookedAt });
  }

  function handleDelete() {
    setShowDeleteConfirm(false);
    setPendingDelete(true);
    deleteTimerRef.current = setTimeout(() => {
      removeRecipe(recipe.id);
      deleteRecipeHistory(recipe.id);
      deleteState(recipe.id);
      plan.remove();
      router.push("/recipes");
    }, UNDO_DELETE_MS);
  }

  function handleUndoDelete() {
    clearTimeout(deleteTimerRef.current);
    setPendingDelete(false);
  }

  useEffect(() => () => clearTimeout(deleteTimerRef.current), []);

  return (
    <div className="relative">
      <RecipeHero
        recipe={recipe}
        timings={plan.known ? plan.facts : undefined}
        onEdit={isUserRecipe ? () => setShowEdit(true) : undefined}
        onDelete={isUserRecipe ? () => setShowDeleteConfirm(true) : undefined}
        onChangeImage={isUserRecipe ? () => setShowImagePicker(true) : undefined}
      />

      {/* Content */}
      <div className="px-4 md:px-6 pb-6 max-w-2xl mx-auto">
        {isUserRecipe && <SavedNotice recipeId={recipe.id} />}
        <AttributionRow recipe={recipe} />
        {/* Meta bar */}
        <div className="flex flex-wrap items-center gap-4 py-4 border-b border-parchment-300">
          <div className="flex items-center gap-1.5 text-sm text-ink-600">
            <Clock size={14} className="text-ink-400" />
            <span className="text-ink-400">Prep</span>
            <span className="font-medium">{recipe.timesEstimated && recipe.prepTimeMinutes ? "~" : ""}{formatMinutes(recipe.prepTimeMinutes)}</span>
            <span className="text-ink-300">·</span>
            <span className="text-ink-400">Cook</span>
            <span className="font-medium">{recipe.timesEstimated && recipe.cookTimeMinutes ? "~" : ""}{formatMinutes(recipe.cookTimeMinutes)}</span>
          </div>
          <div className="flex items-center gap-1.5 text-sm text-ink-600">
            <Users size={14} className="text-ink-400" />
            <span>Serves {recipe.servingsEstimated ? "~" : ""}{recipe.servings}</span>
          </div>
          <div className="flex items-center gap-1.5 text-sm text-ink-600">
            <BarChart2 size={14} className="text-ink-400" />
            <Badge label={recipe.difficulty} variant="difficulty" />
          </div>
          {recipe.rating > 0 && (
            <div className="flex items-center gap-1 text-sm">
              <Star size={13} className="text-saffron-500" fill="currentColor" />
              <span className="font-medium text-ink-700">{recipe.rating}</span>
              {recipe.reviewCount > 0 && (
                <span className="text-ink-400">({recipe.reviewCount.toLocaleString()})</span>
              )}
            </div>
          )}
          {/* Cooked CTA */}
          {cooked ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center gap-1.5 text-sm group"
            >
              <CheckCircle size={14} className="text-sage-600 shrink-0" />
              <span className="font-medium text-sage-700">
                Cooked
              </span>
              {personalRating > 0 && (
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: personalRating }).map((_, i) => (
                    <Star key={i} size={10} className="text-saffron-500" fill="currentColor" />
                  ))}
                </div>
              )}
              {cookCount === 1 && (
                <motion.button
                  whileTap={{ scale: 0.85 }}
                  onClick={() => { unmarkCooked(recipe.id); deleteLastEntry(recipe.id); }}
                  title="Not cooked"
                  aria-label="Not cooked"
                  className="w-4 h-4 rounded-full bg-ink-200 hover:bg-red-100 flex items-center justify-center transition-colors opacity-0 group-hover:opacity-100"
                >
                  <X size={9} className="text-ink-500 hover:text-red-500" />
                </motion.button>
              )}
            </motion.div>
          ) : (
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={handleMarkCooked}
              title="Mark this recipe as cooked"
              className="flex items-center gap-1.5 text-sm text-ink-400 hover:text-sage-600 transition-colors group"
            >
              <CheckCircle size={13} className="group-hover:text-sage-500 transition-colors" />
              <span>Mark as cooked</span>
            </motion.button>
          )}
        </div>

        {/* Description */}
        <div className="py-5">
          <p className="font-serif text-ink-700 leading-relaxed text-[1.05rem]">{decodeEntities(recipe.description)}</p>
        </div>
        <Divider className="mb-1" />

        {enriching && !recipe.calories && !recipe.protein
          ? <NutritionSkeleton />
          : <NutritionPanel
              recipe={recipe}
              onAdjust={isUserRecipe && settings.aiEnabled ? setAdjustTarget : undefined}
              onRestore={isUserRecipe ? handleRestoreOriginal : undefined}
            />
        }

        {/* Servings */}
        <div className="py-5">
          <ServingsAdjuster servings={servings} onIncrement={increment} onDecrement={decrement} />
        </div>
        <Divider className="mb-1" />

        {/* Ingredients */}
        <div className="py-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-serif text-lg font-semibold text-ink-900">Ingredients</h2>
            <div className="flex items-center gap-3 shrink-0">
              <button
                onClick={() => { setShowAddToList(v => !v); setShowAddToPantry(false); }}
                className="flex items-center gap-1.5 text-xs text-ink-400 hover:text-ink-700 transition-colors"
              >
                <ShoppingCart size={14} />
                <span>Add to list</span>
                {showAddToList ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
              <button
                onClick={() => { setShowAddToPantry(v => !v); setShowAddToList(false); }}
                className="flex items-center gap-1.5 text-xs text-ink-400 hover:text-ink-700 transition-colors"
              >
                <Archive size={14} />
                <span>Add to pantry</span>
                {showAddToPantry ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
            </div>
          </div>
          <AnimatePresence>
            {showAddToList && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden mb-4"
              >
                <AddToListPanel
                  ingredients={recipe.ingredients}
                  pantryItems={pantryItems}
                  added={listAdded}
                  onAdd={(items) => {
                    addFromRecipe(items, recipe.id, recipe.title);
                    setListAdded(true);
                    setTimeout(() => { setShowAddToList(false); setListAdded(false); }, 1200);
                  }}
                />
              </motion.div>
            )}
            {showAddToPantry && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden mb-4"
              >
                <AddToPantryPanel
                  ingredients={recipe.ingredients.map(i => i.name)}
                  pantryItems={pantryItems}
                  onAdd={addToPantry}
                  onOpenPantry={() => { setShowAddToPantry(false); setPantryOpen(true); }}
                />
              </motion.div>
            )}
          </AnimatePresence>
          <IngredientList
            ingredients={recipe.ingredients}
            scale={scale}
            units={settings.units}
            pantryNames={new Set(pantryItems.map(i => normalizeForMatch(i.name)))}
            onSubstitute={settings.aiEnabled ? setSubIngredient : undefined}
          />
        </div>

        <Divider className="mb-1" />
        {/* Method */}
        {isUserRecipe && recipe.steps.length === 0 ? (
          <div className="py-5">
            <h2 className="mb-4 font-serif text-lg font-semibold text-ink-900">Method</h2>
            <SuggestMethod recipe={recipe} onSuggested={(patch) => changeRecipe(patch, "Method added")} />
          </div>
        ) : <MethodSection
          steps={recipe.steps}
          suggested={recipe.methodSuggested}
          units={settings.units}
          pair={pair}
          faster={faster}
          onFaster={(f) => { setFaster(f); plan.patch({ order: f ? "faster" : "original" }); }}
          thermomix={tmPair ? tmView : undefined}
          onThermomix={setTmView}
          corrected={plan.fixed}
          onCorrect={() => { if (!pair.faster) setFaster(false); setTimingOpen(true); }} // a fix may make a faster order possible: offer it, don't jump to it
        />}

        {/* Thermomix enrichment pending */}
        {enriching && !recipe.thermomixAvailable && recipe.steps.length > 0 && (
          <div className="flex items-center gap-2 py-3 text-xs text-ink-400 border-b border-parchment-300">
            <Loader2 size={12} className="animate-spin shrink-0" />
            Preparing Thermomix steps…
          </div>
        )}

        {/* Chef notes */}
        {recipe.chefNotes && (
          <div className="py-5 bg-saffron-300/15 rounded-card px-4 mt-2 mb-4">
            <p className="text-label uppercase tracking-widest text-saffron-600 mb-2">Chef&apos;s Notes</p>
            <p className="font-serif text-ink-700 text-sm leading-relaxed italic">{recipe.chefNotes}</p>
          </div>
        )}

        <CookedStatus recipeId={recipe.id} />

        {recipe.steps.length > 0 && (
          <StartCookingButton
            slug={recipe.slug}
            servings={servings}
            standard={shownPlan(plan.standard)}
            thermomix={tmPair ? shownPlan(tmPair) : undefined}
            original={!faster}
          />
        )}
      </div>

      {showEdit && (
        <ImportRecipeModal
          onClose={() => setShowEdit(false)}
          initialDraft={recipe}
          onSave={(updated) => setRecipe(updated)}
        />
      )}

      {showImagePicker && (
        <ImagePickerModal
          recipe={recipe}
          currentSrc={dropboxImage ?? recipe.heroImageUrl ?? null}
          onClose={() => setShowImagePicker(false)}
        />
      )}

      {showDeleteConfirm && (
        <DeleteConfirmSheet
          recipeTitle={recipe.title}
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={handleDelete}
        />
      )}

      <AnimatePresence>
        {pantryOpen && <PantryModal onClose={() => setPantryOpen(false)} />}
      </AnimatePresence>

      <AnimatePresence>
        {subIngredient && (
          <SubstituteSheet
            ingredient={subIngredient}
            recipeTitle={recipe.title}
            cuisine={recipe.cuisine}
            dietaryPreferences={settings.dietaryPreferences}
            goal={settings.goal}
            onApply={isUserRecipe ? handleApplySubstitute : undefined}
            onClose={() => setSubIngredient(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {adjustTarget && (
          <AdjustSheet
            recipe={recipe}
            target={adjustTarget}
            dietaryPreferences={settings.dietaryPreferences}
            goal={settings.goal}
            onApply={handleApplyAdjustment}
            onClose={() => setAdjustTarget(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {timingOpen && <TimingSheet recipe={recipe} plan={plan} thermomix={pair === tmPair} onClose={() => setTimingOpen(false)} />}
      </AnimatePresence>

      {/* Undo toast for recipe changes */}
      <AnimatePresence>
        {swapUndo && (
          <div className="fixed bottom-24 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto flex items-center gap-3 bg-ink-900 text-parchment-100 text-sm px-4 py-2.5 rounded-xl shadow-card-md max-w-full relative overflow-hidden"
            >
              <DrainLine key={swapUndo.at} ms={UNDO_CHANGE_MS} />
              <span className="truncate">{swapUndo.label}</span>
              <button
                onClick={handleUndoSwap}
                className="text-saffron-400 font-semibold hover:text-saffron-300 transition-colors shrink-0"
              >
                Undo
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Undo delete toast */}
      <AnimatePresence>
        {pendingDelete && (
          <div className="fixed bottom-24 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto flex items-center gap-3 bg-ink-900 text-parchment-100 text-sm px-4 py-2.5 rounded-xl shadow-card-md whitespace-nowrap relative overflow-hidden"
            >
              <DrainLine ms={UNDO_DELETE_MS} />
              <span>Recipe deleted</span>
              <button
                onClick={handleUndoDelete}
                className="text-saffron-400 font-semibold hover:text-saffron-300 transition-colors"
              >
                Undo
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AddToPantryPanel({
  ingredients,
  pantryItems,
  onAdd,
  onOpenPantry,
}: {
  ingredients: string[];
  pantryItems: import("@/types/pantry").PantryItem[];
  onAdd: (name: string) => void;
  onOpenPantry: () => void;
}) {
  const normalizedPantry = new Set(pantryItems.map(i => normalizeForMatch(i.name)));
  // Only show items whose core ingredient isn't already in pantry
  const available = ingredients.filter(n => !normalizedPantry.has(normalizeForMatch(n)));
  const [selected, setSelected] = useState<Set<string>>(() => new Set(available));

  function toggle(name: string) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      return next;
    });
  }

  function handleAdd() {
    Array.from(selected).forEach(name => onAdd(cleanForPantry(name)));
    setSelected(new Set());
  }

  if (available.length === 0) {
    return (
      <div className="bg-parchment-200/60 rounded-xl p-3 flex items-center justify-between">
        <p className="text-sm text-ink-400">All ingredients are already in your pantry.</p>
        <button onClick={onOpenPantry} className="text-sm text-ink-500 hover:text-ink-800 transition-colors ml-3 shrink-0">
          View pantry
        </button>
      </div>
    );
  }

  return (
    <div className="bg-parchment-200/60 rounded-xl p-3 space-y-2">
      <ul className="space-y-0.5 max-h-48 overflow-y-auto">
        {available.map(name => {
          const checked = selected.has(name);
          return (
            <li key={name}>
              <button
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggle(name)}
                className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-parchment-300 transition-colors text-left"
              >
                <Tick checked={checked} />
                <span className="text-sm text-ink-800">{cleanForPantry(name)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-2 pt-1">
        <motion.button
          whileTap={{ scale: 0.96 }}
          onClick={handleAdd}
          disabled={selected.size === 0}
          className="flex-1 py-2 bg-saffron-500 text-white rounded-xl text-sm font-medium hover:bg-saffron-600 disabled:opacity-40 transition-colors"
        >
          Add {selected.size > 0 ? `${selected.size} item${selected.size !== 1 ? "s" : ""}` : "to pantry"}
        </motion.button>
        <button
          onClick={onOpenPantry}
          className="px-3 py-2 text-sm text-ink-500 hover:text-ink-800 transition-colors"
        >
          View pantry
        </button>
      </div>
    </div>
  );
}

function AddToListPanel({
  ingredients,
  pantryItems,
  added,
  onAdd,
}: {
  ingredients: import("@/types/recipe").Ingredient[];
  pantryItems: import("@/types/pantry").PantryItem[];
  added: boolean;
  onAdd: (items: import("@/types/recipe").Ingredient[]) => void;
}) {
  const normalizedPantry = new Set(pantryItems.map(i => normalizeForMatch(i.name)));
  // Skip ingredients already in the pantry — you don't need to shop for those.
  const available = ingredients.filter(i => !normalizedPantry.has(normalizeForMatch(i.name)));
  const [selected, setSelected] = useState<Set<string>>(() => new Set(available.map(i => i.id)));

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  if (added) {
    return (
      <div className="bg-sage-50 border border-sage-200 rounded-xl p-3 flex items-center gap-2">
        <CheckCircle size={15} className="text-sage-500" />
        <p className="text-sm text-sage-700">Added to your shopping list.</p>
      </div>
    );
  }

  if (available.length === 0) {
    return (
      <div className="bg-parchment-200/60 rounded-xl p-3">
        <p className="text-sm text-ink-400">You already have everything in your pantry.</p>
      </div>
    );
  }

  return (
    <div className="bg-parchment-200/60 rounded-xl p-3 space-y-2">
      <ul className="space-y-0.5 max-h-48 overflow-y-auto">
        {available.map(ing => {
          const checked = selected.has(ing.id);
          return (
            <li key={ing.id}>
              <button
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggle(ing.id)}
                className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-parchment-300 transition-colors text-left"
              >
                <Tick checked={checked} />
                <span className="text-sm text-ink-800 flex-1">{cleanForPantry(ing.name)}</span>
                {ing.quantity > 0 && (
                  <span className="text-xs text-ink-400 tabular-nums">{formatQuantityRange(ing.quantity, ing.quantityMax)}{ing.unit ? ` ${ing.unit}` : ""}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <motion.button
        whileTap={{ scale: 0.96 }}
        onClick={() => onAdd(available.filter(i => selected.has(i.id)))}
        disabled={selected.size === 0}
        className="w-full py-2 bg-saffron-500 text-white rounded-xl text-sm font-medium hover:bg-saffron-600 disabled:opacity-40 transition-colors"
      >
        Add {selected.size > 0 ? `${selected.size} item${selected.size !== 1 ? "s" : ""} to list` : "to list"}
      </motion.button>
    </div>
  );
}

function AttributionRow({ recipe }: { recipe: Recipe }) {
  const { accountName } = useDropboxAuth();

  if (!recipe.sourceType) return null;

  let content: React.ReactNode = null;

  if (recipe.sourceType === "url" && recipe.sourceUrl) {
    let hostname = "";
    try { hostname = new URL(recipe.sourceUrl).hostname.replace(/^www\./, ""); } catch {}
    content = (
      <a
        href={recipe.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-ink-600 transition-colors"
      >
        From: {hostname}
      </a>
    );
  } else if (recipe.sourceType === "authored") {
    content = <>By {accountName ?? "Me"}</>;
  } else if (recipe.sourceType === "image") {
    content = <>Scanned from photo</>;
  } else if (recipe.sourceType === "builtin") {
    content = <>By {recipe.authorName}</>;
  }

  if (!content) return null;

  return (
    <p className="text-xs text-ink-400 pt-3 pb-1">
      {content}
    </p>
  );
}

function DeleteConfirmSheet({ recipeTitle, onCancel, onConfirm }: {
  recipeTitle: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AnimatePresence>
      <motion.div
        key="backdrop"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-ink-900/40 backdrop-blur-sm"
        onClick={onCancel}
      />
      <motion.div
        key="sheet"
        initial={{ opacity: 0, y: "100%" }}
        animate={{ opacity: 1, y: 0, transition: { type: "spring", stiffness: 340, damping: 38 } }}
        exit={{ opacity: 0, y: "100%", transition: { duration: 0.2 } }}
        className="fixed bottom-0 left-0 right-0 z-50 bg-parchment-100 rounded-t-[1.5rem] shadow-card-lg p-5 pb-8 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-card md:w-full md:max-w-sm"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-center mb-5 md:hidden">
          <div className="w-10 h-1 bg-parchment-300 rounded-full" />
        </div>
        <h2 className="font-serif text-lg font-semibold text-ink-900 mb-1">Delete this recipe?</h2>
        <p className="text-sm text-ink-500 mb-6">
          &ldquo;{recipeTitle}&rdquo; will be removed. This can&apos;t be undone.
        </p>
        <div className="flex gap-3">
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={onCancel}
            className="flex-1 py-3 bg-parchment-200 text-ink-700 rounded-xl text-sm font-medium hover:bg-parchment-300 transition-colors"
          >
            Cancel
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={onConfirm}
            className="flex-1 py-3 bg-red-500 text-white rounded-xl text-sm font-medium hover:bg-red-600 transition-colors"
          >
            Delete Recipe
          </motion.button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
