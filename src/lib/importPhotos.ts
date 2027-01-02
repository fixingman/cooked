import { shrinkImage } from "@/lib/shrinkImage";

export const MAX_PHOTOS = 5;
const SERVER_PHOTO_TYPES = /^data:image\/(jpeg|png|webp|gif);/;
/** A function request tops out around 6 MB. */
const MAX_UPLOAD_CHARS = 5_500_000;

const readFile = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result as string);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

/** Phone photos are too big to send as they are, and the reader doesn't need the extra pixels. */
export async function preparePhotos(files: File[]): Promise<string[]> {
  const photos: string[] = [];
  for (const file of files) { // one at a time: five full-size photos at once is a lot for a phone
    const original = await readFile(file);
    const photo = await shrinkImage(original, { convert: !SERVER_PHOTO_TYPES.test(original) });
    if (!SERVER_PHOTO_TYPES.test(photo)) throw new Error("unreadable photo");
    photos.push(photo);
  }
  return photos;
}

export const tooLarge = (photos: string[]) => photos.reduce((sum, p) => sum + p.length, 0) > MAX_UPLOAD_CHARS;

/** A data URL as the server takes it. */
export function forUpload(photo: string): { mimeType: string; data: string } {
  const comma = photo.indexOf(",");
  return { mimeType: photo.slice(5, photo.indexOf(";")), data: photo.slice(comma + 1) };
}
