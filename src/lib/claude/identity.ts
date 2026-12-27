import { createHash, createHmac, createPrivateKey, createPublicKey, randomUUID, sign, timingSafeEqual, type KeyObject } from "node:crypto";

/**
 * Who Cooked's server is, to Anthropic. The server is its own identity provider: it signs short
 * tokens with CLAUDE_SIGNING_KEY, and the matching public key is registered in the Claude Console
 * ("inline" keys), so no outside login service is needed. Server only.
 */
export const ISSUER = "https://coooked.netlify.app"; // compared as text, never fetched
export const SUBJECT = "cooked-server";

const b64 = (v: string | Buffer) => Buffer.from(v).toString("base64url");

let cached: { raw: string; key: KeyObject; kid: string } | undefined;

function signingKey() {
  const raw = process.env.CLAUDE_SIGNING_KEY ?? "";
  if (cached?.raw === raw) return cached;
  const key = createPrivateKey({ key: Buffer.from(raw, "base64"), format: "der", type: "pkcs8" });
  return (cached = { raw, key, kid: publicJwk(key).kid });
}

/** What goes into the Console. The key id follows from the key, so the two can't get out of step. */
export function publicJwk(key: KeyObject) {
  const { kty, crv, x, y } = createPublicKey(key).export({ format: "jwk" });
  const kid = createHash("sha256").update(`${crv}.${x}.${y}`).digest("base64url").slice(0, 16);
  return { kty, crv, x, y, kid, alg: "ES256", use: "sig" };
}

/** A five-minute token for one audience. Each carries its own id: Anthropic accepts it once. */
export function assertion(audience: string): string {
  const { key, kid } = signingKey();
  const now = Math.floor(Date.now() / 1000);
  const body = [
    b64(JSON.stringify({ alg: "ES256", typ: "JWT", kid })),
    b64(JSON.stringify({ iss: ISSUER, sub: SUBJECT, aud: audience, iat: now, exp: now + 300, jti: randomUUID() })),
  ].join(".");
  return `${body}.${b64(sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" }))}`;
}

function mac(purpose: string, body: string): Buffer {
  const secret = createHash("sha256").update(`cooked ${purpose} ${process.env.CLAUDE_SIGNING_KEY}`).digest();
  return createHmac("sha256", secret).update(body).digest();
}

/**
 * Data the browser keeps but can't change: Cooked has no accounts or database, so the browser holds
 * the proof of the link. `purpose` stops one kind from being used as another.
 */
export function seal(purpose: string, data: object): string {
  const body = b64(JSON.stringify(data));
  return `${body}.${b64(mac(purpose, body))}`;
}

export function unseal<T>(purpose: string, sealed: unknown): T | null {
  if (typeof sealed !== "string" || !process.env.CLAUDE_SIGNING_KEY) return null;
  const [body, given, extra] = sealed.split(".");
  if (!body || !given || extra !== undefined) return null;
  const want = mac(purpose, body);
  const got = Buffer.from(given, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString()) as T;
  } catch {
    return null;
  }
}
