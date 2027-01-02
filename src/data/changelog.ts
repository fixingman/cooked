/**
 * User-facing release notes — shown in Settings → What's New.
 *
 * AUDIENCE: the cook, not the developer. Plain language, warm voice.
 * No function names, no CSS, no version cross-references, no root-cause archaeology.
 * Say what changed *for the person cooking*. Skip patch-only build/lint fixes.
 *
 * Dev-facing technical history lives in CLAUDE.md "Version history".
 * Add a release with `npm run bump`; the version itself comes from package.json (`lib/version`).
 */

export interface ChangelogEntry {
  version: string;
  date: string; // YYYY-MM-DD
  notes: string[];
}

export const changelog: ChangelogEntry[] = [
  {
    version: "0.57.0",
    date: "2027-01-02",
    notes: [
      "Import several photos as one recipe: pick up to five pages or screenshots, choose the cover, and add a page you missed. If there is another recipe in your photos, Cooked offers to read it next.",
    ],
  },
  {
    version: "0.56.5",
    date: "2027-01-02",
    notes: [
      "Shopping sorts ingredients by name and keeps matching pantry items in step, even when one name is plural.",
    ],
  },
  {
    version: "0.56.4",
    date: "2027-01-02",
    notes: [
      "Photo credits are much shorter, and Change image finds the original photo on more recipe sites.",
    ],
  },
  {
    version: "0.56.3",
    date: "2027-01-02",
    notes: [
      "Get more nutrition adjustment ideas without leaving the sidebar",
    ],
  },
  {
    version: "0.56.2",
    date: "2027-01-02",
    notes: [
      "Recipe cards on Home now respond when you hover over them.",
    ],
  },
  {
    version: "0.56.1",
    date: "2027-01-01",
    notes: [
      "Find recipe photos more reliably and hide duplicate results",
    ],
  },
  {
    version: "0.56.0",
    date: "2027-01-01",
    notes: [
      "Find recipe photos from Wikipedia, Pexels and Unsplash in Change image",
    ],
  },
  {
    version: "0.55.1",
    date: "2027-01-01",
    notes: [
      "Deleting a recipe takes you straight back to your recipes, with a few seconds to undo it there. Undo brings back its rating and cooking history too.",
    ],
  },
  {
    version: "0.55.0",
    date: "2027-01-01",
    notes: [
      "Importing from a photo keeps the page's own tips, such as how to store or reheat the dish, and gives better descriptions, portions and times.",
      "When a recipe has no method, Cooked can suggest one from its ingredients. It is always marked as a suggestion.",
      "If Claude can't answer, for example because your monthly limit is used up, you now see that instead of a message about your photo.",
      "Short notes can be pasted without the word \"ingredients\" in them.",
    ],
  },
  {
    version: "0.54.5",
    date: "2027-01-01",
    notes: [
      "Importing a recipe from a photo, creating a new recipe and Thermomix steps work again after a model change, and cost a little less.",
    ],
  },
  {
    version: "0.54.4",
    date: "2027-01-01",
    notes: [
      "Capture YouTube descriptions and available captions in the browser extension",
    ],
  },
  {
    version: "0.54.3",
    date: "2027-01-01",
    notes: [
      "Shopping keeps every item in its grocery category and labels items that are running low.",
      "Saved recipe suggestions use a lighter AI model. If nothing matches, you can choose to create a recipe.",
    ],
  },
  {
    version: "0.54.2",
    date: "2026-12-31",
    notes: [
      "Recipe imports from text now use Haiku 5.5 to reduce AI costs.",
    ],
  },
  {
    version: "0.54.1",
    date: "2026-12-31",
    notes: [
      "Cooked reads more YouTube descriptions and uses captions when YouTube makes them available.",
    ],
  },
  {
    version: "0.54.0",
    date: "2026-12-29",
    notes: [
      "The Chrome extension reads most big recipe sites straight from their link: faster, and without AI for the recipe itself. If a site refuses, you get the page's text to check instead.",
      "In the desktop app, photos and pages now run right up to the top edge of the window.",
      "Importing no longer makes the home page flash, and a saved recipe opens straight away.",
      "Importing from recipe text or an article page takes less waiting, and uses fewer AI requests.",
    ],
  },
  {
    version: "0.53.1",
    date: "2026-12-28",
    notes: [
      "Your recipe photos are now fetched ahead and kept on your device, so they're there when you open Cooked.",
      "Nutrition values fit their boxes on phones again.",
    ],
  },
  {
    version: "0.53.0",
    date: "2026-12-28",
    notes: [
      "When a site won't let Cooked read a recipe, select the recipe text and share it to Cooked. It opens in the import form so you can check it first.",
      "Recipe photos you've seen on a card now also show when you open the recipe offline.",
    ],
  },
  {
    version: "0.52.1",
    date: "2026-12-28",
    notes: [
      "The top of the installed desktop app now blends into Cooked on browsers that support window controls overlay.",
    ],
  },
  {
    version: "0.52.0",
    date: "2026-12-28",
    notes: [
      "See what’s running low at the top of your shopping list, with three items shown up front.",
      "Choose a photo from your device for a saved recipe.",
      "Shared recipes show the cooking timeline and can carry the recipe photo.",
    ],
  },
  {
    version: "0.51.2",
    date: "2026-12-27",
    notes: [
      "The AI now only runs on your own linked Claude account. Link it in Settings to use it.",
    ],
  },
  {
    version: "0.51.1",
    date: "2026-12-27",
    notes: [
      "Tidier Claude account section in Settings.",
    ],
  },
  {
    version: "0.51.0",
    date: "2026-12-27",
    notes: [
      "Getting ready for your own Claude account: soon you can link it in Settings and set your own monthly limit for the AI. Until then nothing changes.",
    ],
  },
  {
    version: "0.50.3",
    date: "2026-12-27",
    notes: [
      "Under the hood: newer, safer building blocks. Nothing should look different.",
    ],
  },
  {
    version: "0.50.2",
    date: "2026-12-27",
    notes: [
      "Softer, calmer text colours: small labels and notes are now the warm grey they were meant to be.",
      "Links to Cooked show a preview picture again when you send them to someone.",
    ],
  },
  {
    version: "0.50.1",
    date: "2026-12-27",
    notes: [
      "Shared recipes bring their cooking times along, so the time strip is there right away.",
    ],
  },
  {
    version: "0.50.0",
    date: "2026-12-27",
    notes: [
      "Got a shared recipe? “Save to my recipes” keeps it in your own Cooked, no account needed. Connect Dropbox to keep it safe.",
      "Sharing a recipe is one step shorter: the link is ready as soon as you tap Share.",
    ],
  },
  {
    version: "0.49.0",
    date: "2026-12-27",
    notes: [
      "Share a recipe with a short link. Anyone with the link can open it in Guest view without an account.",
    ],
  },
  {
    version: "0.48.5",
    date: "2026-12-27",
    notes: [
      "Recipe cards fit properly on phones: long names get a third line, and the cooking time stays on one line.",
      "On phones, tapping anywhere on a recipe card opens it. Before, one corner of the photo could add to your shopping list instead.",
    ],
  },
  {
    version: "0.48.4",
    date: "2026-12-27",
    notes: [
      "On small phones, Thermomix times like “11 min” stay on one line.",
    ],
  },
  {
    version: "0.48.3",
    date: "2026-12-27",
    notes: [
      "Pages load a little less: the release notes are now only fetched when you open Settings.",
      "In recipes with very many steps, the time strip now fits the screen instead of running off the edge.",
    ],
  },
  {
    version: "0.48.2",
    date: "2026-12-27",
    notes: [
      "Behind the scenes: the automatic checks that run before each update are quicker.",
    ],
  },
  {
    version: "0.48.1",
    date: "2026-12-27",
    notes: [
      "Going back quickly or switching tabs no longer throws you back to the page you just left.",
      "The page no longer reloads itself when your connection drops for a moment.",
      "Your recipe photos are now kept on your device: they appear at once, work offline and no longer flicker.",
      "Changes made offline now join up with changes from your other devices, instead of replacing them.",
    ],
  },
  {
    version: "0.48.0",
    date: "2026-12-26",
    notes: [
      "Is a step's timing wrong? Tap Timing off? under the strip and say whether you're busy or it cooks by itself. Your fix stays with the recipe.",
      "Settings keeps a list of the timings you corrected, ready to copy. It is saved with your recipes and never sent to anyone.",
      "Updated a saved recipe and changed your mind? There's now an Undo for a few seconds.",
      "Pasted text without its link? If you already have a recipe by that name, you can update it instead of saving a second one.",
    ],
  },
  {
    version: "0.47.0",
    date: "2026-12-26",
    notes: [
      "Importing a recipe you already have can now update the saved one: paste its text and choose Update the saved recipe. Your name for it, photo, rating, cooking history and hand edits stay.",
      "When Settings can't re-read a recipe's page, you can paste the text right there.",
    ],
  },
  {
    version: "0.46.1",
    date: "2026-12-26",
    notes: [
      "Home and Settings no longer redraw themselves right after opening when you have items in your pantry or a diet set.",
    ],
  },
  {
    version: "0.46.0",
    date: "2026-12-26",
    notes: [
      "See how a dish will go before you start: a strip by the method shows when you're busy, when it cooks by itself, and what fits inside a wait. Tap a block, or slide along it, to light up its steps.",
      "When another order saves 10 minutes or more, the steps come in that order. Switch to Original for the recipe as written; the app remembers. Needs AI features on, except for the starter recipes.",
      "Got a Thermomix? The round icon by the method shows that version, and the bigger cook button is the easier way, with what the other one costs you extra.",
      "The strip is in cook mode too, with how long is left and when your next break is.",
    ],
  },
  {
    version: "0.45.1",
    date: "2026-12-25",
    notes: [
      "Cooking on a phone: what to do now always comes first, with the timer and ingredients below it. Steps with many ingredients could hide the instructions.",
    ],
  },
  {
    version: "0.45.0",
    date: "2026-12-24",
    notes: [
      "A small kitchen line on Home, new each day. One you haven't scrolled to waits for you, and it respects your dietary settings.",
    ],
  },
  {
    version: "0.44.1",
    date: "2026-12-24",
    notes: [
      "Amounts like “1–2 tsp” now keep both numbers instead of showing only the first. For recipes you already imported, use Settings → Refresh.",
    ],
  },
  {
    version: "0.44.0",
    date: "2026-12-24",
    notes: [
      "Importing is now one box: paste a link or a recipe, or add a photo, and it works out which.",
      "Photos can come from your library as well as the camera, and large ones no longer get stuck.",
      "If a site won't open from its link, you can paste the recipe text and the link is kept.",
    ],
  },
  {
    version: "0.43.6",
    date: "2026-12-24",
    notes: ["Importing a recipe is a little quicker."],
  },
  {
    version: "0.43.5",
    date: "2026-12-24",
    notes: ["Photo imports are quicker, and AI recipe ideas use less behind the scenes."],
  },
  {
    version: "0.43.4",
    date: "2026-12-24",
    notes: [
      "Tapping a photo now moves that one picture smoothly into the recipe, without the ghostly fade.",
      "The big photos at the top of Home do the same.",
    ],
  },
  {
    version: "0.43.3",
    date: "2026-12-24",
    notes: ["“Recently cooked” shows each recipe once, with room for its whole name."],
  },

  {
    version: "0.43.2",
    date: "2026-12-23",
    notes: [
      "A recipe now always opens at the top, even if you had scrolled a little first.",
      "Going back returns you to where you were, with your search, filters and view as you left them.",
    ],
  },

  {
    version: "0.43.1",
    date: "2026-12-23",
    notes: ["The recipe title and buttons now stay visible while the photo grows."],
  },

  {
    version: "0.43.0",
    date: "2026-12-23",
    notes: [
      "Tap a recipe and its photo grows into the recipe page.",
      "Change the number of servings and the amounts count to their new values.",
    ],
  },

  {
    version: "0.42.0",
    date: "2026-12-23",
    notes: [
      "Finishing a cook now tells you something about it, like how you rated it last time, and the stars fill one by one.",
      "Tick off the last thing on your shopping list and we’ll suggest what to cook with it.",
      "The little drawings now sit right on the page, without white boxes around them.",
    ],
  },

  {
    version: "0.41.0",
    date: "2026-12-23",
    notes: [
      "Needs a bit longer? Tap +1 next to the cooking timer, or on the “timer is done” message.",
      "When you adjust a recipe, the nutrition numbers now count to their new values, so you can see what changed.",
      "In cooking mode, tap the bar at the top to jump to any step. Steps with a timer going show in orange.",
      "“Undo” messages now have a shrinking line, so you can see how long you have.",
    ],
  },

  {
    version: "0.40.0",
    date: "2026-12-23",
    notes: [
      "Pick a goal in Settings (high protein, low carb or lighter). Matching recipes move up, and swaps and nutrition ideas respect it. The “High-protein” filter now means 30 g or more.",
      "Cooking a dish again? Your note from last time now shows on the first step.",
      "Fixed: some words could go missing from a method step on the recipe page.",
      "In cooking mode, Thermomix settings are no longer written twice. The microphone and camera switches, which did nothing, are gone from Settings.",
    ],
  },

  {
    version: "0.39.0",
    date: "2026-12-23",
    notes: ["Want more protein or less fat? Tap any nutrition value on your recipe, pick an idea, and the recipe adapts. “Restore original” brings it back."],
  },

  {
    version: "0.38.6",
    date: "2026-12-23",
    notes: ["The method on a recipe page reads cleaner: no time tags under each step, and no Thermomix settings in the text. Cooking mode still has them."],
  },

  {
    version: "0.38.5",
    date: "2026-12-23",
    notes: ["Photos from Cookidoo now come in much sharper. For ones you already imported, tap Refresh under Settings → Image Quality."],
  },

  {
    version: "0.38.4",
    date: "2026-12-23",
    notes: ["A recipe you've made now simply says “Cooked”, with its tick showing again."],
  },

  {
    version: "0.38.3",
    date: "2026-12-23",
    notes: [
      "Fewer double recipes: importing the same page on two devices now gives you one.",
      "A different recipe with the same name as one you have can now be saved.",
      "The pantry no longer counts things like crushed tomatoes or ground coriander as plain tomatoes or coriander.",
      "When refreshing imported recipes, the ones left unchanged now link to your recipe and to the original page.",
    ],
  },
  {
    version: "0.38.2",
    date: "2026-12-22",
    notes: ["A calmer top of the home screen: the greeting is centred under a little flame, and the food comes first."],
  },
  {
    version: "0.38.1",
    date: "2026-12-22",
    notes: ["A tidier bottom bar: it floats, and only the page you're on shows its name."],
  },
  {
    version: "0.38.0",
    date: "2026-12-22",
    notes: [
      "While cooking, open the ingredient list and tick things off as you get them out. You can hide the ones you've done.",
      "Ticked something off your shopping list by mistake? Tap Undo and it comes back.",
      "Round ticks across your checklists.",
    ],
  },
  {
    version: "0.37.0",
    date: "2026-12-21",
    notes: [
      "Selected filters now show a little check, so it's easy to see what's switched on.",
      "The top of the home screen is now a row of your best picks for the time of day. Swipe through them and tap one to open it. It starts on a different one each day.",
      "Better photos for the starter Shakshuka and Greek Salad.",
      "On a computer, the side menu is now a small bar at the bottom, so your food gets the whole screen.",
      "Filter your recipes by Easy, Medium or Hard — pick more than one to see either.",
      "Swap an ingredient for real: tap a suggested substitute and Cooked asks to confirm, then replaces it in your recipe. The amount stays, a small note shows what it replaced (and the suggested ratio if it isn't 1:1), and an Undo appears right away.",
      "Steps that still mention the original ingredient keep their ingredient list in cooking mode.",
    ],
  },
  {
    version: "0.36.6",
    date: "2026-12-21",
    notes: [
      "Recipes you saved earlier no longer show stray codes like &amp; or &quot; in their titles, descriptions or notes, wherever they appear — home, lists, history and shopping included.",
      "Photos picked from a pasted page's source and YouTube recipe titles now come through correctly when they contain special characters.",
    ],
  },
  {
    version: "0.36.5",
    date: "2026-12-21",
    notes: [
      "Tidier alignment: the Cooked flame and name on desktop now line up with the menu icons below, and in cooking mode the close button and ingredients button sit centred in the top bar instead of hugging the edge. The rolling pin in Settings and Pantry no longer sits on a white box.",
      "Recipe descriptions, titles and ingredient names with quotation marks or accented letters now show properly instead of codes like &quot;. Already-saved recipes are fixed on screen; for ingredients and steps, use Refresh imported recipes in Settings.",
    ],
  },
  {
    version: "0.36.4",
    date: "2026-12-21",
    notes: [
      "Behind the scenes: every update to Cooked is now checked automatically before it goes out, so slips get caught earlier.",
    ],
  },
  {
    version: "0.36.3",
    date: "2026-12-20",
    notes: [
      "Pantry combines matching ingredients added on different devices and keeps the latest stock status.",
      "Clearing Running low in Pantry also removes the matching item from Shopping.",
    ],
  },
  {
    version: "0.36.2",
    date: "2026-12-20",
    notes: [
      "Adding an item to Shopping now marks it running low in Pantry. Checking it off marks it stocked again.",
    ],
  },
  {
    version: "0.36.1",
    date: "2026-12-18",
    notes: [
      "On a bad connection — Wi-Fi that says it's connected but nothing loads — tapping a recipe or menu link now opens the saved copy after a few seconds instead of leaving you waiting.",
    ],
  },
  {
    version: "0.36.0",
    date: "2026-12-18",
    notes: [
      "Tapping a recipe or a menu link with no signal now works — before, nothing happened until you reloaded.",
      "Your recipes are ready offline without Cooked quietly downloading each one. However big your library gets, the phone stores just a handful of pages and opens any saved recipe — and its cooking mode — with no signal.",
      "Pantry matching knows that \"ground beef\" is not the same as \"beef\" (or roasted peppers versus pepper), while \"ground cinnamon\" still counts as cinnamon.",
      "If you cook the same recipe on two devices before they sync, both cooked dates are kept. Undoing one still sticks.",
      "Thermomix recipes can now use Slow cook, Sous-vide and Thermo-serve, with the long times those need.",
      "Refreshing an imported recipe keeps its Thermomix settings even when the website rewords or reorders the steps a little.",
    ],
  },
  {
    version: "0.35.0",
    date: "2026-12-18",
    notes: [
      "Timers appear on their own. Cooked now reads \"bake 20 minutes\" or \"simmer 10 min\" out of your steps, so imported recipes get cooking timers too — including the ones you saved long ago.",
      "Oven and pan temperatures show up in cooking mode (and follow your °C / °F setting).",
      "Thermomix steps understand more: reverse, Turbo, Dough mode, the simmering basket, Varoma tray, butterfly whisk and measuring-cup-off. Settings written in the recipe itself are used exactly as written; settings Cooked had to guess are labelled as AI-suggested. Ingredients for a Thermomix step are listed as what to add to the bowl.",
      "Un-favouriting, un-bookmarking, undoing a \"cooked\" and changing a setting now stick across your devices instead of coming back after a sync.",
      "Long Notion recipe pages are read in full, and ingredient tables in Notion now come through.",
      "When a website blocks automatic import, you're told plainly and offered the Paste tab in one tap.",
    ],
  },
  {
    version: "0.34.0",
    date: "2026-12-18",
    notes: [
      "Recipes you imported earlier can now catch up with every improvement we've made to reading recipes. Settings → Sync → \"Refresh imported recipes\" re-reads each page once, shows you what would change (\"Ingredients 5 → 9\"), and only updates what you approve.",
      "Anything you edited by hand stays exactly as you left it, and your notes, ratings and photos are never touched. No AI is used, so it costs nothing.",
      "Recipes from non-English sites are offered a \"Translate & refresh\" step. It tells you up front it uses AI (one call per recipe) and does nothing until you confirm.",
      "If a foreign-language recipe can't be translated while importing, you're now told instead of it silently saving in the original language. Longer recipes translate reliably too.",
      "The Settings page now loads cleanly, without a flash of re-rendering.",
    ],
  },
  {
    version: "0.33.0",
    date: "2026-12-18",
    notes: [
      "Cooking mode remembers where you are. Reload the page or lock your phone and you'll land back on the same step, with any running timers still counting.",
      "Timers now ring: a chime, a buzz and a banner when one finishes — even if it belongs to a step you've already moved past. Timers on other steps keep running, and Thermomix steps get a timer too.",
      "Cooking mode follows your metric/imperial setting, shows \"(optional)\" ingredients and groups, and has an \"All ingredients\" list one tap away.",
      "\"You'll need\" is smarter: it matches the exact ingredient a step talks about instead of guessing from one shared word.",
      "Finishing a recipe now takes a tap on the finish button — a stray swipe on the last step no longer marks it cooked.",
      "Search finds recipes by ingredient and ignores accents (\"gradde\" finds Gräddsås).",
      "A recipe with no steps now explains itself instead of failing to open. Quantities that are almost a whole number show as the whole number (1 lb, not 1.0 lb).",
      "Imports no longer read a liquid amount like \"2.5 dl\" as the number of servings.",
      "Saved recipes are only pre-downloaded for offline use on Wi-Fi-like connections, in small batches while the app is idle.",
    ],
  },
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
