# Cooked — Project Memory

> Update when architecture, conventions, or design decisions change.

---

## Overview
Recipe PWA · iPad-first, mobile + desktop · Awwwards-quality motion · `npm run dev` → http://localhost:3031
Inspired by NYT Cooking (editorial aesthetic) + Thermomix (step-by-step cooking UX)

## Stack
Next.js 16 App Router · TypeScript · Tailwind CSS · Framer Motion · Lucide React · next-pwa · Netlify deploy · Dropbox PKCE sync

## Key Architecture Rules
- Server Components by default; `"use client"` only for `useState`/Framer Motion leaf components
- Next.js 16: `params` and `searchParams` are Promises (`use(params)` in client pages, `await` in routes)
- Offline-first: `localStorage (instant) → React state (UI) → Dropbox (debounced 1500ms)`
- Dropbox downloads: max once per 15 min per path (`lastDownloadedAt` module map)
- User recipe slugs always prefixed `user-` — used as guard throughout the app

Home recipe rails and Continue Cooking use the recipe card hover shadow on fine pointers; reduced-motion settings shorten transitions.

Shopping lists sort within each category. Pantry and shopping match a conservative set of singular and plural food names; listed pantry items are marked low.

## Routes
| Route | Type | Notes |
|-------|------|-------|
| `/` | Server | Homepage: greeting, highlight carousel (`HomeHighlight`, hero fallback), meal rails, history. Nav is a floating pill on all sizes (`layout/NavDock`) |
| `/recipes` | Client | Grid/list, search, filter chips, sort |
| `/recipe?slug=…` | Client (static shell) | Same page as `/recipes/[slug]`, served as one static document for every recipe (F-18). **All app links use `recipeHref()`** (`lib/recipeLinks.ts`) |
| `/recipe/cook?slug=…` | Client (static shell) | Same as `/recipes/[slug]/cook`; use `cookHref()` |
| `/recipes/[slug]` | Client (thin page around `RecipeDetail`; `/cook` around `CookingRecipe`) | Hero, meta, servings adjuster, ingredients, steps, attribution |
| `/recipes/[slug]/cook` | Client | Full-screen cooking mode — no nav shell; `?servings=N` persists ingredient scaling on refresh, alongside `tm=1`. Invalid overrides/unknown yields use original quantities via `getServingScale`. |
| `/shopping` | Client | Shopping list — add from recipe, dedupe + sum qty, check→pantry; emptied by ticking → "cook next" (`lib/afterShopping`) |
| `/settings` | Client | Units, dietary, AI toggle, Dropbox connect |
| `/share` | Server | Web Share Target — URL shares auto-import; selected text opens the import form for review with its source link |
| `/auth/dropbox/callback` | Client | PKCE OAuth callback |
| `/api/dropbox/token` | Route | Exchange code for tokens |
| `/api/dropbox/refresh` | Route | Refresh access token |
| `/api/claude/start`, `finish`, `unlink` | Route | Link the cook's Claude account (Linked billing); page `/auth/claude/callback` |
| `/api/recipes/import` | Route | Fetch URL → JSON-LD parse → Claude fallback → returns recipe + heroImageBase64 |
| `/api/recipes/import-text` | Route | Paste-text import — Claude extraction on user-pasted HTML/text |
| `/api/recipes/import-photo` | Route | Photo import, 1 to 5 photos of one recipe — Claude vision, one request (`extractFromPhotos`); `only` reads another recipe in them by name |
| `/api/recipes/suggest-method` | Route | Steps for a recipe whose source had none; only when tapped (`SuggestMethod`, `methodSuggested`) |
| `/api/recipes/enrich-thermomix` | Route | Post-save Thermomix step generation |
| `/api/recipes/estimate-nutrition` | Route | Deferred macro estimation (Haiku) |
| `/api/recipes/estimate-times` | Route | Deferred prep/cook time split (Haiku) |
| `/api/recipes/refresh` | Route | Settings "Refresh imported recipes": fetch + JSON-LD parse only (no AI); see `lib/recipeRefresh.ts`, `lib/parserVersion.ts` (bump on parser changes), `lib/fetchPage.ts` (shared fetch layer). The import review reuses `planRefresh` via `freshFromDraft` to update a duplicate |
| `/api/recipes/ingredient-substitutes` | Route | AI substitution suggestions (Haiku). Tapping one applies it to the recipe (`lib/ingredientSwap.ts` → `Ingredient.substitution`, marks `editedFields`, Undo toast) |
| `/api/recipes/refresh-image` | Route | Manual image refresh — HF upscale + Unsplash fallback |
| `/api/recipes/search-images` | Route | Unsplash search for image picker |
| `/api/recipes/ai-suggest` | Route | AI suggest/generate recipes from prompt |
| `/api/flavor/pairings` | Route | FlavorGraph-style ingredient pairings |
| `/api/pantry/categorise` | Route | AI categorise pantry items (Haiku) |

