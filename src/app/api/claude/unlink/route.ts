import { claudeAuth, linkingReady, readTicket } from "@/lib/claude/server";

/** Ends the link at Anthropic, so nothing can be billed any more, from any device. */
export async function POST(req: Request) {
  const { ticket: sealed } = await req.json().catch(() => ({}));
  const ticket = linkingReady() ? readTicket(sealed) : null;
  if (!ticket) return Response.json({ error: "Not linked" }, { status: 400 });
  try {
    const res = await claudeAuth("revoke", { user_profile_id: ticket.profile });
    if (res.ok) return Response.json({ ok: true });
    console.error(`[claude] unlink: ${res.status} ${await res.text()}`);
  } catch (err) {
    console.error("[claude] unlink:", err instanceof Error ? err.message : err);
  }
  return Response.json({ error: "failed" }, { status: 502 });
}
