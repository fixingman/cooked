/**
 * Regressions that only show up while using the app, in a real browser against a pretend Dropbox.
 * Run by smoke-boot.mjs, so also on every push. Each check has its own browser profile and they
 * run side by side, in two rounds so a small CI machine keeps up. Returns a list of problems (empty = fine).
 */
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { COOK_CHECKS } from "./smoke-cook.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const STARTER = "user-starter-tikka-masala";
const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function open(browser) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  return page;
}

/** Full page loads from now on (a tap inside the app must not cause any). */
function countLoads(page) {
  const loads = [];
  page.on("domcontentloaded", () => loads.push(page.url()));
  return loads;
}

const tap = (page, selector) => page.evaluate((s) => {
  const el = document.querySelector(s);
  if (!el) throw new Error(`Nothing to tap: ${s}`);
  el.click();
}, selector);

const at = (page) => page.evaluate(() => location.pathname);

/** Dropbox as a Map of files, plus every photo request, answered without leaving this machine. */
async function pretendDropbox(page) {
  const box = { files: new Map(), online: true, links: 0, photos: [], uploads: 0 };
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  await page.setBypassServiceWorker(true); // it would answer photo requests before we see them
  await page.setRequestInterception(true);
  page.on("request", (req) => {
    const url = new URL(req.url());
    const dropbox = url.hostname.endsWith("dropboxapi.com");
    const photo = url.pathname === "/_next/image";
    if (!dropbox && !photo) return req.continue();
    if (!box.online) return req.abort();
    if (photo && url.searchParams.get("w") === box.stuck) return; // never answered: a slow connection
    if (req.method() === "OPTIONS") return req.respond({ status: 200, headers: cors });
    if (photo) {
      box.photos.push(url.searchParams.get("url"));
      return req.respond({ status: 200, contentType: "image/png", body: PIXEL });
    }
    const json = (status, body) => req.respond({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname.endsWith("/get_temporary_link")) {
      box.links++;
      return json(200, { link: `https://x.dl.dropboxusercontent.com/${box.links}` });
    }
    const arg = JSON.parse(req.headers()["dropbox-api-arg"] ?? "{}");
    if (url.pathname.endsWith("/files/download")) {
      const answer = () => box.files.has(arg.path)
        ? req.respond({ status: 200, headers: cors, body: box.files.get(arg.path) })
        : json(409, { error_summary: "path/not_found/" });
      return box.held ? void box.held.push(answer) : answer();
    }
    if (url.pathname.endsWith("/files/upload")) {
      box.uploads++;
      box.files.set(arg.path, req.postData() ?? "");
      return json(200, {});
    }
    return json(200, {});
  });
  return box;
}

const connect = (page) => page.evaluate(() => {
  localStorage.setItem("dropbox-access-token", "test");
  localStorage.setItem("dropbox-refresh-token", "test");
  localStorage.setItem("dropbox-token-expires-at", String(Date.now() + 9e6));
  localStorage.setItem("dropbox-account-name", "Test");
});

const SHARE_CHECK = "a shared recipe opens for a recipient with no library";
const LINK_CHECK = "linking and unlinking a Claude account changes nothing else";
const NEEDS_OWN_SERVER = [SHARE_CHECK, LINK_CHECK];
const CHECKS = {
  "shopping matches pantry plurals and sorts each category": async (page, base) => {
    await page.goto(`${base}/shopping`, { waitUntil: "load" });
    await page.evaluate(() => {
      const now = new Date().toISOString();
      localStorage.setItem("cooked-pantry", JSON.stringify([{ id: "p-lime", name: "Lime", low: false, category: "fruit", addedAt: now }]));
      localStorage.setItem("cooked-shopping-list", JSON.stringify([
        { id: "s-lime", name: "Limes", sources: [], checked: false, addedAt: now },
        { id: "s-apple", name: "Apples", sources: [], checked: false, addedAt: now },
      ]));
    });
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => [...document.querySelectorAll('main [role="checkbox"]')].some(b => b.textContent.includes("Limes") && b.textContent.includes("Running low")));
    const names = await page.evaluate(() => [...document.querySelectorAll('main [role="checkbox"]')].map(b => b.querySelector("p")?.textContent));
    if (names.join(",") !== "Apples,Limes") return `unexpected order: ${names}`;
    await page.evaluate(() => [...document.querySelectorAll('main [role="checkbox"]')].find(b => b.textContent.includes("Limes")).click());
    await page.waitForFunction(() => ![...document.querySelectorAll('main [role="checkbox"]')].some(b => b.textContent.includes("Limes")));
    const pantry = await page.evaluate(() => JSON.parse(localStorage.getItem("cooked-pantry")).filter(i => !i.deletedAt));
    if (pantry.length !== 1 || pantry[0].name !== "Lime" || pantry[0].low) return `unexpected pantry: ${JSON.stringify(pantry)}`;
  },
  [LINK_CHECK]: async (page, base) => {
    const box = await pretendDropbox(page);
    await page.goto(`${base}/settings`, { waitUntil: "load" });
    await connect(page);
    await page.evaluate(() => {
      const now = new Date().toISOString();
      const id = "starter-tikka-masala";
      const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
      save("cooked-settings", { units: "imperial", dietaryPreferences: ["vegetarian"], goal: "high-protein", favoriteMealTimes: [], aiEnabled: true, thermomixEnabled: true, darkMode: false, updatedAt: now });
      save("cooked-pantry", [{ id: "p1", name: "Rice", low: true, addedAt: now, updatedAt: now }]);
      save("cooked-shopping-list", [{ id: "s1", name: "Butter", sources: [], checked: false, addedAt: now, updatedAt: now }]);
      save("cooked-history", [{ id: now, recipeId: id, cookedAt: now, rating: 4, notes: "More lime", updatedAt: now }]);
      save("cooked-recipe-states", [{ id, recipeId: id, wantToCook: true, cookedAt: [now], rating: 4, updatedAt: now }]);
      save("cooked-favourites", [{ id, updatedAt: now }]);
      save("cooked-cook-plans", [{ id, order: "original", updatedAt: now }]);
      save("cooked-timing-log", [{ id: "t1", updatedAt: now, recipeId: id, title: "Tikka", step: 1, text: "Fry.", source: "ai", was: { on: 5, off: 0 }, now: { on: 8, off: 0 }, at: now, version: "0" }]);
      save("cooked-share-links", { [id]: { id: "abc" } });
    });
    for (const path of ["/", "/shopping", "/settings"]) { // let every file reach Dropbox
      await page.goto(base + path, { waitUntil: "load" });
      await wait(1200);
    }
    // All but the link itself, the tip of the day (opening Home marks it read) and the list of pages kept for offline use.
    const everything = async () => {
      const local = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)
        .filter(([key]) => /^(cooked|dropbox)-/.test(key) && !["cooked-claude-link", "cooked-tips-seen", "cooked-warmed-routes", "dropbox-last-sync"].includes(key)).sort()));
      const files = Object.fromEntries([...box.files].filter(([path]) => !["/claude-link.json", "/tips-seen.json"].includes(path)).sort());
      return { ...local, ...files };
    };
    const changed = async (when) => {
      const now = await everything();
      const keys = [...new Set([...Object.keys(before), ...Object.keys(now)])].filter((k) => before[k] !== now[k]);
      if (keys.length) throw new Error(`${when} changed ${keys.join(", ")}`);
    };
    const shows = (text) => page.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 9000 }, text)
      .catch(() => { throw new Error(`never showed "${text}"`); });
    const press = (label) => page.evaluate((l) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === l).click(), label);
    const askAI = async () => {
      await page.goto(base, { waitUntil: "load" });
      await page.waitForSelector("input[placeholder^='What are you']");
      await page.type("input[placeholder^='What are you']", "dinner");
      await page.keyboard.press("Enter");
    };
    // Nothing new for 3 s: the last uploads can be late on a busy machine.
    let before = await everything();
    for (let i = 0, still = 0; i < 40 && still < 6; i++) {
      await wait(500);
      const now = await everything();
      still = JSON.stringify(now) === JSON.stringify(before) ? still + 1 : 0;
      before = now;
    }
    if (Object.keys(before).length < 15) return `too little saved to compare: ${Object.keys(before)}`;

    await askAI();
    await shows("Link your Claude account in Settings");
    await page.goto(`${base}/settings`, { waitUntil: "load" });
    await page.waitForSelector(".claude-button");
    await tap(page, ".claude-button");
    await page.waitForFunction(() => location.pathname === "/settings" && document.body.innerText.includes("Claude account linked"), { timeout: 12000 });
    if (!JSON.parse(box.files.get("/claude-link.json") ?? "{}").active) return "the link didn't reach Dropbox";
    await changed("linking");
    await askAI();
    await shows("Paid by the linked account");

    await page.goto(`${base}/settings`, { waitUntil: "load" });
    await shows("Claude account linked");
    await press("Unlink");
    await shows("Unlink on all your devices?");
    await press("Unlink");
    await page.waitForSelector(".claude-button");
    await wait(2000);
    if (JSON.parse(box.files.get("/claude-link.json")).active) return "unlinking didn't reach Dropbox";
    await changed("unlinking");
  },
  [SHARE_CHECK]: async (page, base) => {
    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async text => { window.copiedRecipeLink = text; } },
      });
    });
    await page.goto(`${base}/recipes`, { waitUntil: "load" });
    await page.waitForSelector("main a[href^='/recipe?']");
    await page.goto(`${base}/recipe?slug=${STARTER}`, { waitUntil: "load" });
    await page.waitForSelector("button[aria-label='Share recipe']");
    const title = await page.$eval("main h1", el => el.textContent.trim());
    await tap(page, "button[aria-label='More options']");
    await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Change image").click());
    await page.waitForSelector('input[type="file"][accept="image/*"]');
    await page.evaluate((base64) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], "dinner.png", { type: "image/png" }));
      const input = document.querySelector('input[type="file"][accept="image/*"]');
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }, PIXEL.toString("base64"));
    await page.waitForSelector("button[aria-pressed='true'] img[src^='data:image/jpeg']");
    await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Use this image").click());
    await page.waitForSelector("[data-hero-photo] img[src^='data:image/jpeg']");
    await tap(page, "button[aria-label='Share recipe']");
    const field = "dialog[open] input[aria-label='Recipe link']:not(:disabled)";
    await page.waitForSelector(field);
    const url = await page.$eval(field, el => el.value);
    await page.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find(button => button.textContent.trim() === "Copy link").click());
    if (await page.evaluate(() => window.copiedRecipeLink) !== url) return "copy button did not write the share link";
    await page.reload({ waitUntil: "load" });
    await page.waitForSelector("[data-hero-photo] img[src^='data:image/jpeg']");
    await page.waitForSelector("button[aria-label='Share recipe']");
    await tap(page, "button[aria-label='Share recipe']");
    await page.waitForSelector(field);
    if (await page.$eval(field, el => el.value) !== url) return "sharing an unchanged recipe again made another link";

    const context = await page.browser().createBrowserContext();
    try {
      const guest = await context.newPage();
      await guest.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
      const guestErrors = [];
      guest.on("pageerror", error => guestErrors.push(error.message));
      await guest.goto(url, { waitUntil: "load" });
      await guest.waitForSelector("article h1");
      await guest.reload({ waitUntil: "domcontentloaded" });
      await guest.waitForSelector("article h1");
      await guest.waitForFunction(() => document.querySelector("article img[src^='data:image/jpeg']")?.naturalWidth > 0);
      const timeBlock = '[aria-label="Cooking time"] [data-block]';
      await tap(guest, timeBlock);
      if (await guest.$eval(timeBlock, el => el.getAttribute("aria-pressed")) !== "true") return "guest timeline block did not select";
      const content = await guest.evaluate(() => ({
        title: document.querySelector("article h1").textContent.trim(),
        ingredients: document.querySelectorAll("article ul li").length,
        steps: document.querySelectorAll("article ol li").length,
        library: localStorage.getItem("cooked-user-recipes"),
        guest: document.querySelector("main")?.textContent.includes("Guest view"),
      }));
      if (content.title !== title || !content.ingredients || !content.steps || content.library || !content.guest) {
        return `shared recipe mismatch: ${JSON.stringify({ title, ...content, library: !!content.library })}`;
      }
      // Save it: a recipe the newcomer doesn't have, then the same link again.
      const shared = await guest.evaluate((id) => fetch(`/api/shared-recipes/${id}`).then(r => r.json()), url.split("/").pop());
      const own = await guest.evaluate((recipe) => fetch("/api/shared-recipes", { method: "POST", body: JSON.stringify(recipe) }).then(r => r.json()),
        {
          ...shared,
          title: "Aunt's secret curry",
          steps: shared.steps.map((step, index) => index ? step : {
            ...step, thermomix: { instruction: "Blend the sauce in the bowl.", timeSeconds: 180, tempC: 0, speed: 4 },
          }),
        });
      const button = (label) => guest.waitForFunction((l) => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === l), { timeout: 6000 }, label)
        .catch(() => { throw new Error(`guest has no button "${label}"`); });
      let asked = 0;
      guest.on("request", (r) => { if (r.url().endsWith("/cook-plan")) asked++; });
      const openShare = () => guest.goto(`${base}/share/recipe/${own.id}`, { waitUntil: "load" });
      await openShare();
      const thermomix = 'button[aria-label="Thermomix version"]';
      await guest.waitForSelector(thermomix);
      await tap(guest, thermomix);
      await guest.waitForFunction(() => document.querySelector('button[aria-label="Thermomix version"]')?.getAttribute("aria-pressed") === "true"
        && document.querySelector("article ol").textContent.includes("Blend the sauce in the bowl."));
      await (await button("Save to my recipes")).click();
      await guest.waitForFunction(() => location.pathname === "/recipe" && document.body.innerText.includes("Saved to your recipes"), { timeout: 8000 });
      await button("Connect Dropbox");
      const library = () => guest.evaluate(() => JSON.parse(localStorage.getItem("cooked-user-recipes")).map(r => r.title));
      const titles = await library();
      const planned = await guest.evaluate(() => JSON.parse(localStorage.getItem("cooked-cook-plans") ?? "[]")[0]?.facts?.length);
      if (!planned || asked) return `cooking times didn't come along (${planned} steps, AI asked ${asked}×)`;
      if (titles[0] !== "Aunt's secret curry" || titles.length !== 13) return `library after saving: ${titles.join(", ")}`;
      await guest.reload({ waitUntil: "load" });
      await guest.waitForSelector("main h1");
      if (await guest.evaluate(() => document.body.innerText.includes("Saved to your recipes"))) return "the saved notice came back";
      await openShare();
      await (await button("Open in my recipes")).click();
      await guest.waitForFunction(() => location.pathname === "/recipe", { timeout: 8000 });
      if ((await library()).length !== 13) return "opening a saved recipe added it again";

      const unknown = "12345678-1234-4234-8234-123456789abc";
      await guest.goto(`${base}/share/recipe/${unknown}`, { waitUntil: "load" });
      await guest.waitForFunction(() => document.querySelector("h1")?.textContent === "Recipe link unavailable");
      return guestErrors.join("; ");
    } finally {
      await context.close();
    }
  },

  "going back quickly stays on the page you went back to": async (page, base) => {
    await page.goto(`${base}/recipes`, { waitUntil: "networkidle2" });
    const loads = countLoads(page);
    await tap(page, "main a[href^='/recipe?']");
    await page.waitForFunction(() => location.pathname === "/recipe", { timeout: 4000 });
    await page.goBack();
    await wait(5500); // the "is this tap stuck?" timer runs out at 4.5 s
    if (loads.length) return `reloaded: ${loads}`;
    if ((await at(page)) !== "/recipes") return `ended on ${await at(page)}`;
  },

  "switching tabs quickly never reloads": async (page, base) => {
    await page.goto(`${base}/`, { waitUntil: "networkidle2" });
    const loads = countLoads(page);
    for (const href of ["/recipes", "/shopping", "/settings", "/recipes", "/", "/recipes", "/shopping"]) {
      await tap(page, `nav a[href='${href}']`);
      await wait(700);
    }
    await wait(5000);
    if (loads.length) return `reloaded: ${loads}`;
    if ((await at(page)) !== "/shopping") return `ended on ${await at(page)}`;
  },

  "a short connection drop doesn't reload the page": async (page, base) => {
    await page.goto(`${base}/recipes`, { waitUntil: "networkidle2" });
    const loads = countLoads(page);
    await page.setOfflineMode(true);
    await wait(500);
    await page.setOfflineMode(false);
    await wait(2500);
    if (loads.length) return `reloaded: ${loads}`;
  },

  "Dropbox photos: one download, never swapped, back at once": async (page, base) => {
    const box = await pretendDropbox(page);
    await page.goto(`${base}/recipes`, { waitUntil: "load" });
    await page.waitForSelector("main a[href^='/recipe?']");
    await connect(page);
    await page.evaluate((slug) => {
      const all = JSON.parse(localStorage.getItem("cooked-user-recipes"));
      const one = all.find((r) => r.slug === slug);
      localStorage.setItem("cooked-user-recipes", JSON.stringify([{ ...one, heroImageUrl: "https://site.example/other.jpg", heroImageDropboxPath: "/images/mine.jpg" }]));
    }, STARTER);
    await page.evaluateOnNewDocument(() => {
      window.__shown = [];
      new MutationObserver(() => document.querySelectorAll("main a[href^='/recipe?'] img").forEach((i) => window.__shown.push(i.src)))
        .observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
    });
    const photoShown = () => page.waitForFunction(() => {
      const img = document.querySelector("main a[href^='/recipe?'] img");
      return img?.src.startsWith("blob:") && img.complete && img.naturalWidth > 0;
    }, { timeout: 6000 });

    await page.reload({ waitUntil: "load" });
    await photoShown();
    const others = await page.evaluate(() => window.__shown.filter((s) => !s.startsWith("blob:")));
    if (others.length) return `another photo was shown first: ${others[0]}`;
    if (box.links !== 1) return `first visit asked Dropbox ${box.links} times`;

    await page.reload({ waitUntil: "load" });
    await photoShown();
    if (box.links !== 1) return "downloaded again on the second visit";

    await tap(page, "nav a[href='/shopping']");
    await page.waitForFunction(() => location.pathname === "/shopping");
    await wait(400);
    const placeholder = await page.evaluate(() => new Promise((done) => {
      const watch = new MutationObserver(() => {
        const card = document.querySelector("main a[href^='/recipe?']");
        if (!card) return;
        watch.disconnect();
        done(!!card.querySelector(".skeleton"));
      });
      watch.observe(document.body, { childList: true, subtree: true });
      document.querySelector("nav a[href='/recipes']").click();
    }));
    if (placeholder) return "a placeholder flashed when coming back to the tab";

    box.online = false;
    await page.reload({ waitUntil: "load" });
    await photoShown().catch(() => { throw new Error("photo missing without Dropbox"); });
  },

  "edits made offline merge with another device's when the connection returns": async (page, base) => {
    const box = await pretendDropbox(page);
    await page.goto(`${base}/shopping`, { waitUntil: "load" });
    await connect(page);
    const item = (id, name) => ({ id, name, sources: [], checked: false, addedAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" });
    const file = "/shopping-list.json";
    box.files.set(file, JSON.stringify([item("a", "Rice")]));
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => document.querySelector("main").innerText.includes("Rice"), { timeout: 6000 });
    await wait(500);

    box.online = false;
    await page.setOfflineMode(true);
    await page.type("main input", "Milk");
    await page.keyboard.press("Enter");
    await wait(2000); // the upload is tried and fails
    box.files.set(file, JSON.stringify([item("a", "Rice"), item("b", "Eggs")])); // the other device
    box.online = true;
    await page.setOfflineMode(false);

    const names = () => JSON.parse(box.files.get(file)).filter((i) => !i.deletedAt).map((i) => i.name).sort().join();
    for (let i = 0; i < 40 && names() !== "Eggs,Milk,Rice"; i++) await wait(200);
    if (names() !== "Eggs,Milk,Rice") return `Dropbox ended up with: ${names()}`;
    if (!(await page.evaluate(() => document.querySelector("main").innerText.includes("Eggs")))) return "the other device's item isn't on screen";
  },
};

