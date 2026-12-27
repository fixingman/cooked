"use client";
import { aiFetch } from "@/lib/claude/client";
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { recipeHref } from "@/lib/recipeLinks";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { useUserRecipes } from "@/hooks/useUserRecipes";
import { useMounted } from "@/hooks/useMounted";
import { PARSER_VERSION } from "@/lib/parserVersion";
import { applyTranslation, needsRefresh, planRefresh, type FreshRecipeData, type RefreshOutcome } from "@/lib/recipeRefresh";
import { ImportRecipeModal } from "@/components/recipes/ImportRecipeModal";
import type { Recipe } from "@/types/recipe";

interface Row {
  recipe: Recipe;
  outcome: RefreshOutcome | { kind: "failed"; reason: string };
  selected: boolean;
}

/**
 * Manual "Refresh imported recipes": re-reads each older URL import once (no AI) and lets you apply
 * the differences. Recipes you edited by hand keep those fields. Nothing runs automatically.
 */
export function RefreshImportsSection() {
  const { recipes, updateRecipe } = useUserRecipes();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [applied, setApplied] = useState<number | null>(null);
  const [translating, setTranslating] = useState<{ done: number; total: number } | null>(null);
  const [confirmTranslate, setConfirmTranslate] = useState(false);
  const [pasteFor, setPasteFor] = useState<Recipe | null>(null);
  const cancelRef = useRef(false);
  const mounted = useMounted(); // recipes live in localStorage — nothing to render on the server

  const pending = recipes.filter(needsRefresh);

  const check = useCallback(async () => {
    if (running) return;
    cancelRef.current = false;
    setRunning(true);
    setRows(null);
    setApplied(null);
    const queue = recipes.filter(needsRefresh);
    setProgress({ done: 0, total: queue.length });
    const found: Row[] = [];
    const settled: string[] = []; // permanent outcomes — stamped so they aren't re-checked every time

    for (const recipe of queue) {
      if (cancelRef.current) break;
      try {
        const res = await fetch("/api/recipes/refresh", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ url: recipe.sourceUrl }),
          signal: AbortSignal.timeout(28_000),
        });
        if (res.ok) {
          const outcome = planRefresh(recipe, (await res.json()) as FreshRecipeData);
          if (outcome.kind !== "updated") settled.push(recipe.id);
          found.push({ recipe, outcome, selected: outcome.kind === "updated" });
        } else {
          const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
          if (body.code === "no-recipe-data") {
            settled.push(recipe.id);
            found.push({ recipe, outcome: { kind: "skipped", reason: "Imported with AI help — can't be re-read for free" }, selected: false });
          } else {
            found.push({ recipe, outcome: { kind: "failed", reason: body.error ?? "Couldn't reach the page" }, selected: false });
          }
        }
      } catch {
        found.push({ recipe, outcome: { kind: "failed", reason: "Timed out — try again later" }, selected: false });
      }
      setProgress((p) => (p ? { ...p, done: p.done + 1 } : null));
    }

    for (const id of settled) updateRecipe(id, { parserVersion: PARSER_VERSION });
    setRows(found);
    setRunning(false);
    setProgress(null);
  }, [recipes, running, updateRecipe]);

  const apply = useCallback(() => {
    if (!rows) return;
    let n = 0;
    for (const row of rows) {
      if (row.selected && row.outcome.kind === "updated") {
        updateRecipe(row.recipe.id, { ...row.outcome.patch, parserVersion: PARSER_VERSION });
        n++;
      }
    }
    setApplied(n);
    setRows(null);
  }, [rows, updateRecipe]);

  const translateAll = useCallback(async () => {
    if (!rows || translating) return;
    setConfirmTranslate(false);
    const targets = rows.filter((r) => r.outcome.kind === "needs-translation");
    setTranslating({ done: 0, total: targets.length });
    const done = new Map<string, Row>();
    const settled: string[] = [];
    for (const row of targets) {
      if (row.outcome.kind !== "needs-translation") continue;
      const fresh = row.outcome.fresh;
      try {
        const res = await aiFetch("/api/recipes/translate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: row.recipe.title,
            ingredientNames: fresh.ingredients.map((i) => i.name),
            stepInstructions: fresh.steps.map((s) => s.instruction),
          }),
          signal: AbortSignal.timeout(29_000),
        });
        if (res.status === 402) break; // Claude refused to bill it: the rest would be refused too
        if (!res.ok) throw new Error("translate failed");
        const translated = applyTranslation(fresh, await res.json());
        if (!translated) throw new Error("mismatch");
        const outcome = planRefresh(row.recipe, translated);
        if (outcome.kind !== "updated") settled.push(row.recipe.id);
        done.set(row.recipe.id, { ...row, outcome, selected: outcome.kind === "updated" });
      } catch {
        done.set(row.recipe.id, { ...row, outcome: { kind: "failed", reason: "Translation didn't come through — left unchanged, try again" }, selected: false });
      }
      setTranslating((p) => (p ? { ...p, done: p.done + 1 } : null));
    }
    for (const id of settled) updateRecipe(id, { parserVersion: PARSER_VERSION });
    setRows((rs) => rs && rs.map((r) => done.get(r.recipe.id) ?? r));
    setTranslating(null);
  }, [rows, translating, updateRecipe]);

  const toggle = (id: string) =>
    setRows((rs) => rs && rs.map((r) => (r.recipe.id === id ? { ...r, selected: !r.selected } : r)));

  const updates = rows?.filter((r) => r.outcome.kind === "updated") ?? [];
  const toTranslate = rows?.filter((r) => r.outcome.kind === "needs-translation") ?? [];
  const others = rows?.filter((r) => r.outcome.kind !== "updated" && r.outcome.kind !== "needs-translation") ?? [];
  const selectedCount = updates.filter((r) => r.selected).length;

  if (!mounted || recipes.length === 0 || (pending.length === 0 && !rows && applied === null)) return null;

  return (
    <div className="py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <RefreshCw size={16} className="shrink-0 text-ink-500" />
          <div>
            <p className="text-sm font-medium text-ink-800">Refresh imported recipes</p>
            <p className="text-xs text-ink-400 mt-0.5">
              {pending.length > 0
                ? `${pending.length} recipe${pending.length !== 1 ? "s were" : " was"} imported with an older reader. Re-reads each page once — no AI.`
                : "All imported recipes are up to date"}
            </p>
          </div>
        </div>
        {pending.length > 0 && (
          running ? (
            <button
              onClick={() => { cancelRef.current = true; }}
              className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg border border-parchment-300 text-ink-600"
            >
              Stop
            </button>
          ) : (
            <button
              onClick={check}
              className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg bg-ink-900 text-parchment-100"
            >
              Check
            </button>
          )
        )}
      </div>

      {running && progress && (
        <div className="mt-3 flex items-center gap-2 text-xs text-ink-500">
          <Loader2 size={13} className="animate-spin" />
          Checking {Math.min(progress.done + 1, progress.total)} of {progress.total}…
        </div>
      )}

      {applied !== null && !rows && (
        <p className="mt-3 flex items-center gap-2 text-xs text-ink-600">
          <CheckCircle2 size={13} className="text-sage-500" />
          {applied} recipe{applied !== 1 ? "s" : ""} refreshed
        </p>
      )}

      {rows && (
        <div className="mt-3 space-y-3">
          {updates.length === 0 && (
            <p className="flex items-center gap-2 text-xs text-ink-600">
              <CheckCircle2 size={13} className="text-sage-500" />
              {toTranslate.length > 0 ? "Nothing to apply yet" : "Nothing needed changing"}{others.some((o) => o.outcome.kind === "failed") ? " (some pages couldn't be reached — try again later)" : ""}.
            </p>
          )}
          {updates.length > 0 && (
            <ul className="space-y-2">
              {updates.map(({ recipe, outcome, selected }) => outcome.kind === "updated" && (
                <li key={recipe.id}>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input type="checkbox" checked={selected} onChange={() => toggle(recipe.id)} className="mt-0.5 accent-saffron-500" />
                    <span className="text-xs">
                      <span className="font-medium text-ink-800">{recipe.title}</span>
                      <span className="block text-ink-500">{outcome.summary.join(" · ")}</span>
                      {outcome.kept.length > 0 && <span className="block text-ink-400">Kept: {outcome.kept.join("; ")}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {toTranslate.length > 0 && (
            <div className="rounded-xl border border-parchment-300 bg-parchment-100 p-3 text-xs text-ink-600">
              <p className="font-medium text-ink-800">
                {toTranslate.length} recipe{toTranslate.length !== 1 ? "s are" : " is"} from non-English pages
              </p>
              <p className="mt-0.5 text-ink-500">
                {toTranslate.map((t) => t.recipe.title).join(", ")}. They are unchanged for now — refreshing them means translating
                again, which uses AI.
              </p>
              {translating ? (
                <p className="mt-2 flex items-center gap-2 text-ink-500">
                  <Loader2 size={13} className="animate-spin" />
                  Translating {Math.min(translating.done + 1, translating.total)} of {translating.total}…
                </p>
              ) : confirmTranslate ? (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-ink-600">
                    {toTranslate.length} AI call{toTranslate.length !== 1 ? "s" : ""} (one per recipe). Continue?
                  </span>
                  <button onClick={translateAll} className="font-medium px-2.5 py-1 rounded-lg bg-ink-900 text-parchment-100">Translate</button>
                  <button onClick={() => setConfirmTranslate(false)} className="text-ink-500 px-1">Cancel</button>
                </div>
              ) : (
                <button onClick={() => setConfirmTranslate(true)} className="mt-2 font-medium underline underline-offset-2 text-ink-800">
                  Translate &amp; refresh…
                </button>
              )}
            </div>
          )}
          {others.length > 0 && (
            <details className="text-xs text-ink-400">
              <summary className="cursor-pointer">{others.length} not changed</summary>
              <ul className="mt-1.5 space-y-1">
                {others.map(({ recipe, outcome }) => (
                  <li key={recipe.id} className="flex items-start gap-1.5">
                    {outcome.kind === "failed" && <AlertCircle size={12} className="mt-0.5 shrink-0 text-amber-500" />}
                    <span>
                      <Link href={recipeHref(recipe.slug)} className="font-medium text-ink-600 underline underline-offset-2">{recipe.title}</Link>
                      {" — "}{outcome.kind === "current" ? "already up to date" : "reason" in outcome ? outcome.reason : ""}
                      {outcome.kind !== "current" && recipe.sourceUrl?.startsWith("http") && (
                        <>
                          {" "}
                          <a href={recipe.sourceUrl} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap text-ink-600 underline underline-offset-2">
                            Original page ↗
                          </a>
                        </>
                      )}
                      {outcome.kind === "failed" && (
                        <>
                          {" · "}
                          <button onClick={() => setPasteFor(recipe)} className="whitespace-nowrap text-ink-600 underline underline-offset-2">
                            Paste its text
                          </button>
                        </>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="flex gap-2">
            {updates.length > 0 && (
              <button
                onClick={apply}
                disabled={selectedCount === 0}
                className="text-xs font-medium px-3 py-1.5 rounded-lg bg-saffron-500 text-white disabled:opacity-40"
              >
                Apply {selectedCount} update{selectedCount !== 1 ? "s" : ""}
              </button>
            )}
            <button onClick={() => setRows(null)} className="text-xs text-ink-500 px-2">Close</button>
          </div>
        </div>
      )}
      {pasteFor && createPortal(
        <ImportRecipeModal updateOf={pasteFor} initialPasteUrl={pasteFor.sourceUrl} onClose={() => setPasteFor(null)} />,
        document.body,
      )}
    </div>
  );
}
