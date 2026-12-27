"use client";
import { use } from "react";
import { RecipeDetail } from "@/components/recipe-detail/RecipeDetail";

// Older bookmarks and links; the app itself uses /recipe?slug=… (see lib/recipeLinks).
export default function RecipeDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  return <RecipeDetail slug={use(params).slug} />;
}