/** The Chrome extension's own code with a pretend `chrome`, reading `html` in a real page: the address it opens for a click on the toolbar button. */
async function extensionOpens(page, pageUrl, html) {
  await page.setContent(html);
  let click, opened;
  const event = { addListener() {} };
  vm.runInNewContext(readFileSync(new URL("../extensions/cooked-capture/capture.js", import.meta.url), "utf8"), {
    URL, URLSearchParams,
    chrome: {
      runtime: { onInstalled: event },
      contextMenus: { onClicked: event },
      action: { onClicked: { addListener: (fn) => { click = fn; } } },
      scripting: { executeScript: async ({ func }) => [{ result: await page.evaluate(`(${func})()`) }] },
      tabs: { create: async ({ url }) => { opened = url; } },
    },
  });
  await click({ id: 1, url: pageUrl });
  return new URL(opened);
}

CHECKS["the image picker removes duplicate photos and keeps distinct photos"] = async (page, base) => {
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  const photo = color => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="${color}"/><circle cx="70" cy="60" r="35" fill="white"/></svg>`)}`;
  const images = [
    { url: "https://example.com/first.jpg", thumb: photo("red"), alt: "First result", credit: { text: "First photographer", url: "https://example.com/first" } },
    { url: "https://example.com/copy.jpg", thumb: photo("red") + "#copy", alt: "Duplicate result", credit: { text: "Second photographer", url: "https://example.com/copy" } },
    { url: "https://example.com/other.jpg", thumb: photo("blue"), alt: "Different result", credit: { text: "Third photographer", url: "https://example.com/other" } },
  ];
  page.on("request", req => {
    if (new URL(req.url()).pathname === "/api/recipes/search-images") {
      return req.respond({ status: 200, contentType: "application/json", body: JSON.stringify({ images }) });
    }
    return req.continue();
  });
  await page.goto(`${base}/recipe?slug=${STARTER}`, { waitUntil: "load" });
  await page.waitForSelector("button[aria-label='More options']");
  await tap(page, "button[aria-label='More options']");
  await page.evaluate(() => [...document.querySelectorAll("button")].find(button => button.textContent.trim() === "Change image").click());
  await page.waitForSelector('img[alt="First result"]');
  if (!await page.$('img[alt="Different result"]')) return "a distinct photo was removed";
  if (await page.$('img[alt="Duplicate result"]')) return "a duplicate photo was shown";
  if (!await page.evaluate(() => document.body.innerText.includes("First photographer"))) return "the retained photo lost its credit";
};