Sharing from a recipe creates a read-only snapshot in Netlify Blobs. Guests open `/share/recipe/[id]` without a library or Dropbox connection, and can save it to their own (`lib/saveShared`, then `SavedNotice` suggests Dropbox). `lib/shareLinks` reuses the link of an unchanged recipe. The guest Method section uses shared timing facts or local estimates. A shared snapshot can include a bounded JPEG copy of the recipe photo. Device photos are resized in the browser and saved with the recipe. The inbound PWA share target stays at `/share`.

## Dropbox Synced Files
| Dropbox path | Hook | localStorage key |
|---|---|---|
| `/settings.json` | `useSettings` | `cooked-settings` |
| `/favourites.json` | `useFavourites` | `cooked-favourites` |
| `/history.json` | `useCookingHistory` | `cooked-history` |
| `/recipes/index.json` | `useUserRecipes` | `cooked-user-recipes` |
| `/claude-link.json` | `useClaudeLink` | `cooked-claude-link` |
| `/images/[id].jpg` | `useDropboxImage` + `lib/photoStore` | Cache Storage `cooked-photos`, by path and width |
| `/pantry.json` | `usePantry` | `cooked-pantry` |
| `/shopping-list.json` | `useShoppingList` | `cooked-shopping-list` |

**Item collections** (`/recipes/index.json`, `/pantry.json`, `/shopping-list.json`) use `useSyncedCollection` → `lib/syncMerge`: each item has optional `updatedAt`; deletes are tombstones (`deletedAt`, 30-day TTL); merge is last-write-wins per `id`. Hooks expose live items only and mutate via `commit(fn)`. Anything reading these localStorage keys directly must skip `deletedAt` items. Favourites / history / recipe states / settings use the same LWW + tombstones via `normalize`; recipe states add a field resolver (`resolveRecipeState`: `cookedAt` set-union minus `uncookedAt`).

## Data Model
```ts
type RecipeSource = "builtin" | "url" | "image" | "authored"
interface Recipe {
  id, slug, title, subtitle?, heroImageUrl, authorName
  sourceType?: RecipeSource; sourceUrl?; heroImageDropboxPath?
  cuisine, mealTimes[], difficulty, dietaryTags[]
  prepTimeMinutes, cookTimeMinutes, totalTimeMinutes, servings, calories?
  rating, reviewCount, tags[], description, chefNotes?
  isFeatured?, thermomixAvailable?, ingredients[], steps[]
}
// 12 built-in recipes in src/data/recipes.ts — sourceType: "builtin", Unsplash hero images
// User recipes: stored in Dropbox, slug prefixed "user-", sourceType: "url"|"authored"|"image"
```

## Design System
**Colors** (`tailwind.config.ts`):
`parchment-100` #FAF7F2 bg · `parchment-200` #F5F0E8 cards · `parchment-300` #EDE5D8 borders
`ink-900` #1A1208 headings · `ink-700` #3D3020 body · `ink-500` #7A6A52 meta · `ink-300` #BBA98E disabled
`saffron-500` #E8890C CTAs/nav · `sage-500` #6B8C5F cooking actions

