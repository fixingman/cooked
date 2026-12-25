"use client";
import { cookHref } from "@/lib/recipeLinks";
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ChefHat } from "lucide-react";
import { TmIcon } from "@/components/ui/TmIcon";
import { cn } from "@/lib/cn";
import { extraCost, formatSpan, thermomixIsEasier, type PlanView } from "@/lib/cookPlan";

interface StartCookingButtonProps {
  slug: string;
  servings?: number;
  /** The schedules as shown on the page (chosen order included). */
  standard: PlanView;
  thermomix?: PlanView;
  /** Cook in the recipe's own order although a faster one exists. */
  original: boolean;
}

function CookButton({ href, name, time, easier, tm }: { href: string; name: string; time: string; easier: boolean; tm?: boolean }) {
  const icon = cn("absolute top-1/2 -translate-y-1/2", easier ? "right-[calc(100%+7px)]" : "right-[calc(100%+4px)]");
  return (
    <Link href={href} className={cn("basis-0 min-w-0", easier ? "grow-[1.4]" : "grow")}>
      <motion.div
        whileTap={{ scale: 0.97 }}
        className={cn(
          "w-full min-h-[58px] rounded-2xl px-1 py-2 flex flex-col items-center justify-center gap-0.5 border transition-colors",
          easier
            ? "bg-sage-500 border-sage-500 text-white hover:bg-sage-600 shadow-sage-cta"
            : "bg-parchment-200 border-parchment-400 text-ink-700 hover:bg-parchment-300",
        )}
      >
        {/* The icon hangs beside the name, so name and time stay centred on each other. */}
        <span className={cn("relative font-bold leading-tight", easier ? "text-[17px]" : "text-[15px]")}>
          {tm ? <TmIcon size={easier ? 19 : 15} className={icon} /> : <ChefHat size={easier ? 19 : 15} className={icon} />}
          {name}
        </span>
        <span className="text-[13px] min-[360px]:text-sm font-medium leading-tight whitespace-nowrap">{time}</span>
      </motion.div>
    </Link>
  );
}

export function StartCookingButton({ slug, servings, standard, thermomix, original }: StartCookingButtonProps) {
  const cookUrl = (tm: boolean) => {
    const extra: Record<string, string> = {};
    if (tm) extra.tm = "1";
    if (original) extra.order = "original";
    if (servings !== undefined && Number.isFinite(servings) && servings > 0) {
      extra.servings = String(servings);
    }
    return cookHref(slug, extra);
  };
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const check = () => setVisible(window.scrollY > 320);
    check();
    window.addEventListener("scroll", check, { passive: true });
    return () => window.removeEventListener("scroll", check);
  }, []);

  const tmEasier = !!thermomix && thermomixIsEasier(standard, thermomix);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="start-cooking-bar"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="sticky bottom-[calc(env(safe-area-inset-bottom)+3.5rem)] md:bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] left-0 right-0 p-4 bg-gradient-to-t from-parchment-100 via-parchment-100/95 to-transparent pt-8 -mx-4 md:-mx-6"
        >
          <div className="flex gap-2.5">
            <CookButton
              href={cookUrl(false)}
              name={thermomix ? "Standard" : "Start Cooking"}
              time={tmEasier ? extraCost(thermomix, standard) : formatSpan(standard.total)}
              easier={!tmEasier}
            />
            {thermomix && (
              <CookButton
                tm
                href={cookUrl(true)}
                name="Thermomix"
                time={tmEasier ? formatSpan(thermomix.total) : extraCost(standard, thermomix)}
                easier={tmEasier}
              />
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
