/**
 * User-facing release notes — shown in Settings → What's New.
 *
 * AUDIENCE: the cook, not the developer. Plain language, warm voice.
 * No function names, no CSS, no version cross-references, no root-cause archaeology.
 * Say what changed *for the person cooking*. Skip patch-only build/lint fixes.
 *
 * Dev-facing technical history lives in CLAUDE.md "Version history".
 * `changelog[0].version` is the single source of truth for the displayed version.
 */

export interface ChangelogEntry {
  version: string;
  date: string; // YYYY-MM-DD
  notes: string[];
}

export const changelog: ChangelogEntry[] = [
  {
    version: "0.32.9",
    date: "2026-12-14",
    notes: [
      "Every recipe you've saved now opens and cooks without a connection — even ones you've never opened on this device. Cooked quietly saves them in the background while you're online.",
      "Recipes you opened days ago stay available offline for much longer, and scaling the servings works offline too.",
      "If you land on a page that isn't saved yet while offline, you now get a friendly note instead of a browser error.",
    ],
  },
  {
    version: "0.32.8",
    date: "2026-12-14",
    notes: [
      "Things you remove or change while offline now stay that way when you reconnect — a shopping item you ticked off won't come back, and a pantry item you stopped flagging as low stays cleared.",
      "The same protection covers your recipes, so an edit or delete made offline isn't overwritten by an older copy from your other devices.",
    ],
  },
  {
    version: "0.32.7",
    date: "2026-12-14",
    notes: [
      "If a page can't be read, import now tells you and points you to the Paste tab, instead of handing you a blank recipe.",
      "Thermomix steps are checked before they're saved, so a stray AI value can't put a nonsense speed or temperature into cooking mode.",
      "English recipes with accented words like jalapeño or crème fraîche are no longer sent for translation.",
      "Pantry categories now tidy themselves up after your first sync on a new device.",
      "Ingredient lists from French and German recipes come through tidier — spoon measures are understood and leftover words like \"of\" and \"de\" are dropped.",
    ],
  },
  {
    version: "0.32.6",
    date: "2026-12-14",
    notes: [
      "Importing from Köket.se now reads the recipe straight from the page, so every ingredient and step comes through as written.",
      "Recipes from BBC Good Food, Arla and other sites that were failing or importing with missing details now import cleanly.",
      "Recipes whose method arrives as one long paragraph are now split into proper steps for cooking mode.",
      "Recipes with unusual nutrition or diet data on the page no longer fall back to a slower, less accurate import.",
      "Measurements import properly across languages — decimal commas (0,5), ranges (1–2), mixed fractions (1 1/2) and units like dl, msk, tsk, rkl and tl, plus recipes that list the amount after the ingredient.",
    ],
  },
  {
    version: "0.32.5",
    date: "2026-11-19",
    notes: [
      "The little hosting badge that floated over the app is gone — just your recipes now.",
    ],
  },
  {
    version: "0.32.4",
    date: "2026-09-22",
    notes: [
      "Adjusting the servings now carries your ingredient amounts into cooking mode, including Thermomix, even after a refresh.",
    ],
  },
  {
    version: "0.32.3",
    date: "2026-08-25",
    notes: [
      "Checking off a shopping list item now removes it instantly — it moves straight to your pantry and disappears from the list.",
    ],
  },
  {
    version: "0.32.2",
    date: "2026-08-04",
    notes: [
      "Illustrations now have a clean white backing so all their colours and details show correctly on any background.",
    ],
  },
  {
    version: "0.32.1",
    date: "2026-08-04",
    notes: [
      "Fixed the illustrations — they now appear with transparent backgrounds as intended.",
    ],
  },
  {
    version: "0.32.0",
    date: "2026-08-04",
    notes: [
      "The app now has hand-drawn illustrations throughout — section headers, empty states, and key moments like finishing a recipe.",
      "Each part of the app has its own little drawing: a whisk for your list, a garlic bulb for pantry-ready recipes, a lemon for your personal picks, and more.",
      "Empty states (no recipes found, empty shopping list, empty pantry) now show an illustration instead of a blank space.",
    ],
  },
  {
    version: "0.31.9",
    date: "2026-07-28",
    notes: [
      "Shopping list: tapping anywhere on a row now checks it off — no more hunting for the small checkbox.",
      "Shopping list: satisfying spring animation when you check something off.",
      "Pantry: pecan nuts, fresh herbs, and ramslök now sort into the right categories automatically.",
    ],
  },
  {
    version: "0.31.8",
    date: "2026-07-20",
    notes: [
      "Fixed layout on iPad — content no longer hides behind the status bar or home indicator in portrait and landscape.",
      "Sidebar icon updated to match the navigation icon style.",
    ],
  },
  {
    version: "0.31.7",
    date: "2026-07-18",
    notes: [
      "When creating a new AI recipe, you now pick from four different ideas first — then Cooked builds the one you choose.",
      "Regenerate now takes you back to the idea picker, so you can try a different direction.",
    ],
  },
  {
    version: "0.30.1",
    date: "2026-07-14",
    notes: [
      "Fixed duplicate items appearing in the shopping list after adding the same ingredient on two devices.",
    ],
  },
  {
    version: "0.30.0",
    date: "2026-07-03",
    notes: [
      "The shopping list now uses the same categories as your pantry — and the pantry's AI categorise button sorts both at once.",
    ],
  },
  {
    version: "0.29.5",
    date: "2026-06-19",
    notes: [
      "Import recipes directly from Notion — paste a public Notion page URL and it just works, images included.",
    ],
  },
  {
    version: "0.29.3",
    date: "2026-06-18",
    notes: [
      "Fixed the Settings toggles — they now snap cleanly to on/off with proper rounded edges.",
    ],
  },
  {
    version: "0.29.2",
    date: "2026-06-15",
    notes: [
      "Added this What's New page, so you can see what's changed.",
      "Sharper homepage thumbnails — no more blurry recipe cards on the way in.",
    ],
  },
  {
    version: "0.28.0",
    date: "2026-06-09",
    notes: [
      "Import recipes straight from YouTube — paste a cooking video link and we'll pull the recipe out.",
      "Smoother imports from Cookidoo and NYT Cooking.",
    ],
  },
  {
    version: "0.26.0",
    date: "2026-06-01",
    notes: [
      "Tap any ingredient to see smart swaps — with the right ratio and a quick note on how it'll change the dish.",
    ],
  },
  {
    version: "0.24.0",
    date: "2026-05-25",
    notes: [
      "Your pantry and shopping list now talk to each other — mark something as running low and it lands on your list; check it off and the pantry restocks itself.",
    ],
  },
  {
    version: "0.23.0",
    date: "2026-05-20",
    notes: [
      "A proper shopping list — add a recipe's ingredients in one tap (it skips what you already have), and checking things off stocks your pantry.",
    ],
  },
  {
    version: "0.22.0",
    date: "2026-05-14",
    notes: [
      "Tell Cooked what you're in the mood for and it'll dream up a brand-new recipe — or suggest one from your collection.",
      "New here? You'll start with a dozen recipes to cook right away.",
    ],
  },
  {
    version: "0.20.0",
    date: "2026-05-05",
    notes: [
      "A 'For You' shelf on the homepage that learns what you like to cook.",
      "Paste a recipe from anywhere — even sites that make you log in.",
    ],
  },
  {
    version: "0.19.0",
    date: "2026-04-28",
    notes: [
      "Keep a pantry — Cooked remembers what you have and points you to recipes you can make right now.",
    ],
  },
];
