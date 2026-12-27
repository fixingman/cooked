#!/usr/bin/env node
/**
 * Headless boot smoke test.
 *
 * Catches boot / render / hydration crashes that vitest unit tests cannot —
 * a broken init, a bad import, a TDZ error, a server/client mismatch that
 * throws on mount. Unit tests pass while the app is a white screen; this fails.
 *
 * Strategy:
 *   - SMOKE_URL set        → test that running server (fast; point at `npm run dev`)
 *   - SMOKE_URL not set    → `next build` then `next start` on PORT, test, tear down
 *
 * Drives system Chrome via puppeteer-core (no Chromium download).
 * Override the browser with CHROME_PATH.
 *
 * Checks:
 *   1. Homepage `/`        → greeting <h1> renders (booted past hydration)
 *   2. Recipes `/recipes`  → at least one recipe link renders (12 starters seed on first run)
 *   3. Settings `/settings` → renders; any React hydration warning fails the run
 *   4. Flows (smoke-flows.mjs) → no page bounces or reloads, photos kept, offline edits merged
 *   5. Zero uncaught page errors throughout.
 */

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { startSmokeBlobStore } from "./smoke-blob-store.mjs";
import { startSmokeClaude } from "./smoke-claude.mjs";
import { checkFlows } from "./smoke-flows.mjs";

const PORT = process.env.SMOKE_PORT || "3099";
const BASE = process.env.SMOKE_URL || `http://localhost:${PORT}`;
const ownServer = !process.env.SMOKE_URL;

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium-browser",
].filter(Boolean);

// Console-error noise we don't treat as a boot failure (network/asset, not app crash).
const NOISE = [/favicon/i, /manifest/i, /net::ERR/i, /Failed to load resource/i, /\b404\b/];

function resolveChrome() {
  const found = CHROME_CANDIDATES.find((p) => existsSync(p));
  if (!found) {
    console.error("✖ No Chrome found. Set CHROME_PATH to a Chrome/Chromium binary.");
    process.exit(2);
  }
  return found;
}

function run(cmd, args, opts = {}) {
  return spawn(cmd, args, { stdio: "inherit", ...opts });
}

