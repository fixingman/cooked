"use client";
import { recipeHref } from "@/lib/recipeLinks";
import { useEffect, useState } from "react";
import Link from "next/link";
import { notFound, useSearchParams } from "next/navigation";
import { getRecipe } from "@/lib/recipes";
import { getServingScale } from "@/lib/scaleIngredient";
import { CookingShell } from "@/components/cooking/CookingShell";
import type { Recipe } from "@/types/recipe";

/** Cook mode for a recipe by slug. Used by /recipe/cook?slug=… and /recipes/<slug>/cook. */
export function CookingRecipe({ slug }: { slug: string }) {
  const searchParams = useSearchParams();
  const builtIn = getRecipe(slug);
  const isUserSlug = slug.startsWith("user-");

  const [userRecipe, setUserRecipe] = useState<Recipe | null | undefined>(
    isUserSlug ? undefined : null
  );

  useEffect(() => {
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

  if (isUserSlug && userRecipe === undefined) {
    return <div className="h-screen bg-parchment-100" />;
  }

  const recipe = builtIn ?? userRecipe;
  if (!recipe) notFound();

  if (recipe.steps.length === 0) {
    return (
      <div className="h-screen bg-parchment-100 flex flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="font-serif text-xl text-ink-900">This recipe has no steps yet</p>
        <p className="text-sm text-ink-500 max-w-xs">
          Add the method from the recipe page (⋯ → Edit) and cook mode will be ready.
        </p>
        <Link href={recipeHref(slug)} className="text-sm font-medium text-saffron-600 underline underline-offset-2">
          Back to recipe
        </Link>
      </div>
    );
  }

  const thermomixMode = searchParams.get("tm") === "1" && !!recipe.thermomixAvailable;
  const scale = getServingScale(recipe.servings, Number(searchParams.get("servings")));

  return (
    <CookingShell
      recipe={recipe}
      thermomixMode={thermomixMode}
      scale={scale}
      originalOrder={searchParams.get("order") === "original"}
    />
  );
}
