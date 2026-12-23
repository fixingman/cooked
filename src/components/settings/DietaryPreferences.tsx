"use client";
import { Chip } from "@/components/ui/Chip";
import type { DietaryTag } from "@/types/recipe";
import { GOALS, GOAL_KEYS, type Goal } from "@/lib/goals";

const tags: { value: DietaryTag; label: string }[] = [
  { value: "vegetarian", label: "Vegetarian" },
  { value: "vegan",      label: "Vegan" },
  { value: "gluten-free", label: "Gluten-free" },
  { value: "dairy-free", label: "Dairy-free" },
  { value: "pescatarian", label: "Pescatarian" },
];

interface DietaryPreferencesProps {
  selected: DietaryTag[];
  onToggle: (tag: DietaryTag) => void;
  goal?: Goal;
  onGoal: (goal: Goal | undefined) => void;
}

export function DietaryPreferences({ selected, onToggle, goal, onGoal }: DietaryPreferencesProps) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-medium text-ink-800">Diet</p>
        <p className="text-xs text-ink-400 mt-0.5 mb-2.5">Hides recipes that don&apos;t fit.</p>
        <div className="flex flex-wrap gap-2">
          {tags.map(({ value, label }) => (
            <Chip key={value} label={label} active={selected.includes(value)} onClick={() => onToggle(value)} />
          ))}
        </div>
      </div>
      <div>
        <p className="text-sm font-medium text-ink-800">Goal</p>
        <p className="text-xs text-ink-400 mt-0.5 mb-2.5">
          {goal ? `Favours recipes with ${GOALS[goal].hint}.` : "Favours matching recipes, never hides any."}
        </p>
        <div className="flex flex-wrap gap-2">
          {GOAL_KEYS.map((key) => (
            <Chip key={key} label={GOALS[key].label} active={goal === key} onClick={() => onGoal(goal === key ? undefined : key)} />
          ))}
        </div>
      </div>
    </div>
  );
}
