import { createHash, randomBytes } from "node:crypto";
import { seal } from "@/lib/claude/identity";
import { approvalUrl, claudeAuth, createProfile, linkingReady, readTicket } from "@/lib/claude/server";

export const maxDuration = 26;

export interface Pending { state: string; verifier: string; profile: string; redirect: string; at: number }

/** "Link your Claude organization": sends the browser to Claude's own approval page. */
export async function POST(req: Request) {
  // Another site must not be able to start this: the cook would approve paying for someone else's link.
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) return new Response("Not allowed", { status: 403 });
  const failed = () => new Response(null, { status: 303, headers: { location: `${origin}/auth/claude/callback?error=setup` } });
  if (!linkingReady()) return failed();

  try {
    const known = readTicket((await req.formData()).get("ticket")); // linking again keeps the same profile
    const pending: Pending = {
      state: randomBytes(24).toString("base64url"),
      verifier: randomBytes(48).toString("base64url"),
      profile: known?.profile ?? (await createProfile()),
      redirect: `${origin}/auth/claude/callback`,
      at: Date.now(),
    };
    const res = await claudeAuth("par", {
      response_type: "code",
      redirect_uri: pending.redirect,
      scope: "billing:attribution",
      connection_type: "organization_shared",
      connection_auth_target: "platform",
      user_profile_id: pending.profile,
      state: pending.state,
      code_challenge: createHash("sha256").update(pending.verifier).digest("base64url"),
      code_challenge_method: "S256",
    });
    if (!res.ok) throw new Error(`approval request refused (${res.status}): ${await res.text()}`);
    const { request_uri } = await res.json();
    const secure = origin.startsWith("https:") ? "; Secure" : "";
    return new Response(null, {
      status: 303,
      headers: {
        location: approvalUrl(request_uri),
        "set-cookie": `claude-linking=${seal("pending", pending)}; Path=/api/claude; HttpOnly; SameSite=Lax; Max-Age=900${secure}`,
      },
    });
  } catch (err) {
    console.error("[claude] start:", err instanceof Error ? err.message : err);
    return failed();
  }
}
