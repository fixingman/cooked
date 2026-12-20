import { beforeEach, describe, expect, it, vi } from "vitest";
import { useShoppingList } from "@/hooks/useShoppingList";
import { usePantry } from "@/hooks/usePantry";
import type { PantryItem } from "@/types/pantry";
import type { ShoppingItem } from "@/types/shoppingList";

const stores = vi.hoisted(() => ({
  "/pantry.json": [] as PantryItem[],
  "/shopping-list.json": [] as ShoppingItem[],
}));

vi.mock("react", async importOriginal => ({
  ...await importOriginal<typeof import("react")>(),
  useCallback: (callback: unknown) => callback,
  useEffect: () => {},
}));
vi.mock("@/hooks/useDropboxAuth", () => ({
  useDropboxAuth: () => ({ getValidAccessToken: async () => null }),
}));
vi.mock("@/hooks/useSyncedCollection", () => ({
  useSyncedCollection: <T,>({ dropboxPath }: { dropboxPath: keyof typeof stores }) => ({
    items: stores[dropboxPath],
    commit: (update: (items: T[]) => T[]) => {
      Object.assign(stores, { [dropboxPath]: update(stores[dropboxPath] as T[]) });
    },
  }),
}));

beforeEach(() => {
  stores["/pantry.json"] = [];
  stores["/shopping-list.json"] = [];
});

describe("pantry and shopping stock changes", () => {
  it("adds a missing pantry item as low and stocks it on checkoff", () => {
    useShoppingList().addManual("Onion");
    const [pantryItem] = stores["/pantry.json"];
    const [shoppingItem] = stores["/shopping-list.json"];
    expect(pantryItem).toMatchObject({ name: "Onion", low: true });

    useShoppingList().toggleChecked(shoppingItem.id);
    expect(stores["/shopping-list.json"]).toEqual([]);
    expect(stores["/pantry.json"]).toEqual([{ ...pantryItem, low: false }]);
  });

  it("updates the existing stock entry for manual and recipe adds without duplicates", () => {
    usePantry().addItem("Onion");
    const [pantryItem] = stores["/pantry.json"];
    useShoppingList().addManual("Onion, chopped");
    expect(stores["/pantry.json"]).toEqual([{ ...pantryItem, low: true }]);

    usePantry().addItem("Onion");
    useShoppingList().addFromRecipe([
      { id: "ingredient", name: "Diced onion", quantity: 2, unit: "" },
    ], "soup", "Soup");
    expect(stores["/shopping-list.json"]).toHaveLength(1);
    expect(stores["/pantry.json"]).toEqual([{ ...pantryItem, low: true }]);

    useShoppingList().toggleChecked(stores["/shopping-list.json"][0].id);
    expect(stores["/pantry.json"]).toEqual([{ ...pantryItem, low: false }]);
  });

  it("adds a missing recipe ingredient as low", () => {
    useShoppingList().addFromRecipe([
      { id: "ingredient", name: "Diced onion", quantity: 2, unit: "" },
    ], "soup", "Soup");
    expect(stores["/pantry.json"]).toMatchObject([{ name: "Onion", low: true }]);
  });

  it("lets a repeat manual add repair missing pantry stock without adding a shopping duplicate", () => {
    useShoppingList().addManual("Onion");
    usePantry().removeItem(stores["/pantry.json"][0].id);
    useShoppingList().addManual("Diced onion");
    expect(stores["/shopping-list.json"]).toHaveLength(1);
    expect(stores["/pantry.json"]).toMatchObject([{ name: "Onion", low: true }]);
  });

  it("clearing a pantry flag preserves independent manual and recipe shopping entries", () => {
    useShoppingList().addManual("Onion");
    useShoppingList().addFromRecipe([
      { id: "ingredient", name: "Carrot", quantity: 2, unit: "" },
    ], "soup", "Soup");
    const shopping = useShoppingList();
    for (const name of ["Onion", "Carrot", "Rice"]) shopping.addFromPantry(name);
    shopping.addFromPantry("Garlic");
    shopping.addManual("Diced garlic");
    for (const name of ["Onion", "Carrot", "Rice", "Garlic"]) shopping.removeFromPantry(name);
    expect(stores["/shopping-list.json"]).toMatchObject([
      { name: "Garlic", fromPantry: false, manual: true },
      { name: "Carrot", fromPantry: false, sources: [{ recipeId: "soup" }] },
      { name: "Onion", fromPantry: false, manual: true },
    ]);
  });
});
