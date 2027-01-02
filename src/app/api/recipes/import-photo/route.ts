import { withClaude } from "@/lib/claude/server";
import { classifyRecipe } from "@/lib/recipeEnrichment";
import { MAX_PHOTOS } from "@/lib/importPhotos";
import { extractFromPhotos, MAX_NAME, type Picture } from "@/lib/recipeImport";

export const maxDuration = 30;

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export const POST = withClaude(async (req, claude) => {
  let body: { images?: { data?: unknown; mimeType?: unknown }[]; only?: unknown; imageBase64?: unknown; mimeType?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  // An app opened before several photos were possible sends one, and expects it back as the cover.
  const older = typeof body?.imageBase64 === "string";
  const images = older ? [{ data: body.imageBase64, mimeType: body.mimeType }] : body?.images;
  if (!Array.isArray(images) || !images.length || images.length > MAX_PHOTOS || images.some((i) => typeof i?.data !== "string" || !i.data)) {
    return Response.json({ error: `Send 1 to ${MAX_PHOTOS} photos.` }, { status: 400 });
  }
  if (images.some((i) => typeof i.mimeType !== "string" || !ALLOWED_MIME.includes(i.mimeType))) {
    return Response.json({ error: "Unsupported image format. Use JPEG, PNG, or WebP." }, { status: 400 });
  }
  const pictures = images as Picture[];
  const only = typeof body.only === "string" && body.only.trim() ? body.only.trim().slice(0, MAX_NAME) : undefined;

  const id = crypto.randomUUID();

  let read;
  try {
    read = await extractFromPhotos(pictures, id, claude, only);
  } catch {
    return Response.json({ error: "AI extraction timed out. Try again." }, { status: 504 });
  }

  if (!read) {
    return Response.json(
      { error: `Could not find a recipe in ${pictures.length > 1 ? "these photos. They need" : "this photo. It needs"} at least a list of ingredients that can be read.` },
      { status: 422 }
    );
  }

  // Nutrition and Thermomix steps are added by the client after save (as for link imports).
  const { recipe } = read;
  const tags = read.tags ?? await classifyRecipe(recipe, claude);
  const both = <T,>(a: T[], b: T[]) => Array.from(new Set([...a, ...b]));

  return Response.json({
    recipe: {
      ...recipe,
      sourceType: "image" as const,
      tags: both(recipe.tags, tags.typeTags),
      dietaryTags: both(recipe.dietaryTags, tags.dietaryTags),
      mealTimes: tags.mealTimes.length ? tags.mealTimes : recipe.mealTimes,
      cuisine: recipe.cuisine === "any" && tags.cuisine ? tags.cuisine : recipe.cuisine,
      imageSource: "photo-import" as const,
      imageQuality: "ok" as const,
    },
    otherRecipes: read.others,
    dishPicture: read.dishPicture,
    ...(older ? { heroImageBase64: `data:${pictures[0].mimeType};base64,${pictures[0].data}` } : {}),
    enrichments: { nutritionSource: "none", thermomix: false, thermomixSuitable: tags.thermomixSuitable },
  });
});