CHECKS["the Chrome extension's recipe text waits in the import form"] = async (page, base) => {
  const text = "Lentil soup & bread\nIngredients: 200 g lentils, 1 onion\nMethod: Simmer until tender, 100% done.";
  const imports = [];
  page.on("request", (r) => { if (r.url().includes("/api/recipes/import")) imports.push(r.url()); });
  const to = await extensionOpens(page, "https://example.com/soup", `<nav>Menu</nav><main style="white-space: pre">${text.replace("&", "&amp;")}</main>`);
  if (to.hash.includes("link=1")) return "a page without recipe data was sent as a link";
  await page.goto(base + to.pathname + to.search + to.hash, { waitUntil: "load" });
  const shown = await page.waitForFunction(() => [...document.querySelectorAll("textarea")].find((t) => t.value.includes("Lentil soup"))?.value, { timeout: 10_000 })
    .then((h) => h.jsonValue(), () => null);
  if (!shown) return "the import form didn't open with the text";
  if (!shown.includes(text)) return `the text changed: ${shown}`;
  if (await page.evaluate(() => location.hash)) return "the recipe text is still in the address";
  await wait(500);
  if (imports.length) return "it was imported before the cook could look at it";
};

CHECKS["the Chrome extension captures YouTube captions when available"] = async (page) => {
  const url = "https://www.youtube.com/watch?v=recipe";
  const metadata = (controls = "") => `
    <ytd-watch-metadata>
      <h1>Lentil soup</h1>
      <div id="description-inline-expander">
        <button id="expand" onclick="this.nextElementSibling.hidden = false">More</button>
        <div id="expanded" hidden>Ingredients: 200 g lentils, 1 onion and 1 litre of stock.</div>
      </div>
      ${controls}
    </ytd-watch-metadata>`;
  const captions = `<ytd-video-description-transcript-section-renderer>
    <button onclick="setTimeout(() => { document.querySelector('#transcript').innerHTML = document.querySelector('template').innerHTML }, 200)">Show transcript</button>
  </ytd-video-description-transcript-section-renderer>
  <div id="transcript"></div>
  <template>
    <transcript-segment-view-model>
      <div>0:10</div><span class="ytAttributedStringHost">Dice the onion.</span>
    </transcript-segment-view-model>
    <transcript-segment-view-model>
      <div>0:35</div><span class="ytAttributedStringHost">Simmer for 25 minutes.</span>
    </transcript-segment-view-model>
  </template>`;

  const captured = async (html) => {
    const destination = await extensionOpens(page, url, html);
    return new URLSearchParams(destination.hash.slice("#capture?".length));
  };
  const withCaptions = await captured(metadata(captions));
  if (withCaptions.get("url") !== url || withCaptions.has("link")) return "the video source was not handed off for text review";
  const text = withCaptions.get("text") ?? "";
  if (!text.includes("Description:\nIngredients: 200 g lentils")) return "the expanded description was missing";
  if (!text.includes("Transcript:\nDice the onion. Simmer for 25 minutes.")) return "the transcript text was missing or included timestamps";

  const descriptionOnly = (await captured(metadata())).get("text") ?? "";
  if (!descriptionOnly.includes("Description:\nIngredients: 200 g lentils") || descriptionOnly.includes("Transcript:")) {
    return "a video without captions did not fall back to its description";
  }
};

