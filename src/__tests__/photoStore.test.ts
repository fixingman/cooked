import { beforeEach, describe, expect, it, vi } from "vitest";

const link = vi.fn();
vi.mock("@/lib/dropbox/client", () => ({ getTemporaryLink: (...a: unknown[]) => link(...a) }));

const disk = new Map<string, Response>();
const token = async () => "token";
let running = 0;
let most = 0;
const answer = vi.fn(async () => {
  most = Math.max(most, ++running);
  await new Promise((r) => setTimeout(r, 5));
  running--;
  return new Response(new Blob(["x"], { type: "image/webp" }), { headers: { "Content-Type": "image/webp" } });
});

/** A new visit: what was in memory is gone, what is on the device stays. */
async function visit() {
  vi.resetModules();
  return import("@/lib/photoStore");
}

beforeEach(() => {
  disk.clear();
  link.mockReset().mockImplementation(async (_t: string, path: string) => `https://dl.example${path}?${Math.random()}`);
  answer.mockClear();
  running = most = 0;
  vi.stubGlobal("fetch", answer);
  vi.stubGlobal("caches", {
    open: async () => ({
      match: async (k: string) => disk.get(k)?.clone(),
      put: async (k: string, r: Response) => void disk.set(k, r),
      delete: async (k: string | Request) => disk.delete(typeof k === "string" ? k : new URL(k.url).pathname),
      keys: async () => Array.from(disk.keys()).map((k) => new Request(`https://app.example${k}`)),
    }),
  });
});

describe("photoStore", () => {
  it("downloads a photo once, however many places ask, and never again on later visits", async () => {
    const first = await visit();
    const [a, b] = await Promise.all([first.loadPhoto("/images/a.jpg", 750, token), first.loadPhoto("/images/a.jpg", 750, token)]);
    expect(a).toMatch(/^blob:/);
    expect(b).toBe(a);
    expect(first.peekPhoto("/images/a.jpg", 750)).toBe(a);

    const later = await visit();
    expect(later.peekPhoto("/images/a.jpg", 750)).toBeNull();
    expect(await later.loadPhoto("/images/a.jpg", 750, async () => null)).toMatch(/^blob:/); // no Dropbox needed
    expect(link).toHaveBeenCalledTimes(1);
  });

  it("gives null when it can't, tries again next time, and keeps error pages out", async () => {
    const store = await visit();
    expect(await store.loadPhoto("/a.jpg", 750, async () => null)).toBeNull();
    answer.mockResolvedValueOnce(new Response("nope", { status: 500 }));
    expect(await store.loadPhoto("/a.jpg", 750, token)).toBeNull();
    expect(disk.size).toBe(0);
    expect(await store.loadPhoto("/a.jpg", 750, token)).toMatch(/^blob:/);
  });

  it("never downloads more than four at once, and finishes them all", async () => {
    const store = await visit();
    const all = await Promise.all(Array.from({ length: 15 }, (_, i) => store.loadPhoto(`/${i}.jpg`, i % 3 ? 750 : 1200, token)));
    expect(all.every(Boolean)).toBe(true);
    expect(most).toBe(4);
  });

  it("fetches the missing photos ahead, once each, and gives up when Dropbox doesn't answer", async () => {
    const store = await visit();
    await store.loadPhoto("/a.jpg", 750, token);
    await store.keepPhotos(["/a.jpg", "/b.jpg", "/c.jpg", "/b.jpg"], token);
    expect(answer).toHaveBeenCalledTimes(3);
    expect(most).toBe(1);
    expect(store.peekPhoto("/b.jpg", 750)).toBeNull(); // on the device, not in memory
    expect(await store.keptPhoto("/b.jpg", 750)).toMatch(/^blob:/);
    expect(await store.keptPhoto("/b.jpg", 1200)).toBeNull();

    const noToken = vi.fn(async () => null);
    await store.keepPhotos(["/1", "/2", "/3", "/4", "/5"], noToken);
    expect(noToken).toHaveBeenCalledTimes(3);
  });

  it("forgets a rewritten photo and prunes the ones no recipe uses", async () => {
    const store = await visit();
    for (const p of ["/images/å b.jpg", "/images/old.jpg"]) await store.loadPhoto(p, 750, token);
    await store.prunePhotos(["/images/å b.jpg"]);
    expect(Array.from(disk.keys())).toEqual([`/__photo/750/${encodeURIComponent("/images/å b.jpg")}`]);
    await store.forgetPhoto("/images/å b.jpg");
    expect(disk.size).toBe(0);
    expect(store.peekPhoto("/images/å b.jpg", 750)).toBeNull();
  });
});
