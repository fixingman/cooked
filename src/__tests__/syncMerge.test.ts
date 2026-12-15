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
// Offline warm-up planning (BUG-016)
// ---------------------------------------------------------------------------
import { pendingWarmRoutes, pruneWarmed, recipeRoutes, STATIC_ROUTES } from "@/lib/offlineWarmup";

describe("offline warm-up planning", () => {
  it("plans the app routes plus detail + cook for every saved recipe", () => {
    const all = pendingWarmRoutes(["user-a", "user-b"], {}, "1.0.0");
    expect(all).toEqual([...STATIC_ROUTES, "/recipes/user-a", "/recipes/user-a/cook", "/recipes/user-b", "/recipes/user-b/cook"]);
  });

  it("skips routes already warmed at this version, re-plans everything after a release", () => {
    const warmed = Object.fromEntries([...STATIC_ROUTES, ...recipeRoutes("user-a")].map(p => [p, "1.0.0"]));
    expect(pendingWarmRoutes(["user-a", "user-b"], warmed, "1.0.0")).toEqual(recipeRoutes("user-b"));
    expect(pendingWarmRoutes(["user-a"], warmed, "1.0.1")).toHaveLength(STATIC_ROUTES.length + 2);
  });

  it("prunes entries for deleted recipes and unknown paths", () => {
    const warmed = { "/": "1", "/recipes/user-a": "1", "/recipes/user-gone": "1", "/recipes/user-gone/cook": "1", "/other": "1" };
    expect(Object.keys(pruneWarmed(["user-a"], warmed)).sort()).toEqual(["/", "/recipes/user-a"]);
  });

  it("encodes slugs safely", () => {
    expect(recipeRoutes("user-crème brûlée")[0]).toBe("/recipes/user-cr%C3%A8me%20br%C3%BBl%C3%A9e");
  });
});
