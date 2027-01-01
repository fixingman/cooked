"use client";
import { aiFetch } from "@/lib/claude/client";
import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Loader2, Sparkles, X } from "lucide-react";
import type { NutrientKey, Recipe } from "@/types/recipe";
import { NUTRIENT_KEYS, type Adjustment, type Direction } from "@/lib/nutritionAdjust";

export const NUTRIENT_LABELS: Record<NutrientKey, { name: string; unit: string; usual: Direction }> = {
  calories:     { name: "calories",      unit: "kcal", usual: "less" },
  protein:      { name: "protein",       unit: "g",    usual: "more" },
  carbs:        { name: "carbs",         unit: "g",    usual: "less" },
  fat:          { name: "fat",           unit: "g",    usual: "less" },
  fiber:        { name: "fiber",         unit: "g",    usual: "more" },
  sugar:        { name: "sugar",         unit: "g",    usual: "less" },
  sodium:       { name: "sodium",        unit: "mg",   usual: "less" },
  saturatedFat: { name: "saturated fat", unit: "g",    usual: "less" },
  cholesterol:  { name: "cholesterol",   unit: "mg",   usual: "less" },
  transFat:     { name: "trans fat",     unit: "g",    usual: "less" },
};

interface AdjustSheetProps {
  recipe: Recipe;
  target: NutrientKey;
  dietaryPreferences: string[];
  goal?: string;
  onApply: (adjustment: Adjustment) => void;
  onClose: () => void;
}

type State = { phase: "loading" } | { phase: "results"; list: Adjustment[] } | { phase: "error" };

