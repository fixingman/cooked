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
- Why older code is the way it is (releases before the latest few): **`VERSION_HISTORY.md`**
- Always update MEMORY.md and BACKLOG.md when shipping a feature or changing architecture.

---

## Stack
Next.js 14 App Router · TypeScript · Tailwind CSS · Framer Motion · Netlify · Dropbox PKCE sync

---

## Version bump — MANDATORY on every commit to main

`npm run bump -- <major|minor|patch> "Note for the cook"` sets all of these; `release.test.ts` fails if they differ:
1. `package.json` → `"version": "A.B.C"` (and the two `version` fields in `package-lock.json`)
2. `src/data/changelog.ts` → newest entry's `version` (What's New in Settings)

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
1. Version raised with `npm run bump`
2. `npm run check` passes (tsc + lint + vitest)
3. `npm run smoke` passes (headless boot + flows — catches render/hydration crashes, page reloads, photo and sync regressions vitest can't). A bug found while using the app gets a check in `scripts/smoke-flows.mjs` (moving around, photos, sync) or `scripts/smoke-cook.mjs` (cooking, importing)
4. No stray `console.log`, no hardcoded test values
5. MEMORY.md / BACKLOG.md / BUGS.md updated if behaviour changed
5b. Parser output changed (parseJsonLd / recipeImport)? Bump `PARSER_VERSION` in `src/lib/parserVersion.ts` so old imports become refreshable
6. User-facing release → `src/data/changelog.ts` entry added; dev detail → Version history below

**Behavioural trigger phrases** (user shorthand → action):
- *"review what I've done"* → run the Before-every-commit checklist top to bottom and report.
- *"do housekeeping"* → update affected docs + both changelogs; archive BUGS.md; move old Version history entries to `VERSION_HISTORY.md`.
- *"run the Wallpaper Test"* → evaluate the named recurring surface against PRODUCT.md's day-14 criterion.
- *"push"* with no branch named → push to `dev`, never `main`.

Trigger phrases are **shortcuts to invoke a routine on demand** — not preconditions. The pre-commit checklist, doc sync, and correct-branch discipline run automatically on every relevant action without being asked.

**CI:** `.github/workflows/ci.yml` runs `npm run check` and `npm run smoke` on every push/PR to `dev` and `main`. It does not replace the local checklist (headless offline/sync harnesses are not in CI) — a red run on `main` is a stop-and-fix signal.

**Order for `main`:** only when the user says so, and only a commit whose CI on `dev` is green. Netlify publishes `main` at once, without waiting for CI. Push `dev`, wait for green, then `git push origin <sha>:main`, and check the live site shows the new version.

**Committing and pushing are human-gated.** Run the checklist and prepare the commit, but wait for the user to say so before `git commit` or `git push`. Exception: if the user explicitly says "commit and push" or equivalent, proceed.

**Version history:**
- `0.50.0` feat: save a shared recipe; sharing without the extra step. Guest page: "Save to my recipes" (was a link to Home) → `lib/saveShared` writes straight to `cooked-user-recipes` and does a full load of `/recipe`; "Open in my recipes" when `findDuplicate` matches. The guest page must not import the library hooks (`useUserRecipes` seeds a library on import). Same share → same id on every device (`stableImportId`, or name + ingredients without a link). `SavedNotice` shows once (sessionStorage) and, without Dropbox, says the recipe is only in this browser and offers Connect; `connect(returnTo)` brings you back to the recipe. Share window: the link is made on opening; `lib/shareLinks` keeps it per recipe in localStorage (`cooked-share-links`, not synced), so an unchanged recipe reuses it and a changed one gets a new link. Links still can't be withdrawn.
- `0.49.0` feat: short recipe share links backed by Netlify Blobs. Guest view reuses recipe details and has a link to start a local cookbook. Snapshots exclude private photos, notes and library identifiers. Browser smoke exercises creation and repeated guest reads through the API with a local Blob endpoint.
- `0.48.5` fix: `RecipeCard` grid on phones. `pb-2.5` sat on the `line-clamp-2` title, so the top of the third line showed in the padding (keep padding off clamped text); the time wrapped because the badge was full size (`Badge small`; the Home cards asked for it through `className`, which never won over `text-label`/`px-2.5` because `cn` is plain clsx). The time never wraps; the badge drops below if there is no room. Names get three lines. New Tailwind variant `mouse:` (`hover: hover` and `pointer: fine`): phones keep `:hover` after a tap, which left cards orange, and the hover-only cart button was an invisible tap target on the photo; it is now `hidden mouse:block`. Checked by `smoke-cook.mjs`.
- `0.48.4` fix: Thermomix time/temp/speed boxes (`StatBadge`) broke "11 min" over two lines at 320 px, and longer values on wider phones; values no longer wrap, the row of boxes does. Checked by `smoke-cook.mjs`.
- `0.48.3` chore: release and test workflow. `scripts/smoke-cook.mjs` (run by `npm run smoke`): every starter recipe plus a 1-step and a 30-step one cooked through on three screens (nothing off screen, instruction visible), timers and finishing, paste update with Undo, timing correction. `npm run bump` sets the version everywhere; `release.test.ts` fails if the places differ or this list passes ten entries. `APP_VERSION` (`lib/version`, from package.json at build time) replaces `changelog[0].version`, which put all release notes (~8 KB gzipped) on every page. Version history before 0.46.1 moved to `VERSION_HISTORY.md`. Found by the new checks: with ~30+ blocks `TimeStrip` ran off the screen (9 px minimum each) and labels were cut because their width ignored those minimums; `blockWidths` works out the real widths. Very long words in a step now wrap.
- `0.48.2` chore: faster CI. The npm cache was keyed on `package-lock.json`, whose own version changes every release, so it never matched on a new version: `npm ci` took ~70 s of ~2.5 min and stored another 227 MB each time. `.github/actions/install` caches `node_modules` keyed on the lockfile without the app's version; `.next/cache` is kept between runs (local build 38 → 19 s). Actions updated (checkout v7, setup-node v7, cache v6). CI stays on Node 20 because Netlify does (`netlify.toml`); change both together.
- `0.48.1` fix: navigation, photos, reconnecting. (1) `useOfflineLinks` compared the address only once, 4.5 s after a tap, so tap → back (or tab → tab → same tab) hard-loaded the page just left; `lib/tapGuard.watchTap` notices any change, and a new tap or popstate ends it. (2) next-pwa `reloadOnOnline: false`: it reloaded the page after every short drop. The reload had hidden a data loss: the "online" handler uploaded this device's copy without merging, over another device's changes. `useDropboxSync` now has one `reconcile` (download, merge, upload if different) for opening and for reconnecting (again after 5 s); a failed upload clears the path's 15-min mark, so the next mount catches up even if the component is gone (replaces `pendingRef`); hooks sharing a file share one download; a debounced upload sends the current value, not the one from 1.5 s ago. `~offline` still reloads itself (`RetryWhenOnline`). (3) `lib/photoStore`: Dropbox photos are kept in Cache Storage (`cooked-photos`) by path at 750 or 1200 px and used as `blob:` URLs. Before, each 4-hourly temporary link was a new photo to every cache. Max 4 downloads at once, only near the screen, unused ones pruned 20 s after opening. `useDropboxImage(path, size, enabled)` returns `{url, pending}`: a placeholder while pending (max 4 s), then the external photo, never a swap on screen. `FoodImage` skips the fade for photos already shown this visit; pass it `dropboxPath`, not a resolved link. A path's photo must never change: write a new path (`uploadBinary` forgets the old copy as a safety net). (4) `scripts/smoke-flows.mjs`, run by `npm run smoke` and CI: five flows in Chrome with a pretend Dropbox; all five fail on 0.48.0. Not tested: real Dropbox, a real phone.
- `0.48.0` feat: F-23 timing corrections. "Timing off?" under the strip → `TimingSheet` (busy / cooks by itself, minutes per step; in the Thermomix version, steps with machine settings are not editable). `useCookPlan.fix` stores corrected `facts` with `fixed`, `was` (facts before the first correction) and `source` in `/cook-plans.json`; an AI answer never overwrites them (`answer`, and `resolvePlan` on sync); `fixed: false` = taken back. Editing the steps still drops them (new `planKey`). Every corrected step is logged in `/timing-log.json` (`lib/timingLog`, `useTimingLog`: step text, source ai/starter/text, was, now, app version), kept when the recipe is edited or deleted, removed when the correction is taken back. Settings → AI → Timing fixes copies it as text; nothing is sent. No AI calls. If a correction makes a faster order possible, it is offered, not switched to. Also F-22 gaps. (1) Undo after "Update the saved recipe": `lib/pendingUndo` (in memory, taken once) hands the previous fields to the recipe page, which shows its usual 7 s toast; `parserVersion` is restored too, so Refresh offers the recipe again. The toast timer is now an effect on `swapUndo`. (2) Text without a link whose name matches a saved recipe but whose ingredients don't gets "Update that one instead" (and "Save as a separate recipe" to go back); not for AI-created recipes, nor when both have a (different) link. `updateOf` is now looked up live by id.
- `0.47.0` feat: F-22 update a saved recipe from a new import. When the import review finds a duplicate, `freshFromDraft` + `planRefresh` (same rules as Settings → Refresh) show what would change and offer "Update the saved recipe". Name, photo, tags, times, rating, history and `editedFields` stay; times are never taken from a draft (imports fill missing ones with a guess). Not offered when the translation failed or ingredients/steps are empty. Failed rows in Settings → Refresh have "Paste its text" (`ImportRecipeModal` `updateOf`, so the target is known even if title and ingredients differ). `planRefresh` now also keeps servings when the ingredients are hand-edited (amounts belong to the servings), and says "reworded" when the count is the same. No AI call beyond the import itself. Checked in headless Chrome with a mocked import; not with a real blocked site.
- `0.46.1` fix: BUG-021, hydration mismatch on `/` (`PantryWidget`) and `/settings` (pantry count, diet chips, switches) once there is saved data; gated with `useMounted` (Settings renders `DEFAULT_SETTINGS` until mounted). `npm run smoke` now also visits six pages with a filled profile. Live check of the strip's AI on dev, 12 starters: 12/12 usable, 1.2–4.3 s; the only reorder (tikka) matched the hand-written order; totals within 3 min for 9 of 12, 7–10 min over for the other three. Small slip seen: a needless dependency in the lemon pasta, which can only cost a saving.

Older releases: **`VERSION_HISTORY.md`** (not loaded automatically; search it).

**Lasting lessons** (details in `VERSION_HISTORY.md`):
- Netlify sends a Content-Security-Policy that allows scripts only from `/_next/`. A new external `<script>` must be added in `next.config.mjs`; if the deployed app is blank, look there first (0.32.5).
- UI that shows saved data (localStorage) needs `useMounted`, or the server's HTML won't match (BUG-014, 017, 021).
- `runtimeCaching` belongs inside `workboxOptions`, with narrow matchers (0.32.9). Font files are cached forever: rename one if it changes (0.38.3).
- Haiku 5.5 calls need `thinking: disabled` and `effort: low`; changing only the model name lets thinking eat the token limit (0.43.6).
- Keep tip ids when rewording `data/tips.ts`; seen tips are stored by id (0.45.0).
- Changed sync data shapes: reload every device after deploying, old builds can't read them.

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
