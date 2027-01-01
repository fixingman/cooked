/**
 * Version of the recipe-import parser output. Imports are stamped with this; "Refresh imported
 * recipes" (Settings) offers to re-read any URL import stamped with an older number.
 *
 * BUMP THIS whenever a parser change would alter what an existing page produces — ingredient
 * parsing, JSON-LD handling, step splitting, yield parsing (lib/parseJsonLd.ts, recipeImport.ts).
 * Don't bump for UI-only or unrelated changes: each bump makes every URL import eligible again.
 *
 * History: 1 = Dec 2026 scraper audit (v0.32.6–v0.33.0). 2 = Dec 2026 HTML-entity decoding (`&quot;`, `&eacute;`… no longer turned into spaces in
 * ingredients/steps). 3 = ranges keep both ends ("1-2 tsp", "2 to 3"). 4 = "(optional)" marks
 * the ingredient instead of staying in its name. Recipes with no stamp count as 0.
 */
export const PARSER_VERSION = 4;
