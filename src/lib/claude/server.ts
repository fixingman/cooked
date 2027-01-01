import { assertion, unseal } from "@/lib/claude/identity";
import { LINK_HEADER, type ClaudeProblem } from "@/lib/claude/shared";

/**
 * The one way to Claude. With a linked account the cook pays (Anthropic "Linked billing"); a request
 * Anthropic won't bill to them is refused, and is never repeated on the owner's key. The
 * owner's key is only for installs without linking. Server only.
 */
export interface Claude {
  ask(body: object, signal: AbortSignal): Promise<Response>;
  /** Why Claude refused, when the cook can do something about it. */
  problem?: ClaudeProblem;
}

export interface Ticket { profile: string; at: number }

const API = () => process.env.CLAUDE_API_URL ?? "https://api.anthropic.com"; // the overrides are for tests
const AUTH = () => process.env.CLAUDE_AUTH_URL ?? "https://auth.claude.com";
const NEW_LINK_MS = 30_000;

const PROBLEMS = {
  link: { code: "claude_link", error: "Link your Claude account in Settings to use the AI." },
  ended: { code: "claude_link", error: "Your Claude account is no longer linked. Link it again in Settings." },
  billing: { code: "claude_billing", error: "Your Claude account can't pay for this yet. Add credit in the Claude Console." },
  limit: { code: "claude_limit", error: "Your monthly Claude limit or credit is used up. Raise the limit in the Claude Console, or wait until next month." },
  busy: { code: "claude_busy", error: "Claude is busy right now. Try again in a minute." },
  failed: { code: "claude_failed", error: "Claude couldn't answer, so nothing was read. It isn't your recipe; try again later." },
} satisfies Record<string, ClaudeProblem>;

export const linkingReady = () =>
  !!(process.env.NEXT_PUBLIC_CLAUDE_CLIENT_ID && process.env.CLAUDE_SIGNING_KEY &&
     process.env.CLAUDE_FEDERATION_RULE_ID && process.env.CLAUDE_ORGANIZATION_ID);

const refuse = (problem: ClaudeProblem) => Response.json(problem, { status: 402 });

/** For answers that need Claude when there is none to ask. */
export const needsClaude = () =>
  linkingReady() ? refuse(PROBLEMS.link) : Response.json({ error: "AI not configured" }, { status: 503 });

// ── Cooked's own access to the Claude API, shared by every request this server instance handles ──
let access: { token: string; until: number } | undefined;
let asking: Promise<string> | undefined;

export async function serverToken(): Promise<string> {
  if (access && access.until > Date.now()) return access.token;
  asking ??= (async () => {
    const res = await fetch(`${API()}/v1/oauth/token`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: assertion("https://api.anthropic.com"),
        federation_rule_id: process.env.CLAUDE_FEDERATION_RULE_ID,
        organization_id: process.env.CLAUDE_ORGANIZATION_ID,
      }),
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) throw new Error(`Claude sign-in failed (${res.status})`);
    const { access_token, expires_in } = await res.json();
    access = { token: access_token, until: Date.now() + (expires_in - 60) * 1000 };
    return access_token as string;
  })().finally(() => { asking = undefined; });
  return asking;
}

/** A request to the login side of Claude (approve, exchange, unlink). */
export async function claudeAuth(path: "par" | "token" | "revoke", fields: Record<string, string>): Promise<Response> {
  return fetch(`${AUTH()}/v1/oauth/${path}`, {
    method: "POST",
    redirect: "error",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...fields,
      client_id: process.env.NEXT_PUBLIC_CLAUDE_CLIENT_ID,
      client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
      client_assertion: assertion(process.env.CLAUDE_APP_AUDIENCE ?? "https://auth.claude.com"),
    }),
    signal: AbortSignal.timeout(10_000),
  });
}

export const approvalUrl = (requestUri: string) =>
  `${AUTH()}/oauth/authorize?${new URLSearchParams({ client_id: process.env.NEXT_PUBLIC_CLAUDE_CLIENT_ID!, request_uri: requestUri })}`;

