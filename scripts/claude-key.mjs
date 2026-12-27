#!/usr/bin/env node
/**
 * Makes the key Cooked's server signs in to Claude with. The secret half goes to a file only you can
 * read (never printed); the public half is shown, to paste into the Claude Console.
 *   node scripts/claude-key.mjs [file, default ~/cooked-claude-signing-key.txt]
 */
import { createHash, generateKeyPairSync } from "node:crypto";
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const file = process.argv[2] ?? join(homedir(), "cooked-claude-signing-key.txt");
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
// "wx" refuses to overwrite: a new key would cut every link made with the old one.
writeFileSync(file, privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"), { mode: 0o600, flag: "wx" });

const { kty, crv, x, y } = publicKey.export({ format: "jwk" });
const kid = createHash("sha256").update(`${crv}.${x}.${y}`).digest("base64url").slice(0, 16); // as in lib/claude/identity
console.log(`Secret key saved in ${file}. Put its contents in Netlify as CLAUDE_SIGNING_KEY, then delete the file.\n`);
console.log("Public key for the Claude Console:\n");
console.log(JSON.stringify({ keys: [{ kty, crv, x, y, kid, alg: "ES256", use: "sig" }] }, null, 2));
