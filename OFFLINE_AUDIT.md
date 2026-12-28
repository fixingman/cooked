# F-15: Offline reliability baseline

Verified 2026-12-14 against the v0.32.7 production working build (build ID `_dK6OryDdLr38-hwOA2p9`). Audit only; no application fixes or import/AI queues added.

## Method and limits

- Actual production service worker enabled and confirmed controlling the page; no service-worker bypass. Default desktop Chromium, 1024×768.
- Synthetic saved recipes, pantry and shopping items in a new persistent Chrome profile. Actual UI actions and storage/sync hooks; Dropbox transport replaced with an in-memory server, including rejected requests while offline. No real Dropbox data used.
- Stopped the local Next server AND enabled browser offline mode. Closed the entire browser process and relaunched using the same profile, still offline, before testing reconnect.
- Visited the home, library, one recipe detail/cook route, shopping and settings online first. A second saved recipe was deliberately not opened. Fresh document navigations start from about:blank to avoid counting the previous document as a successful load.
- This verifies browser/service-worker behavior, not an installed iPad/iPhone standalone PWA. iOS storage eviction, OS suspension, background timer accuracy, live Dropbox latency/conflicts, expired-token recovery and uncached remote photographs remain unverified. A browser-wide restart is stronger than reload for storage persistence, but does not replace device testing.
- Earlier interrupted harness passes are excluded from the final results. The completed run has no harness errors and its principal observations were independently asserted from the result JSON.

## Observed results

| Test | Result | Evidence |
|---|---|---|
| Previously opened saved recipe, offline | PASS | Correct title, ingredients and steps rendered with server stopped. |
| Saved recipe never opened before going offline | FAIL | Direct opening failed with `net::ERR_FAILED`, despite the recipe being in localStorage. RSC prefetch did not guarantee an offline document route. |
| Previously opened cooking route | PASS | 4→2 servings produced 50 g from 100 g; timer advanced 30→28 seconds; next step rendered. |
| Reload mid-cook | PARTIAL | Recipe and scaled quantities survived. Current step and elapsed timer did not: returned to step one, paused at 30 seconds. |
| Offline shopping changes | PASS locally | Added Onion and Carrot; checked Carrot off, which removed it and cleared its pantry low flag. |
| Offline pantry changes | PASS locally | Added Garlic; marked Rice low, adding it to shopping. |
| Reconnect without terminating browser | PASS in this run | Final pantry and shopping snapshots matched the mock cloud after reconnect. Multiple additions survived. This is not a guarantee under delayed uploads or concurrent devices. |
| Second offline batch | PASS locally | Added Lemon and Apple; checked Milk off; cleared Rice's low flag, removing its shopping entry. |
| Complete browser termination/relaunch offline | PASS for warmed routes/data | Home, shopping and cooking reopened. Recipe/pantry/shopping JSON was identical before and after restart. |
| Reconnect after that offline restart | FAIL | Milk and Rice returned to shopping; Rice reverted to low. New Apple/Lemon additions survived. The resulting regressed state was uploaded to the mock cloud. A subsequent reload retained it. |
| First offline opening of pantry illustration | PARTIAL | Pantry remained usable but the jar image was broken; the precache has `/illustrations/jar.svg`, while UI requests `jar.svg?v=2`. |

## Causes established from code/build

**Sync durability is the first blocker.** `useDropboxSync` stores complete collection snapshots in localStorage immediately, but the pending upload lives in a hook-local `pendingRef`. Restart loses that upload intent. On reconnect/reload, pantry and shopping merge remote records first and preserve only local IDs absent remotely. An older remote record wins over a local change with the same ID; a deletion has no tombstone, so the remote item is restored. This explains the observed Rice flag reversal and Milk resurrection.

`pendingRef` is one latest snapshot per hook instance, not a durable operation queue. That snapshot can contain multiple additions; “only the last snapshot” does not mean “only the last item.” It does not preserve deletion/edit intent across restart, and competing instances/requests need separate stress tests. `reloadOnOnline: true` also means reconnect can recreate hooks; passing the warm reconnect once does not prove ordering is safe under real network latency.

