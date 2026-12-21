import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

/** The round tick shared by every checklist. Purely visual: the row around it is the control. */
export function Tick({ checked, className }: { checked: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors duration-200",
        checked ? "bg-saffron-500 border-saffron-500" : "border-ink-300 bg-transparent",
        className
      )}
    >
      <Check size={12} strokeWidth={3.5} className={cn("text-white transition-transform duration-200", checked ? "scale-100" : "scale-0")} />
    </span>
  );
}
