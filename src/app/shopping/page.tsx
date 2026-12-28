"use client";
import Image from "next/image";
import { useState, useEffect, useMemo } from "react";
import { Tick } from "@/components/ui/Tick";
import { Plus, X, Archive, ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useShoppingList } from "@/hooks/useShoppingList";
import { usePantry } from "@/hooks/usePantry";
import { PantryModal } from "@/components/pantry/PantryModal";
import { summarizeQuantity, sourceTitles } from "@/lib/shoppingList";
import { inferCategory, CATEGORY_LABELS, CATEGORY_ORDER } from "@/data/ingredientCategories";
import { normalizeForMatch } from "@/lib/ingredientUtils";
import type { PantryCategory } from "@/data/ingredientCategories";
import type { ShoppingItem } from "@/types/shoppingList";
import { DrainLine } from "@/components/ui/DrainLine";
import Link from "next/link";
import { useUserRecipes } from "@/hooks/useUserRecipes";
import { useSettings } from "@/hooks/useSettings";
import { pickAfterShopping } from "@/lib/afterShopping";
import { recipeHref } from "@/lib/recipeLinks";

const UNDO_MS = 6000;
const LOW_PREVIEW_COUNT = 3;

const VALID_CATS = new Set<string>(CATEGORY_ORDER);

function ShoppingRow({ item, onToggle, onRemove }: {
  item: ShoppingItem;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  const qty = summarizeQuantity(item.sources);
  const titles = sourceTitles(item.sources);
  // Show the tick for a beat before the row leaves.
  const [ticked, setTicked] = useState(false);
  function tick() {
    if (ticked) return;
    setTicked(true);
    setTimeout(() => { setTicked(false); onToggle(item.id); }, 220);
  }
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, marginBottom: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className="flex items-center rounded-xl border bg-parchment-200 border-parchment-300 transition-colors">
        {/* Full-width tap target: checkbox + name + qty */}
        <motion.button
          onClick={tick}
          whileTap={{ scale: 0.97 }}
          className="flex-1 flex items-center gap-3 px-4 py-3.5 min-h-[3rem] text-left"
          role="checkbox"
          aria-checked={ticked}
        >
          <Tick checked={ticked} />

          <div className="flex-1 min-w-0">
            <p className="text-sm text-ink-900">{item.name}</p>
            {titles.length > 0 && (
              <p className="text-xs text-ink-400 mt-0.5 truncate">
                {titles.map(t => `from ${t}`).join(" · ")}
              </p>
            )}
          </div>

          {qty && (
            <span className="text-sm tabular-nums shrink-0 text-ink-500">{qty}</span>
          )}
        </motion.button>

        {/* Remove — always visible, 44px hit area */}
        <button
          onClick={() => onRemove(item.id)}
          className="w-11 h-11 flex items-center justify-center text-ink-300 hover:text-ink-700 active:text-ink-700 transition-colors shrink-0 mr-1"
          aria-label="Remove"
        >
          <X size={14} />
        </button>
      </div>
    </motion.li>
  );
}

