# Cooked — Claude Instructions

## Reference docs
- Product principles, design guidelines, voice & tone: **`PRODUCT.md`** — read this before proposing any new feature or UI change; flag misalignments
- Product philosophy, closed decisions, design principles, recurring surface test, decision log: **`ProductThinking.md`** — read alongside PRODUCT.md when evaluating any new feature or direction change
- Architecture, design system, hooks, routes: **`MEMORY.md`**
- Feature backlog and shipped log: **`BACKLOG.md`**
- Frequently-imported recipe sites + per-site parsing quirks: **`RECIPE_SOURCES.md`**
- Living test matrix (coverage across core flows, sync, UI states, a11y): **`TEST_MATRIX.md`**
- Performance & privacy audit (periodic — reinforces Principle #8): **`AUDIT.md`**
- User-facing release notes (plain language, surfaced in Settings): **`src/data/changelog.ts`**
- Always update MEMORY.md and BACKLOG.md when shipping a feature or changing architecture.

---

## Stack
Next.js 14 App Router · TypeScript · Tailwind CSS · Framer Motion · Netlify · Dropbox PKCE sync

---

## Version bump — MANDATORY on every commit to main

Two places must always match:
1. `package.json` → `"version": "A.B.C"` (and the two `version` fields in `package-lock.json`)
2. `src/data/changelog.ts` → newest entry's `version` (Settings shows it)

| Segment | When | Commit types |
|---|---|---|
| **A** major | Re-architecture, new backend, auth, breaking data model | `feat` (breaking) |
| **B** minor | New user-facing feature, new route, meaningful UX change | `feat` |
| **C** patch | Bug fix, polish, copy, build/lint, refactor | `fix` · `refactor` · `style` · `chore` · `docs` · `test` |

Mixed commit (feat + fix in one): bump the highest applicable segment. Docs/test-only → C patch.

Look up this table before bumping — never increment reflexively.

**Two changelog audiences — write them differently:**
- **User-facing** → `src/data/changelog.ts` (shown in Settings → What's New). Plain language, warm voice, no function names / CSS / version cross-refs. Add an entry for every user-meaningful release. Say what changed *for the cook*.
- **Dev-facing** → the **Version history** below. Full technical detail: root cause, function names, rationale. Patch-only build fixes don't need a user-facing line.

**Before every commit (run top to bottom):**
1. Version strings match — `package.json`, `package-lock.json`, `src/data/changelog.ts`
2. `npm run check` passes (tsc + lint + vitest)
3. `npm run smoke` passes (headless boot + flows — catches render/hydration crashes, page reloads, photo and sync regressions vitest can't). A bug found while using the app gets a check in `scripts/smoke-flows.mjs`
4. No stray `console.log`, no hardcoded test values
5. MEMORY.md / BACKLOG.md / BUGS.md updated if behaviour changed
5b. Parser output changed (parseJsonLd / recipeImport)? Bump `PARSER_VERSION` in `src/lib/parserVersion.ts` so old imports become refreshable
6. User-facing release → `src/data/changelog.ts` entry added; dev detail → Version history below

**Behavioural trigger phrases** (user shorthand → action):
- *"review what I've done"* → run the Before-every-commit checklist top to bottom and report.
- *"do housekeeping"* → update affected docs + both changelogs; archive BUGS.md / Version history if oversized.
- *"run the Wallpaper Test"* → evaluate the named recurring surface against PRODUCT.md's day-14 criterion.
- *"push"* with no branch named → push to `dev`, never `main`.

Trigger phrases are **shortcuts to invoke a routine on demand** — not preconditions. The pre-commit checklist, doc sync, and correct-branch discipline run automatically on every relevant action without being asked.

**CI:** `.github/workflows/ci.yml` runs `npm run check` and `npm run smoke` on every push/PR to `dev` and `main`. It does not replace the local checklist (headless offline/sync harnesses are not in CI) — a red run on `main` is a stop-and-fix signal.

**Committing and pushing are human-gated.** Run the checklist and prepare the commit, but wait for the user to say so before `git commit` or `git push`. Exception: if the user explicitly says "commit and push" or equivalent, proceed.

**Version history:**
- `0.48.2` chore: faster CI. The npm cache was keyed on `package-lock.json`, whose own version changes every release, so it never matched on a new version: `npm ci` took ~70 s of ~2.5 min and stored another 227 MB each time. `.github/actions/install` caches `node_modules` keyed on the lockfile without the app's version; `.next/cache` is kept between runs (local build 38 → 19 s). Actions updated (checkout v7, setup-node v7, cache v6). CI stays on Node 20 because Netlify does (`netlify.toml`); change both together.
- `0.48.1` fix: navigation, photos, reconnecting. (1) `useOfflineLinks` compared the address only once, 4.5 s after a tap, so tap → back (or tab → tab → same tab) hard-loaded the page just left; `lib/tapGuard.watchTap` notices any change, and a new tap or popstate ends it. (2) next-pwa `reloadOnOnline: false`: it reloaded the page after every short drop. The reload had hidden a data loss: the "online" handler uploaded this device's copy without merging, over another device's changes. `useDropboxSync` now has one `reconcile` (download, merge, upload if different) for opening and for reconnecting (again after 5 s); a failed upload clears the path's 15-min mark, so the next mount catches up even if the component is gone (replaces `pendingRef`); hooks sharing a file share one download; a debounced upload sends the current value, not the one from 1.5 s ago. `~offline` still reloads itself (`RetryWhenOnline`). (3) `lib/photoStore`: Dropbox photos are kept in Cache Storage (`cooked-photos`) by path at 750 or 1200 px and used as `blob:` URLs. Before, each 4-hourly temporary link was a new photo to every cache. Max 4 downloads at once, only near the screen, unused ones pruned 20 s after opening. `useDropboxImage(path, size, enabled)` returns `{url, pending}`: a placeholder while pending (max 4 s), then the external photo, never a swap on screen. `FoodImage` skips the fade for photos already shown this visit; pass it `dropboxPath`, not a resolved link. A path's photo must never change: write a new path (`uploadBinary` forgets the old copy as a safety net). (4) `scripts/smoke-flows.mjs`, run by `npm run smoke` and CI: five flows in Chrome with a pretend Dropbox; all five fail on 0.48.0. Not tested: real Dropbox, a real phone.
- `0.48.0` feat: F-23 timing corrections. "Timing off?" under the strip → `TimingSheet` (busy / cooks by itself, minutes per step; in the Thermomix version, steps with machine settings are not editable). `useCookPlan.fix` stores corrected `facts` with `fixed`, `was` (facts before the first correction) and `source` in `/cook-plans.json`; an AI answer never overwrites them (`answer`, and `resolvePlan` on sync); `fixed: false` = taken back. Editing the steps still drops them (new `planKey`). Every corrected step is logged in `/timing-log.json` (`lib/timingLog`, `useTimingLog`: step text, source ai/starter/text, was, now, app version), kept when the recipe is edited or deleted, removed when the correction is taken back. Settings → AI → Timing fixes copies it as text; nothing is sent. No AI calls. If a correction makes a faster order possible, it is offered, not switched to. Also F-22 gaps. (1) Undo after "Update the saved recipe": `lib/pendingUndo` (in memory, taken once) hands the previous fields to the recipe page, which shows its usual 7 s toast; `parserVersion` is restored too, so Refresh offers the recipe again. The toast timer is now an effect on `swapUndo`. (2) Text without a link whose name matches a saved recipe but whose ingredients don't gets "Update that one instead" (and "Save as a separate recipe" to go back); not for AI-created recipes, nor when both have a (different) link. `updateOf` is now looked up live by id.
- `0.47.0` feat: F-22 update a saved recipe from a new import. When the import review finds a duplicate, `freshFromDraft` + `planRefresh` (same rules as Settings → Refresh) show what would change and offer "Update the saved recipe". Name, photo, tags, times, rating, history and `editedFields` stay; times are never taken from a draft (imports fill missing ones with a guess). Not offered when the translation failed or ingredients/steps are empty. Failed rows in Settings → Refresh have "Paste its text" (`ImportRecipeModal` `updateOf`, so the target is known even if title and ingredients differ). `planRefresh` now also keeps servings when the ingredients are hand-edited (amounts belong to the servings), and says "reworded" when the count is the same. No AI call beyond the import itself. Checked in headless Chrome with a mocked import; not with a real blocked site.
- `0.46.1` fix: BUG-021, hydration mismatch on `/` (`PantryWidget`) and `/settings` (pantry count, diet chips, switches) once there is saved data; gated with `useMounted` (Settings renders `DEFAULT_SETTINGS` until mounted). `npm run smoke` now also visits six pages with a filled profile. Live check of the strip's AI on dev, 12 starters: 12/12 usable, 1.2–4.3 s; the only reorder (tikka) matched the hand-written order; totals within 3 min for 9 of 12, 7–10 min over for the other three. Small slip seen: a needless dependency in the lemon pasta, which can only cost a saving.
- `0.46.0` feat: U-32 cooking strip. `lib/cookPlan` (pure, tested): per-step facts `{on, off, label, wait, needs, fresh}` → a schedule in code (one cook, one Thermomix bowl, last step last, `fresh` results timed to the rest) → `segments`. The model never orders steps. Facts: starters hand-written (`data/starterPlans`), others from one Haiku 5.5 call on first open (`/api/recipes/cook-plan`, `estimateCookPlan`; only with AI on and `worthPlanning`; est. $0.0004 each, from list prices), else guessed from the text with no reordering. Stored in `/cook-plans.json` (`useCookPlan`, own collection so a background write can't outdate a recipe edit), keyed by `planKey` (step texts): edited steps are asked again; an unusable answer (422) is not. Faster is offered at ≥10 min saved and never when the text mentions step numbers; the order is fixed when a page or cook mode opens. `MethodSection` + `TimeStrip` on the recipe page; `CookStrip` replaces `StepProgress`. `StartCookingButton`: bigger = lowest total + hands-on, near tie → Standard; `order=original` goes in the cook URL. Cook sessions store the order, so resuming in another one lands on the same step. `useDropboxSync.setValue` re-reads localStorage once its component is gone (a late background result could overwrite newer data). Live AI answers: see 0.46.1.
- `0.45.1` fix: BUG-020, cook mode on phones hid the instruction. The ingredient list (up to 40vh) and timer kept their height while the instruction was the only part that could shrink (`absolute inset-0`), down to 0 px at 390×844. Below `md` the content is now one scrolling column: instruction, timer, ingredients (`order-*`); it scrolls to the top on a step change. `useSwipeGesture` ignores mostly vertical drags. Two-column layout from `md` unchanged.
- `0.45.0` feat: U-30 daily line on Home, after the meal-time row (`home/DailyTip`, hidden on a sparse library). Fixed list `data/tips.ts` (no AI, works offline). `lib/dailyTip.pickTip`: the one seen today, else first never-seen in a hashed order, else seen longest ago; dietary preferences filter by `Tip.has`. Seen = fully on screen above the nav for 1 s with the page visible; stored in `cooked-tips-seen`, synced to Dropbox `/tips-seen.json`. Highlighter stroke draws in (not with reduced motion). Keep tip ids when rewording.
- `0.44.1` fix: ingredient ranges keep both ends (`Ingredient.quantityMax`, only when higher than `quantity`). Parser accepts `1-2`, `1–2`, `2 to 3`, `till`, mixed numbers on either side; `1-1/2` stays a single number. Shown and scaled as “1–2” (`formatQuantityRange`); imperial uses one unit for both ends; shopping buys the upper figure. `PARSER_VERSION` 2 → 3 so Settings → Refresh offers old URL imports.
- `0.44.0` feat: U-31 single import box. One textarea replaces the URL / Photo / Paste tabs; `lib/detectImport` (pure, tested) decides link or text (a share-sheet "title + link" is a link; a source link is picked up only when it is the only one, on its own first or last line). Box grows and shows "Source link" only once it reads as text. Photo button has no `capture` (library or camera); drop anywhere on the window or paste an image. Login-only or failed links offer "Paste the recipe text instead", keeping the link as source. Photos are shrunk before upload (`shrinkImage`, `convert` for HEIC and other types the server rejects): a 12 MB test photo went up as ~1 MB; before this they were sent at full size. `initialMode` prop removed. Checked in headless Chrome with mocked import routes; not on a real phone or with real HEIC.
- `0.43.6` chore: `classifyRecipe` (tags, meal times, diet, chef notes, cuisine) moved from Sonnet 4.6 to Haiku 5.5 (`thinking: disabled`, `effort: low`, `max_tokens` 512). Trial on the 12 starter recipes: 12/12 readable, $3.75 → $0.16 per 1,000 calls, 2.8 s → 1.1 s; sometimes fewer diet and meal tags. Nutrition and time estimates stay on Haiku 4.5 (saving too small). Changing only the model name does not work: thinking eats the token limit.
- `0.43.5` chore: token cost. Photo import no longer generates Thermomix steps server-side (the client generated them again after save). A forced "generate" (`ai-suggest`, after picking a concept) no longer sends the library; otherwise it goes one compact JSON line per recipe, numbered instead of by id (mapped back server-side), descriptions cut to 100 characters. Every model call logs `[ai] <call> model= in= out= stop=` (`lib/aiUsage.logUsage`, token counts only) to the function logs. Kept on purpose: Thermomix steps are still generated on import with Thermomix off. Not done: cheaper-model trial (Haiku 5.5 replies differently and needs a comparison on real recipes).
- `0.43.4` fix: the photo transition looked ghosted (View Transitions cross-faded two differently cropped snapshots over a fading page). Replaced with `lib/growPhoto`: one fixed `<img>` copy (`object-fit: cover`) animates from the tapped frame to `[data-hero-photo]` (hero hidden until it lands, then the copy fades to show scrim and title; page body fades in). Removed on popstate/touch/wheel/key/resize or if no hero within 1.5 s; skipped for reduced motion and offline. Now also used by the Home carousel (`SmearCarousel.onSelect` passes the middle card's rect). Checked frame by frame in headless Chrome at phone and desktop widths; not in Safari or on a real phone.
- `0.43.3` fix: Home "Recently cooked" listed one row per cook (duplicate React keys) and truncated titles. `lib/recentlyCooked` gives one row per recipe (latest cook, latest rating); stars and age sit under a two-line title.
- `0.43.2` fix: scroll position, `hooks/useScrollPosition` (AppShell). (1) A tapped page could open scrolled down (iOS): Next skips scrolling when the new page's top is already on screen (safe-area padding), and Safari restores the old offset once the still-short page grows. (2) Back returned to the top: lists render after mount, so the browser's restore had nothing to scroll. Positions are remembered per URL in memory and re-applied on popstate; either target is held for 1 s as the page grows, released by any touch, wheel or key. (3) `/recipes` search, filters, sort and view are restored on back/forward only (`useRecipeFilter` + `lib/arrival`); a tap on Recipes starts clean. Nothing is kept across a reload.
- `0.43.1` fix: during the photo transition the hero title and buttons were painted under the growing photo and popped in at the end; while `html[data-photo-transition]` is set they get their own `view-transition-name`. Found in iOS 26.3 Simulator Safari, where the transition runs (~430 ms, typical worst frame 31–45 ms).
- `0.43.0` feat: `hooks/usePhotoTransition` (AppShell, after `useOfflineLinks`): a tap on a recipe photo card runs a View Transition into `[data-hero-photo]`, using the card's loaded image as placeholder; falls back to normal navigation (no API, reduced motion, offline, image not loaded). Forward only; the Home carousel (canvas) is not included. Ingredient amounts roll on servings change (`hooks/useRolledValue`, also behind `RollingNumber`). Checked in headless Chrome at 4x CPU throttle; not on a real phone.
- `0.42.0` feat: delight. `lib/finishLine` gives `CompletionScreen` one true line (first time / long gap >30 days / last rating), computed on first render; stars fill in sequence (not with reduced motion). Shopping: emptying the list by ticking shows "That's everything" plus `lib/afterShopping.pickAfterShopping` (uses most of what was ticked this visit; needs at least half the ingredients in the kitchen; respects dietary preferences; session state only). Removed the `bg-white` boxes behind all illustrations.
- `0.41.0` feat: "+1 min" beside the play button in cook mode and on the timer-done banner (`addTime` in `lib/cookSession`: extends running/paused; a finished timer restarts with 60 s; `total` unchanged). Idea from a thumb-reach toolbar (Echo). Also: `ui/RollingNumber` counts nutrition values from old to new (not on mount; instant with reduced motion). Pattern from 21st.dev number tickers; no third-party code. Also: `cooking/StepProgress` replaces the thin progress bar (one tappable segment per step via `jumpTo`; running or just-finished timers saffron; `TimerDoneBanner` moved to `top-24`), and `ui/DrainLine` shows time left on the three Undo toasts (recipe change, delete, shopping check-off; hidden with reduced motion).
- `0.40.0` feat: goals (`lib/goals.ts`: high-protein ≥30 g, low-carb ≤20 g, lighter ≤500 kcal per serving). One optional `UserSettings.goal`; +2 in `rankRecipes` (never filters, unlike dietary preferences); one prompt line in substitute and nutrition-adjust calls (only known values). `/recipes` High-protein chip now uses the same rule (was 20 g). No "keto" claim: estimates cannot support it. Cook mode shows the latest written note for the recipe on step 1 (`lib/cookNotes.lastNote`). Also: cook mode hides the written TM settings when the slots already show them (`hideRepeatedSettings`: exactly one stated set); fixed: the 0.38.6 pipe pattern merged two nearby setting runs and deleted the words between them (segments must now be real settings); removed the dead mic/camera switches, `PermissionToggle` and their settings fields.
- `0.39.0` feat: nutrition adjustment. Each value in `NutritionPanel` is tappable (user recipes + AI on) → `AdjustSheet` (More/Less; answers cached per direction while open) → `/api/recipes/adjust-nutrition` (one Haiku call, bounded input) → `lib/nutritionAdjust` (`sanitizeAdjustments` drops suggestions that move the target the wrong way or have an unusable change; `applyAdjustment` edits ingredients, rewritten steps and per-serving numbers, adds `editedFields`). Permanent like swaps: toast Undo plus `Recipe.beforeAdjust` snapshot taken once → "Restore original"; values show "~" while adjusted; editing ingredients/steps by hand clears the snapshot. Numbers are model estimates.
- `0.38.6` style: recipe page method drops the per-step duration chip (duplicated the text; sub-30 s showed "—") and the temperature chip (kept for imperial units, where it converts). `lib/stepDisplayText.hideMachineSettings` hides `| 15 sec | Speed 8 |` / `5 min/100°C/speed 1` on that page only, keeping the original when removal would leave a dangling word; stored text and cook mode are unchanged.
- `0.38.5` fix: blurry Cookidoo photos. Pages link a named size on `assets.tmecosys.com` (584×480 og:image / 876×720 JSON-LD); `tryFullResUrl` now drops the `t_…` segment to get the original (~3357 px, ~1.7 MB; arbitrary resize params 404). `lib/shrinkImage.ts` scales photos to ≤1600 px JPEG inside `uploadBinary`, so Dropbox copies stay small; import skips the base64 copy above 4 MB (function response limit); image picker "From source" also uses the full-size URL. Existing recipes: Settings → Image Quality lists small Cookidoo sizes (`hasLargerOriginal`); refresh now writes a versioned Dropbox path and drops the old copy when the photo URL changes.
- `0.38.4` fix: recipe page says "Cooked" (no count — user: counting does not matter; counts are still stored and used for ranking); the tick was invisible (`fill="currentColor" strokeWidth={0}` hid the check). The hover ✕ ("Not cooked") shows only after a single cook, since removing one of several would now look like nothing happened. test: `buildImportResponse` gives the same page the same id (guards BUG-012).
- `0.38.3` fix: **BUG-012 duplicates** (`lib/recipeIdentity.ts`): URL imports get a stable id/slug from normalized source link + title (`buildImportResponse`, stamps `Recipe.importedAt`); `resolveRecipeCopy` keeps hand edits over a later re-import; `useSyncedCollection` gained `prepareLocal` (drops untouched, unreferenced starters the synced library no longer has); repeated ids collapse; `findDuplicate` is derived from the live library in `ImportRecipeModal` (same page, or no link + same name + ≥80% ingredients) — a shared name alone only shows a note. The duplicate warning is restyled (amber, triangle, even spacing) and the "Added automatically" box is hidden for duplicates. Existing duplicate pairs are not merged. **Pantry matching:** `IDENTITY_PAIRS` covers ground coriander/ginger/almonds/hazelnuts/mustard/rice, crushed/chopped/diced tomatoes, toasted sesame, shredded coconut, crushed pepper; "minced beef" = "ground beef". **Fonts self-hosted:** `public/fonts` + `src/app/fonts.css` replace `next/font/google`, so builds no longer need Google (latin files preloaded, `/fonts/*` cached immutable — rename a file if it changes). The OG image route still fetches Google Fonts at request time. Also: Settings → Refresh "not changed" rows link to the saved recipe and the original page. The refresh route no longer repeats the import's "use the Paste tab" advice for blocked sites: pasting an already-saved recipe is flagged as a duplicate, so it was a dead end. No way yet to update a blocked recipe from pasted text.
- `0.38.2` style: Home header is a centred flame + `TimeGreeting` (corner wordmark removed). `AIPromptBar` moved below the highlight, centred `max-w-xl`, suggestion chips live inside the field box (same line from `lg`, a swipeable second line below it) and collapse while the field is focused or used; `GettingStartedSection` "Get Inspired" still scrolls to it.
- `0.38.1` style: one `layout/NavDock` floating pill on phone and desktop replaces `SideNav` + `BottomNav`; 36px visible / ~44px tap, only the active item shows its label (all have `aria-label`). `main` pads for it on every width; `StartCookingButton` sticks above it. Pattern after 21st.dev "Bottom Nav Bar"; no third-party code.
- `0.38.0` feat: checklists. `ui/Tick` is the one round tick (cook ingredient sheet, shopping row, recipe page "Add to list"/"Add to pantry"). Cook mode "All ingredients" rows are tickable (`IngredientList` `onToggleDone`/`done`/`hideDone`), with a "Hide done (n)" pill; ids persist in the device-local cook session (`CookSession.done`, cleared on finish/Start over). The sheet stops touch events and keys so it can't change step behind it. Shopping check-off still removes at once (v0.32.3 decision) but shows a 6 s Undo: `toggleChecked` returns a closure that restores the line and the pantry's previous stock (`usePantry.restoreStock` — removes the entry it created, or re-flags low). Only the latest tick can be undone. Pattern inspired by a 21st.dev reminders card; no third-party code used.
- `0.37.0` feat: F-12b apply ingredient substitutes (permanent). `SubstituteSheet` suggestions are now buttons when `onApply` is passed (saved recipes): tap → inline "Replace X with Y in this recipe?" → `swapIngredient` (`lib/ingredientSwap.ts`, pure, tested) renames the row in place (quantity/unit kept — the model's ratio is free text and is only *shown*; casing matched to the row; "1:1" suppressed), stores `Ingredient.substitution { from, ratio?, note? }` with `from` = the first original name across repeated swaps, and adds `"ingredients"` to `editedFields` so Settings → Refresh never overwrites it. Saved via `updateRecipe` (LWW-stamped, syncs); `RecipeDetailClient` also `setRecipe`s locally; 7 s toast with Undo restores the previous `ingredients` + `editedFields`. `IngredientList` shows "swapped for {from} · {ratio}". **Cook-mode matching:** step text still says "pork", so `buildStepMatcher` adds the original name as an alias candidate (does not affect document frequency of current names) — otherwise the swapped ingredient would drop out of its steps. Step prose is deliberately not rewritten. No extra AI calls. Verified in headless Chromium (mocked substitutes API): confirm/cancel, persistence after reload, cook-mode alias match, repeated swap keeps original name, undo. Not done: "this cook only" swaps; step text rewrite; shopping/pantry history of the old name. Same release: `/recipes` gained a **Level** chip group (easy/medium/hard); levels OR together, all other chips still AND. Note URL imports derive `difficulty` from total time (≤20 easy, ≥90 hard, else medium). Homepage hero was effectively static (always `mealMatches[0]`): `pickFeatured` (`lib/rankRecipes.ts`) now rotates by local calendar day through the top 5 ranked, skipping recipes cooked in the last 3 days. `Chip` shows a spring-in check when active (`check={false}` for "All"), sets `aria-pressed`, and respects reduced motion; filter row stays single-line by choice. **Home highlight carousel:** `HomeHighlight` replaces the single hero with the top 5 ranked picks for the meal (respects dietary filter; `page.tsx` computes them, opening on `pickFeatured`; only that one is deduped from the rows below). `SmearCarousel` is WebGL2 (adapted third-party): draws only while moving and on screen (0 rAF at rest), vertical wheel/swipe scrolls the page (`pointercancel` is never a tap), arrows/Enter work, textures go through `/_next/image` (CORS), Dropbox originals preferred. Falls back to `FeaturedHero` with no WebGL2, reduced motion, or <2 loadable photos; a photo that fails is dropped. **Desktop nav:** `SideNav` is now a floating bottom icon dock on every page (no labels, logo or version; wordmark sits on Home); `AppShell` pads `main` for it and `StartCookingButton` sticks above it. Verified headless Chromium desktop + emulated phone; not on a real device. Starter photos for Shakshuka (was a curry) and Greek Salad (404) replaced; `normalizeRecipeText` maps the two old URLs on read for libraries already seeded.
- `0.36.6` fix: finishes the HTML-entity clean-up started in 0.36.5. (1) `og:image` URLs read from HTML attributes were not decoded (`?w=800&amp;h=600` requested with literal `amp;` params) in `import-text/route.ts` (supplementary source image) and `search-images/route.ts` ("From source") — now `decodeEntities`. JSON-LD image URLs are JSON, unaffected. (2) YouTube `og:title` used a 3-entity chain → `decodeEntities`. (3) `normalizeRecipeText` (`lib/syncNormalize.ts`) is passed as `normalize` to `useUserRecipes`' `useSyncedCollection`: title / description / authorName / chefNotes of stored recipes are decoded on every read (all ~40 title display sites, not only the patched ones), returns the same object when nothing changes; nothing is rewritten until a recipe is next saved (then `reconcile` stamps it and it syncs once). `PARSER_VERSION` not bumped again (parser output unchanged since 2).
- `0.36.5` fix: alignment. `SideNav` logo link `px-3` → `px-5` so the flame shares the nav icons' left edge (nav `p-2` + item `px-3` = 20 px; measured 23.3 px for both, wordmark = label left at xl). Cook-mode header: `pt-safe-top py-4` on one element conflicted (later utility wins → top padding 0 on desktop, icons hugged the top); safe-area inset now on a wrapper, `py-3` on the row, close / all-ingredients buttons are 40 px centred tap targets with negative margins to keep the icon at 20 px. Measured: icons + title centred at y=37 in a 76 px header. `rolling_pin.svg` has no white shape — the white box was `bg-white rounded-2xl` on the two `<Image>` usages (Settings, PantryModal); removed. The other illustrations still carry the same `bg-white` classes. **HTML entities:** a recipe description showed literal `&quot;` because `description` bypassed `cleanText` (and `cleanText` only knew a handful of entities, turning every other named entity — `&quot;`, `&eacute;`, `&aring;` — into a space). New `lib/htmlEntities.ts` `decodeEntities` (single-pass, ~80 named entities + numeric, one extra pass for double-escaped `&amp;quot;`, unknown entities left alone); `cleanText` uses it and now also covers `title`, `description`, `authorName`, `chefNotes`; display sites (recipe page description, `RecipeCard` title/description, `RecipeHero` title) decode at render so already-saved recipes are fixed with no migration. `PARSER_VERSION` 1 → 2 (ingredient/step text decodes more entities; Settings → Refresh offers it — description/title/author are not touched by Refresh, they are fixed at display).
- `0.36.4` chore: GitHub Actions CI (`.github/workflows/ci.yml`) — `npm run check` and `npm run smoke` on push/PR to `dev` and `main` (Node 20, system Chrome at `/usr/bin/google-chrome`). Changelog entry kept to one line because Settings derives its version from `changelog[0]`.
- `0.36.3` fix: deduplicate pantry records by normalized ingredient name after Dropbox merges, using a separate stock timestamp. Clearing the low flag removes matching shopping lines regardless of source.
- `0.36.2` fix: manual and recipe shopping additions mark matching pantry entries low. Checkoff restores stock using the same normalized name. Clearing a pantry flag preserves manual and recipe shopping entries.
- `0.36.1` fix: lie-fi (browser `onLine` true, nothing loads). `useOfflineLinks` now also arms a 4.5 s timer on every online same-origin link tap; if the URL hasn't changed by then it freezes history and hard-navigates (SW NetworkFirst 3 s timeout → cached document). Normal taps finish first and are untouched. Verified headless Chromium on the production build: (a) server stopped with `onLine` still true → recipe opens immediately via the router's own fallback; (b) hanging network (CDP latency 120 s) → page opens at ~4.5–10 s from cache. Not covered: slow-but-working connections >4.5 s get a full page load instead of a client transition.
- `0.36.0` feat: F-18 constant-cost offline documents + audit follow-ups. (1) **Static recipe shells** — `app/recipe/page.tsx` and `app/recipe/cook/page.tsx` (Suspense + `useSearchParams`, re-use the default exports of `recipes/[slug]/page` / `…/cook/page` with `params={{slug}}`); links built by `lib/recipeLinks.ts` (`recipeHref` → `/recipe?slug=…`, `cookHref` → `/recipe/cook?slug=…&tm=…&servings=…`). Both build as static `○` routes, the `pages` SW cache key drops the query, so **one cached document serves every recipe**. `lib/offlineWarmup.ts` now warms six static documents (`/`, `/recipes`, `/shopping`, `/settings`, `/recipe`, `/recipe/cook`) per release — constant cost, no per-recipe requests, no 20-recipe budget. Old `/recipes/[slug]` routes kept (bookmarks, shared links, notification history). Nav highlight + `AppShell` cook detection handle `/recipe*`. Verified headless Chromium, server stopped + offline: never-opened recipes B/C open (detail + cook with unseen `servings`/`tm` queries scale correctly), unknown page → offline fallback. **BUG-018 fixed:** in-app link taps while offline did nothing (RSC fetch fails; the router's own `history.replaceState` to the current URL cancelled the fallback hard navigation). `hooks/useOfflineLinks` (AppShell) intercepts same-origin link clicks in the capture phase while `navigator.onLine` is false, freezes `pushState/replaceState`, and `location.assign`s — served from the SW document cache. Verified offline: card → never-opened recipe. Also removed the leftover `[Cooked BM]` `console.log`s from `app/page.tsx` and `ImportRecipeModal`. (2) **Recipe-state OR-set merge** — `mergeLww(…, resolve?)`; `resolveRecipeState` unions `cookedAt` and subtracts `uncookedAt` (written by `unmarkCooked`), rating/wantToCook follow the newer copy; tombstone still wins. Two offline cooks on two devices both survive. (3) **Thermomix modes** — `ThermomixStep.mode` (`slow-cook` | `sous-vide` | `thermo-serve`), parsed from text (`thermomixNotation`), accepted from the model (`sanitizeThermomixItem`, times up to 12 h only for slow-cook/sous-vide), chip + hour display in `StepDisplay`. (4) **Refresh keeps TM settings fuzzily** — `carryThermomix` (Jaccard word similarity ≥ 0.7, each old step used once) replaces exact-text matching; result reported as kept / kept on N, M dropped. (5) **Pantry identity words** — `IDENTITY_PAIRS` in `ingredientUtils.stripPrep` protects ground/roasted + meat/pepper so "ground beef" ≠ "beef"; "ground cinnamon", "freshly ground black pepper" still reduce to the staple. Verified: 197 unit tests; headless Chromium `cook`, `refresh`, `sync` harnesses all pass on the production build. Not tested: installed iOS PWA, offline remote photos, real two-device sync.
- `0.35.0` feat: audit fixes batch. (1) **Step timers + temperatures from text** — `lib/stepSignals.ts` (pure, tested): durations (EN + sv/de/fr/fi units, "1 h 15 min", "1 min 30 sec", ranges → lower bound, ≤ 12 h) and temperatures (°C/°F → °C, gas marks, 40–300 °C) fill `CookingStep.durationSeconds`/`temperature` where missing, never overwriting. Applied in `parseSteps` (JSON-LD/refresh), `buildImportResponse` (every import path incl. Claude/paste/photo, after translation) and **at runtime** in `CookingShell` + `InstructionSteps` so recipes saved earlier get timers with no migration or refetch (`PARSER_VERSION` deliberately not bumped). Cook mode shows the temperature chip (`formatTemperature`, honours units); recipe page too. (2) **Last-write-wins for favourites / history / recipe states / settings** — `useSyncedCollection` gained `normalize` + `defaultValue`; `lib/syncNormalize.ts`; `mergeSettings` + `UserSettings.updatedAt`. Un-favourite, un-bookmark, undo-cooked, offline settings change no longer resurrect/revert. Ship note: an older build still writing bare-string favourites is read back correctly (mixed arrays tolerated), but older builds can't read the new object format → reload every device after deploying. (3) **Notion** — `renderBlocks` exported; `table`/`table_row` rendered (`format.table_block_column_order`); numbered-list counter per sibling run (nested blocks no longer reset it); `fetchNotionPageData` follows `cursor` up to 8 chunks / 12 s, stops when a chunk adds nothing, keeps earlier chunks on failure. Unverified against a real long Notion page (cursor semantics from the unofficial API). (4) **Blocked sites** — Food Network/Dotdash 402/403 can't be bypassed from Netlify IPs (not attempted: evading bot walls is out of scope); instead `friendlyFetchError` is honest and the import route returns `code: "blocked"` → modal shows an "Open the Paste tab" button. (5) **Thermomix model** — `ThermomixStep` gained `reverse`, `turbo`, `dough`, `noCup`, `accessories` (simmering-basket / varoma-tray / butterfly), `inferred`; speed 0.5 allowed; prompt + `sanitizeThermomixItem` updated. `lib/thermomixNotation.ts` parses explicit settings from the original step text ("5 min/100°C/speed 1", reverse, Varoma, accessories…); `reconcileThermomix` lets explicit text override the model per field and sets `inferred` unless speed AND time were stated; cook mode shows reverse/accessory/measuring-cup chips, "Turbo"/"Dough"/"½ · spoon" speed, an "AI-suggested" note when inferred, and headings TM-step ingredients "Add to the bowl". No manual TM editing (user: not needed). TM timer no longer duplicates the panel label. Not modelled: Slow cook, Thermo-serve, Sous-vide. Verified: 187 unit tests + headless Chromium (text-derived timer/temperature incl. °F↔°C, TM chips, legacy `string[]` favourites → tombstone → revive, bookmark/settings stamps).
- `0.34.0` feat: F-17 Refresh imported recipes (user's pet peeve: old imports stayed broken after parser fixes). `lib/parserVersion.ts` → `PARSER_VERSION` (**bump it whenever a parser change alters what an existing page produces** — `parseJsonLd.ts`, `recipeImport.ts`; each bump makes every URL import eligible again); `/api/recipes/import` stamps `parserVersion` on new imports (via `finalise`); un-stamped recipes count as 0. `Recipe.editedFields` is recorded when the user edits by hand (`ImportRecipeModal.handleSave` → `diffEditedFields`/`mergeEditedFields`). New route `/api/recipes/refresh` — fetch + JSON-LD parser only (**no AI, no image, no translation**; fetch layer extracted to `lib/fetchPage.ts`, shared with import); returns `FreshRecipeData`. `lib/recipeRefresh.ts` (pure, tested): `needsRefresh` (URL imports only — not YouTube/Notion/photo/paste/AI), `planRefresh` replaces ingredients / steps / servings / times only when not in `editedFields`, fills *missing* nutrition only (never replaces possibly AI-estimated values), keeps Thermomix settings only on steps whose wording is unchanged, skips non-English sources (stored copy was AI-translated) and pages with nothing readable. UI: `RefreshImportsSection` (Settings → Sync): manual **Check** (sequential, cancellable) → list with before/after counts + checkboxes → **Apply**; "current" and permanent skips are stamped so they aren't re-fetched, transient failures (blocked/timeouts) are not. Cost: 1 page fetch per eligible recipe per click, zero AI. Verified end-to-end in headless Chromium against a local fixture page (improved ingredients/steps/servings/times applied; edited ingredients preserved; unreachable page reported and left unstamped; photo import ignored). Refresh is **all-or-nothing per recipe** (a partial fix would be stamped as current and never complete). **F-17b opt-in translate:** non-English pages (stored copy was AI-translated; a re-read returns the original language) come back as `needs-translation` and stay untouched; the UI lists them with the cost up front ("N AI calls, one per recipe") and only after confirmation calls new `/api/recipes/translate` (one Sonnet call: ingredient names + step text, input bounded 100/60/30k chars) → `applyTranslation` (positional, length-checked) → `planRefresh` as normal; failures leave the recipe unchanged and unstamped. **Translation reliability** (`translateRecipe`): `max_tokens` now scales with recipe size (fixed 1500 truncated long recipes → JSON parse failure → silently untranslated), returns null unless both lists match the input length and are all strings (a short list shifted every name), configurable timeout; import now reports `enrichments.translationFailed` and the review screen says "the translation didn't come through" instead of silently saving untranslated text. Live Claude translation not exercised locally (no API key) — browser test intercepts `/api/recipes/translate`; verify on deployed dev. **BUG-017 fixed**: `/settings` logged React #418/#422 in production (pre-existing; `ImageRefreshSection` rendered from localStorage-backed recipes with no mount gate) → new `hooks/useMounted.ts` gates `ImageRefreshSection`, `ThermomixEnrichSection`, `RefreshImportsSection`; `scripts/smoke-boot.mjs` now visits `/settings` and **fails on hydration warnings** (previously non-fatal).
- `0.33.0` feat: U-33 cook-mode overhaul + audit fixes. (1) **Progress persists** — `lib/cookSession.ts` (pure) + `hooks/useCookSession.ts`: `cooked-cook-sessions` in localStorage (device-local, not synced), per recipe `{stepIndex, timers, savedAt}`, 12 h TTL, trivial state not stored, cleared on finish; "Picked up where you left off · Start over" notice. Timers store an absolute `endsAt`, so they survive reload/lock; a timer that expired while the page was closed raises a *silent* banner. (2) **Timers rewritten** — one timer per step (moving on never discards one), `RunningTimersStrip` for other steps, `TimerDoneBanner` + chime/vibrate (`lib/timerAlert.ts`, AudioContext primed on the start tap; no Notifications API — permission friction), tab-title flash when hidden, Thermomix steps get a timer (machine time preferred via `stepTimerSeconds`). The Web Worker ticker (`public/timer-worker.js`) now runs only while a timer is running. Wake lock re-acquired on `visibilitychange`. (3) **Shared ingredient display** — `lib/ingredientDisplay.ts` (`formatIngredientAmount`, `groupIngredients`, `convertToImperial`) used by `IngredientList` *and* cook mode: cook mode now honours `settings.units` (was always metric), `(optional)`, groups, hidden whole/pinch/handful units. `scaleQuantity` snaps values within 0.06 of a whole number (`1.0 lb` → `1 lb`). (4) **Step ingredient matching** — `lib/stepIngredients.ts`: whole-word, accent-folded, plural-stemmed; a bare shared word ("oil") only matches when exactly one ingredient carries it; prep words ignored. `AllIngredientsSheet` (header button) covers ambiguous/unmatched ones. (5) Zero-step recipes: cook page shows an explanation, Start-cooking bar hidden. Finishing needs the button (swipe/arrow on the last step no longer logs a cook). Removed dead `ThermomixStepPanel`, `IngredientContext`, `useCookingTimer`. (6) **Search** — `lib/recipeSearch.ts`: accent-insensitive, multi-word AND, includes ingredient names, per-recipe haystack cached in a WeakMap. (7) **Yield** — `parseServings` ignores liquid/weight yields (`2.5 dl`), prefers the servings entry in mixed arrays, "Serves 6 (2 cups each)" → 6. (8) **Warm-up cost** — `connectionAllowsWarmup` (skip Data Saver/cellular/non-4g), `requestIdleCallback`, `WARM_RECIPE_BUDGET` 20 recipes/launch; total still 2 requests/recipe/release → structural fix is BACKLOG F-18. Verified in headless Chromium on a production build (resume after reload, absolute-time timer, other-step alert, imperial, zero-step, finish clears session); 146 unit tests.
- `0.32.9` fix: BUG-016 + PWA config (F-15 audit). (1) **`runtimeCaching` was silently ignored**: `@ducanh2912/next-pwa` reads it from `workboxOptions.runtimeCaching` (top-level is dropped), so the plugin defaults ran — page documents cached max 32 entries / 24 h (so even a visited recipe expired after a day, and ≥17 recipes couldn't all fit). Now `workboxOptions.runtimeCaching` + `extendDefaultRuntimeCaching: true` (same-`cacheName` entries replace defaults; **custom entries are registered before defaults, so matchers must be narrow** — the `pages` matcher is documents only: same-origin, no file extension, not `/api` or `/_next`, otherwise it would shadow static-asset rules). `pages`/`pages-rsc`/`pages-rsc-prefetch`: 600 entries / 60 days / `networkTimeoutSeconds: 3` / `purgeOnQuotaError`; `pages` cache key drops the query string (`cacheKeyWillBeUsed`) so `/cook?servings=3&tm=1` hits the cached `/cook` document (page reads params client-side); `next-image` 300 entries / 30 days. `ignoreURLParametersMatching` adds `/^v$/` so precached `/illustrations/jar.svg` serves `?v=2`. Matchers are serialised into `sw.js` — no closures/imports. (2) **`useOfflineWarmup`** (mounted in `AppShell`; planner in `lib/offlineWarmup.ts`): while online with an active SW controller, fetches `/`, `/recipes`, `/shopping`, `/settings` and every saved recipe's `/recipes/<slug>` + `/cook` (2 at a time, newest first, skips Data Saver, stops on first network failure, marks a route warmed only after confirming it is in the cache, re-warms after each release via `changelog[0].version`, re-triggers on `online` / recipe changes / sync completion). Cost: 2 server-rendered requests per recipe per release. Cached documents embed that build's chunk URLs, hence per-release re-warm. (3) `app/~offline/page.tsx` — auto-detected by the plugin as `fallbacks.document`, precached; shown when a page misses both cache and network. Verified in headless Chromium (server stopped + offline): never-opened recipes B/C open; cook with unseen query strings scales correctly (50 g @2, 200 g @8, 75 g @3); unknown route → offline page; `jar.svg?v=2` 200. **Unverified:** real iOS standalone PWA, storage eviction, remote recipe photos offline (config raised, not tested), Cook progress (step/timer) still resets on reload.
- `0.32.8` fix: BUG-015 (found by the F-15 offline audit, `OFFLINE_AUDIT.md`) — pantry/shopping/recipe merges were "union by id, remote wins" with no deletion record, so after an offline restart + reconnect checked-off items resurrected and flag edits reverted (and the same applied to offline recipe edits/deletes). New `src/lib/syncMerge.ts` (last-write-wins): items carry `updatedAt`; a delete keeps the item with `deletedAt` (tombstone, full payload kept so older app versions show a ghost instead of crashing; pruned after 30 days); `mergeLww` keeps the newer copy per id (tombstone beats older live copy; legacy un-stamped copies behave as before: remote wins; local-only items are kept). `reconcile(stored, nextLive)` stamps changed items and tombstones removed ones, so hooks keep writing plain `filter`/`map` code. New `useSyncedCollection` hook wraps `useDropboxSync` (exposes live `items` + `commit`); `usePantry`, `useShoppingList` (+ `dedupeShoppingItems`: same-ingredient lines from two devices collapse, loser tombstoned, empty-name lines never grouped), `useUserRecipes` use it. Raw `localStorage` readers of `cooked-user-recipes` (recipe + cook pages) skip tombstones. Pending-upload intent is *derived*, not persisted: after a restart `useDropboxSync` downloads, `mergeLww` keeps the newer local edits and the existing "merged differs from remote → upload" step pushes them. Verified with the audit harness (`.context/f15/audit.mjs`): Milk/Rice stay removed/cleared after offline restart + reconnect, additions from both sides survive. **Not covered (still union/remote-wins):** favourites (unfavourite resurrects), cooking history, recipe states, settings. Clock-skew caveat: ordering uses device clocks. Ship note: reload every device after deploying — a device still on an older build ignores `deletedAt`.
- `0.32.7` fix: found by testing the deployed dev branch (has `ANTHROPIC_API_KEY`). `extractWithClaude` returned a titled-but-empty recipe for tasteline.com (JS-rendered page) and the full-fallback branch accepted any non-null result → user got 0 ingredients / 0 steps with HTTP 200. `extractWithClaude` now returns null when ingredients AND steps are both empty (all callers — URL, Notion, YouTube, paste — already treat null as a failure); final 422 message now points to the Paste tab. Ingredients: `LINK_PARTICLE_RE` strips `of/de/du/des/d'/van/…` after a unit (was `name: "of flour"`); `SPOON_PHRASES` for `cuillère(s) à soupe/café`, `EL`/`TL`. Audit of Thermomix / lists: `sanitizeThermomixItem` validates model output (stepNumber integer in range, speed 0–10, tempC 0 | 37–120 | "Varoma", time 0–10800 s; numeric strings coerced, anything else dropped; null elements no longer throw) — before, bad values went straight to the cook-mode panel/timer; `/api/recipes/enrich-thermomix` caps 60 steps / 20k chars and requires string `instruction`s (paid model call behind a public route). `looksNonEnglish` strips English accented loanwords (jalapeño, crème fraîche, sauté, purée…) before testing — an English "Jalapeño Poppers" no longer triggers a Sonnet `translateRecipe` that rewrites it. `unescapeJsonString` (YouTube) now `JSON.parse`s the literal (old chain mis-ordered `\\n`/`\n`, left `\uXXXX`/`\/` raw). `usePantry` category migration no longer guarded by a run-once ref, so legacy categories arriving via the first Dropbox download on a second device are migrated (idempotent). Open findings (tombstones, Notion pagination, `PREP_WORDS`) → BACKLOG "Audit findings". **Verified on live:** CSP header present on dev + prod; badge script still injected on prod but blocked (CSP violation, app hydrates, no page errors); Claude fallback + `translateRecipe` work for koket/arla/valio/marmiton.
- `0.32.6` fix: koket.se import — `mapCuisine` did `values[0].trim()` on `recipeCuisine: []` (koket sends empty `recipeCuisine`/`recipeCategory` arrays) → TypeError swallowed by the bare `catch {}` in `parseRecipeFromHtml` → returned null → import fell through to Claude full-page extraction (dropped ingredients, steps out of sync). `mapCuisine` now tolerates empty/non-string. `parseIngredients`: shared `INGREDIENT_RE` with decimal comma (`0,5`), ranges (`1-2` keeps lower bound), thousands separator (`1,000 g`), Unicode `\p{L}` unit/name words (was `\w`, broke on å/ä/ö), Swedish units (`dl cl hg msk tsk krm förp burk klyfta nypa …`; `msk`→`tbsp`, `tsk`→`tsp`), `st` count word dropped. Same bug class hardened: `parseNutrient` accepts bare numbers (`"calories": 250` threw), `mapDietaryTags` skips non-strings, non-string `name` → default title; `parseRecipeFromHtml` now `console.warn`s (message only, no recipe content) when the fast path throws instead of failing silently. Scraper audit (real-site sweep via the import route): **`streamFetch` stopped at the first complete JSON-LD block of any type**, so pages with a `VideoObject`/`Organization` block before the `Recipe` (bbcgoodfood.com: Recipe at byte 178K) returned "No recipe data" — now `scanForRecipeJsonLd` exits only on a complete block declaring a Recipe (non-recipe pages read to the 600K cap). `application/ld&#x2B;json` (entity-encoded `+`, arla.se) now recognised by both the stream check and `parseRecipeFromHtml` (`LD_JSON_OPEN`). Ingredients: `1 1/2 cups` (space + slash fraction) was qty 1 / name `1/2 cups …`; units with trailing period (`tsp.`, `Tbsp.`); leading `(4 g)` moved to the end of the name; thousands separator only for g/ml (`1,250 kg` = 1.25); trailing quantity (`Spaghetti 320 g`, `Tuorli 6`) when there is no leading one; Finnish/Norwegian/German units (`rkl tl ss ts el prise bund`, count words `kpl stk stück`); `toStrings()` normalises cuisine/category/diet (strings, arrays, objects, empties); `parseNutrient` decimal comma + sub-1 values; warn is emitted once, after all blocks failed. `splitSingleParagraph`: a lone step >300 chars (foodnetwork.com) is split on sentence boundaries, short sentences merged into the previous step. Known gap: a volume `recipeYield` ("2.5 dl") still parses as servings 2.
- `0.32.5` fix: Netlify free-tier badge — Netlify injects same-origin `<script src="/.netlify/scripts/hud">` into every HTML response, so `'self'` can't block it. `next.config.mjs` `headers()` sends `Content-Security-Policy: script-src-elem 'unsafe-inline' http://*:*/_next/` on every route, **only when `NETLIFY=true`** (local dev/start unchanged): script elements may load only from `/_next/` (any host; `http://` source also matches `https://`; `:*` needed for port) or inline. Workers (`sw.js`, `timer-worker.js`) use `worker-src` and are unaffected. Verified locally via build + headless Chrome (hydrates, chunks load, HUD blocked). **If the deployed app ever renders blank, this header is the first suspect — and any new external `<script>`/`next/script` must be added to the allowlist.**
- `0.32.4` fix: carry servings into standard/Thermomix cook URLs; validate finite positive serving ratios, preserve reductions below 0.1, reuse detail-page quantity formatting; unknown yields keep original quantities. Illustration lint cleanup: use `next/image` with SVG intrinsic dimensions and `unoptimized`, preserving current sizing and direct SVG delivery.
- `0.1.0` Full UI prototype · `0.2.0` Thermomix · `0.3.0` UX polish · `0.4.0` Multi-select filters
- `0.4.1` Timer/nav fixes · `0.5.0` Dropbox sync · `0.6.0` URL import + sharing · `0.6.1` Upload fix
- `0.7.0` Edit/delete recipes · `0.7.1` Sync throttle · `0.8.0` Attribution + image hosting
- `0.8.1` Import modal desktop panel · `0.8.2` Error handling + 404 · `0.8.3` Performance
- `0.8.4` Back button / content flash / card animations · `0.9.0` Recipe States (wantToCook/hasCooked)
- `0.10.0` Smart homepage carousels Phase A · `0.10.1` Wake lock · `0.10.2` Web Worker timer + PWA cache
- `0.10.3` Nutrition panel + AI fill-in · `0.11.0` Mark as Cooked + rating + cooking notes
- `0.11.1` Cap recently cooked to 3 · `0.12.0` Photo import (Claude vision)
- `0.12.1`–`0.12.5` Bug fixes + cooking mode de-clutter · `0.12.6` Undo mark as cooked
- `0.12.7` Full macro breakdown + hide rating until rated
- `0.12.8`–`0.12.11` Bug fixes: deleteLastEntry index fix, double-tap guard, photo import silent failure, back button skip /cook
- `0.13.0` Thermomix steps + macro nutrition on URL/photo import, enrichment status chips
- `0.13.1` Grouped recipe filter chips — meal time, type, diet, my list · `0.13.2` AI classification + chef's notes on import
- `0.13.3` Sort icon · `0.13.4` Sticky back nav + PWA top gap (viewport-fit cover)
- `0.14.0` Extended nutrition panel — sugar/sodium/sat.fat/cholesterol/trans fat with health warnings
- `0.14.1` Fix nutrition parsing — decimal stripping bug + fiberContent missing from JSON-LD parser
- `0.14.2` Fix Thermomix step ID matching for imported recipes
- `0.14.3` Hide built-in recipes from lists · chef's notes UI polish · back button single-press fix
- `0.14.4` Remove built-ins completely (incl. FeaturedHero) · revert chef's notes to amber · toast redesign
- `0.14.5` Fix Thermomix step matching (index-based, not ID-copy) · handle 0-step JSON-LD (Cookidoo)
- `0.15.0` Image quality + source — thumbnail URL stripping, Unsplash fallback, retroactive scan in Settings
- `0.15.1` Logo → home nav · compact single-row category chips · High-protein + Freezable filters
- `0.15.2` Retroactive Thermomix enrichment in Settings · tighter API timeouts · Netlify 26s function timeout
- `0.15.3` HF swin2SR upscaling in image refresh · image URL revert-on-non-image · Unsplash on unknown quality · Dropbox offline resilience + merge strategies
- `0.15.4` Fix HowToStep `name` fallback in parseSteps · Claude step extraction for 0-step JSON-LD recipes
- `0.15.5` parseDuration full-ISO fix (T-split) · 0-step time merge from Claude · budget-aware Thermomix skip · BUGS.md
- `0.15.6` Nutrition: "based on N servings" label + consistent "Show full breakdown" · Cooking mode: contextual ingredients via text-match (no more showing all)
- `0.15.7` Nutrition: ~Xg per serving from weight ingredients · Back button: router.back() in cook mode · maxDuration=30 on all AI routes · Thermomix enrichment error breakdown
- `0.15.8` Thermomix enrichment: fix error masking (throws vs null), timeout 12s→24s, max_tokens 1024→2048, prompt fix for pre-adapted steps · BUG-007
- `0.15.9` Fix image replacement: "unknown" HEAD quality no longer triggers Unsplash fallback — only confirmed "low" does
- `0.15.10` Fix ingredient unit "gr" not recognised → name corruption · Thermomix panel order: Time|Temp|Speed
- `0.15.11` Fix recipe card showing Unsplash stock when Dropbox original exists · needsRefresh flags ai-found+Dropbox recipes
- `0.15.12` Fix CompletionScreen buttons pushing cook mode onto history — use router.replace()
- `0.15.13` Sort no-amount ingredients to bottom · TM zero-value badges show "—" · ingredient sort in StepIngredients
- `0.15.14` Code cleanup: remove dead recipe lib functions · consistent design tokens (ProgressRing constants, shadow-sage-cta, min-h-0) · type guard in import-photo route
- `0.15.15` Fix IngredientList Map for-of TS error breaking Netlify build
- `0.15.16` Ingredient list: right-aligned qty column, unit in italic
- `0.16.0` Import: AI prep/cook time split + totalTime fallback · Thermomix timeout 18s in import · image quality Range-GET fallback for missing content-length
- `0.16.1` classifyRecipe now infers mealTimes · page fetch timeout 8s→12s (Waitrose fix) · photo import mealTimes merged
- `0.16.2` Greeting: remove subtitle, 5 time states (night/morning/afternoon/evening) · Deferred TM enrichment post-save · updateRecipe on useUserRecipes
- `0.16.3` Import fetch layer: full Chrome headers + Google Referer, 3-attempt retry on 4xx, streaming early-exit on </head>+JSON-LD, 18s timeout, friendly error messages
- `0.16.4` Non-English recipe import: diacritic-based language detection + parallel translateRecipe() call; Claude extraction prompt also translates; multi-language ingredient guard
- `0.17.0` F-3 AI Suggestions & Creation — prompt bar on homepage (aiEnabled only); suggest mode ranks library recipes; generate mode creates new recipe via Claude, opens in review modal; generatedDraft prop on ImportRecipeModal
- `0.17.1` fix: nutrition + recipe hero UI polish — remove author line, nutrition label cleanup, dot separator refactor
- `0.17.2` fix: HTML entity decoding + inline tag stripping in recipe parser
- `0.17.3` fix: Netlify build errors — unused var + img element
- `0.17.4` fix: unlock AI toggle + tidy settings layout; remove nutrition warning reason text; fix duplicate search clear button
- `0.17.5` fix: image refresh honest feedback — only count genuine improvements, show recipe names
- `0.17.6` fix: AI prompt bar layout matches recipe search bar
- `0.17.7` fix: unescaped apostrophe in ImageRefreshSection (Netlify build)
- `0.17.8` fix: remove submit arrow from AI prompt bar
- `0.17.9` feat: HF upscaler cold-start retry — client waits, retries before Unsplash fallback
- `0.18.0` feat: U-25 richer greeting variety — 10-12 greetings per time slot, daily rotation
- `0.18.1` fix: expand greeting pools to 10-12 per slot
- `0.19.0` F-1 Pantry — homepage widget + management modal; binary presence + manual "low" flag; Dropbox-synced at /pantry.json
- `0.19.1` fix: image refresh no longer loops forever — mark as low-checked when both HF+Unsplash fail
- `0.19.2` fix: pantry modal sidebar on desktop · widget only shows when items are low · Settings entry point
- `0.19.3` feat: pantry export/import + category grouping + AI categorise button · Staples label (was "Pantry")
- `0.19.4` fix: pantry categories fallback to inferCategory() for uncategorised items · createPortal height fix
- `0.19.5` feat: add recipe ingredients to pantry + pantry access from recipe detail page
- `0.19.6` fix: pantry UI — hide already-added items in checklist · pantry checkmarks on ingredient list · sentence-case normalisation · granular categories (grains, spices, baking split from staples)
- `0.19.7` fix: AI-generated recipe not saving — localStorage now written synchronously in useDropboxSync (before React processes state update) · fix double router.push when modal has onSave · AI bar loading state + clear button centering
- `0.19.8` fix: AI bar clear button centering (Framer Motion transform conflict) · tbsp/tsp abbreviation (recipe detail + cook mode) · &rsquo; apostrophe stripped in ingredient names · non-English cuisine falls back to AI inference
- `0.19.9` feat: fuzzy pantry matching — normalizeForMatch strips prep context (diced, minced, etc.) and comma clauses for comparison · cleanForPantry strips prep before storing · checkmark replaces filled green dot
- `0.19.10` fix: recipe import — stream exits as soon as complete JSON-LD block found (fixes body-embedded JSON-LD e.g. The Modern Proper) · Claude fallback timeout 12s→20s
- `0.19.11` fix: recipe import — Googlebot UA retry when browser fetch yields no JSON-LD (fixes SPA/prerender sites e.g. coop.se)
- `0.19.12` fix: normalise protocol-relative image URLs (//cdn…) to https: — fixes Next.js Image rejection and Cloudinary transform stripping
- `0.19.13` fix: pantry — AI categorise runs on all items · split Staples into Oils & Condiments + Canned & Jars · strip leading unit tokens (dl/tbsp/g) from ingredient matching
- `0.19.14` fix: BUG-008 recurring — RecipeCard now loads Dropbox image for all recipes with heroImageDropboxPath (not just ai-found), matching RecipeHero behaviour
- `0.20.0` F-5 + H-1B: recipe ranking engine (pantry match · favourites · cook history · recency penalty) · "For You" homepage carousel · all existing carousels ranked within their filter
- `0.20.1` feat: pantry categories expanded — Produce split into Fruit + Vegetables · Legumes added · Dried Goods added · Frozen expanded
- `0.20.2` fix: pantry labels — "Dried Goods" → "Dried" · "Other" → "Misc"
- `0.20.3` fix: "berries" / "mixed berries" / singular forms now infer Fruit category
- `0.20.4` fix: pantry items with old "produce" category (pre-v0.20.1) now visible and re-categorised on load — were invisible in modal but still blocking dedup, making them impossible to re-add
- `0.20.5` feat: paste-text import mode — select all + copy from any auth-gated page (Cookidoo, NYT Cooking, etc.), paste into new "Paste" tab in import modal → `/api/recipes/import-text`; extractWithClaude + buildImportResponse extracted to `src/lib/recipeImport.ts`
- `0.20.6` feat: optional source URL field in paste tab — runs parallel supplementary fetch (5s timeout) to grab hero image from OG/JSON-LD even when full page is auth-gated; Claude text extraction + image fetch run in parallel
- `0.20.7` fix: estimateNutrition + estimateTimeSplit switched to Haiku (was Sonnet) — frees ~7s of the 30s Netlify budget so paste-text imports no longer time out before nutrition is estimated · fix: PantryWidget running-low text overflowed on mobile/desktop — truncate on inline span is a no-op, moved to block-level p element
- `0.20.8` feat: deferred nutrition estimation — macros now estimated post-save client-side (same pattern as Thermomix enrichment) via new `/api/recipes/estimate-nutrition` endpoint · import route no longer calls estimateNutrition, saving ~8-10s of Netlify budget for paste imports · chip shows "Estimating…" → "Macros estimated" / "Macros unavailable" live in modal
- `0.20.9` fix: replace enrichment chips with tidy "Metadata" section in review panel — rows for Macros + Thermomix steps with inline status
- `0.20.10` feat: recipe page shows enrichment placeholders — nutrition skeleton + "Preparing Thermomix steps…" while background enrichment is in flight; auto-replaced when data arrives via window custom event; 90s fallback timeout
- `0.20.11` feat: change image — "Change image" in recipe ··· menu opens right-panel picker with current image + 9 Unsplash alternatives; tap to select, saves to Dropbox if connected
- `0.20.12` fix: duplicate import blocked — save button replaced with "View recipe" when duplicate detected by URL or title match
- `0.20.13` fix: "gr" (European gram abbreviation) added to LEADING_UNIT + BARE_UNIT — "gr parmesan cheese" now strips to "parmesan cheese" for pantry matching
- `0.20.14` fix: image picker — versioned Dropbox path on replace (bypasses 4h cache); "From source" option fetches OG image from original recipe URL in parallel with Unsplash; broken image tiles hidden via onError
- `0.20.15` feat: deferred time estimation — show "—" for unknown times, estimate via Haiku post-save, display with "~" prefix · U-24: mic & camera toggles locked with "Coming soon" badge · backlog F-11 Collections, F-12 Ingredient Substitution numbered
- `0.20.16` feat: F-10 bookmarklet — one-click capture from any page; "Save to Cooked" drag link in Paste tab; ?import=paste&url=X query params auto-open modal in paste mode; environment-aware URL via window.location.origin
- `0.20.17` fix: Unsplash search quality — buildImageQuery strips adjective noise + drops "food recipe" suffix; fixes "any" being injected as literal word when cuisine is unclassified; zero-results fallback to cuisine + "food" in image picker
- `0.20.18` fix: bookmarklet — switch from async navigator.clipboard.writeText to synchronous textarea+execCommand copy; eliminates race condition where clipboard was never written before navigation
- `0.20.19` fix: bookmarklet — use window.open (new tab) instead of window.location.href; navigator.clipboard.writeText fires and completes while user switches tabs; execCommand fallback with visible+opacity:0 textarea for browsers without clipboard API
- `0.20.20` fix: bookmarklet — back to execCommand+window.location.href (window.open blocked as popup); textarea positioned at current scroll offset (in viewport) so execCommand copy succeeds
- `0.20.21` fix: ingredient parsing — flatMap recipeIngredient array by \n before parsing; fixes sites (e.g. barefootcontessa.com) that pack all ingredients into one array element
- `0.20.22` fix: bookmarklet — navigator.clipboard.writeText primary path + window.focus()+execCommand fallback; fixes silent copy failure when document loses focus to browser chrome on bookmark click
- `0.20.23` fix: bookmarklet — inject floating "Save to Cooked →" button onto recipe page; clipboard write happens on genuine button click (page-scoped gesture), bypassing Chromium's bookmarklet clipboard restriction; auto-removes after 15s
- `0.20.24` feat: bookmarklet server relay — button click POSTs text to /api/bookmarklet/store (Netlify Blobs, CORS-enabled), navigates with token; Cooked fetches text server-side, pre-fills textarea, auto-triggers import — no clipboard or ⌘V needed
- `0.20.25` fix: bookmarklet button type="button" + e.preventDefault/stopPropagation — untyped button defaults to submit, triggering form submission on sites with wrapping forms (white page in Dia/Chromium)
- `0.20.26` fix: bookmarklet — replace button injection+fetch with native form POST to /api/bookmarklet/submit; form submissions bypass CORS, connect-src CSP, clipboard restrictions; server stores text, redirects to Cooked with token
- `0.20.27` fix: bookmarklet — drop Netlify Blobs relay (500 errors); grab JSON-LD structured data from page instead (compact, recipe-ready); encode in URL param; fall back to innerText.slice(0,4000); direct window.location.href navigation, zero server deps
- `0.20.28` fix: bookmarklet — read URL params from window.location.search directly (not reactive useSearchParams) to prevent race where router.replace clears params before effect reads them
- `0.20.29` fix: bookmarklet — switch to URL hash transport (#bm?...) so payload is never sent to Netlify server; bypasses ~16KB CDN URL limit that was silently dropping the text param; add console.log debug trace at each handoff step
- `0.20.30` feat: Web Share Target — PWA manifest share_target registers Cooked as a share destination; /share route redirects to home with share_url param; ShareHandler opens URL import modal and auto-triggers import; replaces broken bookmarklet for Dia/Chromium
- `0.20.31` fix: remove bookmarklet drag link from Paste tab (Dia/Chromium sandboxes javascript: bookmarks in about:blank — no reliable fix without extension); add flame SVG to PWA manifest icons; F-13 branding backlog entry
- `0.20.32` feat: image picker search bar — type any query to re-search Unsplash; input pre-filled with auto-generated query so user can see and refine it; Enter or button triggers search
- `0.20.33` fix: PWA flame icon — icon.tsx + apple-icon.tsx via next/og ImageResponse replace browser tab "F" favicon; /pwa-icon/[size] edge route serves 192/512 PNGs for manifest; manifest updated to use dynamic icon routes
- `0.20.34` feat: OG image for iMessage/WhatsApp previews — opengraph-image.tsx generates 1200×630 branded image; openGraph + twitter card metadata added to layout
- `0.20.35` fix: add og:site_name — shows "Cooked" label on LinkedIn/Slack previews
- `0.21.0`–`0.21.2` Typography refresh (Texturina + Fraunces) · voice + delight · Divider in recipe detail · equal-height cards · metric/imperial fixes
- `0.21.3` fix: remove redundant sans-serif step label in cook mode (TM panel already shows the label)
- `0.22.0` F-14 AI recipe creation — FlavorGraph TS pairing engine + `/api/flavor/pairings`; "Use what I have" pantry chip + pairing panel; GeneratedRecipeModal (AI badge, Regenerate); example prompts; forceGenerate escape hatch · first-run seed: 12 starter recipes (`src/data/starterRecipes.ts`), merges with existing library on first launch
- `0.23.0` F-9 Shopping List — `/shopping` route + `useShoppingList` (`/shopping-list.json`); "Add to list" on recipe detail (skips pantry items); dedupe by name + sum quantities by unit (within-recipe + across recipes); check-off auto-adds to pantry; manual add; Shopping nav entry (SideNav + BottomNav)
- `0.23.1` feat: larger desktop "Cooked" wordmark · sans-serif Inter → Sofia Sans Semi Condensed (`--font-sans`); OG image font matched
- `0.24.0` feat: Pantry ⇄ Shopping loop — marking a pantry item "low" auto-adds it to the shopping list (`fromPantry`, shows "running low"); checking it off restocks the pantry + clears the low flag (`addItem` clears low on existing); un-marking low removes the unbought line; homepage PantryWidget routes to `/shopping`; new `useKitchen` coordination hook (composes pantry + shopping, avoids circular import)
- `0.25.0` feat: UI/body sans → Alegreya Sans (weights 400/500/700) · recipe card hover action "add to shopping" — adds the recipe's not-in-pantry ingredients to the list in one tap (hooks lifted to RecipeGrid, passed as `onAddToShopping`; per-card sage check feedback)
- `0.25.1` feat: access pantry from the shopping list page (Pantry button → PantryModal)
- `0.25.2` fix: pantry ⚠ low-toggle now updates the UI — was toggling a different `usePantry` instance (via `useKitchen`) than the one rendering; `useDropboxSync` state is per-instance, so the list never re-rendered. Coordination moved inline into `PantryModal` (same instance) + `useShoppingList`; `useKitchen` removed · pantry icon `ShoppingBasket` → `Archive` (distinct from cart) app-wide · removed "n to buy" header label · body scale +1pt (Alegreya Sans x-height)
- `0.25.3` fix: bump body scale to +2pt
- `0.26.0` F-12 Ingredient Substitution (AI) — tap an ingredient row's swap icon (AI-gated, hover-revealed on desktop) → `SubstituteSheet` shows 2–3 Haiku substitutes with ratio + note; recipe context always sent, dietary prefs only when set; read-only. `suggestSubstitutes()` in `recipeEnrichment.ts` + thin `/api/recipes/ingredient-substitutes` route + `onSubstitute` prop on `IngredientList`
- `0.26.1` fix: BBC Food ingredient quantities — dual metric/imperial measures joined by slash (`400ml/14fl oz`, `50g/1¾oz`) broke the quantity regex (qty 0, imperial half leaked into name). `stripDualUnit()` in `parseJsonLd.ts` keeps the metric measure, drops the imperial one · started `RECIPE_SOURCES.md` site-parsing log
- `0.27.0` feat: U-29 Homepage improvements — cross-carousel dedup (priority-ordered single useMemo); "Ready to Cook" carousel (pantry ≥40% match, ≥2 ingredients); sparse-library empty state `GettingStartedSection` (< 5 recipes, Import + Get Inspired CTAs); contextual FeaturedHero label (Tonight's Pick / Lunchtime Pick / This Morning's Pick); `MealTimeSection` gains optional `pantryNames` + `icon` props
- `0.27.1` feat: F-13 Branding & Visual Delight — icon gradient bg + filled flame + inner highlight; recipe card image zoom + shadow-card-lg + y:-6 lift; step circles saffron + dashed connector + step hover; ingredient category ◆ ornament + row hover
- `0.28.2` fix: Cookidoo + NYT Cooking import — URL-tab shows paste-mode guidance; Cookidoo paste preserves TM step notation (`| Varoma | Speed 1`) via `sourceHint` in `extractWithClaude`; detected by URL or inline TM pattern; NYT hint strips step labels + bullet chars
- `0.28.1` fix: JSON-LD parser hardening — `parseServings` extracts first number from descriptive yield strings ("Makes 20", "Cuts into 10 slices" → was 0); `splitInstructionString` handles `recipeInstructions` as HTML string (Food Network); `parseMixedNumber` fixes "1½" → 1.5 (was 1)
- `0.28.0` feat: YouTube import — `isYouTubeUrl` intercept in import route; extracts `shortDescription` from `ytInitialPlayerResponse`; Claude extracts recipe; thumbnail from `maxresdefault.jpg`/`hqdefault.jpg`; graceful fallback to paste-mode suggestion when no recipe signal found
- `0.27.2` fix: BUG-013 blurry homepage thumbnails — carousel `sizes` was 160px but desktop grid renders ~270px (browser picked too-small srcset candidate, upscaled → blur; large variant cached after visiting detail explained "sharp on return") · `FoodImage` gains `dropboxPath` prop (resolves Dropbox original via `useDropboxImage`, prefers it over external URL); all home components pass `heroImageDropboxPath` — BUG-008 class fix applied to home
- `0.29.1` fix: BUG-014 homepage hydration mismatch — three-pronged: (1) `TimeGreeting` renders `" "` until `mounted` (server/client clock differs); (2) `getCurrentMeal()` deferred to `useMemo([mounted])` in `page.tsx`; (3) `isSparse` + all carousel sections gated on `mounted` — root cause was module-level starter-recipe seed in `useUserRecipes.ts` writing localStorage before React's `useState` initializer, so client got 12 recipes / server got 0, causing structural DOM mismatch. `npm run smoke` → 0 hydration warnings.
- `0.29.0` feat: project standards — Wallpaper Test in PRODUCT.md; BACKLOG "Not Implementing" + "Watch Decisions"; CLAUDE.md pre-commit checklist + trigger phrases + day-boundary note + two-audience changelog rule; new `TEST_MATRIX.md` + `AUDIT.md`; user-facing `src/data/changelog.ts` + `WhatsNew` section in Settings (version line now derives from `changelog[0].version`); headless boot smoke test `scripts/smoke-boot.mjs` (puppeteer-core, system Chrome) wired as `npm run smoke` — filters recoverable React hydration warnings (#418–425), fails on fatal errors. Boot test surfaced BUG-014 (homepage greeting hydration mismatch — server vs client clock)
- `0.29.2` feat: shopping list grouped by category (`inferCategory` reuse); per-item "running low" label removed
- `0.29.3` fix: toggles — `overflow-hidden` on track clips thumb within rounded corners; explicit `left-0` on thumb; `shadow-card` → `shadow-sm`
- `0.29.4` fix: Notion import — `isNotionUrl` intercept in import route; `loadPageChunk` internal API (public pages, no auth); block tree → plain text → Claude · `/recipes` hydration mismatch fixed (mounted gate on count + grid, same class as BUG-014)
- `0.29.5` fix: Notion import hero image — first `image` block's `display_source`/`source` URL used when Claude returns none
- `0.32.3` fix: shopping list check-off removes item immediately (add to pantry + filter from list); remove "Clear all" button; simplify ShoppingRow (no checked-state styling)
- `0.30.0` feat: pantry ⇄ shopping category sync — `ShoppingItem.category` added; AI categorise button (PantryModal) sends pantry + shopping names in one `/api/pantry/categorise` call and writes both stores; shopping page resolves category as pantry (live `usePantry` map keyed by `normalizeForMatch`) → item's stored category → `inferCategory` fallback; category travels both ways (`addFromPantry` copies pantry category, check-off passes it to `usePantry.addItem`)

---

## Dropbox sync architecture
3-layer offline-first: `localStorage (instant) → React state → Dropbox (debounced 1500ms)`
- Downloads: once per 15 min per path. Tab switches / navigation do NOT trigger downloads.
- Auth: PKCE OAuth, App folder scope, tokens in localStorage, refresh via `/api/dropbox/refresh`
- `NEXT_PUBLIC_DROPBOX_APP_KEY` baked at build time — requires "Clear cache and deploy" on Netlify to change

### Offline resilience
- Token refresh only clears credentials on HTTP 400/401 (revoked token). A network error while offline returns `null` and keeps tokens intact — the user stays "connected."
- If an upload fails (no token or network error), the file's "recently downloaded" mark is cleared, so the next chance compares with Dropbox again.
- When the connection returns, every mounted hook downloads, merges and uploads (never a plain upload: another device may have written meanwhile). The page is not reloaded.
- Photos: `lib/photoStore` keeps Dropbox photos on the device by path (see 0.48.1).

### Multi-device conflict resolution (merge strategies)
On every download (opening, reconnecting), if both local and remote data exist, `useDropboxSync` calls a per-hook `merge(local, remote)` function instead of blindly overwriting. This preserves data added on any device.

| Hook | Merge strategy |
|------|---------------|
| `useUserRecipes`, `usePantry`, `useShoppingList` | Last-write-wins per `id` (`lib/syncMerge`): `updatedAt` stamps + `deletedAt` tombstones (30-day TTL); un-stamped legacy copies → remote wins; local-only items kept. Shopping additionally collapses same-ingredient duplicates |
| `useRecipeStates` (id = `recipeId`), `useCookingHistory` (id = `cookedAt`), `useFavourites` (id = recipe id) | Same last-write-wins + tombstones via `useSyncedCollection` + `normalize` (`lib/syncNormalize.ts` lifts legacy shapes: favourites were `string[]`). Recipe states use a field resolver (`resolveRecipeState`): `cookedAt` is a set (union minus `uncookedAt`), rating/wantToCook follow the newer copy |
| `DailyTip` seen lines (id = tip id) | Same last-write-wins via `useSyncedCollection` |
| `useCookPlan` cooking times + chosen order (id = recipe id) | Same last-write-wins via `useSyncedCollection` |
| `useTimingLog` corrected step timings (id = recipe id : step texts : step) | Same last-write-wins via `useSyncedCollection` |
| `useSettings` | `mergeSettings`: newest `updatedAt` wins; legacy unstamped → remote wins |

After merging, if the result differs from remote, the merged value is pushed back to Dropbox immediately so all devices converge.

### Image resolution pipeline (`resolveRecipeImage`)
```
1. tryFullResUrl(url)    — strip WordPress -300x200, Cloudinary transforms, ?w=/h= params
2. If URL changed: HEAD-check stripped URL for Content-Type: image/*
   - If not an image (e.g. site header): revert to original URL
3. checkImageQuality(url) — HEAD for Content-Length < 35KB = "low"; non-image Content-Type = "unknown"
4. If quality !== "ok":
   a. HF upscale (if HUGGINGFACE_API_TOKEN set) — swin2SR 2×, preserves original photo
   b. Unsplash search fallback (if UNSPLASH_ACCESS_KEY set) — replaces with stock photo
   c. Keep original with quality: "low" if both unavailable
5. Returns { url, source, quality, resolvedBase64? }
   - resolvedBase64 is set when upscaling was used — caller skips re-fetching the image bytes
```
- HF upscaling only runs in the Settings refresh route (`/api/recipes/refresh-image`), NOT during import — cold-start latency (20-30s) would exceed the Netlify function budget alongside the other parallel AI calls.
- `"unknown"` (HEAD blocked, timed out, or no Content-Length) → keep original URL as-is. Only confirmed `"low"` triggers the fallback chain.

## User recipes
- Slugs prefixed `user-` — guard used throughout the app
- `useUserRecipes.addRecipe` is an upsert (filter by `id`, then prepend)
- Edit/delete: three-dot menu in `RecipeHero`, only for `user-*` slugs
- `ImportRecipeModal`: import (default) and edit (`initialDraft` prop) modes; on save calls `onSave?.(recipe)`
- Photo import: `/api/recipes/import-photo` — POST `{ imageBase64, mimeType }`, returns `{ recipe, heroImageBase64 }`; photo becomes hero image; sets `sourceType: "image"`
- URL import: `/api/recipes/import` — calls Claude Sonnet for nutrition estimation (fiber included)

---

## Recipe import pipeline

### Fetch layer — `fetchPage()` + `streamFetch()`

The fetch layer is the most complex part of the import pipeline. It handles bot-detection, large pages, SPA prerendering, and streaming early-exit.

```
fetchPage(url) — tries up to 3 UA strategies, retries only on HTTP 4xx:
  1. Desktop Chrome UA + Google Referer   (most permissive, defeats most bot-checks)
  2. Desktop Chrome UA (no Referer)
  3. Mobile UA + Google Referer
  On success (HTTP 200): returns HTML immediately, no further retries.
  On HTTP 4xx: tries next strategy. On timeout/5xx: breaks immediately (retry won't help).

streamFetch(url, headers) — streams response with 18s timeout:
  Early-exit conditions (abort and return accumulated HTML):
  1. application/ld+json seen AND a closing </script> follows it
     → a complete JSON-LD block is in the buffer; no need to read further.
     Handles both <head>-embedded JSON-LD (e.g. Waitrose) and late-body JSON-LD
     (e.g. The Modern Proper, where JSON-LD is at byte 200K+ in a 221KB page).
  2. html.length > 600_000  → absolute safety cap, never exceeded in practice.
  The stream reader is cancelled after early-exit to free the connection.
```

**Googlebot prerender fallback** (runs after `fetchPage` if no JSON-LD found):
Some SPAs (e.g. coop.se) serve a JavaScript shell to browser UAs but return fully
prerendered HTML — including complete JSON-LD with ingredients and instructions —
to Googlebot. A second fetch with `Googlebot/2.1` UA is attempted before falling
through to Claude. Only fires when JSON-LD is missing from the first fetch.

**Known site-specific behaviours:**
| Site | Behaviour | Handled by |
|------|-----------|------------|
| Waitrose | JSON-LD in `<head>`, page is 80KB+ | Stream early-exit on `</head>` + JSON-LD |
| The Modern Proper | JSON-LD in `<body>` at byte 200K+ | Stream early-exit on complete JSON-LD block |
| coop.se | SPA — JSON-LD only in Googlebot prerender | Googlebot UA retry |
| Cookidoo | JSON-LD present but `recipeInstructions` empty (JS-rendered) | Claude step extraction, skipThermomix |
| BBC Good Food | Full JSON-LD including nutrition | JSON-LD fast path, nutrition from json-ld |
| Non-English sites | Swedish/French/German/etc. | `looksNonEnglish` → `translateRecipe()` parallel call |

**Protocol-relative image URLs** (`//cdn.example.com/...`):
Some sites (e.g. coop.se) output protocol-relative URLs in JSON-LD. These fail Node.js
`fetch()` and are rejected by Next.js `Image`. `resolveRecipeImage` normalises them to
`https:` before any processing so Cloudinary transform stripping and quality checks work.

### URL import — `POST /api/recipes/import`

```
1. Validate URL (HTTP/HTTPS only)
2. fetchPage(url) — browser UA with streaming early-exit (see Fetch layer above)
3. Try JSON-LD fast path: parseRecipeFromHtml(html, url, id)
   - If no JSON-LD: retry with Googlebot UA (SPA prerender fallback)
   - If JSON-LD found AND steps.length > 0  → finalise(recipe, pageText)
   - If JSON-LD found but steps.length === 0 → Claude extraction for steps; merges steps + times onto JSON-LD metadata
   - If JSON-LD not found after Googlebot retry → Claude full-page extraction
4. Claude fallback (only when ANTHROPIC_API_KEY is set):
   - Guard: if "ingredient" not in page text (multi-language) → return 422 early
   - extractWithClaude(pageText, url, id) — sends stripped text (40k char limit) to Claude Sonnet
   - Prompt asks for a specific JSON schema; buildRecipeFromSchema() normalises output
   - Timeout: 20s (generous — browser fetch is fast due to streaming early-exit)
5. finalise(recipe, pageText) runs in parallel:
   a. resolveRecipeImage(heroImageUrl, title, cuisine, UNSPLASH_ACCESS_KEY)
   b. estimateNutrition(recipe, apiKey)  — only if !r.calories && !r.protein
   c. classifyRecipe(recipe, apiKey, pageText)
   d. estimateTimeSplit — only if both prep+cook are 0 but totalTime > 0
   e. translateRecipe — only if looksNonEnglish(recipe)
   Note: Thermomix enrichment is deferred to client-side post-save (ImportRecipeModal)
6. After parallel calls: fetch heroImageBase64 for Dropbox storage (separate fetch)
7. Returns { recipe, heroImageBase64?, enrichments: { nutrition, nutritionSource, thermomix } }
```

### Photo import — `POST /api/recipes/import-photo`

```
1. Receive { imageBase64, mimeType }
2. Send image to Claude vision (claude-sonnet-4-6) with same JSON schema prompt
3. buildRecipeFromSchema() normalises output; sets imageSource: "photo-import", imageQuality: "ok"
4. Same finalise() parallel enrichment as URL import (no image resolution needed)
```

### Thermomix step generation — `generateThermomixSteps(steps, apiKey)`

```
1. Numbered step list sent to Claude: "1. <instruction>\n2. ..."
2. Claude returns JSON array of steps that CAN use Thermomix:
   [{ stepNumber: 1, speed, tempC, timeSeconds, instruction, label }]
   - stepNumber is 1-indexed, maps to array index via: byIndex = Map(stepNumber-1 → item)
   - tempC can be a number (37–100) or "Varoma" (~115°C for steaming)
   - speed: 0=heat only, 1=stir, 3=mix, 5=blend, 7=chop, 10=crush
3. Original steps are merged: steps.map((s, i) => byIndex.get(i) ? { ...s, thermomix: {...} } : s)
4. Returns null if no steps matched (or API failure), returns updated steps array if ≥1 matched
5. Caller sets thermomixAvailable: true on recipe when non-null result is returned
```

**Key invariant:** step matching is by array index (0-based), not by any ID field. The `stepId` on CookingStep is for UI keying only and is never sent to Claude.

**Failure modes:**
- Claude returns [] (no Thermomix steps found) → `generateThermomixSteps` returns null → `thermomixAdded = false`
- API timeout (24s) or error → function throws; import route's `.catch(() => null)` treats as "not added"; enrich-thermomix route returns 500 (client shows "timed out — try again")
- Steps already describe Thermomix operations (thermomix-recipes.net) → Claude extracts speed/temp/time directly from text; prompt clarified "do not skip pre-adapted steps"

### Nutrition estimation — `estimateNutrition(recipe, apiKey)`

```
- Called only when !r.calories && !r.protein (both falsy)
- Returns all fields: calories, protein, fat, carbs, fiber, sugar, sodium, saturatedFat, cholesterol, transFat
- sodium and cholesterol in mg; all others in g except calories in kcal
- transFat may be decimal (0.1g precision); all others rounded to integer
- Returns {} on any failure (timeout, parse error, API error) — caller treats {} as "not available"
```

### Image resolution — `resolveRecipeImage(rawImageUrl, title, cuisine, unsplashKey)`

```
1. tryFullResUrl(url): strips WordPress -300x200.jpg, Cloudinary transforms, ?w= / ?h= params
2. checkImageQuality(url): HEAD request, Content-Length < 35 000 bytes → "low"
3. If URL was modified by tryFullResUrl, re-check quality on the new URL
4. If quality still "low" AND unsplashKey is set → searchUnsplash(query, key) → imageSource: "unsplash"
5. If no original URL → searchUnsplash → imageSource: "ai-found"
6. Returns { url, source: "scraped"|"unsplash"|"ai-found"|"none", quality: "ok"|"low" }
```

### Enrichments response

```ts
enrichments: {
  nutrition: boolean          // true only if AI estimated macros (not JSON-LD)
  nutritionSource: "ai"       // AI estimated
               | "json-ld"   // already present in page JSON-LD
               | "none"      // not available from either source
  thermomix: boolean          // true if ≥1 step has Thermomix parameters added
}
```

**Chip display logic (ImportRecipeModal):**
```ts
const ns = enrichments.nutritionSource;
const hasMacros = ns === "ai" || ns === "json-ld"
  || (!ns && enrichments.nutrition)   // legacy: older saved enrichments
  || !!(draft?.calories);             // fallback: recipe object has data regardless of enrichments
```

### Common failure modes to watch for

| Symptom | Likely cause |
|---|---|
| "No Thermomix adaptation" on thermomix-specific site | Steps empty in JSON-LD (site uses JS rendering) → Claude fallback extracts them; or genuine timeout → enrich via Settings |
| "Macros unavailable" on BBC Good Food / rich sites | Fixed: `nutritionSource: "json-ld"` now detected correctly |
| Both macros + Thermomix unavailable | Netlify function timeout — `maxDuration = 30` on all AI routes should prevent this |
| "Steps not suitable for Thermomix" in Settings enrichment | Could be genuine (simple recipe) or was a timeout masquerading as 422 — fixed in v0.15.8 (throws vs null) |
| Recipe imports with no steps | Cookidoo-style: JSON-LD has metadata but `recipeInstructions` is client-rendered; Claude full-page extraction handles it |

## Recipe states & history
- `useRecipeStates` — synced to Dropbox `/recipe-states.json`; shape: `{ recipeId, wantToCook, cookedAt[], rating? }`
- `useCookingHistory` — synced to Dropbox `/history.json`; shape: `CookingHistoryEntry { recipeId, cookedAt, notes?, rating? }`
- `unmarkCooked(id)` removes last `cookedAt` entry and clears rating if array becomes empty
- `deleteLastEntry(id)` on `useCookingHistory` removes the most recent history entry

**Day-boundary gotcha:** `cookedAt` / `addedAt` are stored as full ISO UTC timestamps — correct for *ordering*. But any logic that buckets by *local calendar day* (greeting time-of-day, "cooked today", day grouping) must derive the date from the **local clock** (`new Date().getHours()` / `.getDate()`), never `new Date().toISOString().slice(0,10)` — UTC diverges from local time near midnight and mis-buckets the day. Current code is compliant: `useTimeOfDay` uses `getHours()`/`getDate()`. Keep it that way.

---

## Collaboration style
- Present design decisions before implementing non-trivial features.
- User is PM/designer/developer — decision maker on all choices.
- Terse responses. No trailing summaries.
