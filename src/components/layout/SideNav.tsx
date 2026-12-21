"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, BookOpen, ShoppingCart, Settings } from "lucide-react";
import { cn } from "@/lib/cn";
import { motion } from "framer-motion";

const navItems = [
  { href: "/",         icon: Home,         label: "Home" },
  { href: "/recipes",  icon: BookOpen,     label: "Recipes" },
  { href: "/shopping", icon: ShoppingCart, label: "Shopping" },
  { href: "/settings", icon: Settings,     label: "Settings" },
];

// Desktop navigation: a floating icon dock, so pages (and the home highlight) get the full width.
// Phones use BottomNav.
export function SideNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="hidden md:flex fixed bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] left-1/2 -translate-x-1/2 z-30 gap-1 p-2 rounded-[1.5rem] bg-parchment-100/85 backdrop-blur-xl border border-parchment-300 shadow-card-md"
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
              "relative flex items-center justify-center w-11 h-11 rounded-xl transition-colors duration-200",
              isActive ? "text-ink-900" : "text-ink-700 hover:bg-parchment-200"
            )}
          >
            {isActive && (
              <motion.div
                layoutId="sidenav-indicator"
                className="absolute inset-0 rounded-xl bg-saffron-500/20"
                transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
              />
            )}
            <Icon size={20} strokeWidth={isActive ? 2.2 : 1.7} className="relative z-10" />
          </Link>
        );
      })}
    </nav>
  );
}
