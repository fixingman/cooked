import { normalizeForMatch } from "@/lib/ingredientUtils";
import type { PantryItem } from "@/types/pantry";

// Older records have only the collection timestamp. New stock changes are
// tracked separately so changing a category cannot override newer stock.
const stockStamp = (item: PantryItem) => item.stockUpdatedAt ?? item.updatedAt ?? item.addedAt;

export function resolvePantryStock(winner: PantryItem, loser: PantryItem): PantryItem {
  const latest = stockStamp(loser) > stockStamp(winner) ? loser : winner;
  if (!winner.stockUpdatedAt && latest === winner && !loser.stockUpdatedAt) return winner;
  return { ...winner, low: latest.low, stockUpdatedAt: stockStamp(latest) };
}

export function dedupePantryItems(items: PantryItem[]): PantryItem[] {
  const winners = new Map<string, PantryItem>();
  for (const item of items) {
    if (item.deletedAt) continue;
    const key = normalizeForMatch(item.name);
    if (!key) continue;
    const existing = winners.get(key);
    if (!existing || stockStamp(item) > stockStamp(existing) ||
        (stockStamp(item) === stockStamp(existing) && item.id < existing.id)) {
      winners.set(key, item);
    }
  }

  return items.map(item => {
    if (item.deletedAt) return item;
    const winner = winners.get(normalizeForMatch(item.name));
    if (!winner || winner.id === item.id) return item;
    const deletedAt = [item.updatedAt ?? item.addedAt, stockStamp(item), stockStamp(winner)].sort().pop()!;
    return { ...item, updatedAt: deletedAt, deletedAt };
  });
}
