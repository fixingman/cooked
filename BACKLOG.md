# Cooked — Backlog

> 🔴 Not started · 🟡 In progress · ✅ Shipped

---

## All items

| # | Title | Status | Version |
|---|-------|--------|---------|
| F-1 | Pantry — widget + modal, Dropbox-synced | ✅ Shipped | 0.19.0 |
| F-3 | AI Suggestions & Creation — prompt bar, suggest + generate | ✅ Shipped | 0.17.0 |
| F-4 | Photo import — Claude vision | ✅ Shipped | 0.12.0 |
| F-5 | Recipe ranking engine + "For You" carousel | ✅ Shipped | 0.20.0 |
| F-6 | Auth & User Profiles (Supabase magic link / Google) | 🔴 Not started | — |
| F-7 | Database (Supabase Postgres) — depends on F-6 | 🔴 Not started | — |
| F-8 | Meal Planner — weekly calendar + shopping list | 🔴 Not started | — |
| F-9 | Shopping List — /shopping, add-from-recipe, check→pantry | ✅ Shipped | 0.23.0 |
| F-10 | Bookmarklet / Web Share Target — one-click capture | ✅ Shipped | 0.20.16 |
| F-11 | Collections / Folders — named recipe groups | 🔴 Not started | — |
| F-12 | Ingredient Substitution (AI) — swap icon → Haiku suggestions | ✅ Shipped | 0.26.0 |
| F-20 | Goals (high protein / low carb / lighter): favour recipes, steer AI | ✅ Shipped | 0.40.0 |
| F-19 | Adjust nutrition (more protein, less fat…) from the recipe's nutrition values | ✅ Shipped | 0.39.0 |
| F-12b | Apply a substitute to the recipe (confirm + undo, permanent) | ✅ Shipped | 0.37.0 |
| F-13 | Branding — custom app icon, wordmark, visual delight | ✅ Shipped | 0.27.1 |
| F-14 | AI recipe creation — FlavorGraph pairings, GeneratedRecipeModal | ✅ Shipped | 0.22.0 |
| F-16 | Apple home-hub app — kitchen display companion (curiosity, not urgent) | 🔴 Not started | — |
| F-17 | Refresh imported recipes — manual re-parse of URL imports after parser changes | ✅ Shipped | 0.34.0 |
| F-17b | Refresh with AI re-translate — opt-in for non-English imports (confirmed, one AI call per recipe) | ✅ Shipped | 0.34.0 |
| F-22 | Update a blocked recipe by pasting its text | ✅ Shipped | 0.47.0 |
| F-23 | Fix a wrong step timing by hand + keep a report | ✅ Shipped | 0.48.0 |
| U-33 | Cook mode overhaul — resumable progress, shared ingredient rows, exact matching, timer alerts | ✅ Shipped | 0.33.0 |
| F-18 | Constant-cost offline documents — one shared shell for all user recipes | ✅ Shipped | 0.36.0 |
| F-24 | "Stop sharing": withdraw a shared recipe link; end date or clean-up for old ones (they are kept forever today) | 🔴 Not started | — |
| F-25 | Link Claude: the AI routes are public and paid by the owner's key. Each person links their own Claude Console account instead (Anthropic "Linked billing", beta) and pays for their own use. Not a Pro/Max login: those can't pay in other apps. No API-key field, OpenRouter or private code. Feasible on Netlify (own signing key registered as an inline issuer). Max 10 named testers until published, which needs an own domain and Anthropic's review. Live, and works with a real account. The owner's key is ignored from 0.51.2 | ✅ Shipped | 0.51.2 |
| F-26 | Open Link Claude to everyone: own domain (netlify.app isn't accepted; proven with a DNS record), then Submit for review in the Claude Console. Before that: a "bring my recipes along" step, because browsers keep saved data per address; add the new address in Dropbox and the Claude app (redirect URIs); keep the old address and shared links working. Until then: test users only, max 10, added by email | 🔴 Not started | — |
| F-21 | Browser-side capture for sites that block server fetch (Food Network/Dotdash 402/403) — browser extension / share target; server-side bypass is out of scope | 🟡 In progress | — |
| U-30 | Cooking tip of the day — homepage section | ✅ Shipped | 0.45.0 |
| U-31 | Unified import input — single field, auto-detected mode | ✅ Shipped | 0.44.0 |
| U-32 | Cooking strip — when you are busy, what cooks by itself, faster order | ✅ Shipped | 0.46.0 |
| U-25 | Richer greeting variety — 10–12 per time slot, daily rotation | ✅ Shipped | 0.18.0 |
| U-29 | Homepage improvements — carousels, empty states, sparse-library | ✅ Shipped | 0.27.0 |

---

## Open features

### 🟡 F-15 — Full Offline Mode
**Verification completed 2026-12-14:** see [OFFLINE_AUDIT.md](OFFLINE_AUDIT.md). **Slice 1 shipped (v0.32.8 sync durability, v0.32.9 offline document coverage); remaining work below.**

- **Works in tested Chromium production build:** warmed recipe/cook routes, foreground timer, local pantry/shopping edits, and complete browser restart with local data intact. Warm-session reconnect uploaded the final snapshots.
- **Blockers (both fixed):** ~~saved-but-unvisited recipe cannot open offline~~ (v0.32.9, warm-up + PWA cache config); ~~offline restart + reconnect resurrects checked-off items / reverts pantry flags~~ (v0.32.8, last-write-wins + tombstones).
- **Configuration finding (fixed v0.32.9):** `runtimeCaching` now under `workboxOptions`; emitted `sw.js` verified.
- **Still open:** real iOS standalone test (waiting on a device); recipe photo retention on iOS (warmed images and the Dropbox card-to-hero fallback verified in Chromium after an offline restart); ~~cooking step/timer progress resets on reload~~ (fixed 0.33.0); ~~favourites/history/states/settings sync union/remote-wins~~ (fixed 0.35.0).
- **Deferred:** import/AI queues until this saved-recipe and local-data foundation passes. No queue implementation added during verification.
- **Limits:** synthetic Dropbox transport, desktop Chromium; live Dropbox, actual installed iOS PWA, OS suspension/eviction and remote recipe image availability remain unverified.

### ✅ F-18 — Constant-cost offline documents (shipped 0.36.0)
User recipes are client-rendered from localStorage, so `/recipe?slug=…` and `/recipe/cook?slug=…` are two static shells; the SW cache key ignores the query, so one cached document serves the whole library. Warm-up is 6 static documents per release per device regardless of library size, zero function invocations (was 2 server-rendered requests per recipe). Old `/recipes/[slug]` URLs still work. In-app link taps while offline use plain page loads (BUG-018, fixed in the same release).

### 🟡 F-21 — Browser-side capture for blocked sites
The Web Share Target accepts recipe text selected by the cook and retains the source link when the browser sends it. The import form lets the cook review the selection before sending it to the existing text importer. URL-only shares still use link import, with the Paste fallback on blocked sites. The receiving flow has been verified using a synthetic share payload in Chromium. An unpacked desktop Chrome extension in `extensions/cooked-capture` adds a toolbar button and a selection menu action. Cooked's side shipped in 0.53.0. Its loaded extension worker was tested against the local production build with a simulated menu event. A real right-click test and the mobile share sheet check remain open.

- **Extension setup in Cooked:** When a link import is blocked and the capture extension is not detected, offer a **Set up recipe capture** link for supported desktop browsers. Provide installation instructions and keep **Paste recipe text** available. Confirm that capture works after setup and suppress the install prompt once the extension is detected.

### ✅ F-22 — Update a blocked recipe by pasting (shipped 0.47.0)
Importing a recipe that is already saved offers "Update the saved recipe" with a summary of the changes. Hand edits, name, photo, rating and cooking history stay. Settings → Refresh has "Paste its text" on pages it couldn't re-read.

### ✅ F-23 — Fix a wrong timing, and keep a report of it (shipped 0.48.0)
"Timing off?" by the strip: switch a step between busy and cooks by itself, change its minutes. Saved with the recipe and synced. Each correction goes into a log in the user's own Dropbox (`/timing-log.json`); Settings → AI copies it as text to improve the prompt. Nothing is sent automatically. Which steps depend on each other can't be corrected.

### 🔴 F-16 — Apple home-hub app (curiosity)
Idea parked by the user (Dec 2026): a kitchen-display companion for an Apple home hub, to be developed further once they own the device. Not urgent. Details to be added by the user. Related: real iOS standalone PWA testing is also waiting on a device.

### ✅ F-17 — Refresh imported recipes (shipped 0.34.0)
Saved recipes keep `sourceUrl` but not the raw page, a parser version, or an "edited by user" marker, so parser fixes never reach old imports. Design: stamp `parserVersion` on import, record `editedFields` on manual edits, add a **manual** "Refresh imported recipes" action in Settings (sequential, shows before/after counts, only replaces fields the user hasn't edited, skips photo/paste/AI recipes). Deliberately not automatic: each refresh costs a fetch + possible AI calls per recipe (efficiency rule).

### ✅ F-17b — Refresh non-English imports (shipped 0.34.0)
Non-English pages are listed separately in Refresh; "Translate & refresh…" shows the cost, asks to confirm, then makes one AI call per recipe (`/api/recipes/translate`). The recipe is untouched if the call fails. Also fixed translation truncation/misalignment at import.

### ✅ U-33 — Cook mode overhaul (shipped 0.33.0)
Resumable progress (step + absolute-end-time timer, device-local), shared ingredient row component (honours metric/imperial, groups, optional, pinch/handful), whole-word ingredient matching + "all ingredients" toggle, timer finish alert + timers that survive step changes + Thermomix step timers, zero-step guard, remove dead code.

### ✅ U-31 — Unified Import Input (shipped 0.44.0)
One box for link or text, a Photo button, no mode pills (the button label says what was detected).

### ✅ U-32 — Cooking strip (0.46.0)
One strip by Method and in cook mode; splits only where you work while something cooks. Ingredient matrix dropped (too much space). Live AI timings checked on the 12 starters (0.46.1). **Still to do:** try it on a real phone, and on imported recipes.

### 🔴 F-11 — Collections / Folders
Group recipes into named collections ("Sunday roasts", "Quick weeknight"). A recipe can belong to multiple collections. "Add to collection" from the recipe ··· menu. Dropbox-synced.

### 🔴 F-8 — Meal Planner
**What:** Weekly calendar. Drag recipes into days. Auto-generates a combined shopping list for the week.
**Why later:** High value, high effort. Mobile drag-and-drop is hard. Builds on F-9 Shopping List infrastructure.
**Decisions needed:** 7-day vs rolling week · integration with the shopping list · Dropbox sync shape.

### 🔴 F-6 — Auth & User Profiles
Supabase Auth (magic link or Google). Needed for social features, multi-device without Dropbox, public collection sharing. Not urgent while Dropbox covers persistence.

### 🔴 F-7 — Database
Supabase Postgres. Server-side querying, multi-user, recipe search at scale. **Depends on F-6.**

---

## Open UX / polish

| # | Description | Area | Notes |
|---|-------------|------|-------|

---

## To check on a real device

- **Try the 0.38–0.40 work on a phone**, including nutrition adjust and goals against the real AI (never run live).
- **Install the app on the phone and cook one dish offline** (the iOS standalone test below, never done).

## Audit findings — open (Dec 2026, need a decision)

Found by the Dec 2026 scraper/Thermomix/list audit; verified in code, not yet fixed.

- **Sites that bot-wall Netlify's IPs** (Food Network 403; Dotdash 402) — no fix by design; the app now says so and offers the Paste tab (0.35.0).

## Not Implementing

Explicit rejections — recorded so we don't relitigate them. Reopen only with a new reason.

| Idea | Why not |
|------|---------|
| Quick-bookmark from the recipe card (was U-23) | User: no need (Dec 2026). Bookmarking stays on the recipe page. |
| Microphone / camera switches in Settings (was U-24) | Removed in 0.40.0: they did nothing. Add a permission control with the feature that needs it. |
| Social — comments, follows, shares, public profiles | Cooked is a *private* cooking journal (Principle 7). No social graph until the personal experience is complete. |
| Gamification — streaks, points, badges, challenges | Pulls against "the cook is the hero, not the app" (Principle 1). Attention-seeking, not cooking-serving. |
| Marketplace — premium recipes, subscriptions, ads | Out of scope; would compromise privacy + the personal-tool feel. |
| Real-time collaboration | Multi-user editing is a different product; Dropbox per-user sync covers the personal multi-device need. |
| Restaurant / professional kitchen features | Home cook is the audience. Pro workflows are a different product. |
| Literal paper textures / skeuomorphism — grain, ruled lines, noise overlays, stamp rings | Tried in v0.21.0, reverted as too literal. Warmth comes from type, colour, and motion — not faux materials. |

## Watch Decisions

Choices that need a future check-in once novelty wears off. **Day-14 Wallpaper Test** follow-ups for recently shipped recurring surfaces (see PRODUCT.md → The Wallpaper Test):

| Surface | Decision to revisit | Check |
|---------|--------------------|-------|
| Daily line (U-30) | One fixed line a day between Home rows | Day-14: is it still read, or skipped over? Then: more lines, an "Another", or remove. |
| "Eat at 19:00" (idea, parked Dec 2026) | Pick a time, see when to start (counted back from the total). Not built: the total is already on the page | After cooking with the strip a few times: do you catch yourself counting backwards? If so, build it. |
| Greeting variety (U-25) | 10–12 greetings per slot, daily rotation — does it still feel fresh, or has it become wallpaper? | Day-14: do the greetings still land, or should they pull in real context (what you cooked, what's in the pantry)? |
| Homepage carousels (U-29) | "For You" / "Ready to Cook" / meal-time rails — do they surface genuinely useful picks or the same recipes every visit? | Re-check ranking signal quality once the library is larger; watch for the same 3 recipes always topping "For You". |
| AI suggestion prompt (F-3 / F-14) | Prompt bar + example prompts — do users return to it, or ignore after first try? | Watch usage; if ignored, reconsider placement or whether it earns homepage real estate. |
| Enrichment chips / placeholders | Status chips during deferred enrichment — informative or noise once trusted? | If enrichment is reliable, consider quieting to a single subtle indicator. |

---

## ✅ Shipped log

| Feature | Version |
|---------|---------|
| Full UI prototype — 5 routes, 12 recipes, PWA | 0.1.0 |
| Thermomix cooking mode | 0.2.0 |
| UX polish — favourites, keyboard shortcuts, filters, skeletons | 0.3.0 |
| Multi-select filter chips | 0.4.0 |
| Dropbox file sync — offline-first persistence | 0.5.0 |
| Recipe URL import + sharing | 0.6.0 |
| Edit / delete user recipes | 0.7.0 |
| Attribution + Dropbox image hosting | 0.8.0 |
| Error handling — 404, error boundary, URL validation | 0.8.2 |
| Performance — memo, lazy init, animation cap | 0.8.3 |
| Recipe States — Want to Cook / Has Cooked | 0.9.0 |
| Smart homepage carousels — Phase A | 0.10.0 |
| Wake lock · Web Worker timer · PWA offline cache | 0.10.1–0.10.2 |
| Nutrition panel + AI fill-in on import | 0.10.3 |
| Mark as Cooked + rating + cooking notes | 0.11.0 |
| F-4 Photo import — Claude vision | 0.12.0 |
| Full macro breakdown + undo mark as cooked | 0.12.6–0.12.7 |
| Thermomix steps + macro nutrition on import | 0.13.0 |
| Grouped filter chips — meal time, type, diet | 0.13.1 |
| Extended nutrition panel — sugar, sodium, sat/trans fat, cholesterol | 0.14.0 |
| Image quality pipeline — thumbnail stripping, Unsplash fallback, HF upscaling | 0.15.0 |
| Retroactive Thermomix enrichment in Settings | 0.15.2 |
| Import fetch layer — Chrome UA, retry, streaming early-exit | 0.16.3 |
| Non-English recipe import + translation | 0.16.4 |
| F-3 AI Suggestions & Creation — prompt bar, suggest + generate | 0.17.0 |
| U-25 Richer greeting variety | 0.18.0 |
| F-1 Pantry — homepage widget + modal, Dropbox-synced | 0.19.0 |
| Pantry — export/import, category grouping, AI categorise | 0.19.3 |
| Pantry — add ingredients from recipe detail | 0.19.5 |
| Pantry — fuzzy matching (strips prep context) | 0.19.9 |
| F-5 Recipe ranking engine + "For You" carousel | 0.20.0 |
| Paste-text import — auth-gated sites (Cookidoo, NYT) | 0.20.5 |
| Deferred nutrition + enrichment placeholders on recipe page | 0.20.8–0.20.10 |
| Change-image picker · duplicate-import block | 0.20.11–0.20.12 |
| F-10 Bookmarklet / Web Share Target — one-click capture | 0.20.16–0.20.30 |
| Typography refresh (Texturina + Fraunces) + voice & delight | 0.21.0 |
| F-14 AI recipe creation — FlavorGraph pairings, GeneratedRecipeModal, Regenerate | 0.22.0 |
| First-run seed — 12 starter recipes | 0.22.0 |
| F-9 Shopping List — /shopping, add-from-recipe (skip pantry), dedupe + sum qty, check→pantry | 0.23.0 |
| Pantry ⇄ Shopping loop — low items flow to the list, restock clears low | 0.24.0 |
| UI font → Alegreya Sans · recipe-card "add to shopping" hover · larger wordmark · pantry from shopping list | 0.25.0–0.25.3 |
| F-12 Ingredient Substitution (AI) — tap ingredient → Haiku swaps with ratio notes, dietary-aware, read-only sheet | 0.26.0 |
| U-29 Homepage improvements — cross-carousel dedup, "Ready to Cook" pantry carousel, sparse-library empty state, contextual hero label | 0.27.0 |
| F-13 Branding & Visual Delight — gradient icon + filled flame; card image zoom + deeper shadow; saffron step circles + dashed connector; ingredient ◆ ornament | 0.27.1 |
| BUG-013 fix: blurry homepage thumbnails — correct `sizes`, Dropbox image resolution on all home carousels | 0.27.2 |
| YouTube import — paste video URL, Claude extracts recipe from description, thumbnail auto-fetched | 0.28.0 |
| Cookidoo + NYT Cooking import — paste-mode guidance, TM notation preserved via `sourceHint`, NYT step cleanup | 0.28.2 |
| JSON-LD parser hardening — `parseServings` from descriptive strings, HTML `recipeInstructions`, mixed-number fractions | 0.28.1 |
| Project standards — TEST_MATRIX.md, AUDIT.md, pre-commit checklist, trigger phrases, smoke boot test | 0.29.0 |
| What's New in Settings — `src/data/changelog.ts` user-facing changelog; version line comes from package.json via `lib/version` | 0.29.0 |
| BUG-014 fix: homepage hydration mismatch — `mounted` gate on greeting, carousels, recipe count | 0.29.1 |
| Shopping list grouped by category (`inferCategory` reuse); "running low" per-item label removed | 0.29.2 |
| Settings toggles visual fix — `overflow-hidden` on track clips thumb within rounded corners | 0.29.3 |
| Notion page import — `loadPageChunk` internal API, block tree traversal, hero image from first image block | 0.29.4–0.29.5 |
| Pantry ⇄ Shopping category sync — AI categorise covers both lists, category travels on low-mark and check-off | 0.30.0 |
| Cooking-mode ingredient quantities follow adjusted servings (standard + Thermomix), survive refresh, safe fallbacks for invalid values / unknown yields | 0.32.4 |
| Netlify badge blocked via path-scoped CSP (`script-src-elem`) in `next.config.mjs`, Netlify builds only | 0.32.5 |
| koket.se import fixed — empty cuisine/category arrays no longer crash the JSON-LD path; Swedish decimal commas, units (dl/msk/tsk) and ranges parsed | 0.32.6 |
| Import: empty AI extractions rejected with a paste hint; French/German spoon phrases + link-particle stripping; Thermomix output validated (speed/temp/time ranges); translation no longer fires on English accented words; YouTube description unescape; pantry category migration re-runs after sync | 0.32.7 |
| Offline-safe sync for pantry, shopping list and recipes — edits and deletions survive offline restart + reconnect (last-write-wins + delete markers) | 0.32.8 |
| Saved recipes open + cook offline without a prior visit (background warm-up), 60-day page cache, offline fallback page, versioned-SVG precache fix | 0.32.9 |
| Cook mode overhaul: resumable progress, per-step timers with alerts, units/optional/groups parity, exact ingredient matching, All-ingredients sheet; ingredient + accent-insensitive search; volume-yield fix; warm-up connection gating | 0.33.0 |
| Refresh imported recipes (Settings → Sync): manual, no-AI re-read of URL imports with before/after review; user edits preserved; `PARSER_VERSION` stamp | 0.34.0 |
| Step timers + oven temperatures read from step text (incl. old recipes); Thermomix reverse/Turbo/Dough/accessories + settings read from recipe text, AI guesses labelled; last-write-wins for favourites/history/states/settings; Notion tables + pagination; blocked-site → Paste tab | 0.35.0 |
| Pantry stock follows manual and recipe shopping additions and checkoff, using shared ingredient matching | 0.36.2 |
| Pantry combines matching ingredients during Dropbox sync and keeps the latest stock status. Clearing the low flag removes matching shopping lines | 0.36.3 |
| Home highlight carousel (top picks, swipeable) + desktop floating bottom dock | 0.37.0 |
| Cook-mode ingredient ticks, shopping check-off Undo, shared round tick | 0.38.0 |
| Short recipe share links with account-free Guest view | 0.49.0 |
| Save a shared recipe to your own library, with a Dropbox hint; link ready as soon as you tap Share | 0.50.0 |
| Running low section in Shopping, device recipe photos, and photos and cooking timelines for guest links | 0.52.0 |

## AI cost: cheaper-model trial
Done Dec 2026: tagging is on Haiku 5.5 (v0.43.6). Nutrition and time estimates stay on Haiku 4.5. Not tested: Thermomix steps and recipe extraction, the costliest calls (Sonnet 4.6); try them only if the `[ai]` log lines show the spend matters.
