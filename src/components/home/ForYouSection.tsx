"use client";
import { recipeHref } from "@/lib/recipeLinks";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { Clock } from "lucide-react";
import { FoodImage } from "@/components/ui/FoodImage";
import { Badge } from "@/components/ui/Badge";
import { formatMinutes } from "@/lib/formatTime";
import { pantryMatchCount } from "@/lib/rankRecipes";
import type { Recipe } from "@/types/recipe";

interface ForYouSectionProps {
  recipes: Recipe[];
  pantryNames: Set<string>;
}

export function ForYouSection({ recipes, pantryNames }: ForYouSectionProps) {
  if (recipes.length < 2) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className="flex items-center gap-2 mb-3">
        <Image src="/illustrations/lemon.svg?v=2" width={347} height={483} unoptimized alt="" className="h-10 w-auto shrink-0" />
        <p className="font-display text-label uppercase tracking-widest text-ink-400">For You</p>
      </div>

      <div className="flex gap-3 overflow-x-auto hide-scrollbar pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-4">
        {recipes.slice(0, 8).map((recipe, i) => {
          const matched = pantryMatchCount(recipe, pantryNames);
          const total = recipe.ingredients.length;
          const showBadge = matched >= 2 && total > 0;

          return (
            <Link key={recipe.id} href={recipeHref(recipe.slug)} className="shrink-0 w-[160px] md:w-auto">
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.2 + i * 0.06, duration: 0.35 }}
                className="group"
              >
                <div className="relative aspect-[3/4] rounded-xl overflow-hidden mb-2 mouse:group-hover:shadow-card-lg transition-shadow duration-300">
                  <FoodImage
                    src={recipe.heroImageUrl}
                    alt={recipe.title}
                    fill
                    sizes="(max-width: 768px) 160px, 270px"
                    dropboxPath={recipe.heroImageDropboxPath}
                    containerClassName="absolute inset-0"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/15 to-transparent transition-opacity duration-300 mouse:group-hover:opacity-0" />
                  {showBadge && (
                    <div className="absolute top-2 left-2 bg-sage-500/90 backdrop-blur-sm text-white text-[0.6rem] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full">
                      {matched}/{total} in pantry
                    </div>
                  )}
                </div>
                <h4 className="font-serif text-sm text-ink-900 leading-snug line-clamp-2 mouse:group-hover:text-saffron-600 transition-colors">
                  {recipe.title}
                </h4>
                <div className="flex items-center gap-1.5 mt-1">
                  <p className="flex items-center gap-1 text-xs text-ink-400">
                    <Clock size={10} />
                    {formatMinutes(recipe.totalTimeMinutes)}
                  </p>
                  <Badge label={recipe.difficulty} variant="difficulty" small />
                </div>
              </motion.div>
            </Link>
          );
        })}
      </div>
    </motion.div>
  );
}
