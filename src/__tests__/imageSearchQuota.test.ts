import { afterEach, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({ getWithMetadata: vi.fn(), setJSON: vi.fn() }));
vi.mock("@netlify/blobs", () => ({ getStore: () => store }));
import { reserveImageSearch } from "@/lib/imageSearchQuota";

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it("uses a conditional update and retries conflicting shared counter writes", async () => {
  vi.stubEnv("NODE_ENV", "production");
  const minute = new Date().toISOString().slice(0, 16);
  store.getWithMetadata.mockResolvedValue({ data: { month: 10, minute, inMinute: 2 }, etag: "previous" });
  store.setJSON.mockResolvedValueOnce({ modified: false }).mockResolvedValueOnce({ modified: true });
  expect(await reserveImageSearch()).toBe(true);
  expect(store.setJSON).toHaveBeenCalledTimes(2);
  expect(store.setJSON).toHaveBeenLastCalledWith(expect.any(String), { month: 11, minute, inMinute: 3 }, { onlyIfMatch: "previous" });
});

it("stops upstream requests when the monthly allowance is exhausted", async () => {
  vi.stubEnv("NODE_ENV", "production");
  store.getWithMetadata.mockResolvedValue({ data: { month: 4000, minute: "old", inMinute: 1 }, etag: "previous" });
  expect(await reserveImageSearch()).toBe(false);
  expect(store.setJSON).not.toHaveBeenCalled();
});
