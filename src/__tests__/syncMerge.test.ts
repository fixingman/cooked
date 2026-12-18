import { describe, it, expect } from "vitest";
import { mergeLww, reconcile, liveOnly, TOMBSTONE_TTL_MS, type Syncable } from "@/lib/syncMerge";
import { dedupeShoppingItems } from "@/hooks/useShoppingList";
import type { PantryItem } from "@/types/pantry";
import type { ShoppingItem } from "@/types/shoppingList";

const T0 = Date.parse("2026-12-14T10:00:00.000Z");
const at = (mins: number) => T0 + mins * 60_000;
const iso = (mins: number) => new Date(at(mins)).toISOString();

interface Item extends Syncable { name: string; low?: boolean }
const names = (xs: Item[]) => liveOnly(xs).map(i => i.name).sort();

describe("mergeLww", () => {
  it("keeps the newer copy per id", () => {
    const local: Item[] = [{ id: "a", name: "local", updatedAt: iso(5) }];
    const remote: Item[] = [{ id: "a", name: "remote", updatedAt: iso(1) }];
    expect(mergeLww(local, remote, at(10))[0].name).toBe("local");
    expect(mergeLww(remote, local, at(10))[0].name).toBe("local");
  });

  it("legacy copies without timestamps: remote still wins (previous behaviour)", () => {
    const merged = mergeLww<Item>([{ id: "a", name: "local" }], [{ id: "a", name: "remote" }], at(1));
    expect(merged).toEqual([{ id: "a", name: "remote" }]);
  });

  it("a stamped local edit beats a legacy remote copy; a stamped remote beats legacy local", () => {
    expect(mergeLww<Item>([{ id: "a", name: "edited", updatedAt: iso(1) }], [{ id: "a", name: "old" }], at(2))[0].name).toBe("edited");
    expect(mergeLww<Item>([{ id: "a", name: "old" }], [{ id: "a", name: "edited", updatedAt: iso(1) }], at(2))[0].name).toBe("edited");
  });

  it("a newer tombstone beats an older live copy, in both directions", () => {
    const live: Item = { id: "a", name: "x", updatedAt: iso(1) };
    const dead: Item = { id: "a", name: "x", updatedAt: iso(3), deletedAt: iso(3) };
    expect(names(mergeLww([dead], [live], at(5)))).toEqual([]);
    expect(names(mergeLww([live], [dead], at(5)))).toEqual([]);
  });

  it("a live edit newer than a tombstone revives the item", () => {
    const dead: Item = { id: "a", name: "x", updatedAt: iso(1), deletedAt: iso(1) };
    const live: Item = { id: "a", name: "x", updatedAt: iso(4) };
    expect(names(mergeLww([live], [dead], at(5)))).toEqual(["x"]);
  });

  it("keeps independent additions from both sides", () => {
    const merged = mergeLww<Item>([{ id: "l", name: "local-new", updatedAt: iso(2) }], [{ id: "r", name: "remote-new", updatedAt: iso(1) }], at(3));
    expect(names(merged)).toEqual(["local-new", "remote-new"]);
  });

  it("prunes tombstones older than the TTL", () => {
    const old = new Date(at(0) - TOMBSTONE_TTL_MS - 1000).toISOString();
    const merged = mergeLww<Item>([], [{ id: "a", name: "x", updatedAt: old, deletedAt: old }], at(0));
    expect(merged).toEqual([]);
  });
});

