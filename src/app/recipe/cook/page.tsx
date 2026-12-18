"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import CookingPage from "@/app/recipes/[slug]/cook/page";

function Inner() {
  const slug = useSearchParams().get("slug") ?? "";
  return <CookingPage params={{ slug }} />;
}

export default function CookShellPage() {
  return (
    <Suspense fallback={<div className="h-screen bg-parchment-100" />}>
      <Inner />
    </Suspense>
  );
}
