"use client";
import { SideNav } from "./SideNav";
import { BottomNav } from "./BottomNav";
import { usePathname } from "next/navigation";
import { useOfflineWarmup } from "@/hooks/useOfflineWarmup";
import { useOfflineLinks } from "@/hooks/useOfflineLinks";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  useOfflineWarmup(); // BUG-016: cache every saved recipe's pages for offline use
  useOfflineLinks(); // BUG-018: link taps while offline use a normal page load
  const isCookingMode = pathname.endsWith("/cook");

  if (isCookingMode) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen min-h-dvh">
      <SideNav />
      <main className="flex-1 min-w-0 overflow-x-clip pb-nav-h md:pb-[calc(env(safe-area-inset-bottom)+6rem)] pt-safe-top">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
