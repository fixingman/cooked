/** Small, normalized colour samples let the picker compare versions of the same photograph. */
export interface PhotoFingerprint {
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
}

const SAMPLE_SIZE = 24;

export function samePhoto(a: PhotoFingerprint, b: PhotoFingerprint): boolean {
  if (Math.abs(a.width / a.height - b.width / b.height) > 0.02) return false;
  if (a.pixels.length !== SAMPLE_SIZE * SAMPLE_SIZE * 4 || b.pixels.length !== a.pixels.length) return false;
  let difference = 0;
  let largeDifferences = 0;
  for (let i = 0; i < a.pixels.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) {
      const delta = Math.abs(a.pixels[i + channel] - b.pixels[i + channel]);
      difference += delta;
      if (delta > 24) largeDifferences++;
    }
  }
  const channels = SAMPLE_SIZE * SAMPLE_SIZE * 3;
  return difference / channels <= 6 && largeDifferences / channels <= 0.02;
}

async function fingerprint(url: string): Promise<PhotoFingerprint | null> {
  return new Promise(resolve => {
    const image = new Image();
    const timer = setTimeout(() => finish(null), 3000);
    const finish = (result: PhotoFingerprint | null) => {
      clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      resolve(result);
    };
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = SAMPLE_SIZE;
        canvas.height = SAMPLE_SIZE;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context || !image.naturalWidth || !image.naturalHeight) return finish(null);
        context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
        finish({ pixels: context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data, width: image.naturalWidth, height: image.naturalHeight });
      } catch {
        finish(null);
      }
    };
    image.onerror = () => finish(null);
    image.src = url;
  });
}

/** A failed image read leaves the result visible. Original order and credits stay together. */
export async function deduplicatePhotos<T extends { thumb: string }>(photos: T[]): Promise<T[]> {
  if (photos.length < 2) return photos;
  const fingerprints = await Promise.all(photos.map(photo => fingerprint(photo.thumb)));
  const retained: { photo: T; fingerprint: PhotoFingerprint | null }[] = [];
  photos.forEach((photo, index) => {
    const sample = fingerprints[index];
    if (!sample || !retained.some(item => item.fingerprint && samePhoto(item.fingerprint, sample))) {
      retained.push({ photo, fingerprint: sample });
    }
  });
  return retained.map(item => item.photo);
}
