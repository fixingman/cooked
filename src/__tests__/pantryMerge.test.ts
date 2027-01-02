import { describe, expect, it } from "vitest";
import { dedupePantryItems, resolvePantryStock } from "@/lib/pantryMerge";
import { liveOnly, mergeLww } from "@/lib/syncMerge";
import type { PantryItem } from "@/types/pantry";

const stamp = (day: number) => new Date(Date.UTC(2026, 11, day)).toISOString();
const item = (id: string, name: string, day: number, low = false): PantryItem => ({
  id, name, low, addedAt: stamp(1), updatedAt: stamp(day), stockUpdatedAt: stamp(day),
});
const merge = (a: PantryItem[], b: PantryItem[]) =>
  dedupePantryItems(mergeLww(a, b, Date.parse(stamp(20)), resolvePantryStock));

describe("pantry duplicate reconciliation", () => {
  it.each([true, false])("keeps the most recent stock change (low: %s) and records a deletion", low => {
    const old = item("a", "Onion, chopped", 2, !low);
    const latest = item("b", "Onion", 3, low);
    for (const [a, b] of [[[old], [latest]], [[latest], [old]]]) {
      const result = merge(a, b);
      expect(liveOnly(result)).toEqual([latest]);
      expect(result.find(record => record.id === old.id)?.deletedAt).toBe(stamp(3));
      expect(liveOnly(merge(result, [old]))).toEqual([latest]);
    }
  });

  it("uses stock time independently of category edits, including across copies of the same ID", () => {
    const stocked = item("a", "Onion", 4);
    const categoryEdit = { ...item("a", "Onion", 2, true), updatedAt: stamp(5), category: "vegetables" as const };
    const merged = merge([stocked], [categoryEdit]);
    expect(liveOnly(merged)).toMatchObject([{ low: false, category: "vegetables", stockUpdatedAt: stamp(4) }]);
    expect(liveOnly(merge([stocked], [{ ...categoryEdit, id: "b" }]))).toEqual([stocked]);
  });

  it("dedupes a remote-only legacy pantry and preserves distinct ingredients", () => {
    const legacy = { id: "legacy", name: "Chopped onion", addedAt: stamp(1), low: true };
    const onion = item("onion", "Onion", 3);
    const beef = item("beef", "Beef", 3);
    const groundBeef = item("ground", "Ground beef", 3);
    expect(liveOnly(merge([], [legacy, onion, beef, groundBeef]))).toEqual([onion, beef, groundBeef]);
  });

  it("reconciles singular and plural duplicates while preserving different ingredients", () => {
    const lime = item("a", "Lime", 2, true);
    const limes = item("b", "Limes", 3);
    const juice = item("c", "Lime juice", 3);
    expect(liveOnly(merge([lime], [limes, juice]))).toEqual([limes, juice]);
  });

  it("picks the same entry in either merge order when stock times tie", () => {
    const a = item("a", "Onion", 2);
    const b = item("b", "Chopped onion", 2, true);
    expect(liveOnly(merge([a], [b]))).toEqual([a]);
    expect(liveOnly(merge([b], [a]))).toEqual([a]);
  });
});
