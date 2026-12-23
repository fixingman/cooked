import type { DietaryTag, MealTime } from "./recipe";
import type { Goal } from "@/lib/goals";

export type UnitSystem = "metric" | "imperial";

export interface UserSettings {
  updatedAt?: string; // last-write-wins stamp — newest copy wins on sync (lib/syncMerge.mergeSettings)
  units: UnitSystem;
  dietaryPreferences: DietaryTag[];
  goal?: Goal; // favours recipes and steers AI suggestions; never hides (lib/goals)
  favoriteMealTimes: MealTime[];
  aiEnabled: boolean;
  thermomixEnabled: boolean;
  darkMode: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  units: "metric",
  dietaryPreferences: [],
  favoriteMealTimes: [],
  aiEnabled: false,
  thermomixEnabled: false,
  darkMode: false,
};
