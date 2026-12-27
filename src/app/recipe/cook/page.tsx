"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CookingRecipe } from "@/components/cooking/CookingRecipe";

function Inner() {
  const slug = useSearchParams().get("slug") ?? "";
  return <CookingRecipe slug={slug} />;
}

export default function CookShellPage() {
  return (
    <Suspense fallback={<div className="h-screen bg-parchment-100" />}>
      <Inner />
    </Suspense>
  );
}
