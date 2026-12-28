import { beforeEach, describe, expect, it, vi } from "vitest";
import { STARTER_RECIPES } from "@/data/starterRecipes";
import { POST } from "@/app/api/shared-recipes/route";
import { GET } from "@/app/api/shared-recipes/[id]/route";

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock("@/lib/sharedRecipeStore", () => ({
  sharedRecipeStore: () => ({ setJSON: async (id: string, value: unknown) => store.set(id, value),
    get: async (id: string) => store.get(id) ?? null }),
}));

beforeEach(() => store.clear());
const endpoint = "https://example.com/api/shared-recipes";
const create = (recipe: unknown, origin = "https://example.com") => POST(new Request(endpoint, {
  method: "POST", headers: { origin }, body: JSON.stringify(recipe),
}));

describe("guest recipe links", () => {
  it("serves a reusable snapshot with no session or private library fields", async () => {
    const saved = { ...STARTER_RECIPES[0], chefNotes: "Private notes", heroImageDropboxPath: "/private/photo",
      sourceUrl: "javascript:alert(1)", heroImageUrl: "https://x.dl.dropboxusercontent.com/private-link" };
    const created = await create(saved);
    expect(created.status).toBe(201);
    const { id } = await created.json();
    for (let visit = 0; visit < 2; visit++) {
      const result = await GET(new Request(`${endpoint}/${id}`), { params: Promise.resolve({ id }) });
      expect(result.status).toBe(200);
      const snapshot = await result.json();
      expect(snapshot).toMatchObject({ title: saved.title, heroImageUrl: "" });
      expect(snapshot.ingredients).toHaveLength(saved.ingredients.length);
      expect(snapshot.steps).toHaveLength(saved.steps.length);
      expect(snapshot).not.toHaveProperty("sourceUrl");
      expect(JSON.stringify(snapshot)).not.toMatch(/Private notes|private\/photo|starter-|private-link/);
    }
  });

  it("keeps a short link for a long recipe and preserves its full method", async () => {
    const saved = STARTER_RECIPES[0];
    const instruction = "Stir until smooth. ".repeat(1000);
    const created = await create({ ...saved, steps: [{ ...saved.steps[0], instruction }] });
    expect(created.status).toBe(201);
    const { id } = await created.json();
    expect(id).toHaveLength(36);
    const result = await GET(new Request(`${endpoint}/${id}`), { params: Promise.resolve({ id }) });
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(await result.json()).toMatchObject({ steps: [{ instruction }] });
  });

  it("carries a photo and timings without sharing the original Dropbox path", async () => {
    const saved = STARTER_RECIPES[0];
    const timings = saved.steps.map(() => ({ label: "Stir", on: 2, off: 0, needs: [] }));
    const heroImageUrl = "data:image/jpeg;base64,/9j/2Q==";
    const created = await create({ ...saved, heroImageUrl, heroImageDropboxPath: "/private/photo", timings });
    expect(created.status).toBe(201);
    const { id } = await created.json();
    const response = await GET(new Request(`${endpoint}/${id}`), { params: Promise.resolve({ id }) });
    const snapshot = await response.json();
    expect(snapshot).toMatchObject({ heroImageUrl, timings });
    expect(snapshot).not.toHaveProperty("heroImageDropboxPath");
    const invalid = await create({ ...saved, heroImageUrl: "data:image/svg+xml;base64,PHN2Zz4=" });
    expect(store.get((await invalid.json()).id)).toMatchObject({ heroImageUrl: "" });
  });

  it("rejects foreign origins, oversized requests and invalid link IDs", async () => {
    expect((await create({}, "https://other.example")).status).toBe(403);
    expect((await create({ description: "x".repeat(376001) })).status).toBe(413);
    expect((await GET(new Request(endpoint), { params: Promise.resolve({ id: "broken" }) })).status).toBe(404);
  });
});
