"use client";
import { useState } from "react";
import { Camera, Loader2, WandSparkles } from "lucide-react";
import { useSettings } from "@/hooks/useSettings";
import { aiFetch } from "@/lib/claude/client";
import type { Recipe } from "@/types/recipe";

/** Shown where a recipe has no method. Asks the AI only when tapped. `onAddPhoto`: the original may be on another page. */
export function SuggestMethod({ recipe, onSuggested, onAddPhoto }: { recipe: Recipe; onSuggested: (patch: Partial<Recipe>) => void; onAddPhoto?: () => void }) {
  const { settings } = useSettings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function suggest() {
    setBusy(true);
    setError("");
    try {
      const res = await aiFetch("/api/recipes/suggest-method", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: recipe.title,
          description: recipe.description,
          servings: recipe.servings,
          ingredients: recipe.ingredients.map((i) => `${i.quantity > 0 ? i.quantity : ""}${i.quantityMax ? `-${i.quantityMax}` : ""} ${i.unit} ${i.name}`.trim()),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.steps) return setError(data.error ?? "Couldn't suggest a method. Try again.");
      const { steps, prepTimeMinutes, cookTimeMinutes } = data;
      const total = prepTimeMinutes + cookTimeMinutes;
      const noTimes = recipe.prepTimeMinutes + recipe.cookTimeMinutes === 0;
      onSuggested({
        steps,
        methodSuggested: true,
        ...(noTimes && total > 0 ? { prepTimeMinutes, cookTimeMinutes, totalTimeMinutes: total, timesEstimated: true } : {}),
      });
    } catch {
      setError("Network error — check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl bg-parchment-200 p-4 text-sm text-ink-700">
      <p>{onAddPhoto
        ? "There is no method in your photos. Is it on another page? Cooked can also suggest one from the ingredients, which won't be the original."
        : settings.aiEnabled
        ? "The source had no method. Cooked can suggest one from the ingredients: a sensible way to cook it, not the original."
        : "The source had no method."}</p>
      {onAddPhoto && (
        <button
          type="button"
          onClick={onAddPhoto}
          disabled={busy}
          className="mt-3 mr-2 inline-flex min-h-11 items-center gap-2 rounded-xl bg-ink-900 px-4 text-sm font-medium text-parchment-100 hover:bg-ink-800 disabled:opacity-60 transition-colors"
        >
          <Camera size={15} />
          Add a photo of it
        </button>
      )}
      {settings.aiEnabled && (
        <button
          type="button"
          onClick={suggest}
          disabled={busy}
          className={`mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-medium disabled:opacity-60 transition-colors ${
            onAddPhoto ? "bg-parchment-300 text-ink-800 hover:bg-parchment-400" : "bg-ink-900 text-parchment-100 hover:bg-ink-800"}`}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <WandSparkles size={15} />}
          {busy ? "Writing the method…" : "Suggest a method"}
        </button>
      )}
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </div>
  );
}