describe("reconcile — hooks keep writing plain filter/map code", () => {
  const base: Item[] = [
    { id: "milk", name: "Milk", updatedAt: iso(0) },
    { id: "rice", name: "Rice", low: true, updatedAt: iso(0) },
    { id: "egg", name: "Eggs" },
  ];

  it("removal becomes a tombstone (item kept, deletedAt + updatedAt set)", () => {
    const next = reconcile(base, base.filter(i => i.id !== "milk"), at(5));
    const milk = next.find(i => i.id === "milk")!;
    expect(milk.deletedAt).toBe(iso(5));
    expect(milk.updatedAt).toBe(iso(5));
    expect(milk.name).toBe("Milk");
    expect(names(next)).toEqual(["Eggs", "Rice"]);
  });

  it("stamps only items that actually changed", () => {
    const next = reconcile(base, base.map(i => (i.id === "rice" ? { ...i, low: false } : { ...i })), at(5));
    expect(next.find(i => i.id === "rice")!.updatedAt).toBe(iso(5));
    expect(next.find(i => i.id === "milk")!.updatedAt).toBe(iso(0));
    expect(next.find(i => i.id === "egg")!.updatedAt).toBeUndefined();
  });

  it("stamps new items and revives a previously deleted id", () => {
    const dead: Item = { id: "x", name: "X", updatedAt: iso(1), deletedAt: iso(1) };
    const next = reconcile([dead], [{ id: "x", name: "X" }, { id: "n", name: "New" }], at(6));
    const x = next.find(i => i.id === "x")!;
    expect(x.deletedAt).toBeUndefined();
    expect(x.updatedAt).toBe(iso(6));
    expect(next.find(i => i.id === "n")!.updatedAt).toBe(iso(6));
  });

  it("keeps earlier tombstones untouched and never moves a stamp backwards", () => {
    const dead: Item = { id: "d", name: "D", updatedAt: iso(1), deletedAt: iso(1) };
    expect(reconcile([dead], [], at(9))[0]).toBe(dead);
    const future: Item = { id: "f", name: "F", updatedAt: iso(500) };
    const edited = reconcile([future], [{ ...future, name: "F2" }], at(9))[0];
    expect(edited.updatedAt! > future.updatedAt!).toBe(true);
  });

  it("clearing everything tombstones every live item", () => {
    const next = reconcile(base, [], at(5));
    expect(liveOnly(next)).toEqual([]);
    expect(next).toHaveLength(3);
  });
});

// BUG-015 (OFFLINE_AUDIT.md): check Milk off + clear Rice's low flag offline, restart, reconnect →
// Milk came back and Rice went low again. Same sequence through the new primitives.
describe("BUG-015 regression — offline edits survive restart + reconnect", () => {
  const shopping = (): ShoppingItem[] => [
    { id: "milk", name: "Milk", checked: false, addedAt: iso(0), sources: [], manual: true, updatedAt: iso(0) },
    { id: "rice", name: "Rice", checked: false, addedAt: iso(0), sources: [], fromPantry: true, updatedAt: iso(0) },
  ];
  const pantry = (): PantryItem[] => [
    { id: "p-rice", name: "Rice", addedAt: iso(0), low: true, updatedAt: iso(0) },
  ];

  it("Milk stays removed, Rice stays un-flagged, other devices' additions survive", () => {
    // Remote (cloud) = synced baseline + a different device added Lemon meanwhile.
    const remoteShopping: ShoppingItem[] = [
      ...shopping(),
      { id: "lemon", name: "Lemon", checked: false, addedAt: iso(2), sources: [], manual: true, updatedAt: iso(2) },
    ];
    const remotePantry = pantry();

    // Offline on this device: tick Milk off (removed), clear Rice low (shopping line removed too), add Apple.
    let localShopping = shopping();
    localShopping = reconcile(localShopping, localShopping.filter(i => i.id !== "milk" && i.id !== "rice"), at(5));
    localShopping = reconcile(localShopping, [{ id: "apple", name: "Apple", checked: false, addedAt: iso(6), sources: [], manual: true }, ...liveOnly(localShopping)], at(6));
    let localPantry = pantry();
    localPantry = reconcile(localPantry, localPantry.map(i => ({ ...i, low: false })), at(5));

    // …browser restarted (state lives in localStorage), then reconnect: download + merge.
    const mergedShopping = dedupeShoppingItems(mergeLww(localShopping, remoteShopping, at(20)));
    const mergedPantry = mergeLww(localPantry, remotePantry, at(20));

    expect(liveOnly(mergedShopping).map(i => i.name).sort()).toEqual(["Apple", "Lemon"]);
    expect(liveOnly(mergedPantry)[0].low).toBe(false);
  });
});

