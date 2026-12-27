import { SHARE_ID } from "@/lib/recipeShare";
import { sharedRecipeStore } from "@/lib/sharedRecipeStore";

export const dynamic = "force-dynamic";
export const maxDuration = 10;
const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" };

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!SHARE_ID.test(id)) return new Response(null, { status: 404, headers });
  try {
    const recipe = await sharedRecipeStore().get(id, { type: "json" });
    return recipe ? Response.json(recipe, { headers }) : new Response(null, { status: 404, headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
