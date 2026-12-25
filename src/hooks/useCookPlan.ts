"use client";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { STARTER_PLANS } from "@/data/starterPlans";
import { STARTER_RECIPES } from "@/data/starterRecipes";
import { useDropboxAuth } from "@/hooks/useDropboxAuth";
import { useSyncedCollection } from "@/hooks/useSyncedCollection";
import { planKey, planPair, worthPlanning, type StepFact } from "@/lib/cookPlan";
import type { Recipe } from "@/types/recipe";

/** Kept apart from the recipe, so a timing worked out in the background can't outdate an edit. */
interface SavedPlan {
  id: string; // recipe id
  updatedAt?: string;
  deletedAt?: string;
  /** Step texts the facts belong to (planKey). */
  key?: string;
  /** null = asked, but the answer was unusable: don't pay for it again. */
  facts?: StepFact[] | null;
  order?: "original" | "faster";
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

  const remove = useCallback(() => commit((prev) => prev.filter((p) => p.id !== recipe.id)), [commit, recipe.id]);

  return {
    key,
    standard,
    thermomix,
    known: !!facts,
    asked: !!current && current.facts !== undefined,
    prefersOriginal: saved?.order === "original",
    patch,
    remove,
  };
}

/** Works out the timing once per recipe, when it is opened. `onNew` runs when it arrives. */
export function useAskForPlan(
  recipe: Recipe,
  plan: ReturnType<typeof useCookPlan>,
  { enabled, thermomix, onNew }: { enabled: boolean; thermomix: boolean; onNew: () => void },
) {
  const { key, known, asked, patch } = plan;
  const onNewRef = useRef(onNew);
  onNewRef.current = onNew;
  const needed = enabled && !known && !asked && worthPlanning(recipe.steps, thermomix);

  useEffect(() => {
    const ticket = `${recipe.id} ${key}`;
    if (!needed || asking.has(ticket) || !navigator.onLine) return;
    asking.add(ticket);
    fetch("/api/recipes/cook-plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: recipe.title, steps: recipe.steps.map((s) => s.instruction) }),
    })
      .then(async (res) => {
        if (res.status === 422) return patch({ key, facts: null });
        if (!res.ok) return;
        const { facts } = await res.json();
        onNewRef.current();
        patch({ key, facts });
      })
      .catch(() => {}); // the plain strip stays; asked again after the app is reopened
    // The ticket covers recipe and text; a failed ask is not repeated until the app is reopened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needed, key, recipe.id]);
}
