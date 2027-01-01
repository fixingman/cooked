import { withClaude } from "@/lib/claude/server";
import { classifyRecipe } from "@/lib/recipeEnrichment";
import { extractFromPhoto } from "@/lib/recipeImport";

export const maxDuration = 30;

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/gif"];

export const POST = withClaude(async (req, claude) => {
  let imageBase64: string;
  let mimeType: string;
  try {
    ({ imageBase64, mimeType } = await req.json());
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!imageBase64 || typeof imageBase64 !== "string") {
    return Response.json({ error: "imageBase64 is required" }, { status: 400 });
  }
  if (typeof mimeType !== "string" || !ALLOWED_MIME.includes(mimeType)) {
    return Response.json({ error: "Unsupported image format. Use JPEG, PNG, or WebP." }, { status: 400 });
  }

  const id = crypto.randomUUID();

  let read;
  try {
    read = await extractFromPhoto(imageBase64, mimeType, id, claude);
  } catch {
    return Response.json({ error: "AI extraction timed out. Try again." }, { status: 504 });
  }

  if (!read) {
    return Response.json(
      { error: "Could not find a recipe in this picture. It needs at least a list of ingredients that can be read." },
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
    heroImageBase64: `data:${mimeType};base64,${imageBase64}`,
    enrichments: { nutritionSource: "none", thermomix: false, thermomixSuitable: tags.thermomixSuitable },
  });
});
