import { getStore } from "@netlify/blobs";

interface Counts { month: number; minute: string; inMinute: number }
const localCounts = new Map<string, Counts>();

// One atomic counter per month protects the shared provider keys across serverless instances.
export async function reserveImageSearch(): Promise<boolean> {
  const now = new Date().toISOString();
  const month = now.slice(0, 7);
  const minute = now.slice(0, 16);
  const next = (counts?: Counts): Counts | null => {
    const monthCount = counts?.month ?? 0;
    const minuteCount = counts?.minute === minute ? counts.inMinute : 0;
    if (monthCount >= 4000 || minuteCount >= 15) return null;
    return { month: monthCount + 1, minute, inMinute: minuteCount + 1 };
  };
  if (process.env.NODE_ENV !== "production" && !process.env.NETLIFY_BLOBS_CONTEXT) {
    const updated = next(localCounts.get(month));
    if (!updated) return false;
    localCounts.clear();
    localCounts.set(month, updated);
    return true;
  }
  try {
    const store = getStore({ name: "image-search-quota", consistency: "strong" });
    for (let attempt = 0; attempt < 8; attempt++) {
      const existing = await store.getWithMetadata(month, { type: "json" });
      const updated = next(existing?.data as Counts | undefined);
      if (!updated) return false;
      const result = await store.setJSON(month, updated, existing?.etag ? { onlyIfMatch: existing.etag } : { onlyIfNew: true });
      if (result.modified) return true;
    }
  } catch {
    return false;
  }
  return false;
}
