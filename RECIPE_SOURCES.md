# Recipe Sources

Per-site parsing quirks and import paths. Update when a site changes its markup or a new failure mode is found.
Pipeline details → `CLAUDE.md` § "Recipe import pipeline".

**Parse paths:** `JSON-LD` fast path · `Claude` full-page fallback · `Googlebot` SPA prerender retry · `Notion API` block tree · `YouTube` description extraction · `Paste` auth-gated (user copies text)
**Status:** ✅ reliable · ⚠️ works with quirk/workaround · ❌ broken

---

| Site | Domain | Path | Status | Key quirk |
|------|--------|------|--------|-----------|
| BBC Good Food | bbcgoodfood.com | JSON-LD | ✅ | Full JSON-LD incl. nutrition. A `VideoObject` JSON-LD block precedes the `Recipe` (byte 60K vs 178K) — stream early-exit must wait for a block that declares a Recipe (`scanForRecipeJsonLd`; broken before v0.32.6). |
| BBC Food | bbc.co.uk/food | JSON-LD | ✅ | Dual metric/imperial in one string (`400ml/14fl oz`) — `stripDualUnit()` keeps metric, drops imperial. |
| Waitrose | waitrose.com | JSON-LD | ✅ | JSON-LD in `<head>`, 80KB+ page — stream exits on `</head>`. |
| The Modern Proper | themodernproper.com | JSON-LD | ✅ | JSON-LD in `<body>` at byte ~200K — stream exits on first complete block. |
| Allrecipes | allrecipes.com | JSON-LD | ✅ | Standard. `recipeYield` can be `"48"` or `["48"]` — `parseServings` handles both. |
| Food52 | food52.com | JSON-LD | ✅ | Standard. Server-rendered. |
| Serious Eats | seriouseats.com | JSON-LD | ✅ | Recipe wrapped in `@graph` array — `findRecipeSchema` unwraps it. |
| Jamie Oliver | jamieoliver.com | JSON-LD | ✅ | `recipeYield: "Makes 20"` (descriptive) — `parseServings` extracts first number. Image is an array of 4; largest taken. |
| Food Network | foodnetwork.com | JSON-LD | ✅ | `recipeInstructions` is a single HTML string (`1) Step…<br><br>2) Step…`) — `splitInstructionString` parses it. |
| Barefoot Contessa | barefootcontessa.com | JSON-LD | ⚠️ | All ingredients packed into one array element — `flatMap` splits by `\n`. |
| coop.se | coop.se | Googlebot | ⚠️ | SPA: browser UA returns JS shell; Googlebot UA gets prerendered JSON-LD. Protocol-relative image URLs (`//cdn…`) normalised to `https:`. |
| thermomix-recipes.net | thermomix-recipes.net | JSON-LD + Claude | ⚠️ | Steps already describe TM operations — Claude extracts speed/temp/time directly from text rather than generating from scratch. |
| Köket | koket.se | JSON-LD | ✅ | `recipeCuisine: []` / `recipeCategory: []` (empty arrays) crashed `mapCuisine` → silent fallback to Claude (v0.32.6, fixed). Swedish ingredients: decimal comma, `dl`/`msk`/`tsk`, ranges — handled by `INGREDIENT_RE`. `recipeYield` can be a volume (`"2.5 dl"`) → servings misparsed as 2. JSON-LD is a 2-item array (`Corporation`, `Recipe`). |
| Arla | arla.se | JSON-LD | ✅ | Script type is `application/ld&#x2B;json` (entity-encoded `+`) — `LD_JSON_OPEN` accepts it (v0.32.6). `@graph`-less array: Organization, …, Recipe. |
| Bon Appétit | bonappetit.com | JSON-LD | ✅ | `tsp.` / `Tbsp.` with trailing period and `(200 g)` metric weight after the unit; leading parenthetical moves to end of name. |
| Valio | valio.fi | JSON-LD | ✅ | Finnish units `rkl`/`tl` → tbsp/tsp. |
| Giallo Zafferano | giallozafferano.it | JSON-LD | ⚠️ | Quantity AFTER the name (`Spaghetti 320 g`) — trailing-quantity parse; `q.b.` ("as needed") stays qty 0. |
| Food Network | foodnetwork.com | JSON-LD | ⚠️ | Whole method is one paragraph in JSON-LD — `splitSingleParagraph` splits it into sentence steps (v0.32.6). 403 to plain curl; works via the import route locally but **blocked (403) from Netlify's network in prod (Dec 2026) → use Paste**; originally worked via the import route's browser headers. |
| Allrecipes / Serious Eats / Simply Recipes / The Spruce | Dotdash Meredith | — | ❌ (from dev network, Dec 2026) | HTTP 402 (Googlebot UA: 460) — bot wall, not a parser issue. Unverified from Netlify's network. Fallback: paste import. |
| Cookie and Kate / Chefkoch | cookieandkate.com, chefkoch.de | — | ❌ | 403 bot block. Fallback: paste import. |
| Tasteline | tasteline.com | Claude | ❌ | No recipe JSON-LD and no recipe text for the Claude fallback (content looks JS-rendered): Claude returned an empty recipe. Now a clean 422 pointing to Paste (v0.32.7). |
| Cookidoo | cookidoo.* | Paste | ⚠️ | Auth-gated. Paste text has inline TM notation (`5 min \| Varoma \| Speed 1`); `sourceHint` injected into Claude prompt preserves it. Deferred TM enrichment reads accurate params instead of regenerating. Photos: page links are named small sizes; dropping the `t_…` segment gives the original. |
| NYT Cooking | cooking.nytimes.com | Paste | ⚠️ | Auth-gated. Paste text has "Step N" prefix labels and bullet-char ingredients; `sourceHint` tells Claude to strip them and ignore the trailing nutrition section. |
| YouTube | youtube.com · youtu.be | YouTube | ✅ | Custom path — fetches watch page, extracts `shortDescription` from `ytInitialPlayerResponse`. Thumbnail: `maxresdefault.jpg` → `hqdefault.jpg` fallback. Supports `/watch?v=`, `/shorts/`, `youtu.be/` formats. |
| Notion | *.notion.site · notion.so | Notion API | ✅ | SPA — HTML is empty JS shell. Custom path calls `loadPageChunk` (works for any public page, no auth). Block tree traversed in `content`-array order; serialised to plain text → Claude. First `image` block's `display_source`/`source` URL used as hero image. Page ID = last 32 hex chars of URL. Non-English handled by existing translate pipeline. |
| Non-English sites | various | any + translate | ⚠️ | `looksNonEnglish(recipe)` → parallel `translateRecipe()` call on any path. |

---

**To add a new site:** import a recipe, note which path fired, record the quirk above. For recurring failures add a row to the "Known site-specific behaviours" table in `CLAUDE.md`.
