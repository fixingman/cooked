/**
 * Last-write-wins sync for item collections (pantry, shopping list, user recipes).
 *
 * Why: the old merge was "union by id, remote wins". With no record of deletions or edit times, a
 * removed item came back from any copy that still held it, and an offline edit to an existing item
 * was overwritten by the older remote copy (BUG-015: Milk returned to the shopping list, Rice
 * became "low" again after an offline restart + reconnect).
 *
 * Model:
 *  - every item may carry `updatedAt` (ISO UTC) — set whenever the item changes;
 *  - a delete keeps the item but sets `deletedAt` (and `updatedAt`) — a "tombstone";
 *  - merge keeps, per id, whichever copy was written last; a tombstone beats an older live copy;
 *  - tombstones are pruned after TOMBSTONE_TTL_MS.
 *
 * Compatibility: items without `updatedAt` (data written before this) count as "oldest", so with two
 * legacy copies the remote still wins — identical to the previous behaviour. Tombstones keep the
 * full item payload so an older app version that ignores `deletedAt` shows a ghost item rather than
 * crashing on missing fields.
 *
 * Known limit: ordering relies on device clocks (last write wins). Large skew can pick the wrong
 * side; acceptable for a single-user, few-device app.
 */

export interface Syncable {
  id: string;
  updatedAt?: string;
  deletedAt?: string;
}

export const TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const stampOf = (i: Syncable): string => i.updatedAt ?? i.deletedAt ?? "";

export function isLive(i: Syncable): boolean {
  return !i.deletedAt;
}

export function liveOnly<T extends Syncable>(items: T[]): T[] {
  return items.filter(isLive);
}

/** Next timestamp: now, but strictly after `prev` so a backwards clock can't make an edit lose to its own past. */
function nextStamp(now: number, prev?: string): string {
  const base = prev ? Date.parse(prev) : NaN;
  return new Date(Number.isFinite(base) && base >= now ? base + 1 : now).toISOString();
}

function pickNewer<T extends Syncable>(local: T, remote: T): T {
  const a = stampOf(local);
  const b = stampOf(remote);
  if (a > b) return local;
  if (b > a) return remote;
  // Tie (incl. two legacy copies): a deletion wins over a live copy; otherwise remote, as before.
  if (local.deletedAt && !remote.deletedAt) return local;
  return remote;
}

function pruneTombstones<T extends Syncable>(items: T[], now: number): T[] {
  return items.filter(i => !i.deletedAt || now - Date.parse(i.deletedAt) < TOMBSTONE_TTL_MS || Number.isNaN(Date.parse(i.deletedAt)));
}

/** Merge two copies of a collection. Local-only items are prepended (new items are added at the front). */
export function mergeLww<T extends Syncable>(
  local: T[],
  remote: T[],
  now: number = Date.now(),
  /** Optional field-level resolution when both copies are live: receives the newer copy and the older one. */
  resolve?: (winner: T, loser: T) => T,
): T[] {
  const remoteById = new Map(remote.map(r => [r.id, r]));
  const localById = new Map(local.map(l => [l.id, l]));

  const localOnly: T[] = [];
  for (const l of local) if (!remoteById.has(l.id)) localOnly.push(l);

  const fromRemote = remote.map(r => {
    const l = localById.get(r.id);
    if (!l) return r;
    const winner = pickNewer(l, r);
    if (!resolve || l.deletedAt || r.deletedAt) return winner;
    return resolve(winner, winner === l ? r : l);
  });

  return pruneTombstones([...localOnly, ...fromRemote], now);
}

// Structural signature ignoring sync metadata, to tell "really changed" from "just re-created".
function sig(i: Syncable): string {
  const { updatedAt: _u, deletedAt: _d, ...rest } = i as Syncable & Record<string, unknown>;
  void _u; void _d;
  return JSON.stringify(rest);
}

/**
 * Apply a mutation made against the LIVE items back onto the stored list (which also holds
 * tombstones): stamp what changed, tombstone what disappeared, keep existing tombstones.
 * Lets hooks keep writing plain `filter` / `map` / `[new, ...prev]` code.
 */
export function reconcile<T extends Syncable>(stored: T[], nextLive: T[], now: number = Date.now()): T[] {
  const storedById = new Map(stored.map(i => [i.id, i]));
  const nextIds = new Set(nextLive.map(i => i.id));

  const live = nextLive.map(item => {
    const before = storedById.get(item.id);
    if (before && !before.deletedAt && sig(before) === sig(item)) return before; // untouched
    const { deletedAt: _d, ...withoutDeleted } = item as T & { deletedAt?: string };
    void _d;
    return { ...withoutDeleted, updatedAt: nextStamp(now, before ? stampOf(before) : undefined) } as T;
  });

  const tombstones: T[] = [];
  for (const before of stored) {
    if (nextIds.has(before.id)) continue;
    if (before.deletedAt) { tombstones.push(before); continue; } // already deleted — keep as-is
    const stamp = nextStamp(now, stampOf(before));
    tombstones.push({ ...before, deletedAt: stamp, updatedAt: stamp });
  }

  return pruneTombstones([...live, ...tombstones], now);
}

/**
 * Settings are a single object, so last-write-wins is per object: the copy edited last wins.
 * An un-stamped (legacy) copy loses to a stamped one; two legacy copies → remote wins, as before.
 */
export function mergeSettings<T extends { updatedAt?: string }>(local: T, remote: T): T {
  const a = local.updatedAt ?? "";
  const b = remote.updatedAt ?? "";
  return a > b ? local : remote;
}

/**
 * Recipe-state merge: whole-record last-write-wins for wantToCook/rating, but `cookedAt` behaves
 * like a set — entries from both devices are kept, and an entry only disappears if some device
 * explicitly removed it (`uncookedAt`). Two devices cooking the same recipe offline now keep both.
 */
export function resolveRecipeState<
  T extends { cookedAt?: string[]; uncookedAt?: string[] },
>(winner: T, loser: T): T {
  const removed = Array.from(new Set([...(winner.uncookedAt ?? []), ...(loser.uncookedAt ?? [])]));
  const gone = new Set(removed);
  const cooked = Array.from(new Set([...(winner.cookedAt ?? []), ...(loser.cookedAt ?? [])]))
    .filter((c) => !gone.has(c))
    .sort();
  return {
    ...winner,
    cookedAt: cooked,
    ...(removed.length ? { uncookedAt: removed } : {}),
  };
}
