# Bug Tracker

Active bugs only. See `BUGS_ARCHIVE.md` for full details on resolved bugs.

## All bugs

| # | Title | Status | Fixed |
|---|-------|--------|-------|
| BUG-001 | Import: prep/cook time shows 0 min | ✅ Resolved | v0.16.0 |
| BUG-002 | Import: 0 steps on JS-rendered sites | ✅ Resolved | v0.15.4–v0.15.5 |
| BUG-003 | "Macros unavailable" on thermomix-recipes.net | ✅ Resolved | v0.16.2 |
| BUG-004 | Thermomix cooking mode never appears | ✅ Resolved | v0.15.7–v0.15.8 |
| BUG-005 | Settings TM enrichment: "No recipes could be adapted" | ✅ Resolved | v0.15.7 |
| BUG-006 | Back button: cook mode stuck in history | ✅ Resolved | v0.15.7 |
| BUG-007 | TM enrichment: "Steps not suitable" for genuine TM recipes | ✅ Resolved | v0.15.8 |
| BUG-008 | Recipe card shows stock thumbnail, detail shows correct image | ✅ Resolved | v0.19.14 |
| BUG-009 | CompletionScreen buttons push cook mode onto history | ✅ Resolved | v0.15.12 |
| BUG-010 | Low-res image not replaced when CDN omits content-length | ✅ Resolved | v0.16.0 |
| BUG-011 | AI-generated recipe not saved, navigates to 404 | ✅ Resolved | v0.19.7 |
| BUG-012 | Some recipes appear doubled in the library | ✅ Resolved | v0.38.3 |
| BUG-013 | Homepage carousel thumbnails appear blurry / low-res on load | ✅ Resolved | v0.27.2 |
| BUG-015 | Offline restart/reconnect restores removed shopping items and old pantry flags | ✅ Resolved | v0.32.8 |
| BUG-016 | Locally saved but unvisited recipe fails to open offline | ✅ Resolved | v0.32.9 |
| BUG-017 | `/settings` logs React hydration errors #418/#422 in production builds | ✅ Resolved | v0.34.0 |
| BUG-018 | In-app link taps do nothing while offline (hard loads fine) | ✅ Resolved | v0.36.0 |
| BUG-014 | Homepage greeting hydration mismatch (server time ≠ client time) | ✅ Resolved | v0.29.1 |

---

## Open

None.

---

## Resolved (recent)

### BUG-012 — Some recipes appear doubled in the library

**Status:** Resolved in v0.38.3 (`lib/recipeIdentity.ts`, tests in `src/__tests__/recipeIdentity.test.ts`). Reproduced 2026-09-23 with synthetic data.

| Path | Fix |
|---|---|
| Same page imported on two devices before they sync | Id and slug derived from source link + title, so the merge sees one recipe. A later re-import never replaces a hand-edited copy |
| Library arrives while the import review is open | Duplicate check is recomputed from the live library and re-checked on Save |
| Removed starter returns on a fresh device | Untouched, unreferenced starters missing from the synced library are not merged back |
| Same id twice in one file | Collapsed to the newest copy |
| Different recipe with the same name was blocked | Allowed, with a note. Blocked only for the same page, or no link and nearly the same ingredients |

