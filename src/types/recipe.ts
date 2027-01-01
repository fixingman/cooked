export type Difficulty = "easy" | "medium" | "hard";
export type RecipeSource = "builtin" | "url" | "image" | "authored" | "ai";
export type MealTime = "breakfast" | "lunch" | "dinner" | "snack" | "dessert";
export type Cuisine = string;
export type DietaryTag =
  | "vegetarian"
  | "vegan"
  | "gluten-free"
  | "dairy-free"
  | "pescatarian";

export interface Ingredient {
  id: string;
  name: string;
  quantity: number;
  /** Upper bound of a range ("1–2 tsp"): `quantity` is the lower bound. Only set when higher. */
  quantityMax?: number;
  unit: string;
  group?: string;
  optional?: boolean;
  unitImperial?: string;
  quantityImperial?: number;
  /** Set when the cook swapped this ingredient for a suggested substitute (F-12b). `from` is the
   *  ORIGINAL name — kept so steps that still say "pork" keep matching, and so the swap is visible. */
  substitution?: { from: string; ratio?: string; note?: string };
}

/** Special TM6 programs that don't fit speed/temperature/time alone. */
export type ThermomixMode = "slow-cook" | "sous-vide" | "thermo-serve";

export type ThermomixAccessory = "simmering-basket" | "varoma-tray" | "butterfly";

export interface ThermomixStep {
  speed: number;           // 0–10 (0.5 = spoon/stir speed)
  tempC: number | "Varoma";
  timeSeconds: number;
  instruction: string;
  label?: string;          // e.g. "Blend", "Simmer"
  reverse?: boolean;       // counter-clockwise blade (gentle stirring)
  turbo?: boolean;         // Turbo pulses
  dough?: boolean;         // Dough / kneading mode
  noCup?: boolean;         // measuring cup removed (steam escapes)
  accessories?: ThermomixAccessory[];
  mode?: ThermomixMode;    // slow-cook / sous-vide (hours-long, low temp) / thermo-serve (keep warm)
  inferred?: boolean;      // true = settings suggested by AI, not stated in the recipe text
}

export interface CookingStep {
  id: string;
  order: number;
  instruction: string;
  shortLabel: string;
  durationSeconds?: number;
  timerLabel?: string;
  temperature?: number;
  ingredients?: string[];
  thermomix?: ThermomixStep;
}

/** The recipe as it was before the first nutrition adjustment — what "Restore original" puts back. */
export interface OriginalVersion {
  ingredients: Ingredient[];
  steps: CookingStep[];
  nutrition: Partial<Record<NutrientKey, number>>;
  editedFields?: string[];
}

export type NutrientKey =
  | "calories" | "protein" | "carbs" | "fat" | "fiber"
  | "sugar" | "sodium" | "saturatedFat" | "cholesterol" | "transFat";

export interface ImageCredit {
  text: string;
  url: string;
  licenseUrl?: string;
}

export interface Recipe {
  beforeAdjust?: OriginalVersion; // set while the recipe is nutrition-adjusted (lib/nutritionAdjust)
  id: string;
  updatedAt?: string;  // last-write-wins stamp (see lib/syncMerge)
  deletedAt?: string;  // tombstone: item was removed; kept so the removal syncs
  slug: string;
  title: string;
  subtitle?: string;
  heroImageUrl: string;
  heroImageCredit?: ImageCredit;
  authorName: string;
  cuisine: Cuisine;
  mealTimes: MealTime[];
  difficulty: Difficulty;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  totalTimeMinutes: number;
  timesEstimated?: boolean;
  servings: number;
  servingsEstimated?: boolean; // the source gave only an amount, or nothing
  calories?: number;
  protein?: number;
  fat?: number;
  carbs?: number;
  fiber?: number;
  sugar?: number;
  sodium?: number;
  saturatedFat?: number;
  cholesterol?: number;
  transFat?: number;
  rating: number;
  reviewCount: number;
  tags: string[];
  dietaryTags: DietaryTag[];
  description: string;
  chefNotes?: string;
  isFeatured?: boolean;
  ingredients: Ingredient[];
  steps: CookingStep[];
  methodSuggested?: boolean;   // the steps were written by Cooked: the source had none
  relatedRecipeIds?: string[];
  thermomixAvailable?: boolean;
  sourceType?: RecipeSource;
  sourceUrl?: string;
  parserVersion?: number;   // PARSER_VERSION the import was parsed with (see lib/parserVersion)
  editedFields?: string[];  // fields the user changed by hand — a refresh never overwrites these
  importedAt?: string;      // when this copy was read from its source page (lib/recipeIdentity)
  heroImageDropboxPath?: string;
  imageSource?: "scraped" | "photo-import" | "device-photo" | "ai-found" | "none";
  imageQuality?: "ok" | "low" | "low-checked"; // "low-checked" = tried HF+Unsplash, source is the limit
  heroImageSourceUrl?: string; // Original scraped image URL before quality resolution/replacement
}

export interface CookingHistoryEntry {
  id?: string;         // sync key — defaults to cookedAt (see lib/syncNormalize)
  updatedAt?: string;  // last-write-wins stamp (lib/syncMerge)
  deletedAt?: string;  // tombstone
  recipeId: string;
  cookedAt: string;
  rating?: number;
  notes?: string;
}

export interface RecipeState {
  id?: string;         // sync key — defaults to recipeId (see lib/syncNormalize)
  updatedAt?: string;
  deletedAt?: string;
  recipeId: string;
  wantToCook: boolean;
  cookedAt?: string[];
  uncookedAt?: string[];  // cookedAt entries removed by an undo — lets merges tell "removed" from "never saw it"
  rating?: number;
}
