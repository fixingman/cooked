// Dropbox photos, kept on the device. Dropbox only hands out links that expire after a few hours,
// and a new link looks like a new photo to every cache, so we keep the photo itself, stored under
// its Dropbox path. A path's photo never changes (replacing one writes a new path).
import { getTemporaryLink } from "@/lib/dropbox/client";

/** Widths the image optimiser serves: cards and rows, or the full-width photo. */
export type PhotoSize = 750 | 1200;

const CACHE = "cooked-photos";
const AT_ONCE = 4;
const TIMEOUT_MS = 20_000;

const ready = new Map<string, string>(); // key → blob: URL, for this visit
const loading = new Map<string, Promise<string | null>>();

const keyOf = (path: string, size: PhotoSize) => `/__photo/${size}/${encodeURIComponent(path)}`;

let active = 0;
const waiting: (() => void)[] = [];
async function slot(first: boolean): Promise<void> {
  if (active < AT_ONCE) { active++; return; }
  await new Promise<void>((go) => (first ? waiting.unshift(go) : waiting.push(go))); // takes over a slot
}
function release() {
  const next = waiting.shift();
  if (next) next();
  else active--;
}

async function openStore(): Promise<Cache | null> {
  try {
    return typeof caches === "undefined" ? null : await caches.open(CACHE);
  } catch {
    return null; // private mode
  }
}

async function download(token: string, path: string, size: PhotoSize): Promise<Blob> {
  const link = await getTemporaryLink(token, path);
  const res = await fetch(`/_next/image?url=${encodeURIComponent(link)}&w=${size}&q=75`, {
    headers: { Accept: "image/webp,image/*" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const blob = await res.blob();
  if (!res.ok || !blob.type.startsWith("image/")) throw new Error(`Photo ${res.status}`);
  return blob;
}

/** The photo if this visit has already used it: no waiting, so no flash. */
export function peekPhoto(path: string, size: PhotoSize): string | null {
  return ready.get(keyOf(path, size)) ?? null;
}

/** The photo from this device, else from Dropbox. null = not available now. */
export function loadPhoto(
  path: string,
  size: PhotoSize,
  getToken: () => Promise<string | null>,
): Promise<string | null> {
  const key = keyOf(path, size);
  const known = ready.get(key);
  if (known) return Promise.resolve(known);
  const running = loading.get(key);
  if (running) return running;

  const job = (async () => {
    const store = await openStore();
    let blob = await store?.match(key).then((r) => r?.blob()).catch(() => undefined);
    if (!blob) {
      await slot(size === 1200);
      try {
        const token = await getToken();
        if (!token) return null;
        blob = await download(token, path, size);
      } finally {
        release();
      }
      // A full disk only means downloading it again next time.
      await store?.put(key, new Response(blob, { headers: { "Content-Type": blob.type } })).catch(() => {});
    }
    const url = URL.createObjectURL(blob);
    ready.set(key, url);
    return url;
  })()
    .catch(() => null)
    .finally(() => loading.delete(key));
  loading.set(key, job);
  return job;
}

/** Drop the copies of a path that is being written again. */
export async function forgetPhoto(path: string): Promise<void> {
  const store = await openStore();
  for (const size of [750, 1200] as const) {
    ready.delete(keyOf(path, size));
    await store?.delete(keyOf(path, size)).catch(() => {});
  }
}

/** Drop copies no recipe uses any more (deleted recipes, replaced photos). */
export async function prunePhotos(pathsInUse: string[]): Promise<void> {
  const store = await openStore();
  if (!store) return;
  const keep = new Set(pathsInUse.map((p) => encodeURIComponent(p)));
  for (const request of await store.keys()) {
    const name = new URL(request.url).pathname.split("/").pop() ?? "";
    if (!keep.has(name)) await store.delete(request);
  }
}
