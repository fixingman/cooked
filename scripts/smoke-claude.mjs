/** Claude's login and API, pretended on this machine: approves every link and bills whoever is linked. */
import { createHash, generateKeyPairSync } from "node:crypto";
import { createServer } from "node:http";

export async function startSmokeClaude() {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const linked = new Set();
  const pending = new Map();
  let profiles = 0;

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const json = (status, body) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    if (url.pathname === "/oauth/authorize") {
      const { redirect_uri, state } = pending.get(url.searchParams.get("request_uri"));
      const back = new URLSearchParams({ code: url.searchParams.get("request_uri"), state, iss: "https://identity.anthropic.com/users" });
      return res.writeHead(302, { location: `${redirect_uri}?${back}` }).end();
    }
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw || "{}");
    switch (url.pathname) {
      case "/v1/user_profiles": return json(200, { id: `uprof_${++profiles}` });
      case "/v1/oauth/par": pending.set(`urn:${body.state}`, body); return json(201, { request_uri: `urn:${body.state}`, expires_in: 600 });
      case "/v1/oauth/revoke": linked.delete(body.user_profile_id); return json(200, { revoked_connection_ids: ["ocon_1"] });
      case "/v1/oauth/token": {
        if (body.grant_type !== "authorization_code") return json(200, { access_token: "server", expires_in: 600 });
        const asked = pending.get(body.code);
        const ok = asked?.code_challenge === createHash("sha256").update(body.code_verifier).digest("base64url");
        if (!ok) return json(400, { error: "invalid_grant" });
        linked.add(asked.user_profile_id);
        return json(200, { access_token: "customer", expires_in: 3600, connection_id: "ocon_1" });
      }
      case "/v1/messages": {
        const billed = body.billing_policy?.bill_to === "user_profile" && linked.has(req.headers["anthropic-user-profile-id"]);
        if (!billed) return json(403, { error: { type: "permission_error", details: { error_code: "user_profile_billing_not_authorized" } } });
        return json(200, { content: [{ type: "text", text: '{"mode":"suggest","results":[{"id":"1","reason":"Paid by the linked account"}]}' }] });
      }
      default: return json(404, {});
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const address = `http://127.0.0.1:${server.address().port}`;
  return {
    env: {
      CLAUDE_API_URL: address,
      CLAUDE_AUTH_URL: address,
      CLAUDE_SIGNING_KEY: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
      CLAUDE_FEDERATION_RULE_ID: "fdrl_smoke",
      CLAUDE_ORGANIZATION_ID: "smoke",
      ANTHROPIC_API_KEY: "not-a-key", // must be ignored: Netlify sets one of its own
    },
    close: () => server.close(),
  };
}