**Nutrition adjust:** `AdjustSheet` → `/api/recipes/adjust-nutrition` → `lib/nutritionAdjust.ts`; `Recipe.beforeAdjust` holds the restorable original.

**Typography:** `font-display` Texturina (hero headings) · `font-serif` Fraunces (recipe titles, steps) · `font-sans` Alegreya Sans 400/500/700 (UI, labels, body) · files in `public/fonts`, `@font-face` in `src/app/fonts.css` (not `next/font/google`)
Custom: `text-display` 3.5rem · `text-label` 0.75rem 600 uppercase · `text-timer-lg` 4.5rem 300

**Easing:** spring `cubic-bezier(0.34,1.56,0.64,1)` taps · smooth `cubic-bezier(0.16,1,0.3,1)` nav · snap `cubic-bezier(0.25,0.46,0.45,0.94)` toggles

## Animations
| Interaction | Pattern |
|---|---|
| Page nav | opacity + y:16→0, 380ms smooth |
| Recipe grid | stagger 60ms, opacity+y+scale |
| Cooking step | directional slide x:±60→0, `AnimatePresence mode="wait"` |
| Buttons | `whileTap={{ scale: 0.85–0.95 }}` |
| Nav indicator | `layoutId="nav-indicator"` shared layout |
| `prefers-reduced-motion` | CSS override: all durations 0.01ms |

## Cooking Mode
Split layout (md+): left = food image + timer, right = step instruction. Stacked on mobile.
`StepNavControls`: prev · progress ring · next (last step → ChefHat → CompletionScreen; **finishing needs the button** — swipe/arrow stop at the last step). CompletionScreen line comes from `lib/finishLine`.
`useCookSession(recipeId, order)` + `lib/cookSession.ts`: step index + one timer per step, persisted device-locally in `cooked-cook-sessions` (12 h TTL, cleared on finish). Timers = absolute `endsAt`; ticker (`public/timer-worker.js`) runs only while a timer runs; finish → chime/vibrate (`lib/timerAlert.ts`) + `TimerDoneBanner`; other steps' timers in `RunningTimersStrip`. `CookStrip` = the cooking strip, tap a block to go to its step. Undo toasts show `ui/DrainLine`. `useSwipeGesture`: 50px threshold. Scroll position and `/recipes` filters return on back (`useScrollPosition`, `lib/arrival`). Recipe card → page photo: `usePhotoTransition` + Home carousel → `lib/growPhoto` (one image copy moves to `[data-hero-photo]`).
Cooking strip: `lib/cookPlan` (facts → schedule → segments, pure), `hooks/useCookPlan` (facts + chosen order, synced `/cook-plans.json`; asks `/api/recipes/cook-plan` once per recipe text), `cooking/TimeStrip` (drawing), `recipe-detail/MethodSection`, `data/starterPlans` (hand-written). Hand corrections: `TimingSheet`, logged by `lib/timingLog` + `useTimingLog` (`/timing-log.json`), copied from Settings (`TimingLogSection`). Green, bigger cook button = lowest total + hands-on time.
Daily line: `home/DailyTip` + `data/tips.ts` + `lib/dailyTip.ts` (seen lines sync to `/tips-seen.json`).

Ingredients: `lib/ingredientDisplay.ts` is the single formatter for recipe page + cook mode (units setting, optional, groups); `lib/stepIngredients.ts` picks a step's ingredients (explicit ids → whole-word match; bare shared words are ambiguous → no match); `AllIngredientsSheet` is the escape hatch.
Search: `lib/recipeSearch.ts` (accent-folded, multi-word, ingredient names).
Step signals: `lib/stepSignals.ts` fills `durationSeconds`/`temperature` from step text (import + runtime fallback). Thermomix: `lib/thermomixNotation.ts` (explicit settings in text beat the AI; `inferred` flag → "AI-suggested" note).
Sync: favourites/history/recipe-states/settings are last-write-wins too (`useSyncedCollection` + `lib/syncNormalize.ts`, `mergeSettings`).

