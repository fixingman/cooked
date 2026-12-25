// Cook-mode progress that survives reloads, locked phones and accidental closes.
//
// Device-local only (never synced): a half-finished cook on one device means
// nothing on another. Timers store an absolute end time, so they keep "running"
// while the page is closed — on return the remaining time is simply recomputed.

export const COOK_SESSION_KEY = "cooked-cook-sessions";
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export interface CookTimer {
  total: number;          // seconds
  endsAt: number | null;  // epoch ms while running, null when paused / idle / done
  remaining: number;      // seconds; authoritative while not running
}

export interface CookSession {
  stepIndex: number;
  timers: Record<string, CookTimer>;
  /** Ids of ingredients ticked off as gathered. */
  done?: string[];
  /** Order the steps were cooked in (indexes into the recipe's own list); absent = as written. */
  order?: number[];
  savedAt: number;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;
type SessionMap = Record<string, CookSession>;

export function newTimer(total: number): CookTimer {
  return { total, endsAt: null, remaining: total };
}

export function isRunning(t: CookTimer): boolean {
  return t.endsAt != null;
}

export function timerRemaining(t: CookTimer, now: number): number {
  if (t.endsAt == null) return t.remaining;
  return Math.max(0, Math.ceil((t.endsAt - now) / 1000));
}

export function startTimer(t: CookTimer, now: number): CookTimer {
  const rem = t.remaining > 0 ? t.remaining : t.total; // a finished timer restarts
  return { ...t, remaining: rem, endsAt: now + rem * 1000 };
}

export function pauseTimer(t: CookTimer, now: number): CookTimer {
  return { ...t, remaining: timerRemaining(t, now), endsAt: null };
}

/**
 * "A bit longer": extends a running or paused timer; a finished one starts again with just the extra
 * time. `total` stays the step's own length, so restarting it later is unchanged.
 */
export function addTime(t: CookTimer, seconds: number, now: number): CookTimer {
  const left = timerRemaining(t, now);
  if (t.endsAt != null && left > 0) return { ...t, endsAt: t.endsAt + seconds * 1000 };
  if (left > 0) return { ...t, remaining: left + seconds };
  return { ...t, remaining: seconds, endsAt: now + seconds * 1000 };
}

/** Stops every running timer whose time is up. Returns the ids that just finished. */
export function settleTimers(
  timers: Record<string, CookTimer>,
  now: number
): { timers: Record<string, CookTimer>; finished: string[] } {
  const finished: string[] = [];
  let changed = false;
  const next: Record<string, CookTimer> = {};
  for (const [id, t] of Object.entries(timers)) {
    if (t.endsAt != null && t.endsAt <= now) {
      next[id] = { ...t, endsAt: null, remaining: 0 };
      finished.push(id);
      changed = true;
    } else {
      next[id] = t;
    }
  }
  return { timers: changed ? next : timers, finished };
}

function isTimer(v: unknown): v is CookTimer {
  if (!v || typeof v !== "object") return false;
  const t = v as CookTimer;
  return Number.isFinite(t.total) && Number.isFinite(t.remaining) &&
    (t.endsAt === null || Number.isFinite(t.endsAt));
}

function readMap(storage: StorageLike): SessionMap {
  try {
    const raw = storage.getItem(COOK_SESSION_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function isTrivial(s: CookSession): boolean {
  return s.stepIndex === 0 && !s.done?.length &&
    Object.values(s.timers).every((t) => t.endsAt == null && t.remaining === t.total);
}

export function loadSession(
  recipeId: string,
  order: number[],
  now: number,
  storage: StorageLike
): CookSession | null {
  const s = readMap(storage)[recipeId];
  if (!s || typeof s !== "object" || !Number.isFinite(s.savedAt)) return null;
  if (now - s.savedAt > SESSION_TTL_MS || order.length === 0) return null;
  const timers: Record<string, CookTimer> = {};
  for (const [id, t] of Object.entries(s.timers ?? {})) if (isTimer(t)) timers[id] = t;
  // Resuming in another order: go to the same step, wherever it now sits.
  const at = Number.isInteger(s.stepIndex) ? Math.min(Math.max(0, s.stepIndex), order.length - 1) : 0;
  const stepIndex = Math.max(0, order.indexOf(Array.isArray(s.order) ? s.order[at] : at));
  const done = Array.isArray(s.done) ? s.done.filter((x) => typeof x === "string") : [];
  return { stepIndex, timers, done, savedAt: s.savedAt };
}

export function saveSession(
  recipeId: string,
  session: Omit<CookSession, "savedAt">,
  now: number,
  storage: StorageLike
): void {
  try {
    const map = readMap(storage);
    for (const [id, s] of Object.entries(map)) {
      if (!s || now - s.savedAt > SESSION_TTL_MS) delete map[id];
    }
    const full = { ...session, savedAt: now };
    if (isTrivial(full)) delete map[recipeId];
    else map[recipeId] = full;
    storage.setItem(COOK_SESSION_KEY, JSON.stringify(map));
  } catch {
    // storage full / unavailable — progress just won't persist
  }
}

export function clearSession(recipeId: string, storage: StorageLike): void {
  try {
    const map = readMap(storage);
    delete map[recipeId];
    storage.setItem(COOK_SESSION_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

/** Seconds a step's timer should run for. Thermomix mode prefers the machine time. */
export function stepTimerSeconds(
  step: { durationSeconds?: number; thermomix?: { timeSeconds: number } },
  thermomixMode: boolean
): number {
  if (thermomixMode && step.thermomix && step.thermomix.timeSeconds > 0) {
    return step.thermomix.timeSeconds;
  }
  return step.durationSeconds && step.durationSeconds > 0 ? step.durationSeconds : 0;
}
