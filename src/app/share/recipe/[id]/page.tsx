"use client";
import { PhotoCredit } from "@/components/ui/PhotoCredit";
import { use, useEffect, useMemo, useState } from "react";
import { Flame } from "lucide-react";
import Image from "next/image";
import { Badge } from "@/components/ui/Badge";
import { Divider } from "@/components/ui/Divider";
import { IngredientList } from "@/components/recipe-detail/IngredientList";
import { MethodSection } from "@/components/recipe-detail/MethodSection";
import { planPair } from "@/lib/cookPlan";
import { NutritionPanel } from "@/components/recipe-detail/NutritionPanel";
import { ServingsAdjuster } from "@/components/recipe-detail/ServingsAdjuster";
import { useServingsScale } from "@/hooks/useServingsScale";
import { decodeEntities } from "@/lib/htmlEntities";
import { formatMinutes } from "@/lib/formatTime";
import { recipeHref } from "@/lib/recipeLinks";
import { isAlreadySaved, saveShared } from "@/lib/saveShared";
import { recipeForSharing, SHARE_ID, type SharedRecipe } from "@/lib/recipeShare";

function SaveButton({ recipe }: { recipe: SharedRecipe }) {
  const [saved] = useState(() => isAlreadySaved(recipe)); // only rendered in the browser, once the recipe is here
  const [failed, setFailed] = useState(false);
  async function save() {
    try {
      const slug = await saveShared(recipe);
      window.location.assign(recipeHref(slug)); // a full load, so the app starts with the saved recipe
    } catch {
      setFailed(true);
    }
  }
  return (
    <div>
      <button type="button" onClick={save} className="rounded-lg bg-saffron-500 px-3 py-2 text-sm font-semibold">
        {saved ? "Open in my recipes" : "Save to my recipes"}
      </button>
      {failed && <p role="alert" className="mt-1 text-sm">Couldn’t save it in this browser.</p>}
    </div>
  );
}

function Recipe({ recipe }: { recipe: SharedRecipe }) {
  const { servings, scale, increment, decrement } = useServingsScale(recipe.servings);
  const [thermomix, setThermomix] = useState(false);
  const [faster, setFaster] = useState(true);
  const hasThermomix = recipe.steps.some(step => step.thermomix);
  const pair = useMemo(() => planPair(recipe.steps, recipe.timings ?? null, thermomix), [recipe, thermomix]);
  return (
    <article>
      <div className="relative h-[55vw] max-h-[480px] min-h-[260px] bg-ink-800">
        {recipe.heroImageUrl && <>
          <Image src={recipe.heroImageUrl} alt="" fill unoptimized referrerPolicy="no-referrer" className="object-cover" />
          <div className="absolute inset-0 bg-hero-scrim" />
        </>}
        <header className="absolute bottom-0 left-0 right-0 p-5 pb-6 text-white">
          {recipe.cuisine && recipe.cuisine !== "any" && <p className="mb-2 text-label uppercase tracking-widest">{recipe.cuisine}</p>}
          <h1 className="font-display text-2xl font-semibold leading-tight text-balance md:text-3xl">{decodeEntities(recipe.title)}</h1>
          {recipe.subtitle && <p className="mt-1 text-parchment-300/80">{decodeEntities(recipe.subtitle)}</p>}
        </header>
      </div>
      <div className="mx-auto max-w-2xl px-4 pb-10 md:px-6">
        {recipe.heroImageUrl && <PhotoCredit credit={recipe.heroImageCredit} />}
        <div className="flex flex-wrap items-center gap-4 border-b border-parchment-300 py-4 text-sm text-ink-600">
          {recipe.authorName && <span>{decodeEntities(recipe.authorName)}</span>}
          <span>Prep {recipe.timesEstimated && recipe.prepTimeMinutes > 0 ? "~" : ""}{formatMinutes(recipe.prepTimeMinutes)}</span>
          <span>Cook {recipe.timesEstimated && recipe.cookTimeMinutes > 0 ? "~" : ""}{formatMinutes(recipe.cookTimeMinutes)}</span>
          {recipe.servings > 0 && <span>Serves {recipe.servingsEstimated ? "~" : ""}{recipe.servings}</span>}
          <Badge label={recipe.difficulty} variant="difficulty" />
        </div>
        {recipe.description && <p className="py-5 font-serif text-ink-700 leading-relaxed">{decodeEntities(recipe.description)}</p>}
        <NutritionPanel recipe={recipe} />
        {recipe.servings > 0 && <div className="py-5"><ServingsAdjuster servings={servings} onIncrement={increment} onDecrement={decrement} /></div>}
        <Divider />
        <section className="py-5">
          <h2 className="mb-4 font-serif text-lg font-semibold">Ingredients</h2>
          <IngredientList ingredients={recipe.ingredients} scale={scale} />
        </section>
        <Divider />
        <MethodSection
          steps={recipe.steps}
          units="metric"
          suggested={recipe.methodSuggested}
          pair={pair}
          faster={faster}
          onFaster={setFaster}
          thermomix={hasThermomix ? thermomix : undefined}
          onThermomix={setThermomix}
        />
        {recipe.sourceUrl && <a className="underline" href={recipe.sourceUrl} rel="noreferrer">Original recipe</a>}
      </div>
    </article>
  );
}

export default function SharedRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [result, setResult] = useState<SharedRecipe | "missing" | "unavailable">();
  useEffect(() => {
    const controller = new AbortController();
    setResult(undefined);
    async function read() {
      if (!SHARE_ID.test(id)) { setResult("missing"); return; }
      try {
        const response = await fetch(`/api/shared-recipes/${id}`, { cache: "no-store", signal: controller.signal });
        if (response.status === 404) { setResult("missing"); return; }
        if (!response.ok) throw new Error("Share unavailable");
        const recipe = recipeForSharing(await response.json());
        if (!controller.signal.aborted) setResult(recipe ?? "missing");
      } catch {
        if (!controller.signal.aborted) setResult("unavailable");
      }
    }
    void read();
    return () => controller.abort();
  }, [id]);

  return (
    <main className="min-h-[calc(100dvh-var(--window-titlebar-bottom))] pt-safe-top text-ink-900">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-6">
        <div>
          <div className="flex items-center gap-2 font-display font-semibold"><Flame size={18} className="text-saffron-600" /> Cooked</div>
          <p className="mt-1 text-sm text-ink-600">Guest view · Shared with you</p>
        </div>
        {result && typeof result !== "string" && <SaveButton key={id} recipe={result} />}
      </div>
      {result && typeof result !== "string" ? <Recipe key={id} recipe={result} /> : (
        <div className="mx-auto max-w-2xl px-4 py-12 md:px-6">
          {result === undefined ? <p role="status">Opening recipe…</p> : <>
            <h1 className="font-display text-2xl">Recipe link unavailable</h1>
            <p className="mt-2">{result === "missing" ? "Ask the sender to share the recipe again." : "Check your connection and try again."}</p>
          </>}
        </div>
      )}
    </main>
  );
}
