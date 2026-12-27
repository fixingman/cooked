import { cn } from "@/lib/cn";

type BadgeVariant = "default" | "difficulty" | "cuisine" | "dietary";

interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  overlay?: boolean;
  /** For cards. A className can't do this: cn() doesn't resolve conflicting classes. */
  small?: boolean;
  className?: string;
}

const difficultyColors: Record<string, string> = {
  easy:   "bg-sage-100 text-sage-700",
  medium: "bg-saffron-300/40 text-saffron-700",
  hard:   "bg-red-100 text-red-700",
};

const overlayDifficultyColors: Record<string, string> = {
  easy:   "bg-sage-500/80 text-white",
  medium: "bg-saffron-500/80 text-white",
  hard:   "bg-red-500/80 text-white",
};

export function Badge({ label, variant = "default", overlay = false, small = false, className }: BadgeProps) {
  const isDifficulty = variant === "difficulty";
  const colorMap = overlay ? overlayDifficultyColors : difficultyColors;
  return (
    <span className={cn(
      "inline-flex items-center rounded-full uppercase backdrop-blur-sm",
      small ? "px-1.5 py-px text-[10px] leading-[1.4] font-semibold tracking-wider" : "px-2.5 py-0.5 text-label tracking-widest",
      isDifficulty && colorMap[label] ? colorMap[label] : overlay ? "bg-white/20 text-white" : "bg-parchment-300 text-ink-500",
      className
    )}>
      {label}
    </span>
  );
}
