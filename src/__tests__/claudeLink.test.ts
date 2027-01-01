import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as finish } from "@/app/api/claude/finish/route";
import { POST as start } from "@/app/api/claude/start/route";
import { POST as cookPlan } from "@/app/api/recipes/cook-plan/route";
import { POST as photo } from "@/app/api/recipes/import-photo/route";
import { POST as substitutes } from "@/app/api/recipes/ingredient-substitutes/route";
import { assertion, publicJwk, seal, unseal } from "@/lib/claude/identity";

const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
type Call = { url: string; headers: Headers; body: Record<string, unknown> };
let calls: Call[];

/** Anthropic's side; `messages` answers the AI request itself. */
function anthropic(messages: () => Response = () => Response.json({ content: [{ type: "text", text: '{"substitutes":[{"name":"Oil","ratio":"1:1","note":""}]}' }] })) {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, headers: new Headers(init.headers), body: JSON.parse(init.body as string) });
    if (url.endsWith("/v1/messages")) return messages();
    if (url.endsWith("/v1/user_profiles")) return Response.json({ id: "uprof_new" });
    if (url.endsWith("/par")) return Response.json({ request_uri: "urn:x" }, { status: 201 });
    return Response.json({ access_token: "server-token", expires_in: 3600 });
  }));
}
const refused = (status: number, error_code?: string) => () => Response.json({ error: { type: "x", details: { error_code } } }, { status });
const asked = () => calls.filter((c) => c.url.endsWith("/v1/messages"));

const ask = (route: (r: Request) => Promise<Response>, body: object, link?: string) =>
  route(new Request("http://localhost/api", { method: "POST", headers: link ? { "x-claude-link": link } : {}, body: JSON.stringify(body) }));
const link = () => seal("link", { profile: "uprof_1", at: 0 });

beforeEach(() => {
  vi.stubEnv("CLAUDE_SIGNING_KEY", privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"));
  vi.stubEnv("NEXT_PUBLIC_CLAUDE_CLIENT_ID", "clid_1");
  vi.stubEnv("CLAUDE_FEDERATION_RULE_ID", "fdrl_1");
  vi.stubEnv("CLAUDE_ORGANIZATION_ID", "org");
  vi.stubEnv("ANTHROPIC_API_KEY", "owner-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  anthropic();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("who pays for the AI", () => {
  it("bills the linked cook, without the owner's key", async () => {
    expect((await ask(substitutes, { ingredient: "Butter" }, link())).status).toBe(200);
    const [{ headers, body }] = asked();
    expect(body.billing_policy).toEqual({ type: "billing_policy", bill_to: "user_profile" });
    expect(headers.get("anthropic-user-profile-id")).toBe("uprof_1");
    expect(headers.get("authorization")).toBe("Bearer server-token");
    expect(headers.get("x-api-key")).toBeNull();
  });

  it.each([
    [402, "linked_organization_spend_limit_reached", "claude_limit"],
    [403, "user_profile_billing_not_authorized", "claude_link"],
    [403, "user_profile_not_billable", "claude_billing"],
  ])("never falls back to the owner when Claude refuses (%i %s)", async (status, reason, code) => {
    anthropic(refused(status, reason));
    const res = await ask(substitutes, { ingredient: "Butter" }, link());
    expect(res.status).toBe(402);
    expect((await res.json()).code).toBe(code);
    expect(asked()).toHaveLength(1);
    expect(asked()[0].headers.get("x-api-key")).toBeNull();
  });

  it.each([
    [400, "You have reached your specified API usage limits.", "claude_limit"],
    [400, "thinking: not supported for this model", "claude_failed"],
    [429, "Rate limited", "claude_busy"],
    [529, "Overloaded", "claude_busy"],
  ])("says what was wrong instead of blaming the picture (%i %s)", async (status, message, code) => {
    anthropic(() => Response.json({ error: { type: "x", message } }, { status }));
    const res = await ask(photo, { imageBase64: "aGk=", mimeType: "image/png" }, link());
    expect([res.status, (await res.json()).code]).toEqual([402, code]);
  });

  it("refuses a changed or foreign link instead of using the owner's key", async () => {
    const [body, mac] = link().split(".");
    const forged = `${Buffer.from('{"profile":"uprof_2","at":0}').toString("base64url")}.${mac}`;
    for (const bad of [forged, body, `${body}.`, "x", seal("pending", { profile: "uprof_1", at: 0 })]) {
      expect((await ask(substitutes, { ingredient: "Butter" }, bad)).status).toBe(402);
    }
    expect(asked()).toHaveLength(0);
  });

  it.each(["", "netlify-gateway-key"])("asks to link when there is no link, whatever key the server has (%j)", async (key) => {
    vi.stubEnv("ANTHROPIC_API_KEY", key);
    const res = await ask(substitutes, { ingredient: "Butter" });
    expect([res.status, (await res.json()).code]).toEqual([402, "claude_link"]);
    expect(calls).toHaveLength(0);
  });

  it("works as before until linking is set up", async () => {
    vi.stubEnv("NEXT_PUBLIC_CLAUDE_CLIENT_ID", "");
    expect((await ask(substitutes, { ingredient: "Butter" })).status).toBe(200);
    expect(asked()[0].headers.get("x-api-key")).toBe("owner-key");
    expect(asked()[0].body).not.toHaveProperty("billing_policy");
  });

  it("a refused timing request isn't the 422 that a recipe remembers for good", async () => {
    anthropic(refused(402));
    expect((await ask(cookPlan, { title: "Soup", steps: ["Boil."] }, link())).status).toBe(402);
  });
});

describe("linking", () => {
  const begin = (origin: string) => start(new Request("https://cooked.test/api/claude/start", {
    method: "POST", headers: { origin, host: "cooked.test" }, body: new FormData(),
  }));

  it("can't be started from another site", async () => {
    expect((await begin("https://evil.test")).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it("goes to Claude and finishes only in the same browser", async () => {
    const res = await begin("https://cooked.test");
    expect(res.headers.get("location")).toBe("https://auth.claude.com/oauth/authorize?client_id=clid_1&request_uri=urn%3Ax");
    const cookie = res.headers.get("set-cookie")!.split(";")[0];
    const par = calls.find((c) => c.url.endsWith("/par"))!.body;
    expect(par).toMatchObject({ scope: "billing:attribution", user_profile_id: "uprof_new", redirect_uri: "https://cooked.test/auth/claude/callback" });

    const back = (state: unknown, cookies: string, iss = "https://identity.anthropic.com/users") => finish(new Request("https://cooked.test/api/claude/finish", {
      method: "POST", headers: { cookie: cookies }, body: JSON.stringify({ code: "c", state, iss }),
    }));
    expect((await back(par.state, "")).status).toBe(400);
    expect((await back("other", cookie)).status).toBe(400);
    expect((await back(par.state, cookie, "https://evil.test")).status).toBe(400);

    const answer = JSON.stringify(await (await back(par.state, cookie)).json());
    expect(unseal<{ profile: string }>("link", JSON.parse(answer).ticket)?.profile).toBe("uprof_new");
    expect(answer).not.toContain("server-token");
  });
});

it("signs tokens that match the public key for the Console", () => {
  const [head, body, signature] = assertion("aud").split(".");
  const jwk = publicJwk(privateKey);
  expect(jwk).not.toHaveProperty("d");
  expect(JSON.parse(Buffer.from(head, "base64url").toString())).toMatchObject({ alg: "ES256", kid: jwk.kid });
  const key = createPublicKey({ key: jwk as never, format: "jwk" });
  expect(verify("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(signature, "base64url"))).toBe(true);
});
