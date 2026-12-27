import { MAX_SHARE_BYTES, recipeForSharing } from "@/lib/recipeShare";
import { sharedRecipeStore } from "@/lib/sharedRecipeStore";

export const maxDuration = 10;

export async function POST(request: Request) {
  // Sharing is an explicit action inside Cooked. Reject cross-origin browser submissions.
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return new Response(null, { status: 403 });

  const reader = request.body?.getReader();
  if (!reader) return Response.json({ error: "Missing recipe" }, { status: 400 });
  const decoder = new TextDecoder();
  let body = "";
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_SHARE_BYTES) return Response.json({ error: "Recipe is too large to share" }, { status: 413 });
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    const recipe = recipeForSharing(JSON.parse(body));
    if (!recipe) return Response.json({ error: "Invalid recipe" }, { status: 400 });
    const id = crypto.randomUUID();
    try {
      await sharedRecipeStore().setJSON(id, recipe);
      return Response.json({ id }, { status: 201 });
    } catch {
      return Response.json({ error: "Couldn’t create a recipe link. Try again." }, { status: 503 });
    }
  } catch {
    return Response.json({ error: "Invalid recipe" }, { status: 400 });
  } finally {
    await reader.cancel().catch(() => {});
  }
}