describe("dedupeShoppingItems", () => {
  const item = (id: string, name: string, extra: Partial<ShoppingItem> = {}): ShoppingItem =>
    ({ id, name, checked: false, addedAt: iso(0), sources: [], ...extra });

  it("collapses the same ingredient added on two devices and tombstones the loser", () => {
    const out = dedupeShoppingItems([
      item("a", "Milk", { sources: [{ recipeId: "r1", quantity: 1, unit: "dl" }] }),
      item("b", "milk", { sources: [{ recipeId: "r2", quantity: 2, unit: "dl" }] }),
    ]);
    const live = liveOnly(out);
    expect(live).toHaveLength(1);
    expect(live[0].sources).toHaveLength(2);
    expect(out.find(i => i.id === "b")!.deletedAt).toBeTruthy();
  });

  it("does not group lines whose name normalises to empty, or touch tombstones", () => {
    const dead = item("d", "Milk", { deletedAt: iso(1), updatedAt: iso(1) });
    const out = dedupeShoppingItems([item("a", "2 dl"), item("b", "3 dl"), dead, item("m", "Milk")]);
    expect(liveOnly(out).map(i => i.id).sort()).toEqual(["a", "b", "m"]);
    expect(out.find(i => i.id === "d")).toBe(dead);
  });
});

// ---------------------------------------------------------------------------
// Offline warm-up planning (BUG-016, constant cost since v0.36.0)
// ---------------------------------------------------------------------------
describe("offline warm-up planning (constant cost)", () => {
  it("warms a fixed set of static documents, independent of library size", async () => {
    const { pendingWarmRoutes, STATIC_ROUTES } = await import("@/lib/offlineWarmup");
    expect(STATIC_ROUTES).toContain("/recipe");
    expect(STATIC_ROUTES).toContain("/recipe/cook");
    expect(pendingWarmRoutes({}, "1")).toEqual(STATIC_ROUTES);
    expect(STATIC_ROUTES.length).toBeLessThanOrEqual(8);
  });

  it("re-warms everything after a release, nothing within one", async () => {
    const { pendingWarmRoutes, STATIC_ROUTES } = await import("@/lib/offlineWarmup");
    const warmed = Object.fromEntries(STATIC_ROUTES.map((p) => [p, "1"]));
    expect(pendingWarmRoutes(warmed, "1")).toEqual([]);
    expect(pendingWarmRoutes(warmed, "2")).toEqual(STATIC_ROUTES);
    expect(pendingWarmRoutes({ ...warmed, "/recipe": "0" }, "1")).toEqual(["/recipe"]);
  });

  it("forgets the old per-recipe paths", async () => {
    const { pruneWarmed } = await import("@/lib/offlineWarmup");
    expect(pruneWarmed({ "/": "1", "/recipes/user-a": "1", "/recipes/user-a/cook": "1", "/recipe": "1" })).toEqual({ "/": "1", "/recipe": "1" });
  });

  it("skips Data Saver, cellular and slow connections", async () => {
    const { connectionAllowsWarmup } = await import("@/lib/offlineWarmup");
    expect(connectionAllowsWarmup(undefined)).toBe(true);
    expect(connectionAllowsWarmup({ effectiveType: "4g" })).toBe(true);
    expect(connectionAllowsWarmup({ saveData: true })).toBe(false);
    expect(connectionAllowsWarmup({ type: "cellular" })).toBe(false);
    expect(connectionAllowsWarmup({ effectiveType: "3g" })).toBe(false);
  });
});