export function AdjustSheet({ recipe, target, dietaryPreferences, goal, onApply, onClose }: AdjustSheetProps) {
  const { name, usual } = NUTRIENT_LABELS[target];
  const [direction, setDirection] = useState<Direction>(usual);
  const [state, setState] = useState<State>({ phase: "loading" });
  const [confirming, setConfirming] = useState<number | null>(null);
  // Flipping More / Less and back must not pay for the same question twice.
  const answers = useRef<Partial<Record<Direction, Adjustment[]>>>({});

  const [moreStatus, setMoreStatus] = useState<"idle" | "loading" | "error" | "empty">("idle");
  const moreRequest = useRef<AbortController | null>(null);

  async function getIdeas(forDirection: Direction, previous: Adjustment[], signal: AbortSignal): Promise<Adjustment[]> {
    const res = await aiFetch("/api/recipes/adjust-nutrition", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        recipeTitle: recipe.title,
        servings: recipe.servings,
        ingredients: recipe.ingredients.map(({ name, quantity, unit }) => ({ name, quantity, unit })),
        steps: recipe.steps.map((s) => s.instruction),
        nutrition: Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, recipe[k]])),
        target,
        direction: forDirection,
        dietaryPreferences,
        goal,
        previousIdeas: previous.slice(-20).map(({ title, changes }) => ({ title, changes })),
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error("Could not get ideas");
    return Array.isArray(data.suggestions) ? data.suggestions : [];
  }

  useEffect(() => {
    setConfirming(null);
    setMoreStatus("idle");
    const controller = new AbortController();
    const known = answers.current[direction];
    if (known) {
      setState({ phase: "results", list: known });
    } else {
      setState({ phase: "loading" });
      getIdeas(direction, [], controller.signal).then(list => {
        if (controller.signal.aborted) return;
        answers.current[direction] = list;
        setState({ phase: "results", list });
      }).catch(() => {
        if (!controller.signal.aborted) setState({ phase: "error" });
      });
    }
    return () => {
      controller.abort();
      moreRequest.current?.abort();
      moreRequest.current = null;
    };
  // The recipe and preferences belong to the open sheet and changing them starts a new request.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direction, recipe, target, dietaryPreferences, goal]);

  async function moreIdeas() {
    if (moreRequest.current || state.phase !== "results") return;
    const previous = state.list;
    const controller = new AbortController();
    moreRequest.current = controller;
    setMoreStatus("loading");
    setConfirming(null);
    try {
      const suggestions = await getIdeas(direction, previous, controller.signal);
      if (controller.signal.aborted) return;
      const titleKey = (idea: Adjustment) => idea.title.trim().toLocaleLowerCase().replace(/\s+/g, " ");
      const changeKey = (idea: Adjustment) => JSON.stringify(idea.changes.map(change => JSON.stringify(change)).sort());
      const titles = new Set(previous.map(titleKey));
      const changes = new Set(previous.map(changeKey));
      const fresh = suggestions.filter(idea => {
        const title = titleKey(idea);
        const change = changeKey(idea);
        if (titles.has(title) || changes.has(change)) return false;
        titles.add(title);
        changes.add(change);
        return true;
      });
      const list = [...previous, ...fresh];
      answers.current[direction] = list;
      setState({ phase: "results", list });
      setMoreStatus(fresh.length ? "idle" : "empty");
    } catch {
      if (!controller.signal.aborted) setMoreStatus("error");
    } finally {
      if (moreRequest.current === controller) moreRequest.current = null;
    }
  }

  // "Protein 18 → 24 g"; the asked-for value first.
  function effects(a: Adjustment): string {
    const keys = [target, ...(["calories", "protein", "carbs", "fat"] as NutrientKey[]).filter((k) => k !== target)];
    return keys
      .flatMap((k) => {
        const before = recipe[k];
        const d = a.delta[k];
        if (before === undefined || d === undefined) return [];
        const after = Math.max(0, Math.round((before + d) * 10) / 10);
        const label = NUTRIENT_LABELS[k];
        return [`${label.name.charAt(0).toUpperCase()}${label.name.slice(1)} ${before} → ${after} ${label.unit}`];
      })
      .join(" · ");
  }

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-ink-900/40 backdrop-blur-sm"
        onClick={onClose}
      />
      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0, transition: { type: "spring", stiffness: 340, damping: 38 } }}
        exit={{ x: "100%", transition: { duration: 0.22, ease: [0.4, 0, 1, 1] } }}
        role="dialog"
        aria-label={`Adjust ${name}`}
        className="fixed top-0 pt-[var(--window-titlebar-bottom)] right-0 bottom-0 z-50 w-full max-w-sm bg-parchment-100 flex flex-col shadow-[-8px_0_48px_rgba(0,0,0,0.14)] rounded-tl-[1.5rem] rounded-bl-[1.5rem]"
      >
        <div className="shrink-0 px-5 pt-5 pb-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-label uppercase tracking-widest text-ink-400 flex items-center gap-1.5">
                <Sparkles size={11} className="text-saffron-500" /> AI-suggested
              </p>
              <h2 className="font-serif text-lg font-semibold text-ink-900 mt-1">Adjust {name}</h2>
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="shrink-0 w-8 h-8 flex items-center justify-center rounded-full text-ink-400 hover:bg-parchment-200 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
          <div className="flex mt-3 p-1 bg-parchment-200 rounded-xl">
            {(["more", "less"] as Direction[]).map((d) => (
              <button
                key={d}
                onClick={() => setDirection(d)}
                aria-pressed={direction === d}
                className={`flex-1 text-sm font-medium rounded-lg py-1.5 transition-colors ${direction === d ? "bg-parchment-100 text-ink-900 shadow-sm" : "text-ink-400"}`}
              >
                {d === "more" ? "More" : "Less"}
              </button>
            ))}
          </div>
          {state.phase === "results" && (
            <>
              <button type="button" onClick={moreIdeas} disabled={moreStatus === "loading"}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-parchment-300 px-4 py-2.5 text-sm font-medium text-ink-700 hover:bg-parchment-200 disabled:opacity-50">
                {moreStatus === "loading" && <Loader2 size={15} className="animate-spin" />}
                {moreStatus === "loading" ? "Finding more ideas…" : "More ideas"}
              </button>
              {moreStatus === "error" && <p role="status" className="text-sm text-ink-500 mt-2">Couldn’t get more ideas. Try again.</p>}
              {moreStatus === "empty" && <p role="status" className="text-sm text-ink-500 mt-2">No different ideas found. Try again for more.</p>}
            </>
          )}
        </div>

        <div className="flex-1 overflow-y-auto min-h-0 px-5 pb-8">
          {state.phase === "loading" && (
            <div className="flex items-center gap-2 text-sm text-ink-400 py-6 justify-center">
              <Loader2 size={15} className="animate-spin text-saffron-500" />
              Tasting a few ideas…
            </div>
          )}
          {state.phase === "error" && (
            <p className="text-sm text-ink-500 py-6 text-center">Couldn&apos;t get ideas right now. Try again in a moment.</p>
          )}
          {state.phase === "results" && state.list.length === 0 && (
            <p className="text-sm text-ink-500 py-6 text-center">No good way to do that without changing the dish.</p>
          )}
          {state.phase === "results" && (
            <>
              <ul className="space-y-2.5">
                {state.list.map((a, i) => (
                  <li key={i} className={`bg-parchment-200 border rounded-xl ${confirming === i ? "border-saffron-400" : "border-parchment-300"}`}>
                    <button onClick={() => setConfirming(i)} className="w-full text-left px-4 py-3">
                      <span className="block text-sm font-medium text-ink-900">{a.title}</span>
                      <span className="block text-xs text-ink-700 mt-1 tabular-nums">{effects(a)}</span>
                      {a.note && <span className="block text-xs text-ink-500 mt-1 leading-relaxed">{a.note}</span>}
                    </button>
                    {confirming === i && (
                      <div className="px-4 pb-3">
                        <p className="text-sm text-ink-700">
                          Change this recipe?{a.steps.length > 0 && ` ${a.steps.length} step${a.steps.length > 1 ? "s" : ""} will be reworded.`}
                        </p>
                        <div className="flex gap-2 mt-2.5">
                          <button
                            onClick={() => onApply(a)}
                            className="flex-1 bg-saffron-500 hover:bg-saffron-600 text-white text-sm font-medium rounded-lg py-2 transition-colors"
                          >
                            Apply
                          </button>
                          <button onClick={() => setConfirming(null)} className="px-4 text-sm text-ink-500 hover:text-ink-900 rounded-lg">
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </motion.div>
    </>
  );
}
