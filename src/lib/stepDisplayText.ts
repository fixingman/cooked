// The recipe page is for reading what a dish involves, so Thermomix settings written into a step
// ("grind | 15 sec | Speed 8 |.") are left out there. Display only: the saved text keeps them, and
// cook mode reads them from it (lib/thermomixNotation).

// One setting between two pipes. Listing them (rather than "any short text") keeps the words
// between two sets of settings from being swallowed as if they were one.
const SETTING = String.raw`(?:\d+(?:[.,]\d+)?\s*(?:sec|min|h)[a-z]*(?:\s*\d+\s*sec[a-z]*)?|\d+\s*°\s*[CF]?|varoma|(?:reverse\s*)?speed\s*(?:[\d.,½-]+|spoon|stir|soft)|reverse(?:\s+(?:blade|direction))?|turbo[^|,.]{0,12}|(?:dough|knead)[^|,.]{0,10}|gentle stir(?:ring)?(?:\s+speed)?|[^\w\s|.,]{1,3})`;
/** "| 5 min | 100°C | Speed 1 |" */
const PIPE_RUN = new RegExp(String.raw`\s*\|(?:\s*${SETTING}\s*\|)+`, "gi");
/** "5 min/100°C/speed 1" */
const SLASH_RUN = /\s*(?:\d+\s*(?:sec|min)\w*\s*)(?:\/\s*[^\/\n,.]{1,20}?\s*)*\/\s*speed\s*(?:\d+(?:[.,]5)?|stir|spoon)(?:\s*-\s*\d+)?/gi;
const IS_SETTING = /speed|varoma|reverse|turbo|dough|knead|°|\d+\s*(?:sec|min)/i;
/** "Cook for | 5 min |…" would be left as "Cook for." — keep the settings in that case. */
const DANGLING = /\b(?:for|at|on|to|with|and|then|set|use)\s*(?=[.,;:]|$)/i;

export function hideMachineSettings(text: string): string {
  const out = text
    .replace(PIPE_RUN, (run) => (IS_SETTING.test(run) ? "" : run))
    .replace(SLASH_RUN, "")
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/ {2,}/g, " ")
    .trim();
  if (out === text) return text;
  return /[a-z]/i.test(out) && !DANGLING.test(out) ? out : text;
}

/**
 * Cooking mode shows time / temperature / speed as slots above the text. Drop the written copy, but
 * only when it is one set of settings that the recipe itself stated: a step with two operations
 * needs both, and guessed slots must not replace the text.
 */
export function hideRepeatedSettings(text: string, tm: { inferred?: boolean; timeSeconds: number }): string {
  const runs = [...(text.match(PIPE_RUN) ?? []).filter((r) => IS_SETTING.test(r)), ...(text.match(SLASH_RUN) ?? [])];
  return runs.length === 1 && !tm.inferred && tm.timeSeconds > 0 ? hideMachineSettings(text) : text;
}
