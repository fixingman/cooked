"use client";
import { aiFetch } from "@/lib/claude/client";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { STARTER_PLANS } from "@/data/starterPlans";
import { STARTER_RECIPES } from "@/data/starterRecipes";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { useSyncedCollection } from "@/hooks/useSyncedCollection";
import { guessFacts, planKey, planPair, worthPlanning, type StepFact } from "@/lib/cookPlan";
import { sameTimes, type StepTimes, type TimingSource } from "@/lib/timingLog";
import type { Recipe } from "@/types/recipe";

/** Kept apart from the recipe, so a timing worked out in the background can't outdate an edit. */
export interface SavedPlan {
  id: string; // recipe id
  updatedAt?: string;
  deletedAt?: string;
  /** Step texts the facts belong to (planKey). */
  key?: string;
  /** null = asked, but the answer was unusable: don't pay for it again. */
  facts?: StepFact[] | null;
  order?: "original" | "faster";
  /** true = `facts` hold corrections made by hand; false = they were taken back. */
  fixed?: boolean;
  /** The facts before the first correction, and where they came from. */
  was?: StepFact[];
  source?: TimingSource;
}

/** A newer copy that never saw the correction (another device asking the AI) must not undo it. */
export function resolvePlan(winner: SavedPlan, loser: SavedPlan): SavedPlan {
  if (winner.fixed !== undefined || !loser.fixed || winner.key !== loser.key) return winner;
  return { ...winner, facts: loser.facts, fixed: true, was: loser.was, source: loser.source };
}

const asking = new Set<string>();

function starterFacts(recipe: Recipe, key: string): StepFact[] | null {
  const facts = STARTER_PLANS[recipe.id];
  const starter = facts && STARTER_RECIPES.find((r) => r.id === recipe.id);
  return starter && planKey(starter.steps) === key ? facts : null;
}

export function useCookPlan(recipe: Recipe) {
  const { getValidAccessToken } = useDropboxAuth();
  const { items, commit } = useSyncedCollection<SavedPlan>({
    dropboxPath: "/cook-plans.json",
    localStorageKey: "cooked-cook-plans",
    getValidAccessToken,
    resolve: resolvePlan,
  });

  const key = useMemo(() => planKey(recipe.steps), [recipe.steps]);
  const saved = items.find((p) => p.id === recipe.id);
  const current = saved?.key === key ? saved : undefined;
  const facts = useMemo(() => current?.facts ?? starterFacts(recipe, key), [current?.facts, recipe, key]);

  const standard = useMemo(() => planPair(recipe.steps, facts), [recipe.steps, facts]);
  const thermomix = useMemo(
    () => (recipe.steps.some((s) => s.thermomix) ? planPair(recipe.steps, facts, true) : null),
    [recipe.steps, facts],
  );

  const patch = useCallback((change: Partial<SavedPlan>) => {
    commit((prev) => {
      const old = prev.find((p) => p.id === recipe.id);
      return [...prev.filter((p) => p.id !== recipe.id), { ...old, ...change, id: recipe.id }];
    });
  }, [commit, recipe.id]);

  /** An AI answer. Corrections made while it was on its way stay. */
  const answer = useCallback((forKey: string, answered: StepFact[] | null) => {
    commit((prev) => {
      const old = prev.find((p) => p.id === recipe.id);
      if (old?.key === forKey && old.fixed) return prev;
      return [
        ...prev.filter((p) => p.id !== recipe.id),
        { id: recipe.id, ...(old?.order ? { order: old.order } : {}), key: forKey, facts: answered },
      ];
    });
  }, [commit, recipe.id]);

  const shownFacts = useMemo(() => facts ?? guessFacts(recipe.steps), [facts, recipe.steps]);
  const was = current?.was ?? shownFacts;
  const source: TimingSource = current?.source ?? (current?.facts ? "ai" : facts ? "starter" : "text");

  /** Correct the times by hand; the same times as before the first correction take it back. */
  function fix(times: StepTimes[]) {
    patch({
      key,
      facts: was.map((f, i) => ({ ...f, on: times[i].on, off: times[i].off })),
      fixed: !was.every((f, i) => sameTimes(f, times[i])),
      was,
      source,
    });
  }

  const remove = useCallback(() => commit((prev) => prev.filter((p) => p.id !== recipe.id)), [commit, recipe.id]);

  return {
    key,
    saved,
    standard,
    thermomix,
    known: !!facts,
    asked: !!current && current.facts !== undefined,
    prefersOriginal: saved?.order === "original",
    facts: shownFacts,
    was,
    source,
    fixed: !!current?.fixed,
    fix,
    patch,
    answer,
    remove,
  };
}

/** Works out the timing once per recipe, when it is opened. `onNew` runs when it arrives. */
export function useAskForPlan(
  recipe: Recipe,
  plan: ReturnType<typeof useCookPlan>,
  { enabled, thermomix, onNew }: { enabled: boolean; thermomix: boolean; onNew: () => void },
) {
  const { key, known, asked, answer } = plan;
  const onNewRef = useRef(onNew);
  onNewRef.current = onNew;
  const needed = enabled && !known && !asked && worthPlanning(recipe.steps, thermomix);

  useEffect(() => {
    const ticket = `${recipe.id} ${key}`;
    if (!needed || asking.has(ticket) || !navigator.onLine) return;
    asking.add(ticket);
    aiFetch("/api/recipes/cook-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: recipe.title, steps: recipe.steps.map((s) => s.instruction) }),
    }, { background: true })
      .then(async (res) => {
        if (res.status === 422) return answer(key, null);
        if (!res.ok) return;
        const { facts } = await res.json();
        onNewRef.current();
        answer(key, facts);
      })
      .catch(() => {}); // the plain strip stays; asked again after the app is reopened
    // The ticket covers recipe and text; a failed ask is not repeated until the app is reopened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needed, key, recipe.id]);
}