**The configured runtime cache rules are not active.** `next.config.mjs` places `runtimeCaching` at the plugin top level. Installed `@ducanh2912/next-pwa` reads it under `workboxOptions`. Generated `public/sw.js` and browser cache inspection show default `pages`, `pages-rsc`, `pages-rsc-prefetch` behavior instead of the configured `cooked-pages` / `cooked-recipe-pages` / `cooked-images` caches. The old backlog claim that only static assets are cached is incorrect: default route caching is active, but does not guarantee every locally saved recipe is openable offline.

**Cooking progress is ephemeral.** Step index and timer state are React state, without restart persistence. The worker asset itself is precached and the foreground offline timer worked.

## Next implementation order

1. Durable sync intent plus explicit deletion/conflict semantics. Re-run the exact Milk/Rice restart/reconnect scenario before calling pantry/shopping offline-safe. Preserve unrelated remote additions as well as local edits.
2. Correct PWA option placement and explicitly design offline document coverage for every saved recipe and cook route. Preserve query parameters such as servings and Thermomix mode. Verify emitted service-worker rules, not just config comments.
3. Fix asset cache-key consistency for versioned SVG URLs; audit saved recipe photographs separately.
4. Decide whether cooking progress/timers should resume after restart, then test on actual iPad/iPhone home-screen installations.
5. Only then scope import/AI queues. Their server dependency does not need to be solved to make saved recipes and local kitchen data dependable.

## Reproduction artifacts

- `.context/f15/audit.mjs`: repeatable investigative harness (gitignored); `npm run build`, then `node .context/f15/audit.mjs`. It owns local port 3098 and a temporary persistent profile. Requires system Chrome and the existing puppeteer-core dependency.
- `.context/f15/results.json`: final completed run; `.context/f15/writes.json`: mock cloud upload payloads; `.context/f15/run.log`: clean final event log.
- `.context/f15/offline-pantry.png`: offline additions and low-state UI; broken jar visible.
- `.context/f15-build.log`: successful production build.

These are characterization results, not a passing test suite for a repaired implementation. No version bump, commit or push accompanies this audit.

## Resolution log

- **v0.32.8 — BUG-015 fixed.** Last-write-wins merge with delete markers (`src/lib/syncMerge.ts`, `useSyncedCollection`) for pantry, shopping list and user recipes. Re-ran `.context/f15/audit.mjs`: after the offline restart + reconnect, Milk/Rice/Carrot stay removed, Rice stays un-flagged, additions from both sides survive, stable after reload. Regression test: `src/__tests__/syncMerge.test.ts`.
- **v0.32.9 — BUG-016 + PWA config fixed.** `runtimeCaching` moved under `workboxOptions`; page documents 600 entries / 60 days / 3 s timeout / query-less key; `useOfflineWarmup` caches every saved recipe\'s detail + cook document online; `app/~offline` fallback; `?v` ignored for precache. Verified with a server-stopped + offline Chromium script: never-opened recipes open, cook scales correctly for unseen query strings, unknown route shows the fallback, `jar.svg?v=2` served. Note: the page-text capture in `audit.mjs` returns `""` for several client-rendered routes on this machine (also in runs before these changes) — read text after a longer wait.
- **Still open:** cooking step/timer persistence, real iOS standalone testing, offline recipe photographs, favourites/history/states/settings merge semantics.

### Offline photo follow-up (2026-12-28)

After a full Chromium restart with the network disabled, a warmed Dropbox hero, a device photo saved with the recipe, and a warmed Next Image response for a served photo all displayed. A Dropbox photo cached only at card size reproduced a missing hero on first opening that recipe offline. The recipe detail now tries the cached card size if the full-size copy is unavailable. The same restart test passed for all four cases after the fix. Photos that have never been cached still need a connection unless saved with the recipe. Physical iPhone standalone behavior and cache retention remain unverified. Evidence: `.context/f15/photo-audit-fixed.log`.
