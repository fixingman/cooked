import { expect, it } from "vitest";
import sharp from "sharp";
import { samePhoto } from "@/lib/deduplicatePhotos";

async function sample(data: Buffer) {
  const pixels = await sharp(data).resize(24, 24, { fit: "fill" }).ensureAlpha().raw().toBuffer();
  return { pixels: new Uint8ClampedArray(pixels), width: 240, height: 160 };
}

it("recognizes differently compressed copies and keeps a different photo", async () => {
  const width = 240;
  const height = 160;
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 3;
      pixels[at] = (x + y) % 256;
      pixels[at + 1] = Math.floor(y * 255 / height);
      pixels[at + 2] = Math.floor(x * 255 / width);
    }
  }
  const original = sharp(pixels, { raw: { width, height, channels: 3 } });
  const [high, low, different] = await Promise.all([
    original.clone().jpeg({ quality: 95 }).toBuffer(),
    original.clone().resize(120, 80).jpeg({ quality: 55 }).toBuffer(),
    original.clone().negate().jpeg().toBuffer(),
  ]);
  const [first, copy, other] = await Promise.all([sample(high), sample(low), sample(different)]);
  expect(samePhoto(first, copy)).toBe(true);
  expect(samePhoto(first, other)).toBe(false);
  expect(samePhoto(first, { ...copy, width: 160 })).toBe(false);
});
