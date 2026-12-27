import { seal, unseal } from "@/lib/claude/identity";
import { claudeAuth, linkingReady, type Ticket } from "@/lib/claude/server";
import type { Pending } from "../start/route";

const CALLBACK_ISSUER = "https://identity.anthropic.com/users";
const MAX_AGE_MS = 15 * 60_000;

/** Back from Claude's page: swap the code for the link and hand the browser its proof. */
export async function POST(req: Request) {
  const { code, state, iss } = await req.json().catch(() => ({}));
  const cookie = req.headers.get("cookie")?.match(/(?:^|;\s*)claude-linking=([^;]+)/)?.[1];
  const pending = linkingReady() ? unseal<Pending>("pending", cookie) : null;
  if (!pending || !code || state !== pending.state || iss !== CALLBACK_ISSUER || Date.now() - pending.at > MAX_AGE_MS) {
    return Response.json({ error: "expired" }, { status: 400 });
  }

  const exchange = () => claudeAuth("token", {
    grant_type: "authorization_code",
    code,
    code_verifier: pending.verifier,
    redirect_uri: pending.redirect,
  });
  try {
    const res = await exchange().catch(exchange); // a lost answer may be asked for once more
    if (!res.ok) {
      const { error, error_description } = await res.json().catch(() => ({}));
      console.error(`[claude] finish: ${res.status} ${error} ${error_description}`);
      return Response.json({ error: error === "user_profile_already_linked" ? error : "failed" }, { status: 400 });
    }
    // The tokens in the answer aren't needed: requests are billed through the profile. Not kept, not logged.
    const ticket: Ticket = { profile: pending.profile, at: Date.now() };
    return Response.json({ ticket: seal("link", ticket) }, {
      headers: { "cache-control": "no-store", "set-cookie": "claude-linking=; Path=/api/claude; HttpOnly; Max-Age=0" },
    });
  } catch (err) {
    console.error("[claude] finish:", err instanceof Error ? err.message : err);
    return Response.json({ error: "failed" }, { status: 502 });
  }
}
