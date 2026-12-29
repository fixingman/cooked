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
- `0.54.0` feat: (1) Extension 0.3.0: `readPage` looks for a complete JSON-LD recipe and adds `link=1` to `#capture`; `ImportRecipeModal` (`linkFirst`) then imports the link at once and only offers the text when that fails or the site is unfetchable. Selected text is always sent as text. (2) Desktop title bar: `.window-titlebar` is see-through and only drags; pages, the recipe photo and side sheets start at the window's edge, their controls below `--window-titlebar-bottom`. `.fixed { margin: 0 !important }`, because `space-y-*` on a parent pushed windows and backdrops 37 px down, in ordinary tabs too. Chrome paints `theme_color` behind its own buttons, so `.window-titlebar::before` fades that colour out around them (as in the Today app); never change `theme-color` while running, Chrome then shows the site name again. (3) Fix: flashes when saving an import, slow text imports. The window closed before `router.push` had a page to show, Home rebuilt its photo row behind it (`addRecipe`, then again once the Dropbox upload set the path; also mid-import, when synced data arrived after a capture had freshly opened the app), and `RecipeDetail` painted its placeholder first. Now `lib/openSaved` leaves the window up until the recipe page replaces it (closes it itself after 5 s if that never happens), Home holds its rows still while a window is open (`held` in `app/page.tsx`), the recipe page is prefetched during review, the lookup is a layout effect, and the Dropbox upload runs after saving (except scans, which have no other photo). `extractWithClaude` returns `{ recipe, tags }`: tags, cuisine and missing times come in the same answer, so `classifyRecipe` and `estimateTimeSplit` are only asked when it leaves them out (up to 3 AI calls → 1); the photo downloads alongside the rest.
- `0.53.1` fix: photos slow on opening, nutrition boxes. `HomeHighlight` waited for five 1200 px photos and its picks change daily, so it often started with none on the device; other photos were only fetched when scrolled near. `usePhotoLibrary` (was `usePhotoCleanup`) now fetches the missing 750 px photos with `keepPhotos`, one at a time, 4 s after opening, each once per device, not where the browser reports mobile data. `useDropboxImage(path, 1200)` starts with the 750 copy if only that is kept and swaps in the sharper one; the highlight passes `upgrade: false`, because a new photo rebuilds its textures. `next-image` is `CacheFirst` (was downloading every photo again each time it was shown). `NutritionPanel`: the warning sign sits in the corner, the details are three across on phones, "kcal" is the label.
- `0.53.0` feat: F-21 capture from the cook's own browser. `extensions/cooked-capture` (unpacked Chrome extension, app icon in four sizes) opens `/#capture?url=&text=` on the live site; `CaptureHandler` on Home takes the fragment out of the address and opens the import form with `reviewSharedText`, so nothing is sent until the cook submits. Older bookmarklet links (`#bm?`) still import at once. `/share` uses `lib/sharedImport`: selected text goes the same way, a bare link still imports by itself. The extension needs a Cooked build with `#capture`; on an older one the home page just opens. `smoke-flows` runs the extension's real `capture.js` with a pretend `chrome`. Also: `useDropboxImage` falls back to the card-size copy on the device when the full-size photo can't load (offline, recipe never opened).
- `0.52.1` style: the desktop PWA opts into Window Controls Overlay. The root layout paints the app background behind native controls and limits dragging to the browser-reported title bar rectangle. Cooking controls and side sheets clear that rectangle.
- `0.52.0` feat: Shopping groups pantry items marked low by normalized ingredient name, with three rows initially and a disclosure for the rest. The photo picker saves a bounded JPEG with the recipe. Shared snapshots can carry a JPEG copy of the displayed photo, and the guest Method section builds the standard and Thermomix timelines locally from the snapshot.
- `0.51.2` fix: AI requests without a link were still accepted after `ANTHROPIC_API_KEY` was deleted from Netlify and redeployed. Netlify's AI Gateway sets `ANTHROPIC_API_KEY` itself in functions when the owner hasn't, so "is it set" says nothing. `withClaude` now ignores it whenever linking is set up; it only serves installs without linking.
- `0.51.1` style: `ClaudeAccount` before linking: one left edge (button in the text column, its font size scales down on narrow phones), Claude's logo only on the button, one explanation instead of two. The setup in the README is done: linking and billing work on the dev site with a real account.
- `0.51.0` feat: F-25 Link Claude (Anthropic "Linked billing", beta). Off until `NEXT_PUBLIC_CLAUDE_CLIENT_ID` and the other `CLAUDE_*` variables are set (README → Claude account); then Settings → AI shows the button. Every AI call goes through `lib/claude/server`: routes are wrapped in `withClaude` and call `claude.ask(body, signal)`, never `fetch` to Anthropic. With a link the request is billed to the cook's user profile (`billing_policy`), and a refused or tampered link is a 402 with a `code`, never a retry on the owner's key; without one the cook is asked to link (0.51.2). No accounts or database: the browser holds a sealed ticket (`cooked-claude-link`, synced as `/claude-link.json`), checked by the server; the ticket is kept after unlinking so linking again reuses the profile. The server is its own identity provider (`lib/claude/identity`, key from `scripts/claude-key.mjs`); replacing `CLAUDE_SIGNING_KEY` cuts every link. In the browser use `aiFetch` (`lib/claude/client`); pass `{ background: true }` when nobody is waiting. `ClaudeNotice` shows the reason once, for all screens. Smoke has a pretend Claude (`smoke-claude.mjs`) and checks that linking and unlinking change no other saved data; `SMOKE_ONLY=<words>` runs matching checks. A link with a hash (`/settings#claude`) is no longer scrolled to the top.
- `0.50.3` chore: Next.js 14 → 16, React 18 → 19, ESLint 9, Node 20 → 24 (Netlify and CI together). `npm audit`: 25 known problems → 0; `overrides` lift two old packages inside next-pwa. Built with `--webpack`, because next-pwa has no Turbopack support; always use `npm run build`, not `next build`. The recipe and cook screens moved from `app/recipes/[slug]` to `RecipeDetail` / `CookingRecipe`, since `params` is now a Promise and `/recipe?slug=` can't pass one. The React Compiler lint rules are off (not used here). First load +28 KB JS. Offline use compared with 0.50.2 in Chrome: same.
- `0.50.2` fix: eight colour shades (`ink-200/400/600/800`, `saffron-50/100/200`, `sage-50`) were used ~200 times but not in `tailwind.config.ts`; Tailwind drops unknown classes silently, so the text took its parent's colour. Added, and `release.test.ts` fails on an unknown shade. Removed: `/api/bookmarklet/*` (server relay of 0.20.24–26, unused since 0.20.27; `#bm?` links still work without it), four unused components, `getRecipes`, `formatSeconds`, three old PNG icons. Link preview: `/opengraph-image` answered 500 on Netlify (it fetched a WOFF2 font from Google, which the image renderer can't read); now a finished file, `public/noprecache/og.png` (that folder is left out of the offline download). Smoke checks that the preview and icons load.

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
   (b–d don't run for recipes read by extractWithClaude: tags and times come in that answer, 0.54.0)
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
