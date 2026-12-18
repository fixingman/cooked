"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import RecipeDetailPage from "@/app/recipes/[slug]/page";

// One static shell for every recipe: the slug comes from the query string (see lib/recipeLinks).
function Inner() {
  const slug = useSearchParams().get("slug") ?? "";
  return <RecipeDetailPage params={{ slug }} />;
}

export default function RecipeShellPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-parchment-100" />}>
      <Inner />
    </Suspense>
  );
}
