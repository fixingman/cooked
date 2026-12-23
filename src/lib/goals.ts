// What the cook is aiming for. Unlike dietary preferences (which hide recipes), a goal only favours
// recipes and steers AI suggestions. Thresholds are per serving, against estimated nutrition.
import type { Recipe } from "@/types/recipe";

export type Goal = "high-protein" | "low-carb" | "lighter";

export const GOALS: Record<Goal, { label: string; hint: string; matches: (r: Recipe) => boolean; prompt: string }> = {
  "high-protein": {
    label: "High protein",
    hint: "30 g of protein or more per serving",
    matches: (r) => (r.protein ?? 0) >= 30,
    prompt: "high protein",
  },
  "low-carb": {
    label: "Low carb",
    hint: "20 g of carbs or less per serving",
    matches: (r) => r.carbs !== undefined && r.carbs <= 20,
    prompt: "low carb",
  },
  lighter: {
    label: "Lighter",
    hint: "500 kcal or less per serving",
    matches: (r) => !!r.calories && r.calories <= 500,
    prompt: "fewer calories",
  },
};

export const GOAL_KEYS = Object.keys(GOALS) as Goal[];

/** Accept only a known goal (settings written by another version, or a request body). */
export function asGoal(value: unknown): Goal | undefined {
  return GOAL_KEYS.find((g) => g === value);
}

/** One line for the model, or nothing. */
export function goalPromptLine(value: unknown): string {
  const goal = asGoal(value);
  return goal ? `\nThe cook is aiming for ${GOALS[goal].prompt}: prefer options that help, and avoid ones that work against it.` : "";
}
