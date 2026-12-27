"use client";
import { useEffect, useState } from "react";
import { readRecipeShareLink, type SharedRecipe } from "@/lib/recipeShare";

export default function SharedRecipePage() {
  const [recipe, setRecipe] = useState<SharedRecipe | null | undefined>();
  useEffect(() => {
    let current = true;
    const read = () => {
      void readRecipeShareLink(window.location.hash).then(value => {
        if (current) setRecipe(value);
      });
    };
    read();
    window.addEventListener("hashchange", read);
    return () => {
      current = false;
      window.removeEventListener("hashchange", read);
    };
  }, []);

  return (
    <main className="mx-auto max-w-2xl px-page-x pt-header-top pb-12 text-ink-900">
      {recipe === undefined ? (
        <p role="status">Opening recipe…</p>
      ) : recipe === null ? (
        <>
          <h1 className="font-display text-2xl">Recipe link unavailable</h1>
          <p className="mt-2">Ask the sender to share the recipe again.</p>
        </>
      ) : (
        <article className="space-y-7 break-words">
          <header>
            <h1 className="font-display text-3xl font-semibold">{recipe.title}</h1>
            {recipe.servings > 0 && <p className="mt-2 text-ink-600">Serves {recipe.servings}</p>}
          </header>
          {recipe.ingredients.length > 0 && (
            <section>
              <h2 className="font-display text-xl font-semibold">Ingredients</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5">
                {recipe.ingredients.map((item, index) => <li key={index}>{item}</li>)}
              </ul>
            </section>
          )}
          {recipe.steps.length > 0 && (
            <section>
              <h2 className="font-display text-xl font-semibold">Method</h2>
              <ol className="mt-3 list-decimal space-y-4 pl-5">
                {recipe.steps.map((step, index) => <li key={index} className="whitespace-pre-line">{step}</li>)}
              </ol>
            </section>
          )}
          {recipe.source && <a className="underline" href={recipe.source} rel="noreferrer">Original recipe</a>}
        </article>
      )}
    </main>
  );
}
