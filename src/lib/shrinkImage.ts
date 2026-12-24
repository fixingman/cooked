// Photos are kept in the user's Dropbox and downloaded as they are, so full-size originals (several
// MB) are scaled down in the browser before upload.
export const MAX_PHOTO_EDGE = 1600;
const SMALL_ENOUGH_CHARS = 550_000; // ≈ 400 KB of image

export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * A JPEG data URL no larger than MAX_PHOTO_EDGE. Returns the input if it's small or can't be read.
 * `convert` turns it into a JPEG whatever its size (for formats the server doesn't take, like HEIC).
 */
export async function shrinkImage(dataUrl: string, { convert = false } = {}): Promise<string> {
  if ((!convert && dataUrl.length <= SMALL_ENOUGH_CHARS) || typeof createImageBitmap !== "function") return dataUrl;
  try {
    const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
    const { width, height } = fitWithin(bitmap.width, bitmap.height, MAX_PHOTO_EDGE);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl;
    ctx.fillStyle = "#fff"; // JPEG has no transparency
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const out = canvas.toDataURL("image/jpeg", 0.85);
    return convert || out.length < dataUrl.length ? out : dataUrl;
  } catch {
    return dataUrl;
  }
}