## Key Hooks
`useDropboxSync<T>` — generic sync primitive used by all data hooks
`useDropboxAuth` — PKCE OAuth, returns `{ status, accountName, connect, disconnect, getValidAccessToken }`
`useDropboxImage(path, 750 or 1200, { enabled, upgrade })` → `{url, pending}`; 1200 starts with the kept 750 copy; `usePhotoLibrary` fetches missing 750 copies ahead; `url` is a `blob:` of the copy kept on the device (`lib/photoStore`). In UI use `FoodImage` with `dropboxPath`; never put a Dropbox temporary link on screen
`useUserRecipes` — `addRecipe` (upsert by id), `removeRecipe`, `getUserRecipe(slug)`
`usePantry` + `useShoppingList` — pantry↔shopping coordination is done inline in `PantryModal` (toggle low on the same `usePantry` instance that renders, then call `addFromPantry`/`removeFromPantry`). NOTE: `useDropboxSync` state is per-instance — don't toggle one surface from a different hook instance than the one rendering, or the UI won't update.

Manual and recipe additions mark matching pantry entries low. Checking off a shopping entry marks the pantry ingredient stocked. Both use normalized ingredient names. Clearing a pantry low flag removes the matching shopping line, including manual and recipe additions. During Dropbox reconciliation, Pantry combines matching ingredient names and keeps the most recent stock change. Older records fall back to their edit or creation time. Shopping groups all items by grocery category and labels matching low-stock rows Running low.
`useServingsScale` — scale factor for ingredient quantities
`useRecipeFilter` — filter reducer: query/category/dietary/sort/viewMode

## Hosting / security headers
`next.config.mjs` `headers()` adds `Content-Security-Policy: script-src-elem 'unsafe-inline' http://*:*/_next/` when `NETLIFY=true` — blocks Netlify's injected same-origin badge script (`/.netlify/scripts/hud`). Only script *elements* are restricted (workers/other directives untouched). Any new external `<script>` / `next/script` must be allowlisted here, or it silently won't load on Netlify.

## PWA
Manifest: `public/manifest.json` · standalone · theme `#FAF7F2`
Icons: `public/icons/` 192px, 512px (maskable), 180px apple-touch
Desktop PWA windows request Window Controls Overlay via the manifest. The root layout uses CSS title-bar geometry for the drag region and the content inset. Browsers without overlay support fall back to standalone.

SW disabled in dev. **Caching rules live in `next.config.mjs` → `workboxOptions.runtimeCaching`** (a top-level `runtimeCaching` is ignored by the plugin). Page documents: NetworkFirst, 600 entries / 60 d, 3 s timeout, query-less cache key; `next-image` 300 / 30 d; offline fallback `app/~offline/page.tsx`. `useOfflineWarmup` (AppShell) pre-fetches six static documents once per release (`/`, `/recipes`, `/shopping`, `/settings`, `/recipe`, `/recipe/cook`) — constant cost regardless of library size; the query string is ignored by the cache key so `/recipe?slug=X` is served by the one cached `/recipe`. `useOfflineLinks` (AppShell) converts link taps to hard navigations while `navigator.onLine` is false (the router can't fetch RSC payloads offline — BUG-018). Custom runtimeCaching entries are registered *before* the plugin defaults — keep matchers narrow.

Every model call logs token counts via `lib/aiUsage.logUsage` (`[ai]` lines in function logs); add it to new calls.

Import window: one box (link or text, `lib/detectImport`) plus Photo; photos are shrunk before upload.

Image search uses a per-instance stock cache and browser-side photo comparison; Pexafy and Unsplash enforce their own limits. Credits are shortened when shown (`lib/photoCredit`). Source-page image discovery connects only to validated public IPv4 addresses and revalidates redirects.

AdjustSheet keeps nutrition ideas per direction while open. More ideas makes a paid Haiku request and passes earlier ideas to avoid repeats.
