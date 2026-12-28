// Keep a device or shared photo small enough to store alongside the recipe.
const MAX_PHOTO_CHARS = 120_000;

export function recipePhoto(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > MAX_PHOTO_CHARS) return;
  if ((value.length - "data:image/jpeg;base64,".length) % 4 === 0 && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(value)) return value;
}

/** Render a clean JPEG so the recipe copy carries no original photo metadata. */
export async function makeRecipePhoto(blob: Blob): Promise<string> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (context) {
      for (const quality of [0.85, 0.65, 0.45, 0.3]) {
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const photo = recipePhoto(canvas.toDataURL("image/jpeg", quality));
        if (photo) return photo;
        // A noisy photo may need fewer pixels as well as a lower JPEG quality.
        canvas.width = Math.max(1, Math.round(canvas.width * 0.8));
        canvas.height = Math.max(1, Math.round(canvas.height * 0.8));
      }
    }
    throw new Error("Could not prepare photo");
  } finally {
    bitmap.close();
  }
}
