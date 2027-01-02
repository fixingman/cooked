# Cooked — Backlog

> 🟡 In progress · 🔴 Not started · ⏸ Parked
>
> Open work first; everything finished is in the [shipped log](#-shipped-log), details in `VERSION_HISTORY.md`.

Home recipe card hover feedback shipped in 0.56.2.

Nutrition adjustment offers more ideas without reopening the sheet (0.56.3).

Shopping category sorting and pantry matching shipped in 0.56.5.

## Open

| # | What | Status |
|---|------|--------|
| F-27 | Several pictures for one recipe | 🟡 Built, try with real photos |
| F-28 | Better image search | 🟡 Reliability live check pending |
| F-21 | Recipe capture for sites that block Cooked | 🟡 Nearly done |
| F-15 | Offline on a real iPhone | 🟡 Needs a phone test |
| F-24 | Stop sharing a recipe link | 🔴 |
| F-26 | Open Link Claude to everyone | 🔴 Needs an own domain |
| F-11 | Collections | 🔴 |
| F-8 | Meal planner | 🔴 |
| F-16 | Apple home hub app | ⏸ Until the device is here |
| F-6, F-7 | Accounts and database | ⏸ Dropbox covers it |
| — | "Eat at 19:00" | ⏸ Not needed now |

### 🟡 F-27 — Several pictures for one recipe
Built in 0.57.0: up to five photos read together, cover choice, a missed page added in the review, a second recipe read on request. Left: try it with real book pages and screenshots (two pages, a page without its method, a page with two recipes).

### 🟡 F-28 — Better image search
The picker uses matching Wikipedia articles, Pexels through Pexafy, and Unsplash. Credits stay with selected photos and shared recipes. Pexels search passed a live check on dev. Source lookup and credits checked on dev (0.56.4). Duplicate-photo handling still to check on dev.

### 🟡 F-21 — Recipe capture for blocked sites
Food Network (403) and Dotdash (402) refuse Netlify's servers. Getting around that is out of scope; the cook's own browser sends the text instead. The extension (`extensions/cooked-capture`), shared text and the review step shipped in 0.53.0; since 0.54.0 it uses the link when the page has recipe data (faster, no AI to read it) and the text otherwise. Left:
- The toolbar button works for real (Dec 2026). Still to try: a blocked site (Food Network) and the right-click menu.
- Extension 0.3.1 captures YouTube descriptions and existing captions. Verified on the chocolate cake video in Dia.
- **Set up recipe capture:** when a link import is blocked on a desktop browser that supports it and the extension isn't detected, offer setup with instructions. Keep **Paste recipe text**. Hide the offer once the extension is detected.
- For other people: publish in the Chrome Web Store (developer account needed); until then it is loaded by hand as an unpacked folder.
- Phone share sheet: try on Android. Safari on iPhone doesn't offer web apps as share targets, so there it stays Paste.

### 🟡 F-15 — Offline on a real iPhone
Built and tested in desktop Chromium with a pretend Dropbox ([OFFLINE_AUDIT.md](OFFLINE_AUDIT.md)). Left: install the app on the phone, cook one dish offline, and see whether iOS keeps the photos after some days. Queued imports and AI requests while offline: only after this passes.

### 🔴 F-24 — Stop sharing
Withdraw a shared recipe link; an end date or clean-up for old ones. Today they are kept forever.

### 🔴 F-26 — Open Link Claude to everyone
Until then: test users only, max 10, added by email in the Claude Console.
1. Own domain (netlify.app isn't accepted), proven with a DNS record.
2. Add the new address in Dropbox and in the Claude app (redirect URIs).
3. "Bring my recipes along": browsers keep saved data per address. With Dropbox, connecting on the new address brings it back; without it, a move step is needed.
4. Keep the old address and shared links working.
5. Submit for review in the Claude Console.

### 🔴 F-11 — Collections
Named groups ("Sunday roasts"); a recipe can be in several. "Add to collection" in the recipe ··· menu. Synced with Dropbox.

### 🔴 F-8 — Meal planner
A week of recipes and one combined shopping list. High value, high effort; dragging on a phone is hard. To decide: 7-day or rolling week, how it joins the shopping list, sync shape.

### ⏸ F-16 — Apple home hub app
Kitchen display companion. May need a native app; decide when the user has the device.

### ⏸ F-6, F-7 — Accounts and database
Supabase login, then Postgres. Only for things Dropbox can't do (public collections, search across users).

### ⏸ "Eat at 19:00"
Pick a time, see when to start. Parked by the user again Dec 2026; the total is already on the page.

## To check on the phone
- Nutrition adjust and goals with the real AI (never run live).
- The cooking strip (U-32) on imported recipes.

## To decide after some use

| What | Question |
|------|----------|
| Home rows (U-29) | Useful picks, or the same recipes on every visit? Look again once the library is larger. |
| AI prompt on Home (F-3 / F-14) | Used again after the first try? If not, move or remove it. |
| Status chips after an import | Still informative, or noise? |

Decided Dec 2026: the daily tip is read and the greetings are good, both stay as they are.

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
| U-33 Cook mode overhaul: resumable progress, per-step timers with alerts, units/optional/groups parity, exact ingredient matching, All-ingredients sheet; ingredient + accent-insensitive search; volume-yield fix; warm-up connection gating | 0.33.0 |
| F-17 / F-17b Refresh imported recipes (Settings → Sync): manual, no-AI re-read of URL imports with before/after review; user edits preserved; `PARSER_VERSION` stamp | 0.34.0 |
| Step timers + oven temperatures read from step text (incl. old recipes); Thermomix reverse/Turbo/Dough/accessories + settings read from recipe text, AI guesses labelled; last-write-wins for favourites/history/states/settings; Notion tables + pagination; blocked-site → Paste tab | 0.35.0 |
| Pantry stock follows manual and recipe shopping additions and checkoff, using shared ingredient matching | 0.36.2 |
| Pantry combines matching ingredients during Dropbox sync and keeps the latest stock status. Clearing the low flag removes matching shopping lines | 0.36.3 |
| Home highlight carousel (top picks, swipeable) + desktop floating bottom dock | 0.37.0 |
| Cook-mode ingredient ticks, shopping check-off Undo, shared round tick | 0.38.0 |
| Short recipe share links with account-free Guest view | 0.49.0 |
| Save a shared recipe to your own library, with a Dropbox hint; link ready as soon as you tap Share | 0.50.0 |
| Running low section in Shopping, device recipe photos, and photos and cooking timelines for guest links | 0.52.0 |
| F-18 Constant-cost offline: one shared page for all saved recipes | 0.36.0 |
| F-12b Apply a substitute to the recipe (confirm + undo) | 0.37.0 |
| F-19 Adjust nutrition (more protein, less fat…) from the recipe's values | 0.39.0 |
| F-20 Goals (high protein / low carb / lighter): favour recipes, steer AI | 0.40.0 |
| U-31 One import box for link or text, Photo button | 0.44.0 |
| U-30 Cooking tip of the day | 0.45.0 |
| U-32 Cooking strip: when you are busy, what cooks by itself, faster order | 0.46.0 |
| F-22 Update a saved recipe by pasting its text | 0.47.0 |
| F-23 Fix a wrong step timing + a log of corrections in the user's Dropbox | 0.48.0 |
| F-25 Link Claude: each person pays for their own AI use | 0.51.0–0.51.2 |
| F-21 Recipe capture: Chrome extension + shared text (remaining work above) | 0.53.0 |
| Recipe photos fetched ahead; nutrition values fit on phones | 0.53.1 |
| Photo imports keep the page's tips; suggested method; real reason when Claude refuses | 0.55.0 |
| Extension prefers the link; see-through desktop title bar; imports without flashes, text imports with one AI request | 0.54.0 |

## AI cost: cheaper-model trial
Done Dec 2026: tagging is on Haiku 5.5 (v0.43.6). Nutrition and time estimates stay on Haiku 4.5. Recipe text extraction switches to Haiku 5.5 in v0.54.2. Live accuracy still needs a check. From v0.54.3, pantry categorization, standalone translation, quick ideas and saved recipe suggestions use Haiku 5.5. Photo imports, full recipe creation and Thermomix adaptation use Sonnet 5.5 (v0.54.5; 5.6 can't turn thinking off).
