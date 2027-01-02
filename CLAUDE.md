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
Next.js 16 App Router · TypeScript · Tailwind CSS · Framer Motion · Netlify · Dropbox PKCE sync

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
- `0.57.0` feat: F-27 several photos for one recipe. `import-photo` takes `{ images: [{ data, mimeType }], only? }` (1 to 5; the old one-photo body still works for apps opened before) and makes one request with all of them (`extractFromPhotos`). Only the photo prompt asks for `otherRecipes` and `dishPicture` (answered as a 0-based index, used as the cover). In `ImportRecipeModal` a photo added in the review re-reads all of them together; edits by hand stay and a failure keeps the recipe read so far. A second recipe is read (`only`, one more request) only when ticked, after saving the first, in the same window; `roundRef` keeps the saved one's background results off the next review. Photos are prepared in `lib/importPhotos`, one at a time, under 5.5 MB together. Not yet tried with real Claude answers.
- `0.56.5` fix: Shopping sorts names within categories; matching pantry items on the list are marked low. Ingredient matching folds a conservative set of food plurals, including during Dropbox duplicate reconciliation. Sync listeners catch local writes made before they subscribe, so the low label updates at startup.
- `0.56.4` style: photo credits shortened when shown (`lib/photoCredit`, so saved and shared ones too): "Rachel Claire · Pexels", "E4024 · CC BY-SA 4.0" with both links; the Pexels link goes to the photo's page. `fetchSourceImageUrl` reads 300 KB of the page (was 60; ica.se names its photo at 89 KB). Removed `imageSearchQuota` (0.56.1): on dev it didn't limit (18 requests in 7 s, its cap was 15 a minute), cost two Blobs round trips per search and hid all stock photos if Blobs failed. Pexafy's free plan refuses by itself past 5 a minute / 5,000 a month, without cost; the picker then says Pexels is unavailable.
- `0.56.3` fix: AdjustSheet offers more nutrition ideas below More / Less. Each request includes previous ideas, keeps the existing list on failure, and filters repeats. Direction changes cancel pending work and preserve each list for the open sheet.
- `0.56.2` fix: Home recipe rails and Continue Cooking use the recipe card hover shadow on fine pointers; rail overlays also avoid sticky touch hover.
- `0.56.1` fix: Image search protects stock-provider quotas with a shared Netlify Blobs counter and a short per-instance cache. The picker reports unavailable sources, retries Wikipedia after generic adjectives, and compares small image samples in the browser to remove close duplicates without AI. Source-page image discovery pins public IPv4 addresses and checks redirects. The shared counter and source lookup still need a live dev check.
- `0.56.0` feat: Change image searches Wikipedia for a matching food article and verifies its photo credit with Wikimedia Commons. Stock results come from Pexels through Pexafy and direct Unsplash, with independent fallbacks. Credits travel with the selected photo and shared recipes.
- `0.55.1` fix: deleting a recipe waited 5 s on its page, and leaving within that time cancelled the delete without a word. `handleDelete` now removes recipe, history, state and cook plan at once and replaces the page with `/recipes` (Back can't land on the deleted recipe; offline or stuck it uses a page load). `lib/deletedRecipe` holds what was removed in memory and sessionStorage; `DeletedNotice` in `AppShell` shows the Undo for 6 s and puts all of it back, the recipe in its old place. The confirm window stays up until the recipes page is there, so the emptied page doesn't flash. `AppShell` loads `DeletedNotice` with `next/dynamic`: importing `useUserRecipes` there would seed starter recipes for guests of a shared link.
- `0.55.0` feat: better photo imports. (1) `recipePrompt` in `lib/recipeImport` serves text and photos; the photo prompt had never asked for tips, so the book's were lost, and `classifyRecipe` wrote `chefNotes` without seeing the page. `extractFromPhoto` returns `{ recipe, tags }` like `extractWithClaude`; nutrition is estimated after saving, so a photo is one AI request (was three). `servingsEstimated` shows as "~8" (a page saying "makes 1½ cups" became 1 serving with the whole batch's kcal). "(optional)" marks the ingredient (`PARSER_VERSION` 4). (2) No method in the source: `steps` stay empty and `SuggestMethod` (review and recipe page) asks `/api/recipes/suggest-method` when tapped; `methodSuggested` travels with shares and is cleared when `planRefresh` brings the real steps. (3) `linkedClaude` names every refusal: an organization over its own spend limit gets a plain 400 without a code, which looked like an unreadable photo; `claude_busy` and `claude_failed` are new and don't open `ClaudeNotice`. The log has Anthropic's message. In the import form a 402 means Claude refused, any other `code` comes from the site. (4) Pasted text no longer needs the word "ingredients".
- `0.54.5` fix: Sonnet 5.6 (0.54.3, never on `main`) always thinks and answers 400 to `thinking: disabled`, so photo import, new recipes and Thermomix steps failed. They use Sonnet 5.5 with `thinking: between_tools`, its way to turn thinking off, `effort: low` and `max_tokens` 3000 (the same text is about 30% more tokens than on 4.6). `claudeModels.test.ts` checks the pair in every `claude.ask`. Not yet tried with a real request.

Older releases: **`VERSION_HISTORY.md`** (not loaded automatically; search it).

**Lasting lessons** (details in `VERSION_HISTORY.md`):
- Netlify sends a Content-Security-Policy that allows scripts only from `/_next/`. A new external `<script>` must be added in `next.config.mjs`; if the deployed app is blank, look there first (0.32.5).
- UI that shows saved data (localStorage) needs `useMounted`, or the server's HTML won't match (BUG-014, 017, 021).
- `runtimeCaching` belongs inside `workboxOptions`, with narrow matchers (0.32.9). Font files are cached forever: rename one if it changes (0.38.3).
- Haiku 5.5 calls need `thinking: disabled` and `effort: low`, Sonnet 5.5 `between_tools`; Sonnet 5.6 can't turn thinking off (0.54.5); changing only the model name lets thinking eat the token limit (0.43.6).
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
| `useSettings`, `useClaudeLink` | `mergeSettings`: newest `updatedAt` wins; legacy unstamped → remote wins |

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
- Photo import: `/api/recipes/import-photo` — POST `{ images: [{ data, mimeType }], only? }`, returns `{ recipe, otherRecipes, dishPicture }`; the chosen cover photo becomes hero image; sets `sourceType: "image"`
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
   (b–d don't run for recipes read by extractWithClaude: tags and times come in that answer, 0.54.0)
   Note: Thermomix enrichment is deferred to client-side post-save (ImportRecipeModal)
6. After parallel calls: fetch heroImageBase64 for Dropbox storage (separate fetch)
7. Returns { recipe, heroImageBase64?, enrichments: { nutrition, nutritionSource, thermomix } }
```

### Photo import — `POST /api/recipes/import-photo`

```
1. Receive { images: [{ data, mimeType }], only? }, 1 to 5 photos of one recipe
2. extractFromPhotos (lib/recipeImport): Claude vision (claude-sonnet-5-5) with the same recipePrompt as text
3. Tags, cuisine, times and the page's tips (chefNotes) come in that answer; classifyRecipe only if tags are missing
4. Nutrition and Thermomix steps are added after save. No steps in the picture → steps: [], SuggestMethod offers one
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
