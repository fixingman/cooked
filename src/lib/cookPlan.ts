// The cooking strip: what you do, what cooks by itself, and what fits inside a wait.
//
// Per step we only need a few facts (hands-on minutes, unattended minutes, which steps it needs).
// They come from one small AI call per recipe, or from the step text when there is none. The
// schedule is worked out here, never by the model, so a wrong fact can make a time inaccurate but
// can't produce an order that breaks a step's needs.
import type { CookingStep } from "@/types/recipe";
import { withStepSignals } from "@/lib/stepSignals";

export interface StepFact {
  /** Minutes you are busy (at least 1: somebody has to start it). */
  on: number;
  /** Minutes it then goes on without you. */
  off: number;
  /** "Fry onion and spices" */
  label: string;
  /** Follows "while": "the sauce simmers" */
  wait?: string;
  /** Indexes of earlier steps that must be finished first. */
  needs: number[];
  /** Its result can't stand around (boiled pasta), so it must not be pulled forward. */
  fresh?: boolean;
}

export interface Part {
  step: number; // position in the order on screen
  kind: "on" | "off";
  start: number;
  minutes: number;
  label: string;
  wait: string;
}

export interface PlanView {
  /** order[position] = index in recipe.steps */
  order: number[];
  parts: Part[];
  total: number;
  hands: number;
}

export interface PlanPair {
  original: PlanView;
  /** Only when a different order saves enough to be worth reading the steps in it. */
  faster: PlanView | null;
}

export const MIN_SAVING = 10;
const NEAR_TIE = 5;
export const MAX_ON = 240;
export const MAX_OFF = 72 * 60;
export const MAX_PLAN_STEPS = 40;
export const MAX_PLAN_CHARS = 12_000;

/** One press of + or −: single minutes when short, bigger round steps when long. */
export function nudgeMinutes(n: number, direction: 1 | -1, max: number): number {
  const near = direction > 0 ? n : n - 1;
  const by = near < 10 ? 1 : near < 60 ? 5 : near < 180 ? 15 : 60;
  const next = direction > 0 ? (Math.floor(n / by) + 1) * by : (Math.ceil(n / by) - 1) * by;
  return Math.min(max, Math.max(1, next));
}

/** Identifies the step texts a set of facts was worked out from: edited steps need new facts. */
export function planKey(steps: Pick<CookingStep, "instruction">[]): string {
  const s = steps.map((x) => x.instruction.trim()).join("\n");
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `${steps.length}-${h.toString(36)}`;
}

// ─── Facts ───────────────────────────────────────────────────────────────────

const UNATTENDED = /\b(?:marinat|refrigerat|chill|freez|rest(?:s|ing)?\b|ris(?:e|es|ing)\b|prov(?:e|es|ing)\b|proof|soak|simmer|bak(?:e|es|ing)\b|roast|grill|broil|braise|steam|slow.?cook|stand\b|set aside for|cool|boil)/i;

/** Without AI: times read from the text, one step after another, nothing assumed to overlap. */
export function guessFacts(steps: CookingStep[]): StepFact[] {
  return steps.map((raw, i) => {
    const step = withStepSignals(raw);
    const minutes = step.durationSeconds
      ? Math.max(1, Math.round(step.durationSeconds / 60))
      : /overnight/i.test(step.instruction) ? 480 : 0;
    const off = minutes >= 5 && UNATTENDED.test(step.instruction) ? minutes : 0;
    return {
      on: off ? 2 : minutes || 3,
      off,
      label: step.shortLabel || `Step ${i + 1}`,
      wait: `step ${i + 1} cooks`,
      needs: i ? [i - 1] : [],
    };
  });
}

/** One small AI call is only worth it if there is a wait to fill, or two ways to compare. */
export function worthPlanning(steps: CookingStep[], thermomix: boolean): boolean {
  if (steps.length < 3 || steps.length > MAX_PLAN_STEPS) return false;
  if (steps.reduce((n, s) => n + s.instruction.length, 0) > MAX_PLAN_CHARS) return false;
  return thermomix || guessFacts(steps).some((f) => f.off >= MIN_SAVING);
}

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim().replace(/[.!]+$/, "").slice(0, max) : "";

