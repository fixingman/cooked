"use client";
import { NavDock } from "./NavDock";
import { ClaudeNotice } from "./ClaudeNotice";
import { usePathname } from "next/navigation";
import { usePhotoCleanup } from "@/hooks/usePhotoCleanup";
import { useOfflineWarmup } from "@/hooks/useOfflineWarmup";
import { useOfflineLinks } from "@/hooks/useOfflineLinks";
import { usePhotoTransition } from "@/hooks/usePhotoTransition";
import { useScrollPosition } from "@/hooks/useScrollPosition";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/share/recipe/")) return <>{children}</>;
  return <LibraryShell pathname={pathname}>{children}</LibraryShell>;
}

function LibraryShell({ children, pathname }: { children: React.ReactNode; pathname: string }) {
  useScrollPosition(pathname);
  useOfflineWarmup(); // BUG-016: cache every saved recipe's pages for offline use
  useOfflineLinks(); // BUG-018: link taps while offline use a normal page load
  usePhotoCleanup();
  usePhotoTransition(); // recipe photo grows from card to page; keep after useOfflineLinks
  const isCookingMode = pathname.endsWith("/cook");

  if (isCookingMode) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-[calc(100vh-var(--window-titlebar-bottom))] supports-[height:100dvh]:min-h-[calc(100dvh-var(--window-titlebar-bottom))]">
      <main className="flex-1 min-w-0 overflow-x-clip pb-[calc(env(safe-area-inset-bottom)+5rem)] pt-safe-top">
        {children}
      </main>
      <NavDock />
      <ClaudeNotice />
    </div>
  );
}
