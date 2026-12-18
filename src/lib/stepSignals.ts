// Timers and temperatures read out of step text ("Bake 20–25 minutes at 180°C").
//
// Imports store steps as plain sentences, so without this the cook-mode timer only ever worked for
// the built-in starters. Pure, language-light (English + a few common units from Nordic/German/
// French pages) and free — no AI. Used at import/refresh time (`withStepSignals`) and as a runtime
// fallback for recipes saved before this existed (`resolveStepSignals`).
import type { CookingStep } from "@/types/recipe";

const MAX_TIMER_SECONDS = 12 * 60 * 60; // longer than the cook-session TTL is not a countdown
const MIN_TEMP_C = 40;
const MAX_TEMP_C = 300;

const UNIT = String.raw`(?:seconds?|secs?|sekunder?|sekunden?|secondes?|minutes?|mins?|minuter?|minuten|minuutti\w*|hours?|hrs?|timmar?|timme|stunden?|stunde|heures?|heure|tuntia|h)`;
const NUM = String.raw`\d+(?:[.,]\d+)?`;
// "20", "20-25", "20–25", "20 to 25", "1½" handled by caller
const RANGE = String.raw`(${NUM})(?:\s*(?:-|–|—|to|till|bis|à|a)\s*(${NUM}))?`;
const DURATION_RE = new RegExp(String.raw`(?<![\w.])${RANGE}\s*(${UNIT})(?![a-zA-Z])`, "giu");
const MIN_AND_SEC_RE = new RegExp(String.raw`(?<![\w.])(\d+)\s*(?:minutes?|mins?|minuter?|minuten)\s*(?:and\s*)?(\d+)\s*(?:seconds?|secs?|sekunder?|sekunden)(?![a-zA-Z])`, "iu");
const HOUR_AND_MIN_RE = new RegExp(String.raw`(?<![\w.])(${NUM})\s*(?:hours?|hrs?|h|timmar?|timme|stunden?|stunde|heures?)\s*(?:and\s*)?(\d+)\s*(?:minutes?|mins?|minuter?|minuten)(?![a-zA-Z])`, "iu");

function unitSeconds(unit: string): number {
  const u = unit.toLowerCase();
  if (/^(s|sec|secs|second|seconds|sekund|sekunder|sekunden|seconde|secondes)$/.test(u)) return 1;
  if (/^(h|hr|hrs|hour|hours|timme|timmar|stunde|stunden|heure|heures|tuntia)$/.test(u)) return 3600;
  return 60; // minute family
}

function toNumber(s: string): number {
  return parseFloat(s.replace(",", "."));
}

/**
 * First duration in the text, in seconds. A range ("10–12 minutes") uses its lower bound — a timer
 * that rings a little early is safer than one that rings late. Returns undefined when there is none
 * or it is longer than 12 h.
 */
export function extractDurationSeconds(text: string): number | undefined {
  if (!text) return undefined;

  const ms = text.match(MIN_AND_SEC_RE);
  if (ms) return parseInt(ms[1], 10) * 60 + parseInt(ms[2], 10);

  const hm = text.match(HOUR_AND_MIN_RE);
  if (hm) {
    const secs = Math.round(toNumber(hm[1]) * 3600 + parseInt(hm[2], 10) * 60);
    return secs > 0 && secs <= MAX_TIMER_SECONDS ? secs : undefined;
  }

  DURATION_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = DURATION_RE.exec(text))) {
    const [, a, , unit] = m;
    // "h" alone is only a unit right after a number, and the match above guarantees that.
    const secs = Math.round(toNumber(a) * unitSeconds(unit));
    if (secs > 0 && secs <= MAX_TIMER_SECONDS) return secs;
  }
  return undefined;
}

const TEMP_RE = new RegExp(String.raw`(?<![\w.])(\d{2,3})(?:\s*(?:-|–|—|to)\s*(\d{2,3}))?\s*(?:°|º|˚|\s*degrees?\s*)\s*(celsius|fahrenheit|c|f)(?![a-zA-Z])`, "iu");
const BARE_UNIT_TEMP_RE = new RegExp(String.raw`(?<![\w.])(\d{2,3})\s*(celsius|fahrenheit)(?![a-zA-Z])`, "iu");
const GAS_MARK: Record<number, number> = { 1: 140, 2: 150, 3: 170, 4: 180, 5: 190, 6: 200, 7: 220, 8: 230, 9: 240 };

export function fahrenheitToCelsius(f: number): number {
  return Math.round(((f - 32) * 5) / 9);
}

export function celsiusToFahrenheit(c: number): number {
  return Math.round((c * 9) / 5 + 32);
}

/** Oven/pan temperature in °C mentioned in the text (Fahrenheit and gas marks converted), or undefined. */
export function extractTemperatureC(text: string): number | undefined {
  if (!text) return undefined;
  const m = text.match(TEMP_RE) ?? text.match(BARE_UNIT_TEMP_RE);
  if (m) {
    const value = parseInt(m[1], 10);
    const unit = (m[3] ?? m[2] ?? "").toLowerCase();
    const c = unit.startsWith("f") ? fahrenheitToCelsius(value) : value;
    if (c >= MIN_TEMP_C && c <= MAX_TEMP_C) return c;
    return undefined;
  }
  const gas = text.match(/gas\s*mark\s*(\d)/i);
  if (gas) return GAS_MARK[parseInt(gas[1], 10)];
  return undefined;
}

export function formatTemperature(celsius: number, units: "metric" | "imperial"): string {
  return units === "imperial" ? `${celsiusToFahrenheit(celsius)}°F` : `${celsius}°C`;
}

/** Fill `durationSeconds` / `temperature` from the instruction where they are missing. Never overwrites. */
export function withStepSignals<T extends CookingStep>(step: T): T {
  const duration = step.durationSeconds ?? extractDurationSeconds(step.instruction);
  const temperature = step.temperature ?? extractTemperatureC(step.instruction);
  if (duration === step.durationSeconds && temperature === step.temperature) return step;
  return {
    ...step,
    ...(duration !== undefined ? { durationSeconds: duration } : {}),
    ...(temperature !== undefined ? { temperature } : {}),
  };
}

export function withStepsSignals<T extends CookingStep>(steps: T[]): T[] {
  return steps.map(withStepSignals);
}
