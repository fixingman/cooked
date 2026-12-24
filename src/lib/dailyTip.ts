import type { Tip, TipContent } from "@/data/tips";
import type { DietaryTag } from "@/types/recipe";

/** A line the cook has had on screen. `seenOn` is the local day, YYYY-MM-DD. */
export interface SeenTip { id: string; seenOn: string; updatedAt?: string; deletedAt?: string }

const EXCLUDES: Record<DietaryTag, TipContent[]> = {
  vegetarian: ["meat", "fish"],
  vegan: ["meat", "fish", "dairy", "egg"],
  pescatarian: ["meat"],
  "gluten-free": ["gluten"],
  "dairy-free": ["dairy"],
};

export function localDay(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// A stable mixed order, so neighbouring lines in the file don't arrive on neighbouring days.
function hash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Today's line: the one already seen today, else the first never-seen one, else the one seen
 * longest ago. A line that was never on screen stays first in the queue, so it comes back.
 */
export function pickTip(tips: Tip[], seen: SeenTip[], today: string, diets: DietaryTag[]): Tip | null {
  const excluded = new Set(diets.flatMap((d) => EXCLUDES[d] ?? []));
  const pool = tips
    .filter((tip) => !tip.has?.some((c) => excluded.has(c)))
    .sort((a, b) => hash(a.id) - hash(b.id));
  const seenOn = new Map(seen.map((s) => [s.id, s.seenOn]));

  const todays = pool.find((tip) => seenOn.get(tip.id) === today);
  if (todays) return todays;

  let best: Tip | null = null;
  let bestDay = "";
  for (const tip of pool) {
    const day = seenOn.get(tip.id) ?? "";
    if (!day) return tip;
    if (!best || day < bestDay) { best = tip; bestDay = day; }
  }
  return best;
}
