import Link from "next/link";
import { Flame } from "lucide-react";
import { RetryWhenOnline } from "@/components/layout/RetryWhenOnline";

// Offline fallback document — @ducanh2912/next-pwa precaches `app/~offline/page.tsx` and serves
// it when a page request fails both the cache and the network. Keep it static and dependency-light.
export default function OfflinePage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center bg-parchment-100">
      <RetryWhenOnline />
      <div className="w-16 h-16 bg-saffron-500 rounded-2xl flex items-center justify-center mb-6">
        <Flame size={28} className="text-white" strokeWidth={2.5} />
      </div>
      <h1 className="font-display text-4xl font-semibold text-ink-900 mb-2">You&apos;re offline</h1>
      <p className="text-ink-500 text-base mb-8 max-w-xs">
        This page isn&apos;t saved on this device yet. Your pantry, shopping list and recipes you&apos;ve
        opened are still here — it&apos;ll sync when you&apos;re back online.
      </p>
      <Link
        href="/recipes"
        className="px-5 py-2.5 bg-saffron-500 text-white rounded-xl text-sm font-medium hover:bg-saffron-600 transition-colors"
      >
        Open your recipes
      </Link>
    </div>
  );
}