/** Never trust model output: null unless there is exactly one usable entry for every step. */
export function sanitizeFacts(raw: unknown, stepCount: number): StepFact[] | null {
  if (!Array.isArray(raw) || raw.length !== stepCount) return null;
  const out: StepFact[] = [];
  for (let i = 0; i < stepCount; i++) {
    const o = raw[i] as Record<string, unknown> | null;
    if (!o || typeof o !== "object" || o.n !== i + 1) return null;
    const { on, off } = o;
    if (typeof on !== "number" || typeof off !== "number" || !(on >= 0) || !(off >= 0)) return null;
    if (on > MAX_ON || off > MAX_OFF || !Array.isArray(o.needs)) return null;
    const needs = Array.from(new Set(o.needs as unknown[]))
      .filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= i)
      .map((n) => n - 1);
    const label = text(o.do, 60);
    if (!label) return null;
    const wait = text(o.wait, 60);
    out.push({
      on: Math.max(1, Math.round(on)),
      off: Math.round(off),
      label,
      ...(wait ? { wait } : {}),
      needs,
      ...(o.fresh === true ? { fresh: true } : {}),
    });
  }
  return out;
}

/** Facts that were already worked out, coming from outside (a shared recipe): same checks as the model's. */
export function checkFacts(facts: unknown, stepCount: number): StepFact[] | null {
  if (!Array.isArray(facts)) return null;
  return sanitizeFacts(facts.map((f, i) => f && typeof f === "object" && {
    ...f,
    n: i + 1,
    do: f.label,
    needs: Array.isArray(f.needs) ? f.needs.map((n: unknown) => (typeof n === "number" ? n + 1 : n)) : null,
  }), stepCount);
}

/** Same recipe with the machine: its saved settings give the times, so no second AI call. */
function thermomixFacts(facts: StepFact[], steps: CookingStep[]): (StepFact & { bowl: number })[] {
  return facts.map((f, i) => {
    const tm = steps[i]?.thermomix;
    if (!tm) return { ...f, bowl: 0 };
    const machine = tm.timeSeconds / 60;
    const heated = tm.tempC !== 0;
    // Dough still has to rise and a mousse still has to chill after the machine is done; a sauce
    // that simmers in the bowl does not simmer again.
    const rest = heated && f.off <= machine * 1.5 + 10 ? 0 : f.off;
    const run = machine >= 2 ? Math.round(machine) : 0;
    const on = Math.min(f.on, 3) + (run ? 0 : machine >= 1 ? 1 : 0);
    return { ...f, on, off: run + rest, wait: run && !rest ? "the Thermomix works" : f.wait, bowl: on + run };
  });
}

// ─── Schedule ────────────────────────────────────────────────────────────────

function schedule(facts: (StepFact & { bowl?: number })[], reorder: boolean): PlanView {
  const n = facts.length;
  const last = n - 1;
  const needsOf = (i: number) => (i === last ? facts.map((_, j) => j).filter((j) => j !== last) : facts[i].needs);
  const start: number[] = Array(n).fill(-1);
  const end: number[] = Array(n).fill(-1);
  const left = new Set(facts.map((_, i) => i));
  let free = 0;      // when you are free
  let bowlFree = 0;  // when the Thermomix bowl is

  // A fresh result should be ready together with everything else it is combined with.
  const notBefore = (i: number): number => {
    if (!facts[i].fresh) return 0;
    let at = 0;
    facts.forEach((c, j) => {
      if (j === i || !c.needs.includes(i)) return;
      for (const d of c.needs) {
        if (d === i || facts[d].needs.includes(i)) continue;
        at = Math.max(at, end[d] < 0 ? Infinity : end[d] - facts[i].on - facts[i].off);
      }
    });
    return at;
  };

  while (left.size) {
    const ids = Array.from(left);
    let pick = -1;
    let pickAt = Infinity;
    let spare = -1;
    let spareAt = Infinity;
    for (const i of reorder ? ids : ids.slice(0, 1)) {
      if (needsOf(i).some((d) => end[d] < 0)) continue;
      const at = Math.max(free, facts[i].bowl ? bowlFree : 0, ...needsOf(i).map((d) => end[d]));
      if (at < spareAt) { spare = i; spareAt = at; }
      const wanted = reorder ? Math.max(at, notBefore(i)) : at;
      if (wanted < pickAt) { pick = i; pickAt = wanted; }
    }
    if (pick < 0) { pick = spare; pickAt = spareAt; } // two fresh steps waiting for each other
    start[pick] = pickAt;
    end[pick] = pickAt + facts[pick].on + facts[pick].off;
    free = pickAt + facts[pick].on;
    if (facts[pick].bowl) bowlFree = pickAt + (facts[pick].bowl ?? 0);
    left.delete(pick);
  }

  const order = facts.map((_, i) => i).sort((a, b) => start[a] - start[b]);
  const parts: Part[] = order.flatMap((i, step) => {
    const f = facts[i];
    const base = { step, label: f.label, wait: f.wait ?? `step ${step + 1} cooks` };
    return [
      { ...base, kind: "on" as const, start: start[i], minutes: f.on },
      ...(f.off ? [{ ...base, kind: "off" as const, start: start[i] + f.on, minutes: f.off }] : []),
    ];
  });
  return { order, parts, total: Math.max(0, ...end), hands: facts.reduce((s, f) => s + f.on, 0) };
}