describe("recipe links", () => {
  it("builds query-string URLs for the static shells", async () => {
    const { recipeHref, cookHref } = await import("@/lib/recipeLinks");
    expect(recipeHref("user-a")).toBe("/recipe?slug=user-a");
    expect(recipeHref("weird slug/é")).toBe("/recipe?slug=weird%20slug%2F%C3%A9");
    expect(cookHref("user-a")).toBe("/recipe/cook?slug=user-a");
    expect(cookHref("user-a", { tm: "1", servings: "6" })).toBe("/recipe/cook?slug=user-a&tm=1&servings=6");
  });
});

describe("favourites / history / recipe states / settings sync (v0.35)", () => {
  it("lifts legacy string[] favourites and tolerates mixed arrays", async () => {
    const { normalizeFavourites } = await import("@/lib/syncNormalize");
    expect(normalizeFavourites(["a", "b", "a"])).toEqual([{ id: "a" }, { id: "b" }]);
    expect(normalizeFavourites(["a", { id: "b", updatedAt: "2026-01-01T00:00:00.000Z" }, 5, null])).toEqual([
      { id: "a" }, { id: "b", updatedAt: "2026-01-01T00:00:00.000Z" },
    ]);
  });

  it("un-favouriting is not undone by a stale copy (the resurrection bug)", async () => {
    const { normalizeFavourites } = await import("@/lib/syncNormalize");
    const t0 = Date.parse("2026-12-01T10:00:00Z");
    const stored = normalizeFavourites(["a", "b"]);
    // device 1 un-favourites "a"
    const after = reconcile(stored, stored.filter((f) => f.id !== "a"), t0);
    // device 2 still has the old list — merge in both directions
    const m1 = mergeLww(after, stored, t0 + 1000);
    const m2 = mergeLww(stored, after, t0 + 1000);
    for (const m of [m1, m2]) expect(liveOnly(m).map((f) => f.id)).toEqual(["b"]);
  });

  it("history: ids default to cookedAt; an undone cook stays undone", async () => {
    const { normalizeHistory } = await import("@/lib/syncNormalize");
    const raw = [
      { recipeId: "r", cookedAt: "2026-12-01T18:00:00Z", rating: 5 },
      { recipeId: "r", cookedAt: "2026-12-02T18:00:00Z" },
      { nope: true },
    ];
    const items = normalizeHistory(raw);
    expect(items.map((i) => i.id)).toEqual(["2026-12-01T18:00:00Z", "2026-12-02T18:00:00Z"]);
    const t0 = Date.parse("2026-12-03T10:00:00Z");
    const afterUndo = reconcile(items, items.filter((i) => i.cookedAt !== "2026-12-02T18:00:00Z"), t0);
    expect(liveOnly(mergeLww(items, afterUndo, t0 + 1)).map((i) => i.cookedAt)).toEqual(["2026-12-01T18:00:00Z"]);
  });

  it("history: a rating edit on the same entry is a normal update, not a duplicate", async () => {
    const { normalizeHistory } = await import("@/lib/syncNormalize");
    const items = normalizeHistory([{ recipeId: "r", cookedAt: "2026-12-01T18:00:00Z" }]);
    const t0 = Date.parse("2026-12-03T10:00:00Z");
    const next = reconcile(items, [{ ...items[0], rating: 4 }], t0);
    expect(next).toHaveLength(1);
    expect(next[0].rating).toBe(4);
    expect(mergeLww(items, next, t0 + 1)[0].rating).toBe(4);
  });

  it("recipe states: un-wanting / un-cooking survives a merge with the older copy", async () => {
    const { normalizeStates } = await import("@/lib/syncNormalize");
    const old = normalizeStates([{ recipeId: "r", wantToCook: true, cookedAt: ["2026-12-01T18:00:00Z"], rating: 5 }]);
    const t0 = Date.parse("2026-12-03T10:00:00Z");
    const edited = reconcile(old, [{ ...old[0], wantToCook: false, cookedAt: [], rating: undefined }], t0);
    const merged = mergeLww(old, edited, t0 + 1);
    expect(merged[0].wantToCook).toBe(false);
    expect(merged[0].cookedAt).toEqual([]);
    expect(merged[0].rating).toBeUndefined();
  });

  it("settings: newest edit wins; legacy copies fall back to remote", async () => {
    const { mergeSettings } = await import("@/lib/syncMerge");
    type S = { units: string; updatedAt?: string };
    const local: S = { units: "imperial", updatedAt: "2026-12-03T10:00:00.000Z" };
    const remote: S = { units: "metric", updatedAt: "2026-12-01T10:00:00.000Z" };
    expect(mergeSettings(local, remote).units).toBe("imperial");  // offline change no longer overwritten
    expect(mergeSettings(remote, local).units).toBe("imperial");  // and the other way round
    expect(mergeSettings<S>({ units: "imperial" }, { units: "metric" }).units).toBe("metric"); // both legacy → remote
    expect(mergeSettings<S>({ units: "imperial" }, { units: "metric", updatedAt: "2026-01-01T00:00:00.000Z" }).units).toBe("metric");
    expect(mergeSettings<S>(local, { units: "metric" }).units).toBe("imperial");
  });
});

