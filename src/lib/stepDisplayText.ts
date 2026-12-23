// The recipe page is for reading what a dish involves, so Thermomix settings written into a step
// ("grind | 15 sec | Speed 8 |.") are left out there. Display only: the saved text keeps them, and
// cook mode reads them from it (lib/thermomixNotation).

/** "| 5 min | 100°C | Speed 1 |" — two or more pipes around short segments. */
const PIPE_RUN = /\s*\|(?:[^|\n]{1,30}\|)+/g;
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
