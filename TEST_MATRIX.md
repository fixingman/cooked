# Cooked — Test Matrix

> Living coverage map. Update when behaviour changes. Marks: ✅ passing · ❌ failing · ⚠️ untested / manual-only.
> Automated coverage lives in `src/__tests__/` (vitest unit) + `scripts/smoke-boot.mjs` (headless boot). Everything else is manual until noted.

---

## Core loop

| Flow | Coverage | Status | Notes |
|------|----------|--------|-------|
| URL import (JSON-LD fast path) | manual | ⚠️ | Parser unit-tested; full route manual |
| URL import (Claude fallback, no JSON-LD) | manual | ⚠️ | |
| Paste-text import | manual | ⚠️ | Auth-gated sites (Cookidoo, NYT) |
| Photo import (Claude vision) | unit (`photoImport`) + manual | ⚠️ real answers by hand | v0.55.0 |
| No method → suggested method, marked; Claude's refusals named | unit + browser smoke | ✅ (v0.55.0) | `photoImport.test.ts`, `claudeLink.test.ts`, `scripts/smoke-cook.mjs` |
| YouTube import | unit (`isYouTubeUrl`, `extractVideoId`) | ✅ | Route itself manual |
| Cook mode — step nav, timer, swipe | unit + browser | ✅ (v0.33.0) | `src/__tests__/cookMode.test.ts` + headless Chromium script (resume after reload, timer persisted with absolute end time, other-step timer strip + alert, finish clears session). Swipe + audible chime/vibration still manual. |
| Cook mode — ingredient matching / units / groups / optional | unit + browser | ✅ (v0.33.0) | Ambiguous "oil" → no chip; imperial 454 g → 1 lb; All-ingredients sheet |
| Apply ingredient substitute (confirm, persist, undo, cook-mode alias) | unit + browser | ✅ (v0.37.0) | Substitutes API mocked in the browser run; real AI suggestions untested here |
| Cook mode — recipe with no steps | browser | ✅ (v0.33.0) | Explanation page; Start bar hidden |
| Step timers/temperatures from text (EN/sv/de, °F, ranges) | unit + browser | ✅ (v0.35.0) | Old recipes get them at runtime |
| Thermomix notation parsing + reconcile + sanitize | unit | ✅ (v0.35.0) | Real Cookidoo pastes not exercised |
| Thermomix cook mode — chips, inferred note, bowl heading | browser | ✅ (v0.35.0) | |
| Favourites/states/history/settings last-write-wins | unit + browser (single device) | ⚠️ (v0.35.0) | Two-device convergence verified at merge-function level only |
| Notion tables / numbering / pagination | unit (mocked API) | ⚠️ (v0.35.0) | Needs a real long public Notion page |
| Blocked or login-only link → paste the text, link kept as source | headless (mocked) | ✅ (v0.44.0) | |
| Import box: link vs text detection | unit (`detectImport`) | ✅ (v0.44.0) | |
| Photo import with a large phone photo / HEIC | manual | ⚠️ not on a real phone | |
| Recipe search — accents + ingredients | unit | ✅ (v0.33.0) | |
| Claude account — link, bill, refuse, unlink; other saved data unchanged | unit + browser (pretend Claude) | ✅ (v0.51.0) | Linked and billed once with a real account on dev; real unlink and spend limit not tried |
| Refresh imported recipes — plan/merge rules | unit | ✅ (v0.34.0) | Edited fields preserved, Thermomix carry-over, nutrition fill-only, non-English skip |
| Boot smoke — `/`, `/recipes`, `/settings`, hydration warnings fatal | script | ✅ (v0.34.0) | `npm run smoke` |
| Flows — quick back, quick tabs, short connection drop: no reloads | script + unit (`tapGuard`) | ✅ (v0.48.1) | `scripts/smoke-flows.mjs`, part of `npm run smoke` and CI |
| Cooking every starter recipe on three screens; timers; finishing | script | ✅ (v0.48.3) | `scripts/smoke-cook.mjs`, part of `npm run smoke` and CI |
| Save a shared recipe (new visitor, already saved, deleted before, starter); link reuse | unit + browser smoke | ✅ (v0.50.0) | `saveShared.test.ts`, `scripts/smoke-flows.mjs`. Connecting real Dropbox from the notice not tested. |
| Recipe text from the Chrome extension or share sheet waits in the import form | unit + browser smoke | ✅ (v0.53.0) | `sharedImport.test.ts`, `scripts/smoke-flows.mjs` (the extension's code with a pretend `chrome`). Real click in Chrome and phone share sheet not tried |
| Photos on the device before they are needed; large photo never holds up Home or a recipe | unit + browser smoke | ✅ (v0.53.1) | `photoStore.test.ts`, `scripts/smoke-flows.mjs`; real iPhone not measured |
| Nutrition values fit their boxes at 320 and 390 px | browser smoke | ✅ (v0.53.1) | `scripts/smoke-cook.mjs` |
| Saving an import: window stays until the recipe is there, Home holds still, no empty page | browser smoke | ✅ (v0.54.0) | `scripts/smoke-cook.mjs` |
| Home holds still behind a window while Dropbox data arrives, catches up after | browser smoke | ✅ (v0.54.0) | `scripts/smoke-flows.mjs` |
| Extension: link when the page has recipe data, text when the site refuses | browser smoke | ✅ (v0.54.0) | `scripts/smoke-flows.mjs`, the extension's code in a real page |
| Desktop title bar: photo and windows reach the top edge, controls stay clear | browser smoke | ✅ (v0.54.0) | `scripts/smoke-flows.mjs` imitates it; real installed window to be checked by eye |
| Text import asks the AI once | unit | ✅ (v0.54.0) | `extractWithClaude.test.ts`; real answers and speed to be checked with a linked account |
| Share recipe with a guest and reopen the same link | API test + browser smoke | ✅ | Separate browser profiles, real share routes and Netlify SDK, local Blob endpoint. Live Netlify verification pending. |
| Recipe cards with long names and times, 320 and 390 px | script | ✅ (v0.48.5) | `scripts/smoke-cook.mjs` |
| Recipe card: tap anywhere opens it (touch); cart button with a mouse | script | ✅ (v0.48.5) | `scripts/smoke-cook.mjs` |
| Several photos as one recipe: limit, cover, added page (also failing), second recipe after saving | unit + script (AI made up) | ✅ (v0.57.0) | `photoImport.test.ts`, `scripts/smoke-cook.mjs`; real Claude answers not tried |
| Paste update with Undo; timing correction, log, late AI answer | script (AI made up) | ✅ (v0.48.3) | `scripts/smoke-cook.mjs` |
| Dropbox photos — one download, no swap, no placeholder on return, shown without Dropbox | script + unit (`photoStore`) | ✅ (v0.48.1) | Pretend Dropbox; iPhone storage limits not tried |
| Refresh — opt-in translate (confirm, one call/recipe, failure leaves recipe unchanged) | unit + browser (translate endpoint intercepted) | ⚠️ (v0.34.0) | Live Claude translation not exercised — check on deployed dev |
| translateRecipe — length/type validation, token scaling | unit | ✅ (v0.34.0) | |
| Refresh imported recipes — Settings flow | browser (local fixture page) | ✅ (v0.34.0) | Check → review → Apply; unreachable page left unstamped; photo import ignored. Real third-party sites not exercised (bot walls). |
| Update a saved recipe from a pasted import (import box + Settings → Refresh) | unit + browser (import mocked) | ✅ (v0.47.0) | Undo restores the old version; same name without a link can update or save separately (v0.48.0). Hand edits, name, times, rating, history kept; nothing offered when unchanged or untranslated. Real blocked site not exercised |
| Correct a step timing + log + copy from Settings | unit + browser (AI mocked) | ✅ (v0.48.0) | Survives reopening, a late AI answer and a newer copy from another device (unit); taking it back clears the log. Real two-device sync not exercised |
| Cook mode — adjusted servings | unit + browser verification | ✅ | v0.32.4: standard and Thermomix entry links, refresh, fractional/doubled amounts, invalid URL fallback, 20→1 reduction, unknown yield. Browser check: `.context/check-cooking-servings.mjs` (local, gitignored). |
| Mark as cooked + rating + notes | manual | ⚠️ | |
| Undo mark as cooked | manual | ⚠️ | |
| Edit user recipe | manual | ⚠️ | `user-*` slugs only |
| Delete a recipe: gone at once, Undo on the recipes page restores all of it, delete reaches Dropbox | browser smoke | ✅ (v0.55.1) | `scripts/smoke-flows.mjs`; offline tried by hand in headless Chrome |

## Parser / extraction (unit — `src/__tests__/smoke.test.ts`)

| Behaviour | Status |
|-----------|--------|
| `parseServings` — descriptive yields ("Makes 20", "Cuts into 10 slices") | ✅ |
| `parseMixedNumber` — unicode + ascii fractions | ✅ |
| `splitInstructionString` — HTML / numbered / Step-prefix / fallback | ✅ |
| `parseRecipeFromHtml` — `@graph` unwrapping | ✅ |
| flatMap `\n`-delimited single-string ingredients | ✅ |
| `mapDietaryTags` — schema.org URL + plain + array | ✅ |

Serving-scale regression tests in `src/__tests__/servings.test.ts` cover missing/malformed/non-positive/non-finite overrides, invalid recipe yields, ratio overflow/underflow, reductions below 0.1, and fractional quantity formatting.

## Sync edge cases (`useDropboxSync` + per-hook merge)

| Case | Status | Notes |
|------|--------|-------|
| Offline create → localStorage persists | ⚠️ | |
| Reconnect merges with another device's changes (`window.online`) | ✅ (v0.48.1) | `smoke-flows.mjs`, pretend Dropbox; real two devices not tried |
| Token refresh: network error keeps tokens (only 400/401 clears) | ⚠️ | |
| Merge — recipes by ID | ✅ (v0.38.3) | Unit: stable import id, hand edits kept over a re-import, repeated id collapsed |
| Merge — recipe-states union `cookedAt`, OR `wantToCook`, first non-null rating | ⚠️ | |
| Merge — history union by `cookedAt` ISO, sorted | ⚠️ | |
| Merge — favourites set-union | ⚠️ | |
| Recipe import during delayed Dropbox download | ⚠️ | Check now derives from the live library (v0.38.3); delayed download not re-run in browser. Same page blocked / same name allowed verified in headless Chromium |
| Fresh-device seed after starter deletion/replacement | ⚠️ | Unit-tested filter (v0.38.3); not run against Dropbox |
| Other two-device races / stale-data-on-restore | ⚠️ | Remaining flows untested; Dropbox never tested live. |

## UI states

| State | Status | Notes |
|-------|--------|-------|
| Empty library | ⚠️ | |
| Sparse library (<5) → GettingStartedSection | ⚠️ | |
| Loading skeletons | ⚠️ | |
| Enrichment-in-flight placeholders (nutrition / Thermomix) | ⚠️ | 90s fallback timeout |
| Error boundary / 404 | ⚠️ | |
| Home highlight carousel: arrows/Enter, sideways swipe, vertical swipe scrolls, idle draws nothing | ✅ (v0.37.0) | Headless Chromium, SwiftShader; not a real device |
| Highlight fallback to single card (no WebGL2, reduced motion) | ✅ (v0.37.0) | A failing photo is dropped from the row |
| Highlight with Dropbox-only photos | ⚠️ | Needs a connected account |
| Desktop dock vs Start-cooking bar | ✅ (v0.37.0) | Home + recipe page checked |
| Cook-mode ingredient ticks: persist over reload, Hide done, no step change | ✅ (v0.38.0) | Headless Chromium |
| Nutrition adjust: apply, persist, Restore original, Undo | ✅ (v0.39.0) | Phone-sized headless Chromium, mocked model; live model not tried |
| Shopping check-off Undo restores line + pantry stock (low / new) | ✅ (v0.38.0) | Local only; not across two devices |
| Boot / hydration (homepage greeting + recipes grid render) | smoke-boot | ✅ once `npm run smoke` wired |

## Enrichment (deferred, post-save)

| Path | Status | Notes |
|------|--------|-------|
| Nutrition estimate — success | ⚠️ | Haiku |
| Nutrition estimate — timeout/failure → "Macros unavailable" | ⚠️ | |
| Thermomix steps — success | ⚠️ | |
| Thermomix steps — no match → "not suitable" vs genuine timeout | ⚠️ | BUG-007 class |
| Time split — success / unknown "—" | ⚠️ | |

## Accessibility / motion

| Check | Status | Notes |
|-------|--------|-------|
| `prefers-reduced-motion` caps all animation to 0.01ms | ⚠️ | CSS override exists |
| Tap targets ≥ 44px | ⚠️ | |
| Hover-only affordances have a touch path (card actions) | ⚠️ | Principle #9 red flag |

## Cooking strip (0.46.0)

| Check | Status | Notes |
|-------|--------|-------|
| Schedules respect what each step needs; one cook, one bowl | ✅ | `cookPlan.test.ts`, all starters |
| Asked once; AI off = no call; unusable answer not repeated | ✅ | Headless Chrome, mocked reply |
| Order stays put when the timing arrives; Original remembered | ✅ | Headless Chrome |
| Phone 320/390 and desktop layout, slide to read | ✅ | Headless Chrome, not a real phone |
| Quality of live AI timings | ✅ | 12 starters on dev (0.46.1); imported recipes not checked |

---

### How to extend coverage
- Parser/pure-function behaviour → add to `src/__tests__/` (vitest), name the test after the bug/behaviour.
- Boot / render regressions → `scripts/smoke-boot.mjs` already guards homepage + recipes grid; add routes there. Bugs found by using the app (navigation, connection, photos, sync) → a check in `scripts/smoke-flows.mjs`.
- Sync + multi-device → currently manual; the two-device race is the most valuable thing to automate next.

## F-15 offline baseline — 2026-12-14

Production Chromium with active service worker, synthetic Dropbox, server stopped during offline checks. Full details and rerun instructions: [OFFLINE_AUDIT.md](OFFLINE_AUDIT.md).

| Scenario | Status | Observed result |
|---|---|---|
| Warmed recipe/cook routes offline | ✅ | Ingredients, scaling, step navigation and foreground timer work |
| In-app link tap offline (card → never-opened recipe) | ✅ (v0.36.0) | BUG-018: `useOfflineLinks` turns taps into page loads from the SW cache. Back/forward across online client navs and offline hard navs ✅ (headless Chromium); lie-fi ✅ (v0.36.1: dead server and hanging network both open the cached page) |
| Saved but unopened recipe offline | ✅ (v0.32.9, constant-cost shells v0.36.0) | Was ❌. Two static shells `/recipe`, `/recipe/cook` (query ignored by cache key) serve every recipe; verified detail, cook with unseen `?servings`/`tm` queries, and offline fallback page |
| Pantry/shopping UI edits offline | ✅ | Adds, check-off, pantry low toggle stored locally |
| Full browser restart offline | ✅ | Warmed routes open; local JSON preserved exactly |
| Warm-session reconnect | ✅ | Final snapshots reached mock cloud in tested run |
| Reconnect following offline restart | ✅ (v0.32.8) | Was ❌. Last-write-wins + tombstones: Milk/Rice stay removed/cleared, additions from both sides survive |
| Cook progress after reload | ✅ (v0.33.0) | Was ❌. Step + timers resume (`cooked-cook-sessions`) |
| Versioned pantry SVG first opened offline | ✅ (v0.32.9) | Was ❌. `ignoreURLParametersMatching` now ignores `v` |
| Installed iOS PWA / live Dropbox / OS suspension | ⚠️ | Not exercised by this desktop characterization |