export default function ShoppingPage() {
  const { list, addManual, toggleChecked, removeItem } = useShoppingList();
  const { items: pantryItems } = usePantry();
  const [draft, setDraft] = useState("");
  const [pantryOpen, setPantryOpen] = useState(false);
  const [showAllLow, setShowAllLow] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [undo, setUndo] = useState<{ name: string; run: () => void; at: number } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  // What was ticked off during this visit, for the "all done" moment.
  const [bought, setBought] = useState<string[]>([]);
  const { recipes: userRecipes } = useUserRecipes();
  const { settings } = useSettings();
  const cookNext = useMemo(() => {
    if (list.length > 0 || bought.length === 0) return null;
    const prefs = settings.dietaryPreferences;
    const suitable = userRecipes.filter(r => prefs.every(d => r.dietaryTags.includes(d)));
    const inStock = new Set(pantryItems.filter(i => !i.low).map(i => normalizeForMatch(i.name)));
    return pickAfterShopping(suitable, bought, inStock);
  }, [list.length, bought, userRecipes, settings.dietaryPreferences, pantryItems]);

  function checkOff(id: string) {
    const name = list.find(i => i.id === id)?.name;
    const run = toggleChecked(id);
    if (run && name) {
      setBought(prev => [...prev, name]);
      setUndo({ name, run, at: Date.now() });
    }
  }

  const { lowItems, groups } = useMemo(() => {
    const pantryCategories = new Map<string, PantryCategory>();
    const lowNames = new Set<string>();
    for (const item of pantryItems) {
      const key = normalizeForMatch(item.name);
      if (item.low) lowNames.add(key);
      if (item.category && VALID_CATS.has(item.category)) pantryCategories.set(key, item.category);
    }

    const lowItems: ShoppingItem[] = [];
    const byCategory = new Map<PantryCategory, ShoppingItem[]>();
    for (const item of list) {
      const key = normalizeForMatch(item.name);
      if (key && lowNames.has(key)) {
        lowItems.push(item);
        continue;
      }
      const category = pantryCategories.get(key) ??
        (item.category && VALID_CATS.has(item.category) ? item.category : inferCategory(item.name));
      const items = byCategory.get(category);
      if (items) items.push(item);
      else byCategory.set(category, [item]);
    }
    const groups = CATEGORY_ORDER.flatMap(category => {
      const items = byCategory.get(category);
      return items ? [{ category, label: CATEGORY_LABELS[category], items }] : [];
    });
    return { lowItems, groups };
  }, [list, pantryItems]);

  function handleAdd() {
    const v = draft.trim();
    if (!v) return;
    addManual(v);
    setDraft("");
  }

  return (
    <div className="px-4 py-6 md:px-8 max-w-2xl mx-auto pb-28 md:pb-12">
      <div className="flex items-center justify-between gap-3 mb-6">
        <h1 className="font-display text-3xl md:text-4xl text-ink-900">Shopping List</h1>
        <button
          onClick={() => setPantryOpen(true)}
          className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border border-parchment-300 text-ink-600 hover:bg-parchment-200 transition-colors shrink-0"
        >
          <Archive size={14} className="text-sage-500" />
          Pantry
        </button>
      </div>

      {/* Manual add */}
      <div className="relative mb-6">
        <Plus size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none" />
        <input
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") handleAdd(); }}
          placeholder="Add an item…"
          className="w-full pl-10 pr-20 py-3 bg-parchment-200 border border-parchment-300 rounded-xl text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:bg-parchment-100 focus:border-saffron-400 transition-all"
        />
        {draft.trim() && (
          <button
            onClick={handleAdd}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-medium px-3 py-1.5 rounded-lg bg-sage-500 text-parchment-100 hover:bg-sage-600 transition-colors"
          >
            Add
          </button>
        )}
      </div>

      {/* Empty state */}
      {mounted && list.length === 0 && bought.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="flex flex-col items-center text-center py-16"
        >
          <Image src="/illustrations/grocery_bag.svg?v=2" width={552} height={579} unoptimized alt="" className="h-32 w-auto mb-5" />
          <p className="font-display text-lg text-ink-700 tracking-tight">That&apos;s everything</p>
          {cookNext ? (
            <Link
              href={recipeHref(cookNext.recipe.slug)}
              className="mt-5 w-full max-w-xs rounded-2xl bg-parchment-200 border border-parchment-300 px-4 py-3 hover:border-saffron-400 transition-colors"
            >
              <p className="text-label uppercase tracking-widest text-ink-400">Cook next</p>
              <p className="font-serif text-ink-900 mt-1">{cookNext.recipe.title}</p>
              <p className="text-xs text-ink-500 mt-1">
                {cookNext.have} of {cookNext.total} ingredients in your kitchen
              </p>
            </Link>
          ) : (
            <p className="text-sm text-ink-400 mt-1.5">It&apos;s all in your pantry now.</p>
          )}
        </motion.div>
      )}

      {mounted && list.length === 0 && bought.length === 0 && (
        <div className="flex flex-col items-center text-center py-16">
          <Image src="/illustrations/grocery_bag.svg?v=2" width={552} height={579} unoptimized alt="" className="h-32 w-auto mb-5" />
          <p className="font-display text-lg text-ink-700 tracking-tight">Nothing on the list yet</p>
          <p className="text-sm text-ink-400 mt-1.5 max-w-xs leading-relaxed">
            Add ingredients from any recipe, or type something above.
          </p>
        </div>
      )}

      {mounted && lowItems.length > 0 && (
        <section className="mb-5" aria-labelledby="running-low">
          <h2 id="running-low" className="text-label uppercase tracking-widest text-ink-500 mb-2 px-1">Running low</h2>
          <ul id="running-low-items" className="space-y-1.5">
            <AnimatePresence initial={false}>
              {(showAllLow ? lowItems : lowItems.slice(0, LOW_PREVIEW_COUNT)).map(item => (
                <ShoppingRow key={item.id} item={item} onToggle={checkOff} onRemove={removeItem} />
              ))}
            </AnimatePresence>
          </ul>
          {lowItems.length > LOW_PREVIEW_COUNT && (
            <button type="button" aria-expanded={showAllLow} aria-controls="running-low-items"
              onClick={() => setShowAllLow(value => !value)}
              className="inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-medium text-ink-600 hover:text-ink-900"
            >
              {showAllLow ? "Show fewer" : `Show all ${lowItems.length}`}
              <ChevronDown size={14} aria-hidden="true" className={showAllLow ? "rotate-180" : undefined} />
            </button>
          )}
        </section>
      )}

      {/* List */}
      <AnimatePresence initial={false}>
        {mounted && groups.map(({ category, label, items }) => (
          <div key={category} className="mb-5">
            <p className="text-label uppercase tracking-widest text-ink-400 mb-2 px-1">{label}</p>
            <ul className="space-y-1.5">
              {items.map(item => <ShoppingRow key={item.id} item={item} onToggle={checkOff} onRemove={removeItem} />)}
            </ul>
          </div>
        ))}

      </AnimatePresence>

      <AnimatePresence>
        {undo && (
          <div className="fixed bottom-24 inset-x-0 z-40 flex justify-center px-4 pointer-events-none">
            <motion.div
              role="status"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto flex items-center gap-3 bg-ink-900 text-parchment-100 text-sm px-4 py-2.5 rounded-xl shadow-card-md max-w-full whitespace-nowrap relative overflow-hidden"
            >
              <DrainLine key={undo.at} ms={UNDO_MS} />
              <span className="truncate">{undo.name} moved to pantry</span>
              <button
                onClick={() => {
                  undo.run();
                  setBought(prev => prev.filter(n => n !== undo.name));
                  setUndo(null);
                }}
                className="text-saffron-400 font-semibold hover:text-saffron-300 transition-colors shrink-0"
              >
                Undo
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pantryOpen && <PantryModal onClose={() => setPantryOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
