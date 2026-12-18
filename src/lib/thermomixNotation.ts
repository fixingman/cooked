// Reads Thermomix settings that the recipe text states explicitly ("5 min/100°C/speed 1",
// "10 sec/speed 7", "3 min/Varoma/speed 2", "reverse", "simmering basket"…).
//
// Why: the AI adaptation used to be the only source, so even a Cookidoo step that spelled out its
// settings could be re-invented slightly wrong. Explicit text now wins over the model; whatever the
// model had to guess is flagged `inferred` so cook mode can say so.
import type { ThermomixAccessory, ThermomixMode, ThermomixStep } from "@/types/recipe";
import { extractDurationSeconds } from "@/lib/stepSignals";

export interface ParsedNotation {
  speed?: number;
  tempC?: number | "Varoma";
  timeSeconds?: number;
  reverse?: boolean;
  turbo?: boolean;
  dough?: boolean;
  noCup?: boolean;
  mode?: ThermomixMode;
  accessories?: ThermomixAccessory[];
}

const SPEED_RE = /(?:speed|stufe|niveau|hastighet|vitesse|nopeus)\s*(0[.,]5|spoon|stir|\d{1,2})(?!\d|[.,]\d)/i;
const SPOON_RE = /spoon\s*speed|rührstufe|stirring speed/i;
const TEMP_RE = /(\d{2,3})\s*°\s*C/i;
const MIN_SEC_RE = /(\d+)\s*min(?:ute)?s?\s*(?:and\s*)?(\d+)\s*sec(?:ond)?s?/i;

/** The sentence/clause that carries the machine settings (the one mentioning speed/turbo/dough mode). */
function settingsClause(text: string): string | null {
  const parts = text.split(/(?<=[.!?])\s+|\n+/);
  const hit = parts.find((p) => SPEED_RE.test(p) || SPOON_RE.test(p) || /\bturbo\b/i.test(p) || /dough\s*mode|teigknet/i.test(p) || /slow[\s-]?cook|sous[\s-]?vide|thermo[\s-]?serve/i.test(p));
  return hit ?? null;
}

export function parseThermomixNotation(text: string): ParsedNotation | null {
  if (!text) return null;
  const clause = settingsClause(text);
  if (!clause) return null;

  const out: ParsedNotation = {};

  const sp = clause.match(SPEED_RE);
  if (sp) {
    const v = sp[1].toLowerCase();
    if (v === "spoon" || v === "stir") out.speed = 0.5;
    else {
      const n = parseFloat(v.replace(",", "."));
      if (n === 0.5 || (Number.isInteger(n) && n >= 0 && n <= 10)) out.speed = n;
    }
  } else if (SPOON_RE.test(clause)) out.speed = 0.5;

  const mode: ThermomixMode | null =
    /slow[\s-]?cook|schongaren|slow cooker/i.test(clause) ? "slow-cook" :
    /sous[\s-]?vide/i.test(clause) ? "sous-vide" :
    /thermo[\s-]?serve|warmhalten|keep warm mode/i.test(clause) ? "thermo-serve" : null;
  if (mode) out.mode = mode;

  if (/\bturbo\b/i.test(clause)) { out.turbo = true; out.speed = out.speed ?? 10; }
  if (/dough\s*mode|teigknet/i.test(clause)) out.dough = true;
  if (/\breverse\b|counter-?clockwise|linkslauf|↺|⟲/i.test(clause)) out.reverse = true;
  if (/without (?:the )?measuring cup|measuring cup (?:off|removed)|ohne messbecher|\bMC off\b/i.test(clause)) out.noCup = true;

  if (/\bvaroma\b(?!\s*(?:dish|tray|container|behälter))/i.test(clause)) out.tempC = "Varoma";
  else {
    const t = clause.match(TEMP_RE);
    if (t) {
      const c = parseInt(t[1], 10);
      if (c >= 37 && c <= 120) out.tempC = c;
    }
  }

  const ms = clause.match(MIN_SEC_RE);
  const secs = ms ? parseInt(ms[1], 10) * 60 + parseInt(ms[2], 10) : extractDurationSeconds(clause);
  // Normal operations top out at 3 h; slow cook / sous vide legitimately run up to 12 h.
  if (secs !== undefined && secs <= (out.mode === "slow-cook" || out.mode === "sous-vide" ? 43_200 : 10_800)) out.timeSeconds = secs;

  const acc: ThermomixAccessory[] = [];
  const whole = text;
  if (/simmering basket|gareinsatz|simmering-basket/i.test(whole)) acc.push("simmering-basket");
  if (/varoma\s*(?:dish|tray|container)|varoma-?behälter|varoma-?einlegeboden/i.test(whole)) acc.push("varoma-tray");
  if (/butterfly|rührhilfe|schmetterling/i.test(whole)) acc.push("butterfly");
  if (acc.length) out.accessories = acc;

  return Object.keys(out).length ? out : null;
}

/**
 * Combine the model's suggestion with what the original text states. Explicit text wins field by
 * field; `inferred` is true unless the text gave at least speed AND time (everything essential).
 */
export function reconcileThermomix(ai: ThermomixStep, originalText: string): ThermomixStep {
  const parsed = parseThermomixNotation(originalText);
  if (!parsed) return { ...ai, inferred: true };

  const merged: ThermomixStep = {
    ...ai,
    ...(parsed.speed !== undefined ? { speed: parsed.speed } : {}),
    ...(parsed.tempC !== undefined ? { tempC: parsed.tempC } : {}),
    ...(parsed.timeSeconds !== undefined ? { timeSeconds: parsed.timeSeconds } : {}),
    ...(parsed.reverse ? { reverse: true } : {}),
    ...(parsed.turbo ? { turbo: true } : {}),
    ...(parsed.dough ? { dough: true } : {}),
    ...(parsed.noCup ? { noCup: true } : {}),
    ...(parsed.mode ? { mode: parsed.mode } : {}),
    ...(parsed.accessories ? { accessories: Array.from(new Set([...(ai.accessories ?? []), ...parsed.accessories])) } : {}),
  };
  // The text says "speed 1" with no temperature and the model invented heat → trust the text.
  if (parsed.speed !== undefined && parsed.tempC === undefined && parsed.timeSeconds !== undefined &&
      !/°\s*C|varoma|temperature|heat|cook|simmer|boil/i.test(originalText)) {
    merged.tempC = 0;
  }
  merged.inferred = !(parsed.speed !== undefined && parsed.timeSeconds !== undefined);
  return merged;
}