CHECKS["the Chrome extension uses the link when the page has recipe data, its text if the site refuses"] = async (page, base) => {
  const data = { "@context": "https://schema.org", "@graph": [{ "@type": "WebPage" }, { "@type": ["Recipe"], name: "Soup", recipeIngredient: ["200 g lentils"], recipeInstructions: ["Simmer."] }] };
  const text = "Lentil soup\nIngredients: 200 g lentils, 1 onion\nMethod: Simmer until tender, then season well.";
  const to = await extensionOpens(page, "https://example.com/soup", `<script type="application/ld+json">{broken</script><script type="application/ld+json">${JSON.stringify(data)}</script><main style="white-space: pre">${text}</main>`);
  const asked = [];
  let refuse = false;
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  let recipe;
  page.on("request", (req) => {
    const path = new URL(req.url()).pathname;
    if (!path.startsWith("/api/")) return req.continue();
    asked.push(`${path} ${req.postData() ?? ""}`);
    const [status, body] = refuse === "claude" ? [402, { error: "Claude limit used up", code: "claude_limit" }]
      : refuse ? [422, { error: "Blocked", code: "blocked" }] : [200, { recipe, enrichments: { nutritionSource: "json-ld", thermomix: false } }];
    return req.respond({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
  await page.goto(`${base}/settings`, { waitUntil: "load" });
  recipe = await page.evaluate(() => ({ ...JSON.parse(localStorage.getItem("cooked-user-recipes"))[0], id: "x1", slug: "user-x1", title: "Soup from the link" }));
  const open = async () => {
    asked.length = 0;
    await page.goto("about:blank");
    await page.goto(base + to.pathname + to.hash, { waitUntil: "load" });
  };
  await open();
  await page.waitForFunction(() => [...document.querySelectorAll("input")].some((i) => i.value === "Soup from the link"), { timeout: 8000 })
    .catch(() => { throw new Error(`the link wasn't imported (asked: ${asked})`); });
  if (asked.some((a) => a.includes("import-text") || a.includes("Lentil"))) return "the text was sent although the link worked";

  refuse = true;
  await open();
  await page.waitForFunction((t) => [...document.querySelectorAll("textarea")].some((e) => e.value.includes(t)) && document.body.innerText.includes("here is the text from your browser"), { timeout: 8000 }, text)
    .catch(() => { throw new Error("the page's text wasn't offered when the site refused"); });
  if (asked.some((a) => a.includes("import-text"))) return "the text was sent before the cook looked at it";

  refuse = "claude";
  await open();
  await page.waitForFunction(() => document.body.innerText.includes("Claude limit used up"), { timeout: 8000 })
    .catch(() => { throw new Error("the site was blamed when Claude refused"); });
};

CHECKS["desktop app: the page runs up to the top edge, behind the window buttons"] = async (page, base) => {
  await page.setViewport({ width: 1100, height: 700 });
  // Chrome only applies these styles in an installed window: switch them on, with a 40 px title bar.
  const desktopApp = () => page.evaluate(() => {
    let found = 0;
    for (const sheet of document.styleSheets) for (const rule of sheet.cssRules) {
      if (rule instanceof CSSMediaRule && rule.media.mediaText.includes("window-controls-overlay")) { rule.media.mediaText = "all"; found++; }
    }
    document.documentElement.style.setProperty("--window-titlebar-bottom", "40px");
    return found;
  });
  const visit = async (path, ready) => {
    await page.goto("about:blank");
    await page.goto(base + path, { waitUntil: "load" });
    await page.waitForSelector(ready);
    if (!(await desktopApp())) throw new Error("the title bar styles are gone");
    await wait(900);
  };
  await visit(`/recipe?slug=${STARTER}`, "[data-hero-photo]");
  const recipe = await page.evaluate(() => ({
    bar: getComputedStyle(document.querySelector(".window-titlebar")).backgroundColor,
    blend: getComputedStyle(document.querySelector(".window-titlebar"), "::before").maskImage,
    themes: document.querySelectorAll("meta[name='theme-color'][content='#FAF7F2']").length,
    photo: document.querySelector("[data-hero-photo]").getBoundingClientRect().top,
    button: document.querySelector("[aria-label='More options']").getBoundingClientRect().top,
  }));
  if (recipe.bar !== "rgba(0, 0, 0, 0)") return "Cooked paints a bar behind the window buttons";
  if (!recipe.blend.includes("gradient")) return "Chrome's buttons sit on hard patches";
  if (recipe.themes !== 1) return "theme-color changed: Chrome shows the site name again";
  if (recipe.photo !== 0) return `the recipe photo starts at ${recipe.photo}`;
  if (recipe.button < 40) return "the recipe's buttons are under the window buttons";

  await visit(`/#capture?${new URLSearchParams({ url: "https://example.com", text: "Soup. ".repeat(20) })}`, ".fixed textarea");
  const windowOpen = await page.evaluate(() => ({
    tops: [...document.querySelectorAll(".fixed.z-50")].map((e) => e.getBoundingClientRect().top),
    title: [...document.querySelectorAll(".fixed h2")][0].getBoundingClientRect().top,
  }));
  if (windowOpen.tops.length < 2 || windowOpen.tops.some((t) => t !== 0)) return `a strip shows above the import window: ${windowOpen.tops}`;
  if (windowOpen.title < 40) return "the window's title is under the window buttons";
};

CHECKS["recipe photos are on the device before they are needed"] = async (page, base) => {
  const box = await pretendDropbox(page);
  box.stuck = "1200"; // the large photos never arrive
  await page.goto(`${base}/settings`, { waitUntil: "load" });
  await page.waitForFunction(() => localStorage.getItem("cooked-user-recipes"));
  await connect(page);
  const count = await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem("cooked-user-recipes"));
    localStorage.setItem("cooked-user-recipes", JSON.stringify(all.map((r, i) => ({ ...r, heroImageDropboxPath: `/images/${i}.jpg` }))));
    return all.length;
  });
  await page.reload({ waitUntil: "load" }); // a page without photos
  const kept = () => page.evaluate(async () => (await (await caches.open("cooked-photos")).keys()).filter((k) => k.url.includes("/750/")).length);
  for (let i = 0; i < 50 && (await kept()) < count; i++) await wait(200);
  if ((await kept()) < count) return `only ${await kept()} of ${count} photos were fetched ahead`;

  for (const path of ["/", `/recipe?slug=${STARTER}`]) {
    await page.goto(base + path, { waitUntil: "load" });
    // Sooner than the 4 s after which another photo would stand in.
    const quick = await page.waitForFunction(() => {
      const main = document.querySelector("main");
      return main.querySelector("img[src^='blob:'], canvas") && !main.querySelector("[aria-hidden] > div > .skeleton");
    }, { timeout: 2500 }).then(() => true, () => false);
    if (!quick) return `${path} waited for the large photo`;
  }
  const again = box.photos.filter((u) => u.includes("dropboxusercontent")).length - count;
  if (again) return `${again} photo(s) downloaded again`;
};

CHECKS["Home holds still behind an open window while Dropbox data arrives"] = async (page, base) => {
  const box = await pretendDropbox(page);
  await page.goto(`${base}/recipes`, { waitUntil: "load" });
  await page.waitForSelector("main a[href^='/recipe?']");
  await connect(page);
  const library = await page.evaluate(() => localStorage.getItem("cooked-user-recipes"));
  const updatedAt = new Date().toISOString();
  box.files.set("/recipes/index.json", JSON.stringify(JSON.parse(library).map((r) => ({ ...r, title: `Synced ${r.title}`, updatedAt }))));
  box.held = []; // Dropbox answers when we say so

  const text = "Lentil soup\nIngredients: 200 g lentils, 1 onion\nMethod: Simmer until tender.";
  await page.goto("about:blank");
  await page.goto(`${base}/#capture?${new URLSearchParams({ url: "https://example.com/soup", text })}`, { waitUntil: "load" });
  await page.waitForSelector(".fixed textarea");
  for (let i = 0; i < 40 && !box.held.length; i++) await wait(100);
  await wait(500);
  const answers = box.held;
  box.held = null;
  answers.forEach((answer) => answer());
  await page.waitForFunction(() => localStorage.getItem("cooked-user-recipes").includes("Synced "), { timeout: 5000 });
  await wait(800);
  const shown = () => page.evaluate(() => document.querySelector("main").innerText.includes("Synced "));
  if (await shown()) return "Home was rebuilt behind the import window";
  await page.keyboard.press("Escape");
  await wait(800);
  if (!(await shown())) return "Home didn't catch up after the window closed";
};

CHECKS["a deleted recipe is gone at once, and Undo on the recipes page brings all of it back"] = async (page, base) => {
  const box = await pretendDropbox(page);
  await page.goto(`${base}/recipes`, { waitUntil: "load" });
  await page.waitForSelector("main a[href^='/recipe?']");
  await connect(page);
  const id = await page.evaluate((slug) => {
    const now = new Date().toISOString();
    const { id } = JSON.parse(localStorage.getItem("cooked-user-recipes")).find((r) => r.slug === slug);
    const save = (key, value) => localStorage.setItem(key, JSON.stringify([{ updatedAt: now, ...value }]));
    save("cooked-history", { id: now, recipeId: id, cookedAt: now, notes: "More lime" });
    save("cooked-recipe-states", { id, recipeId: id, wantToCook: true, cookedAt: [now], rating: 4 });
    save("cooked-cook-plans", { id, order: "original" });
    return id;
  }, STARTER);
  const FILES = { "cooked-user-recipes": "id", "cooked-history": "recipeId", "cooked-recipe-states": "id", "cooked-cook-plans": "id" };
  /** Everything kept about the recipe, without sync stamps, and its place in the library. */
  const kept = () => page.evaluate((files, id) => Object.entries(files).map(([key, field]) => {
    const live = JSON.parse(localStorage.getItem(key)).filter((i) => !i.deletedAt);
    const index = live.findIndex((i) => i[field] === id);
    return index < 0 ? null : JSON.stringify([index, Object.entries({ ...live[index], updatedAt: 0 }).sort()]);
  }), FILES, id);
  const listed = () => page.evaluate((slug) => !!document.querySelector(`main a[href='/recipe?slug=${slug}']`), STARTER);
  const press = (label) => page.evaluate((l) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === l).click(), label);
  const undoShown = () => page.evaluate(() => [...document.querySelectorAll("[role=status]")].some((e) => e.innerText.includes("Recipe deleted")));
  const remove = async (arrival = 2500) => {
    await page.waitForSelector("button[aria-label='More options']");
    await wait(300);
    await tap(page, "button[aria-label='More options']");
    await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /^Delete/.test(b.textContent.trim())).click());
    await page.waitForFunction(() => document.body.innerText.includes("Delete this recipe?"));
    await press("Delete Recipe");
    await page.waitForFunction(() => location.pathname === "/recipes" && document.querySelector("main a[href^='/recipe?']"), { timeout: arrival })
      .catch(() => { throw new Error("didn't go to the recipes at once"); });
  };

  await page.reload({ waitUntil: "load" });
  await page.waitForSelector(`main a[href='/recipe?slug=${STARTER}']`);
  await tap(page, `main a[href='/recipe?slug=${STARTER}']`);
  await page.waitForFunction(() => location.pathname === "/recipe");
  await page.waitForSelector("button[aria-label='More options']");
  await wait(500);
  const before = await kept();
  if (before.includes(null)) return "the recipe wasn't set up";
  await remove();
  if (await listed()) return "the deleted recipe is still listed";
  if ((await kept()).some(Boolean)) return "something of the recipe was left behind";
  if (!(await undoShown())) return "no Undo on the recipes page";
  await press("Undo");
  await wait(600);
  if (!(await listed())) return "Undo didn't put the recipe back in the list";
  const after = await kept();
  const lost = Object.keys(FILES).filter((_, i) => before[i] !== after[i]);
  if (lost.length) return `Undo changed ${lost.join(", ")}`;
  if (await undoShown()) return "the notice stayed after Undo";

  await tap(page, `main a[href='/recipe?slug=${STARTER}']`);
  await page.waitForFunction(() => location.pathname === "/recipe");
  await remove();
  await wait(7000);
  if (await undoShown()) return "the notice never left";
  const saved = JSON.parse(box.files.get("/recipes/index.json") ?? "[]").find((r) => r.id === id);
  if (!saved?.deletedAt) return "the delete didn't reach Dropbox";
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("main a[href^='/recipe?']");
  if (await listed()) return "the recipe came back after a reload";
  if (await undoShown()) return "the notice came back after a reload";
};

export async function checkFlows(browser, base, { ownServer = false } = {}) {
  const problems = [];
  for (const round of [CHECKS, COOK_CHECKS]) await Promise.all(Object.entries(round).map(async ([name, check]) => {
    if (NEEDS_OWN_SERVER.includes(name) && !ownServer) return;
    if (!name.includes(process.env.SMOKE_ONLY ?? "")) return; // one check while working on it
    const page = await open(browser);
    page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
    const problem = await check(page, base).catch((e) => e.message);
    if (problem) problems.push(`${name}: ${problem}`);
    console.log(`${problem ? "✖" : "✓"} ${name}${problem ? `: ${problem}` : ""}`);
    await page.close();
  }));
  return problems;
}
