"use client";
import { use } from "react";
import { CookingRecipe } from "@/components/cooking/CookingRecipe";

export default function CookingPage({ params }: { params: Promise<{ slug: string }> }) {
  return <CookingRecipe slug={use(params).slug} />;
}
