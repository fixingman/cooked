import { MAX_PLAN_CHARS, MAX_PLAN_STEPS } from "@/lib/cookPlan";
import { estimateCookPlan } from "@/lib/recipeEnrichment";

export const maxDuration = 30;

export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return Response.json({ error: "AI not configured" }, { status: 503 });

  let body: { title?: unknown; steps?: unknown } | null;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  // Paid model call behind a public route: bound the input and require the shape we use.
  const steps = body?.steps;
  if (
    !Array.isArray(steps) || steps.length === 0 || steps.length > MAX_PLAN_STEPS ||
    steps.some((s) => typeof s !== "string") || steps.join("").length > MAX_PLAN_CHARS
  ) {
    return Response.json({ error: "Invalid steps" }, { status: 400 });
  }
  const title = typeof body?.title === "string" ? body.title.slice(0, 200) : "";

  try {
    const facts = await estimateCookPlan({ title, steps: steps.map((instruction: string) => ({ instruction })) }, apiKey);
    // 422 = answered, but unusable: the client remembers that and does not pay for it again.
    if (!facts) return Response.json({ error: "No usable timing" }, { status: 422 });
    return Response.json({ facts });
  } catch {
    return Response.json({ error: "AI call failed or timed out" }, { status: 502 });
  }
}
