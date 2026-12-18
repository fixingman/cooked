import type { DietaryTag, MealTime } from "./recipe";

export type UnitSystem = "metric" | "imperial";

export interface UserSettings {
  updatedAt?: string; // last-write-wins stamp — newest copy wins on sync (lib/syncMerge.mergeSettings)
  units: UnitSystem;
  dietaryPreferences: DietaryTag[];
  favoriteMealTimes: MealTime[];
  aiEnabled: boolean;
  thermomixEnabled: boolean;
  microphoneEnabled: boolean;
  cameraEnabled: boolean;
  darkMode: boolean;
}

export const DEFAULT_SETTINGS: UserSettings = {
  units: "metric",
  dietaryPreferences: [],
  favoriteMealTimes: [],
  aiEnabled: false,
  thermomixEnabled: false,
  microphoneEnabled: false,
  cameraEnabled: false,
  darkMode: false,
};
