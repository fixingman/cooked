export interface PantryItem {
  id: string;
  name: string;
  addedAt: string;
  updatedAt?: string;  // last-write-wins stamp (see lib/syncMerge)
  deletedAt?: string;  // tombstone: item was removed; kept so the removal syncs
  low?: boolean;
  category?: "fruit" | "vegetables" | "dairy" | "meat" | "grains" | "legumes" | "spices" | "baking" | "pantry" | "nuts" | "canned" | "dried" | "frozen" | "other";
}
