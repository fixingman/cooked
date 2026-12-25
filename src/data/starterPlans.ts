import type { StepFact } from "@/lib/cookPlan";

// Timing facts for the starter recipes, written by hand so they need no AI call. One line per
// step: hands-on min, unattended min, label, "while …" wording, needed steps (1-based), fresh.
type Row = [on: number, off: number, label: string, wait: string, needs: number[], fresh?: boolean];

const ROWS: Record<string, Row[]> = {
  "starter-carbonara": [
    [1, 8, "Put the water on", "the water comes to a boil", []],
    [10, 0, "Crisp the guanciale", "", []],
    [4, 0, "Mix the egg sauce", "", []],
    [1, 8, "Drop the spaghetti", "the spaghetti cooks", [1], true],
    [1, 0, "Temper the eggs", "", [3, 4]],
    [3, 0, "Toss and serve", "", [2, 4, 5]],
  ],
  "starter-shakshuka": [
    [14, 0, "Dice and soften the vegetables", "", []],
    [2, 0, "Stir in garlic and spices", "", [1]],
    [2, 10, "Add the tomatoes", "the sauce simmers", [2]],
    [2, 0, "Crack in the eggs", "", [3]],
    [1, 6, "Cover the pan", "the eggs poach", [4]],
    [2, 0, "Top and serve", "", [5]],
  ],
  "starter-tikka-masala": [
    [10, 30, "Cut and mix the chicken", "the chicken marinates", []],
    [2, 12, "Fill the tray", "the chicken grills", [1]],
    [13, 0, "Fry onion and spices", "", []],
    [2, 15, "Add the tomatoes", "the sauce simmers", [3]],
    [6, 0, "Add cream and chicken", "", [2, 4]],
    [2, 0, "Season and serve", "", [5]],
  ],
  "starter-lemon-pasta": [
    [2, 16, "Get the pasta going", "the pasta cooks", [], true],
    [6, 0, "Warm the garlic oil", "", []],
    [2, 0, "Add lemon and pasta water", "", [1, 2]],
    [2, 0, "Toss the pasta", "", [1, 3]],
    [2, 0, "Finish and serve", "", [4]],
  ],
  "starter-miso-soup": [
    [1, 5, "Soak the wakame", "the wakame soaks", []],
    [1, 4, "Warm the dashi", "the dashi warms", []],
    [2, 0, "Dissolve the miso", "", [2]],
    [3, 0, "Add tofu and wakame", "", [1, 3]],
    [2, 0, "Slice spring onions and serve", "", [4]],
  ],
  "starter-greek-salad": [
    [10, 0, "Cut the vegetables", "", []],
    [1, 0, "Add olives and feta", "", [1]],
    [2, 5, "Dress the salad", "the salad rests", [2]],
  ],
  "starter-banana-pancakes": [
    [3, 0, "Mash the bananas", "", []],
    [3, 0, "Whisk in the wet ingredients", "", [1]],
    [2, 0, "Mix the dry ingredients", "", []],
    [1, 0, "Fold the batter", "", [2, 3]],
    [15, 0, "Cook the pancakes", "", [4]],
    [2, 0, "Serve", "", [5]],
  ],
  "starter-beef-tacos": [
    [8, 0, "Dice the onion, brown the beef", "", []],
    [4, 0, "Add onion and garlic", "", [1]],
    [3, 0, "Season the beef", "", [2]],
    [5, 0, "Warm the tortillas", "", [], true],
    [4, 0, "Fill the tacos", "", [3, 4]],
  ],
  "starter-mushroom-risotto": [
    [9, 0, "Brown the mushrooms", "", []],
    [11, 0, "Soften the onion", "", []],
    [2, 0, "Toast the rice", "", [2]],
    [2, 0, "Stir in the wine", "", [3]],
    [20, 0, "Ladle in the stock", "", [4]],
    [4, 0, "Finish and serve", "", [1, 5]],
  ],
  "starter-salmon-teriyaki": [
    [3, 0, "Mix the sauce", "", []],
    [3, 6, "Get the salmon in the pan", "the salmon sears", []],
    [3, 0, "Flip and glaze", "", [1, 2]],
    [2, 0, "Serve", "", [3]],
  ],
  "starter-tomato-soup": [
    [15, 0, "Soften onion and garlic", "", []],
    [2, 5, "Add tomatoes and stock", "it comes to a boil", [1]],
    [1, 20, "Turn down the heat", "the soup simmers", [2]],
    [4, 0, "Add basil and blend", "", [3]],
    [2, 0, "Season and serve", "", [4]],
  ],
  "starter-overnight-oats": [
    [5, 0, "Mix everything in a jar", "", []],
    [1, 360, "Put it in the fridge", "the oats soak", [1]],
    [3, 0, "Top and serve", "", [2]],
  ],
};

export const STARTER_PLANS: Record<string, StepFact[]> = Object.fromEntries(
  Object.entries(ROWS).map(([id, rows]) => [id, rows.map(([on, off, label, wait, needs, fresh]) => ({
    on, off, label, ...(wait ? { wait } : {}), needs: needs.map((n) => n - 1), ...(fresh ? { fresh } : {}),
  }))]),
);
