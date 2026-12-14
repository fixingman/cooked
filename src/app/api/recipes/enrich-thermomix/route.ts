import { generateThermomixSteps } from "@/lib/recipeEnrichment";
import type { CookingStep } from "@/types/recipe";

export const maxDuration = 30;

const MAX_STEPS = 60;
const MAX_CHARS = 20_000;

export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return Response.json({ error: "AI not configured" }, { status: 503 });

  let steps: CookingStep[];
  try {
    ({ steps } = await req.json());
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!Array.isArray(steps) || steps.length === 0) {
    return Response.json({ error: "steps array required" }, { status: 400 });
  }
  // Paid model call behind a public route: bound the input and require the shape we use.
  const totalChars = steps.reduce((n, s) => n + (typeof s?.instruction === "string" ? s.instruction.length : 0), 0);
  if (steps.length > MAX_STEPS || totalChars > MAX_CHARS || steps.some(s => typeof s?.instruction !== "string")) {
    return Response.json({ error: "Invalid steps" }, { status: 400 });
  }

  let enrichedSteps: Awaited<ReturnType<typeof generateThermomixSteps>>;
  try {
    enrichedSteps = await generateThermomixSteps(steps, apiKey);
  } catch {
    return Response.json({ error: "AI call failed or timed out" }, { status: 500 });
  }
  if (!enrichedSteps) {
    return Response.json({ error: "No Thermomix steps could be generated" }, { status: 422 });
  }

  return Response.json({ steps: enrichedSteps, thermomixAvailable: true });
}