/** A record in Cooked's Claude organization that stands for one cook. It holds no personal details. */
export async function createProfile(): Promise<string> {
  const res = await fetch(`${API()}/v1/user_profiles`, {
    method: "POST",
    headers: { authorization: `Bearer ${await serverToken()}`, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ name: "Cooked user" }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`Could not create a Claude profile (${res.status})`);
  return (await res.json()).id;
}

// ── Asking Claude ──
export function keyClaude(apiKey: string): Claude {
  return {
    ask: (body, signal) => fetch(`${API()}/v1/messages`, {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    }),
  };
}

function linkedClaude(ticket: Ticket): Claude {
  const claude: Claude = {
    async ask(body, signal) {
      const send = async () => fetch(`${API()}/v1/messages`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${await serverToken()}`,
          "anthropic-version": "2023-06-01",
          "anthropic-beta": "user-profiles-billing-2026-10-01",
          "anthropic-user-profile-id": ticket.profile,
          "content-type": "application/json",
        },
        body: JSON.stringify({ ...body, billing_policy: { type: "billing_policy", bill_to: "user_profile" } }),
        signal,
      });
      const refusal = async (res: Response): Promise<{ message?: string; details?: { error_code?: string } } | undefined> =>
        (await res.clone().json().catch(() => null))?.error;

      let res = await send();
      if (res.status === 403 && Date.now() - ticket.at < NEW_LINK_MS && (await refusal(res))?.details?.error_code === "user_profile_billing_not_authorized") {
        await new Promise((r) => setTimeout(r, 5_000)); // a new link takes up to 10 s to work
        res = await send();
      }
      if (res.ok) return res;
      if (res.status === 401) access = undefined;
      const error = await refusal(res);
      const code = error?.details?.error_code;
      // The organization's own spend limit comes back as a plain 400 without a code (seen live, Dec 2026).
      const overLimit = res.status === 400 && /usage limit|spend limit|credit balance/i.test(error?.message ?? "");
      claude.problem ??=
        res.status === 402 || overLimit ? PROBLEMS.limit
        : code === "user_profile_billing_not_authorized" ? PROBLEMS.ended
        : code === "user_profile_not_billable" ? PROBLEMS.billing
        : res.status === 401 || res.status === 429 || res.status >= 500 ? PROBLEMS.busy
        : PROBLEMS.failed;
      console.error(`[ai] linked call refused: ${res.status} ${code ?? ""} ${res.headers.get("request-id") ?? ""} ${error?.message?.slice(0, 300) ?? ""}`);
      return res;
    },
  };
  return claude;
}

export const readTicket = (sealed: unknown) => unseal<Ticket>("link", sealed);

type Handler<C> = (req: Request, claude: C) => Promise<Response>;

/** Wraps an AI route: finds who pays, and says why when Claude refused. `optional`: runs without Claude too. */
export function withClaude(handler: Handler<Claude>): (req: Request) => Promise<Response>;
export function withClaude(handler: Handler<Claude | undefined>, options: { optional: true }): (req: Request) => Promise<Response>;
export function withClaude(handler: Handler<Claude> | Handler<Claude | undefined>, options?: { optional: true }) {
  return async (req: Request): Promise<Response> => {
    const linking = linkingReady();
    const sealed = linking ? req.headers.get(LINK_HEADER) : null;
    let claude: Claude | undefined;
    if (sealed) {
      const ticket = readTicket(sealed);
      if (!ticket) return refuse(PROBLEMS.ended); // never fall back to the owner's key
      claude = linkedClaude(ticket);
    } else if (!linking && process.env.ANTHROPIC_API_KEY) {
      // Not merely "if set": Netlify fills in a key of its own (AI Gateway) when the owner's is removed.
      claude = keyClaude(process.env.ANTHROPIC_API_KEY);
    }
    if (!claude && !options) return needsClaude();
    const res = await (handler as Handler<Claude | undefined>)(req, claude);
    return !res.ok && claude?.problem ? refuse(claude.problem) : res;
  };
}