/** "Return to step 2" would point at the wrong step after a reorder. */
const mentionsStepNumber = (steps: CookingStep[]) => steps.some((s) => /\bsteps?\s*\d/i.test(s.instruction));

export function planPair(steps: CookingStep[], known: StepFact[] | null, thermomix = false): PlanPair {
  const base = known && known.length === steps.length ? known : null;
  const facts = base ?? guessFacts(steps);
  const used = thermomix ? thermomixFacts(facts, steps) : facts;
  const original = schedule(used, false);
  if (!base || mentionsStepNumber(steps)) return { original, faster: null };
  const other = schedule(used, true);
  const worth = original.total - other.total >= MIN_SAVING && other.order.some((x, i) => x !== i);
  return { original, faster: worth ? other : null };
}

/**
 * The easier way to cook it: total time plus hands-on time, lowest wins (busy minutes count twice).
 * A near tie goes to standard, which leaves no bowl to wash.
 */
export function thermomixIsEasier(standard: PlanView, thermomix: PlanView): boolean {
  return standard.total + standard.hands - (thermomix.total + thermomix.hands) >= NEAR_TIE;
}

/** What the less convenient way costs you extra, compared with the easier one. */
export function extraCost(easier: PlanView, other: PlanView): string {
  const time = other.total - easier.total;
  const hands = other.hands - easier.hands;
  if (time >= NEAR_TIE) return `+${formatSpan(time)}`;
  if (hands >= NEAR_TIE) return `+${hands} min hands-on`;
  return "About the same";
}

export function formatSpan(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  return minutes % 60 ? `${h} h ${minutes % 60} min` : `${h} h`;
}

// ─── Strip ───────────────────────────────────────────────────────────────────

export interface Segment {
  start: number;
  minutes: number;
  on: Part[];
  off: Part[];
}

/**
 * Cuts the schedule where something changes. On the recipe page, back-to-back work is one block;
 * in cook mode (`perStep`) every step keeps its own.
 */
export function segments(view: PlanView, perStep = false): Segment[] {
  const cuts = Array.from(new Set(view.parts.flatMap((p) => [p.start, p.start + p.minutes]))).sort((a, b) => a - b);
  const out: Segment[] = [];
  let lastKey = "";
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [from, to] = [cuts[i], cuts[i + 1]];
    const now = view.parts.filter((p) => p.start <= from && from < p.start + p.minutes);
    const on = now.filter((p) => p.kind === "on");
    const off = now.filter((p) => p.kind === "off");
    const key = `${on.length ? "on" : ""}|${off.length ? "off" : ""}|${on.length && (perStep || off.length) ? on[0].step : ""}`;
    const prev = out[out.length - 1];
    if (prev && key === lastKey) {
      prev.minutes += to - from;
      for (const p of on) if (!prev.on.includes(p)) prev.on.push(p);
      for (const p of off) if (!prev.off.includes(p)) prev.off.push(p);
    } else {
      out.push({ start: from, minutes: to - from, on, off });
    }
    lastKey = key;
  }
  return out;
}

const lower = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/** One line about a block: "11 min · Fry onion, while the chicken marinates (30 min)." */
export function describeSegment(s: Segment): { lead: string; rest: string } {
  const waits = s.off
    .map((p) => (p.minutes === s.minutes ? p.wait : `${p.wait} (${formatSpan(p.minutes)})`))
    .join(" and ");
  if (!s.on.length) return { lead: `${formatSpan(s.minutes)} free`, rest: ` while ${waits}.` };
  const work = s.on.map((p, i) => (i ? lower(p.label) : p.label)).join(", then ");
  return { lead: formatSpan(s.minutes), rest: ` · ${work}${waits ? `, while ${waits}` : ""}.` };
}