**Not covered:** duplicates that already exist are not merged (delete one from the recipe's ··· menu); the same pasted text or photo imported on two unsynced devices still makes two. The old `.context/reproduce-bug-012.mjs` asserts the broken behaviour and is obsolete.

### BUG-015 — Offline restart/reconnect loses kitchen edit intent

**Status:** Resolved in v0.32.8 (last-write-wins merge + delete markers, `lib/syncMerge.ts`); re-verified 2026-12-14 with `.context/f15/audit.mjs` — Milk/Rice stay removed/cleared after offline restart + reconnect, additions from both sides survive. Originally reproduced 2026-12-14 with production Chromium and mocked Dropbox.
**Repro:** Sync baseline pantry/shopping; go offline; check Milk off shopping and clear Rice's low flag; terminate browser; reopen offline (edits still intact); reconnect. Milk/Rice reappear in shopping and Rice becomes low again. New additions survive.
**Cause:** Pending snapshot exists only in hook memory; no deletion tombstones; remote-first ID merges overwrite local changes and restore absent local IDs.
**Verification/fix criteria:** Preserve removals and flags across restart/reconnect, while retaining independent additions on both devices. See [OFFLINE_AUDIT.md](OFFLINE_AUDIT.md). Fix applied (v0.32.8); regression test: `src/__tests__/syncMerge.test.ts` → "BUG-015 regression". Favourites / history / recipe states / settings still use the old merge.

### BUG-016 — Saved recipe without cached document fails offline

**Status:** Resolved in v0.32.9 — `useOfflineWarmup` caches every saved recipe's documents while online; PWA `runtimeCaching` moved to `workboxOptions` (and widened: 600 entries / 60 days); `~offline` fallback page. Re-verified in headless Chromium with the server stopped. Originally reproduced 2026-12-14.
**Repro:** Save two local recipes, open only one online, stop server/go offline, directly open the other. Request fails even though its recipe record is present. Previously visited detail/cook documents reopen successfully, including after a browser restart.
**Finding:** Generated SW uses default route caching; configured top-level runtimeCaching is ignored (installed plugin expects workboxOptions.runtimeCaching). Fixing placement alone is not proof of offline coverage; define and test document fallback for saved recipes/cook routes.
**Verification/fix criteria:** Every saved recipe opens and starts cooking after offline restart without requiring earlier visits. See [OFFLINE_AUDIT.md](OFFLINE_AUDIT.md). Fix applied (v0.32.9). Not covered: recipes saved but never warmed because the user was never online with the SW active after saving (warm-up needs one online session); installed iOS PWA untested.

### BUG-018 — In-app link taps do nothing while offline
**Status:** Resolved in v0.36.0 (found 2026-12-18 while verifying F-18; pre-existing).
**Symptom:** Online-loaded `/recipes`, then offline: tapping a recipe card or nav link did nothing, though a direct load of the same URL worked from the cache.
**Root cause:** the App Router can't fetch the RSC payload offline (prefetches fail with "Falling back to browser navigation"); the resulting hard navigation was cancelled by the router's own `history.replaceState` to the *current* URL, so the page stayed put.
**Fix:** `hooks/useOfflineLinks` (mounted in `AppShell`): while `navigator.onLine` is false, a capture-phase click handler turns plain same-origin link taps into `location.assign` (served from the SW document cache), freezing `history.pushState/replaceState` first so the router can't cancel it. Online behaviour untouched. Verified headless Chromium offline: card → never-opened recipe opens.
**Lie-fi (v0.36.1):** `useOfflineLinks` also arms a 4.5 s stuck-timer on online taps and hard-navigates if the URL hasn't changed. **Not covered:** installed iOS PWA untested. Back/forward offline verified (client-side history entries and entries crossing an offline hard navigation) — no extra handling needed.

### BUG-017 — `/settings` hydration errors in production
**Status:** Resolved in v0.34.0 (found 2026-12-18 while testing F-17; not caused by it).
**Root cause:** `ImageRefreshSection` (and `ThermomixEnrichSection`) render from localStorage-backed recipes/settings; the server render had none, the client had the 12 starters, so the "Image Quality" block existed only client-side. Fixed with a shared `useMounted()` gate on all three Settings bulk-action sections.
**Symptom:** loading `/settings` in a production build logs React errors #418 (text mismatch) and #422 (fell back to client rendering). The page works — React recovers — but it costs a client re-render and hides real problems.
**Evidence:** reproduces on a fresh profile and on the previous commit (v0.32.9 worktree build), so it predates v0.33/v0.34. Not reproduced in `next dev` (no hydration message printed). `npm run smoke` only covers `/` and `/recipes`.
**Prevention:** `scripts/smoke-boot.mjs` now visits `/settings` and **fails on any React hydration warning** (they were previously downgraded to non-fatal warnings, which is how BUG-014 and BUG-017 stayed hidden). Diagnosis technique: load the page with JS disabled vs enabled and diff the DOM lines.