function waitForExit(child) {
  return new Promise((resolve, reject) => {
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${child.spawnargs.join(" ")} exited ${code}`))));
    child.on("error", reject);
  });
}

async function waitForServer(url, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 200) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server did not respond at ${url} within ${timeoutMs}ms`);
}

async function main() {
  const chrome = resolveChrome();
  let server;
  let blobs;
  let claude;
  let browser;
  try {
    if (ownServer) {
      console.log("• Building (next build)…");
      const linking = { ...process.env, NEXT_PUBLIC_CLAUDE_CLIENT_ID: "clid_smoke" };
      await waitForExit(run("npm", ["run", "build"], { env: linking }));
      console.log(`• Starting server on :${PORT}…`);
      blobs = await startSmokeBlobStore();
      claude = await startSmokeClaude();
      server = spawn("npx", ["next", "start", "-p", PORT], {
        stdio: "inherit",
        env: { ...linking, ...claude.env, NETLIFY_BLOBS_CONTEXT: blobs.context },
      });
      server.on("error", (e) => {
        console.error("✖ Failed to start server:", e);
        process.exit(2);
      });
    }

    await waitForServer(BASE);

    browser = await puppeteer.launch({
      executablePath: chrome,
      headless: "new",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });

    // Recoverable React hydration-mismatch family (#418–#425) + explicit hydration text.
    // These are warnings, not boot failures — React recovers by re-rendering on the client.
    // A truly fatal mount crash leaves the page blank and trips the waitForSelector timeouts below.
    const RECOVERABLE = [/Minified React error #4(18|19|2[0-5])/, /hydrat/i];

    const errors = [];
    const warnings = [];
    const fatalConsole = [];
    const page = await browser.newPage();
    page.on("pageerror", (e) => {
      if (RECOVERABLE.some((re) => re.test(e.message))) warnings.push(e.message);
      else errors.push(e.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (!NOISE.some((re) => re.test(text))) fatalConsole.push(text);
      }
    });

    // 1. Homepage boots + greeting renders
    await page.goto(BASE, { waitUntil: "networkidle2", timeout: 30_000 });
    await page.waitForSelector("h1", { timeout: 15_000 });
    const greeting = (await page.$eval("h1", (el) => el.textContent?.trim() || "")) ?? "";
    if (!greeting) throw new Error("Homepage <h1> greeting is empty");
    console.log(`✓ Homepage booted — greeting: "${greeting}"`);

    // Pictures other apps and phones ask for: the link preview and the app icons.
    const pictures = await page.$$eval("meta[property='og:image'], link[rel~='icon'], link[rel='apple-touch-icon']", (els) =>
      els.map((el) => new URL(el.content ?? el.href).pathname + new URL(el.content ?? el.href).search));
    for (const path of [...pictures, "/pwa-icon/192"]) {
      const res = await fetch(`${BASE}${path}`);
      if (!res.ok || !(await res.arrayBuffer()).byteLength) throw new Error(`Picture ${path} doesn't load (${res.status})`);
    }
    if (!pictures.some((p) => p.includes("og.png"))) throw new Error("No link preview picture");

    // 2. Recipes grid renders at least one recipe (starters seed on first run)
    await page.goto(`${BASE}/recipes`, { waitUntil: "networkidle2", timeout: 30_000 });
    await page.waitForSelector('a[href*="/recipe?slug="]', { timeout: 15_000 });
    const cardCount = await page.$$eval('a[href*="/recipe?slug="]', (els) => els.length);
    if (cardCount < 1) throw new Error("Recipes page rendered no recipe links");
    console.log(`✓ Recipes page rendered ${cardCount} recipe link(s)`);

    // 3. Settings renders (localStorage-backed sections must be mount-gated — BUG-017)
    await page.goto(`${BASE}/settings`, { waitUntil: "networkidle2", timeout: 30_000 });
    await page.waitForSelector("h1", { timeout: 15_000 });
    console.log("✓ Settings page rendered");

    // 4. The same pages for someone who has used the app: an empty profile hides mismatches that
    // only appear once there is saved data to show (BUG-021).
    await page.evaluate(() => {
      const now = new Date().toISOString();
      const id = "starter-tikka-masala";
      const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
      save("cooked-pantry", [{ id: "p1", name: "Butter", low: true, addedAt: now }, { id: "p2", name: "Rice", low: false, addedAt: now }]);
      save("cooked-shopping-list", [{ id: "s1", name: "Butter", sources: [], checked: false, addedAt: now, fromPantry: true }]);
      save("cooked-history", [{ id: now, recipeId: id, cookedAt: now, rating: 4, notes: "More lime" }]);
      save("cooked-recipe-states", [{ id, recipeId: id, wantToCook: true, cookedAt: [now], rating: 4 }]);
      save("cooked-favourites", [{ id }]);
      save("cooked-cook-plans", [{ id, order: "original" }]);
      save("cooked-settings", { units: "imperial", dietaryPreferences: ["vegetarian"], goal: "high-protein", favoriteMealTimes: [], aiEnabled: true, thermomixEnabled: true, darkMode: false });
    });
    const slug = "user-starter-tikka-masala";
    for (const path of ["/", "/recipes", "/shopping", "/settings", `/recipe?slug=${slug}`, `/recipe/cook?slug=${slug}`]) {
      const before = warnings.length;
      await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2", timeout: 30_000 });
      if (warnings.length > before) console.error(`✖ React hydration warning on ${path} with saved data`);
      const crashed = await page.evaluate(() => document.body.innerText.includes("Something went wrong"));
      if (crashed) throw new Error(`${path} crashed with saved data`);
    }
    console.log("✓ Pages rendered with saved data");

    // 5. Moving around, losing the connection, photos and sync (scripts/smoke-flows.mjs)
    if (!blobs) console.log("• The sharing and Claude account checks run when smoke starts its own server.");
    errors.push(...(await checkFlows(browser, BASE, { ownServer: !!blobs })));

    // Hydration mismatches are recoverable at runtime but always a real bug (BUG-014, BUG-017 were
    // both hidden by treating them as warnings), so they fail the smoke test.
    if (warnings.length) {
      console.error(`\n✖ ${warnings.length} React hydration warning(s) — server and client HTML differ:`);
      [...new Set(warnings)].forEach((w) => console.error("  ", w));
      process.exitCode = 1;
    }

    if (errors.length || fatalConsole.length) {
      console.error("\n✖ Boot smoke test FAILED — fatal errors detected:");
      errors.forEach((e) => console.error("  pageerror:", e));
      fatalConsole.forEach((e) => console.error("  console.error:", e));
      process.exitCode = 1;
    } else if (!warnings.length) {
      console.log("\n✓ Boot smoke test passed.");
    }
  } finally {
    await browser?.close();
    server?.kill("SIGTERM");
    blobs?.close();
    claude?.close();
  }
}

main().catch((e) => {
  console.error("✖ Boot smoke test errored:", e.message);
  process.exit(1);
});
