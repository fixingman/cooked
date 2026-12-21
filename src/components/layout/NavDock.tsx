"use client";
// The one navigation bar, phone and desktop: a floating pill. Only the current page shows its name.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, BookOpen, ShoppingCart, Settings } from "lucide-react";
import { motion, AnimatePresence, MotionConfig } from "framer-motion";
import { cn } from "@/lib/cn";

const navItems = [
  { href: "/",         icon: Home,         label: "Home" },
  { href: "/recipes",  icon: BookOpen,     label: "Recipes" },
  { href: "/shopping", icon: ShoppingCart, label: "Shopping" },
  { href: "/settings", icon: Settings,     label: "Settings" },
];

const spring = { type: "spring", bounce: 0.15, duration: 0.4 } as const;

export function NavDock() {
  const pathname = usePathname();

  return (
    <MotionConfig reducedMotion="user" transition={spring}>
      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] md:bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] z-40 flex justify-center pointer-events-none">
        <nav
          aria-label="Main"
          className="pointer-events-auto flex gap-0.5 p-[4px] rounded-full bg-parchment-100/90 backdrop-blur-xl border border-parchment-300 shadow-card-md"
        >
          {navItems.map(({ href, icon: Icon, label }) => {
            const isActive = pathname === href || (href !== "/" && (pathname.startsWith(href) || (href === "/recipes" && pathname.startsWith("/recipe"))));
            return (
              <Link
                key={href}
                href={href}
                aria-label={label}
                aria-current={isActive ? "page" : undefined}
                title={label}
                className={cn(
                  // 36px tall to look at, 44px to tap (the ::after).
                  "relative flex items-center justify-center h-[36px] min-w-[44px] px-3 rounded-full transition-colors duration-200 after:absolute after:inset-x-0 after:-inset-y-[4px]",
                  isActive ? "text-ink-900" : "text-ink-500 hover:text-ink-900 hover:bg-parchment-200"
                )}
              >
                {isActive && <motion.span layoutId="nav-indicator" className="absolute inset-0 rounded-full bg-saffron-500/15" />}
                <Icon size={18} strokeWidth={isActive ? 2.2 : 1.7} className={cn("relative shrink-0", isActive && "text-saffron-600")} />
                <AnimatePresence initial={false}>
                  {isActive && (
                    <motion.span
                      initial={{ width: 0, opacity: 0, marginLeft: 0 }}
                      animate={{ width: "auto", opacity: 1, marginLeft: 6 }}
                      exit={{ width: 0, opacity: 0, marginLeft: 0 }}
                      className="relative overflow-hidden whitespace-nowrap text-xs font-medium"
                    >
                      {label}
                    </motion.span>
                  )}
                </AnimatePresence>
              </Link>
            );
          })}
        </nav>
      </div>
    </MotionConfig>
  );
}