describe("recipe state merge keeps both devices' cooks (v0.36)", () => {
  type S = { id: string; recipeId: string; wantToCook: boolean; cookedAt?: string[]; uncookedAt?: string[]; rating?: number; updatedAt?: string };
  const base: S = { id: "r", recipeId: "r", wantToCook: false, cookedAt: ["2026-12-01T18:00:00Z"], updatedAt: "2026-12-01T18:00:00.000Z" };

  it("two offline cooks on different devices both survive", async () => {
    const { mergeLww, resolveRecipeState } = await import("@/lib/syncMerge");
    const phone = { ...base, cookedAt: [...base.cookedAt!, "2026-12-05T18:00:00Z"], updatedAt: "2026-12-05T18:00:00.000Z" };
    const laptop = { ...base, cookedAt: [...base.cookedAt!, "2026-12-06T12:00:00Z"], updatedAt: "2026-12-06T12:00:00.000Z" };
    for (const [a, b] of [[phone, laptop], [laptop, phone]]) {
      const [m] = mergeLww<S>([a], [b], Date.now(), resolveRecipeState);
      expect(m.cookedAt).toEqual(["2026-12-01T18:00:00Z", "2026-12-05T18:00:00Z", "2026-12-06T12:00:00Z"]);
    }
  });

  it("an undone cook is not resurrected by the stale copy, from either side", async () => {
    const { mergeLww, resolveRecipeState } = await import("@/lib/syncMerge");
    const undone = { ...base, cookedAt: [], uncookedAt: ["2026-12-01T18:00:00Z"], updatedAt: "2026-12-03T10:00:00.000Z" };
    for (const [a, b] of [[undone, base], [base, undone]]) {
      const [m] = mergeLww<S>([a], [b], Date.now(), resolveRecipeState);
      expect(m.cookedAt).toEqual([]);
      expect(m.uncookedAt).toEqual(["2026-12-01T18:00:00Z"]);
    }
  });

  it("rating / wantToCook still follow the newer record", async () => {
    const { mergeLww, resolveRecipeState } = await import("@/lib/syncMerge");
    const newer = { ...base, wantToCook: true, rating: 4, updatedAt: "2026-12-09T00:00:00.000Z" };
    const [m] = mergeLww<S>([base], [newer], Date.now(), resolveRecipeState);
    expect(m.wantToCook).toBe(true);
    expect(m.rating).toBe(4);
  });

  it("a deleted state stays deleted (tombstone wins, no resolver)", async () => {
    const { mergeLww, resolveRecipeState } = await import("@/lib/syncMerge");
    const dead = { ...base, deletedAt: "2026-12-10T00:00:00.000Z", updatedAt: "2026-12-10T00:00:00.000Z" } as S & { deletedAt: string };
    const [m] = mergeLww<S>([base], [dead], Date.now(), resolveRecipeState);
    expect((m as typeof dead).deletedAt).toBeTruthy();
  });
});
