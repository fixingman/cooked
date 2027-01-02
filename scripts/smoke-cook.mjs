/**
 * Cooking and importing in a real browser: every starter recipe step by step on three screens, timers,
 * finishing, updating a saved recipe and correcting a timing. AI answers are made up; nothing is sent.
 * Same form as the checks in smoke-flows.mjs, which runs both.
 */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const TIKKA = "user-starter-tikka-masala";

const read = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "[]"), key);
const write = (page, key, value) => page.evaluate((k, v) => localStorage.setItem(k, v), key, JSON.stringify(value));
const see = (page, text, timeout = 5000) =>
  page.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, text)
    .catch(() => { throw new Error(`"${text}" didn't appear`); });
const press = async (page, label) => {
  const find = (l) => [...document.querySelectorAll("button")].filter((b) => b.innerText.trim() === l).pop();
  await page.waitForFunction(`(${find})(${JSON.stringify(label)})`, { timeout: 5000 })
    .catch(() => { throw new Error(`No button "${label}"`); });
  await page.evaluate(`(${find})(${JSON.stringify(label)}).click()`);
};
const settings = (over = {}) => ({
  units: "metric", dietaryPreferences: [], favoriteMealTimes: [], aiEnabled: false, thermomixEnabled: false, darkMode: false, ...over,
});

/** Open the app once so the starter recipes are there. */
async function start(page, base, over) {
  await page.goto(`${base}/recipes`, { waitUntil: "load" });
  await page.waitForSelector("main a[href^='/recipe?']");
  await write(page, "cooked-settings", settings(over));
}

/** Answer /api/* from `routes` (path ending → function returning [status, body]). */
async function pretendApi(page, routes) {
  await page.setBypassServiceWorker(true);
  await page.setRequestInterception(true);
  page.on("request", async (req) => {
    const path = new URL(req.url()).pathname;
    if (!path.startsWith("/api/")) return req.continue();
    const route = Object.keys(routes).find((r) => path.endsWith(r));
    const [status, body] = route ? await routes[route](req) : [503, {}];
    return req.respond({ status, contentType: "application/json", body: JSON.stringify(body) }).catch(() => {});
  });
}

/** What is wrong with the screen right now: things sticking out, cut-off labels, broken text. */
const screenProblems = (page) => page.evaluate(() => {
  const out = [];
  const over = document.documentElement.scrollWidth - innerWidth;
  if (over > 0) out.push(`page ${over}px too wide`);
  for (const el of document.querySelectorAll(".sticky a, [data-block], nav[aria-label=Steps], [aria-label='Step order'], [aria-label='Cooking time']")) {
    const r = el.getBoundingClientRect();
    if (r.width && (r.right > innerWidth + 1 || r.left < -1)) out.push(`off screen: ${el.ariaLabel || el.innerText}`);
    for (const s of el.querySelectorAll("span")) if (s.clientWidth && s.scrollWidth > s.clientWidth + 1) out.push(`cut off: ${s.innerText}`);
  }
  for (const p of document.querySelectorAll(".fixed p.font-serif")) { // by width: it may still be sliding in
    if (p.offsetWidth > innerWidth || (p.scrollWidth > p.clientWidth + 1 && !p.closest(".pt-safe-top"))) out.push("text too wide");
  }
  for (const s of document.querySelectorAll(".fixed [data-stat]")) { // Thermomix time, temperature, speed
    if (s.offsetHeight > 1.5 * parseFloat(getComputedStyle(s).lineHeight) || s.offsetWidth > innerWidth) out.push(`on two lines: ${s.innerText}`);
  }
  if (/undefined|NaN|\[object/.test(document.body.innerText)) out.push("broken text");
  return out;
});

const LINE = 20; // px: at least a line of the instruction must show without scrolling

/** Pixels of the cook-mode instruction that can be seen, and its full height (BUG-020: it was 0). */
const instruction = (page) => page.evaluate(() => {
  const el = [...document.querySelectorAll(".fixed p.font-serif")].find((p) => p.className.includes("ink-900") && !p.closest(".pt-safe-top"));
  if (!el) return null;
  const box = el.getBoundingClientRect();
  let { top, bottom } = box;
  for (let a = el.parentElement; a; a = a.parentElement) {
    if (getComputedStyle(a).overflowY === "visible") continue;
    const r = a.getBoundingClientRect();
    top = Math.max(top, r.top);
    bottom = Math.min(bottom, r.bottom);
  }
  return { seen: bottom - top, full: box.height };
});

const cookEverything = (width, height, thermomix) => async (page, base) => {
  await page.setViewport({ width, height });
  await start(page, base, { thermomixEnabled: thermomix });
  const recipes = await read(page, "cooked-user-recipes");
  if (thermomix) {
    for (const r of recipes) {
      r.thermomixAvailable = true;
      r.steps.forEach((s, i) => {
        if (i % 2 === 0) s.thermomix = { speed: 2, tempC: i % 4 ? 0 : 100, timeSeconds: i === 0 ? 5400 : s.durationSeconds || 45, instruction: s.instruction, label: "Mix" };
      });
    }
  }
  const step = (i, instruction) => ({ id: `x${i}`, order: i + 1, shortLabel: "", instruction });
  const odd = (id, steps) => ({ ...recipes[0], id, slug: `user-${id}`, title: id, steps, thermomixAvailable: false });
  await write(page, "cooked-user-recipes", [
    ...recipes,
    odd("one-step", [step(0, "Eat it.")]),
    odd("many-steps", Array.from({ length: 30 }, (_, i) => step(i, `Simmer for ${(i % 7) * 5 + 3} minutes with averylongwordwithoutanyspacesinit.`))),
  ]);
  const problems = [];
  for (const { slug, steps } of [...recipes, { slug: "user-one-step", steps: [1] }, { slug: "user-many-steps", steps: Array(30) }]) {
    const note = (where, list) => list.forEach((p) => problems.push(`${slug} ${where}: ${p}`));
    await page.goto(`${base}/recipe?slug=${slug}`, { waitUntil: "load" });
    await page.waitForFunction(() => { // the button only shows once you scroll down
      scrollTo(0, scrollY > 900 ? 901 : scrollY + 300);
      return document.querySelector(".sticky a");
    }, { timeout: 8000, polling: 100 }).catch(() => { throw new Error(`${slug}: no cook button`); });
    await wait(100);
    note("page", await screenProblems(page));
    await page.goto(`${base}/recipe/cook?slug=${slug}${thermomix ? "&tm=1" : ""}`, { waitUntil: "load" });
    await page.waitForSelector(".fixed p.font-serif");
    for (let i = 1; i <= steps.length; i++) {
      note(`cook step ${i}`, await screenProblems(page));
      if (i <= 2 || i === steps.length) {
        await wait(350); // the step slides in
        const text = await instruction(page);
        if (!text || text.seen < Math.min(LINE, text.full - 1)) problems.push(`${slug} cook step ${i}: instruction hidden (${JSON.stringify(text)})`);
      }
      if (i < steps.length) await page.keyboard.press("ArrowRight");
      await wait(40);
    }
  }
  return problems.slice(0, 5).join("; ");
};

/** Long names and times on the recipe cards, at a narrow and a normal phone width. */
async function cardsFit(page, base) {
  await start(page, base);
  const recipes = await read(page, "cooked-user-recipes");
  recipes.forEach((r, i) => {
    r.title = ["Red Lentil Cauliflower and Coconut Dahl with Rice", r.title][i % 2];
    r.difficulty = "medium";
    r.totalTimeMinutes = [35, 50, 315, 645][i % 4];
    r.rating = i % 3 ? 0 : 5;
  });
  await write(page, "cooked-user-recipes", recipes);
  const problems = [];
  for (const width of [320, 390]) {
    await page.setViewport({ width, height: 800 });
    await page.goto(`${base}/recipes`, { waitUntil: "load" });
    await page.waitForSelector("[data-card-meta]");
    problems.push(...await page.evaluate(() => [...document.querySelectorAll("[data-card-meta]")].flatMap((meta) => {
      const out = [];
      const title = meta.parentElement.querySelector("h3");
      const cut = title.scrollHeight > title.clientHeight + 1;
      if (cut && parseFloat(getComputedStyle(title).paddingBottom) > 0) out.push(`half a line shows under "${title.innerText}"`);
      const [time, badge] = [...meta.querySelectorAll("span")].filter((s) => s.parentElement.matches(".flex-wrap"));
      if (innerWidth >= 390 && !meta.querySelector("svg.lucide-star") && badge.offsetTop > time.offsetTop + 8) out.push(`badge under the time: ${time.innerText}`);
      for (const s of meta.querySelectorAll("span")) {
        if (!s.querySelector("span") && s.offsetHeight > 24) out.push(`on two lines: ${s.innerText}`);
        if (s.getBoundingClientRect().right > meta.getBoundingClientRect().right) out.push(`sticks out: ${s.innerText}`);
      }
      return out;
    })).then((list) => list.map((p) => `${width} ${p}`)));
  }
  return problems.slice(0, 5).join("; ");
}

/** From "Save" to the recipe: the window stays up and the page behind it holds still. Works for a slow connection too. */
async function savingDoesNotFlash(page, base) {
  await start(page, base, { aiEnabled: true });
  const [one] = await read(page, "cooked-user-recipes");
  const recipe = { ...one, id: "import-1", slug: "user-import-1", title: "Butternut risotto", sourceUrl: "https://site.example/r", sourceType: "url", heroImageUrl: "" };
  await pretendApi(page, { "/import-text": async () => [200, { recipe, enrichments: { nutritionSource: "json-ld", thermomix: false, thermomixSuitable: false } }] });
  const text = "Butternut risotto\nIngredients: 300 g rice\nMethod: " + "Stir until done. ".repeat(10);
  await page.goto("about:blank");
  await page.goto(`${base}/#capture?${new URLSearchParams({ url: "https://site.example/r", text })}`, { waitUntil: "load" });
  await press(page, "Import from text");
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.innerText.trim() === "Save Recipe"));
  await new Promise((r) => setTimeout(r, 1500)); // Home behind the window has finished loading
  await page.evaluate(() => {
    window.__seen = [];
    const behind = () => [...document.querySelectorAll("main h2, main h3, main a[href^='/recipe?']")].map((e) => e.innerText).join();
    const before = behind();
    const look = () => {
      const open = [...document.querySelectorAll("h2")].some((h) => h.innerText === "Review Recipe");
      const there = document.querySelector("main h1")?.innerText === "Butternut risotto";
      if (!there) {
        if (location.pathname === "/" && !open) window.__seen.push("the window closed and showed Home");
        else if (location.pathname === "/" && behind() !== before) window.__seen.push("Home changed behind the window");
        else if (location.pathname !== "/") window.__seen.push("an empty page came before the recipe");
        requestAnimationFrame(look);
      }
    };
    requestAnimationFrame(look);
  });
  await press(page, "Save Recipe");
  await see(page, "Butternut risotto");
  await page.waitForFunction(() => document.querySelector("main h1")?.innerText === "Butternut risotto", { timeout: 8000 });
  return [...new Set(await page.evaluate(() => window.__seen))].join("; ");
}

/** Large values with a warning sign, on the narrowest phones: nothing may leave its box. */
async function nutritionFits(page, base) {
  await start(page, base);
  const recipes = await read(page, "cooked-user-recipes");
  const values = { calories: 1285, protein: 104, carbs: 128, fat: 124, fiber: 12, sugar: 120, sodium: 2520, saturatedFat: 115, cholesterol: 1165, transFat: 10.5 };
  recipes.forEach((r) => Object.assign(r, values, { beforeAdjust: values })); // adjusted, so with "~"
  await write(page, "cooked-user-recipes", recipes);
  const problems = [];
  for (const width of [320, 390]) {
    await page.setViewport({ width, height: 800 });
    await page.goto(`${base}/recipe?slug=${recipes[0].slug}`, { waitUntil: "load" });
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.innerText.includes("Show full breakdown") && (b.click(), true)));
    await page.waitForFunction(() => /trans fat/i.test(document.querySelector("main").innerText));
    await new Promise((r) => setTimeout(r, 1200)); // the numbers roll in
    problems.push(...await page.evaluate(() => [...document.querySelectorAll("main .rounded-2xl")].filter((b) => b.querySelector(".uppercase") && b.querySelector(".font-serif")).flatMap((box) => {
      const edge = box.getBoundingClientRect();
      const label = box.querySelector(".uppercase").innerText;
      const out = edge.right > innerWidth ? [`${label} is off the screen`] : [];
      for (const s of box.querySelectorAll(":scope > span")) {
        const range = document.createRange();
        range.selectNodeContents(s);
        const text = range.getBoundingClientRect();
        if (text.left < edge.left + 1 || text.right > edge.right - 1) out.push(`"${s.innerText.replace(/\s+/g, " ")}" doesn't fit`);
      }
      return out;
    })).then((list) => list.map((p) => `${width}: ${p}`)));
  }
  return problems.slice(0, 5).join("; ");
}

/** The cart button on a card appears under a mouse; on a phone it must not be there unseen, catching taps. */
async function cardTaps(page, base) {
  await start(page, base);
  const corner = () => page.evaluate(() => {
    const photo = document.querySelector("main a[href^='/recipe?'] .group > .relative").getBoundingClientRect();
    return { x: photo.right - 26, y: photo.bottom - 26 };
  });
  const listed = async () => (await read(page, "cooked-shopping-list")).filter((i) => !i.deletedAt).length;

  if (await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches)) { // not on every CI machine
    await wait(500);
    const { x, y } = await corner();
    await page.mouse.move(x, y);
    await wait(400);
    const { x: x2, y: y2 } = await corner(); // the card lifts
    await page.mouse.click(x2, y2);
    await wait(400);
    if (!page.url().endsWith("/recipes") || !(await listed())) return "with a mouse, the cart button didn't add anything";
  }

  await page.setViewport({ width: 390, height: 800, isMobile: true, hasTouch: true });
  await page.goto(`${base}/recipes`, { waitUntil: "load" });
  await page.waitForSelector("[data-card-meta]");
  await wait(500);
  const before = await listed();
  const { x, y } = await corner();
  await page.touchscreen.tap(x, y);
  await page.waitForFunction(() => location.pathname === "/recipe", { timeout: 6000 })
    .catch(() => { throw new Error("tapping the photo's corner didn't open the recipe"); });
  if ((await listed()) !== before) return "tapping the photo's corner changed the shopping list";
}

async function timersAndFinishing(page, base) {
  await start(page, base);
  await page.goto(`${base}/recipe/cook?slug=${TIKKA}`, { waitUntil: "load" });
  await page.waitForSelector("nav[aria-label=Steps]");
  await wait(400);
  await page.keyboard.press("ArrowRight");
  await wait(500);
  await page.keyboard.press("Space"); // start this step's timer
  await wait(400);
  await page.keyboard.press("ArrowRight");
  await page.waitForFunction(() => /Step 2 · \d\d:\d\d/.test(document.body.innerText), { timeout: 4000 })
    .catch(() => { throw new Error("the running timer isn't shown on the next step"); });

  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem("cooked-cook-sessions"));
    for (const s of Object.values(all)) for (const t of Object.values(s.timers)) t.endsAt = Date.now() + 2500;
    localStorage.setItem("cooked-cook-sessions", JSON.stringify(all));
  });
  await page.reload({ waitUntil: "load" });
  await see(page, "step 3"); // picked up where we were
  await see(page, "Step 2 timer is done", 6000);

  await page.evaluate(() => [...document.querySelectorAll("nav[aria-label=Steps] [data-block]")].pop().click());
  await wait(600);
  await page.evaluate(() => [...document.querySelectorAll(".fixed .border-t button")].pop().click());
  await wait(800);
  const cooked = (await read(page, "cooked-recipe-states")).find((s) => s.recipeId === "starter-tikka-masala")?.cookedAt.length;
  if (cooked !== 1) return `finishing logged ${cooked ?? 0} cooks`;
  const open = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("cooked-cook-sessions") ?? "{}")).length);
  if (open) return "the finished session wasn't cleared";
}

const SOUP_LINK = "https://blocked.example.com/soup";
const soup = {
  id: "s1", slug: "user-soup-s1", title: "Gran's soup", description: "d", heroImageUrl: "", authorName: "x", cuisine: "any",
  mealTimes: ["dinner"], difficulty: "easy", prepTimeMinutes: 15, cookTimeMinutes: 25, totalTimeMinutes: 40, servings: 4,
  calories: 300, protein: 9, rating: 0, reviewCount: 0, tags: ["soup"], dietaryTags: [], isFeatured: false,
  sourceType: "url", sourceUrl: SOUP_LINK,
  ingredients: [{ id: "i1", name: "leek", quantity: 0, unit: "" }],
  steps: [{ id: "a", order: 1, shortLabel: "x", instruction: "Everything in one blob." }],
};
const pastedSoup = {
  ...soup, id: "new", slug: "user-new", title: "Leek soup", prepTimeMinutes: 0, cookTimeMinutes: 30, totalTimeMinutes: 30, servings: 6,
  ingredients: [{ id: "1", name: "leek", quantity: 2, unit: "" }, { id: "2", name: "potato", quantity: 400, unit: "g" }],
  steps: [{ id: "1", order: 1, shortLabel: "a", instruction: "Slice the leek." }, { id: "2", order: 2, shortLabel: "b", instruction: "Simmer 20 minutes." }],
};

async function pasteUpdate(page, base) {
  await pretendApi(page, {
    "/refresh": () => [422, { error: "This site blocks re-reading.", code: "fetch" }],
    "/import-text": () => [200, { recipe: pastedSoup, enrichments: { thermomix: false } }],
  });
  await start(page, base);
  await write(page, "cooked-user-recipes", [soup]);
  const saved = async () => (await read(page, "cooked-user-recipes")).filter((r) => r.id === "s1" || r.id === "new");
  await page.goto(`${base}/settings`, { waitUntil: "load" });
  await press(page, "Check");
  await page.waitForFunction(() => [...document.querySelectorAll("summary")].some((s) => /not changed/.test(s.innerText)), { timeout: 5000 });
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
  await press(page, "Paste its text");
  await page.waitForSelector("textarea");
  await page.type("textarea", "Leek soup\nIngredients\n2 leeks\n400 g potato\nMethod\nSlice the leek.\nSimmer 20 minutes until soft.");
  await press(page, "Import from text");
  await see(page, "Ingredients 1 → 2 · Steps 1 → 2 · Servings 4 → 6");
  await press(page, "Update the saved recipe");
  await see(page, "Slice the leek");

  const [updated, ...extra] = await saved();
  if (extra.length) return "a second copy was saved";
  if (updated.ingredients.length !== 2 || updated.steps.length !== 2) return "the new text wasn't saved";
  if (updated.title !== soup.title || updated.prepTimeMinutes !== 15 || updated.calories !== 300) return "name, times or nutrition were overwritten";

  await press(page, "Undo");
  await see(page, "Everything in one blob");
  if ((await saved())[0].steps.length !== 1) return "Undo didn't bring the old steps back";
}

/** A picture or note without its method: the real reason when Claude refuses, then a suggestion, marked everywhere. */
async function suggestedMethod(page, base) {
  const carrots = { ...pastedSoup, id: "carrots", slug: "user-carrots", title: "Harissa carrots", sourceUrl: undefined, steps: [], prepTimeMinutes: 0, cookTimeMinutes: 0 };
  let refuse = true;
  let asked = 0;
  await pretendApi(page, {
    "/import-text": () => refuse ? [402, { code: "claude_limit", error: "Your monthly Claude limit is used up." }] : [200, { recipe: carrots, enrichments: { thermomix: false } }],
    "/suggest-method": () => { asked++; return [200, { steps: [{ id: "a", order: 1, shortLabel: "", instruction: "Roast the carrots for 25 minutes." }, { id: "b", order: 2, shortLabel: "", instruction: "Serve on the goat cheese." }], prepTimeMinutes: 10, cookTimeMinutes: 25 }]; },
  });
  await page.setViewport({ width: 360, height: 740 });
  await start(page, base, { aiEnabled: true });
  await page.goto(`${base}/#capture?${new URLSearchParams({ url: "https://example.com/carrots", text: "Harissa carrots\n1 bunch carrots\n100 g goat cheese\n1 tbsp harissa\nSalt" })}`, { waitUntil: "load" });
  await press(page, "Import from text");
  await see(page, "Your monthly Claude limit is used up.");
  refuse = false;
  await press(page, "Try again");
  await press(page, "Import from text");
  await see(page, "The source had no method.");
  if (asked) return "a method was asked for without a tap";
  await press(page, "Save Recipe");
  const saved = async () => (await read(page, "cooked-user-recipes")).find((r) => r.id === "carrots");
  await page.waitForFunction(() => location.pathname === "/recipe" && /Suggest a method/.test(document.body.innerText), { timeout: 8000 });
  await press(page, "Suggest a method");
  await see(page, "Method suggested by Cooked");
  await see(page, "Serve on the goat cheese.");
  const problems = await screenProblems(page);
  if (problems.length) return problems.join("; ");
  const recipe = await saved();
  if (!recipe.methodSuggested || recipe.steps.length !== 2 || recipe.cookTimeMinutes !== 25) return "the suggestion wasn't saved with its mark and times";
  await page.goto(`${base}/recipe/cook?slug=user-carrots`, { waitUntil: "load" });
  await see(page, "Method suggested by Cooked");
}

/** Several photos are one recipe; a forgotten page can be added; a second recipe is read only when asked for. */
async function severalPhotos(page, base) {
  const recipe = (id, title, steps) => ({ ...pastedSoup, id, slug: `user-${id}`, title, sourceUrl: undefined, steps, sourceType: "image" });
  const step = { id: "a", order: 1, shortLabel: "", instruction: "Roast the carrots." };
  const asked = [];
  let answer;
  await pretendApi(page, { "/import-photo": (req) => { asked.push(JSON.parse(req.postData())); return answer; } });
  await page.setViewport({ width: 360, height: 740 });
  await start(page, base, { aiEnabled: true });
  await page.goto(`${base}/recipes`, { waitUntil: "load" });
  await page.waitForSelector("main a[href^='/recipe?']");
  const pick = (colors) => page.evaluate(async (colors) => {
    const transfer = new DataTransfer();
    for (const color of colors) {
      const canvas = Object.assign(document.createElement("canvas"), { width: 60, height: 80 });
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 60, 80);
      transfer.items.add(new File([await new Promise((r) => canvas.toBlob(r))], `${color}.png`, { type: "image/png" }));
    }
    const input = document.querySelector("input[aria-label='Photos of the recipe']");
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }, colors);
  const field = () => page.$eval(".fixed input[type=text]", (el) => el.value);
  const noOverflow = () => page.evaluate(() => [...document.querySelectorAll(".fixed.z-50")].every((el) => el.scrollWidth <= el.clientWidth));
  const saved = async (id) => (await read(page, "cooked-user-recipes")).find((r) => r.id === id);

  await press(page, "Import");
  await page.waitForSelector(".fixed textarea");
  await pick(["red", "green", "blue", "navy", "teal", "pink"]);
  await see(page, "A recipe can have up to 5 photos.");
  if (asked.length) return "too many photos were sent";

  answer = [200, { recipe: recipe("one", "Harissa carrots", []), otherRecipes: ["Green tahini"], dishPicture: 1, enrichments: { thermomixSuitable: false } }];
  await pick(["red", "green"]);
  await see(page, "There is no method in your photos.");
  await see(page, "There is another recipe in your photos.");
  if (asked.length !== 1 || asked[0].images.length !== 2) return "two photos weren't read in one request";
  const coverAt = () => page.$$eval("[aria-label='Cover photo'] [aria-pressed]", (els) => els.findIndex((el) => el.getAttribute("aria-pressed") === "true"));
  if (await coverAt() !== 1) return "the photo of the dish isn't the cover";
  if (!await noOverflow()) return "the review is wider than the phone";

  await page.$eval(".fixed input[type=text]", (el) => { el.focus(); el.select(); });
  await page.keyboard.type("My carrots");
  await press(page, "Add a photo of it");
  answer = [503, { error: "Claude is busy." }];
  await pick(["blue"]);
  await see(page, "The new photo wasn't added. Claude is busy.");
  if (await field() !== "My carrots") return `a failed photo lost the cook's title: ${await field()}`;
  await press(page, "Add a photo of it");
  answer = [200, { recipe: recipe("one", "Harissa carrots", [step]), otherRecipes: ["Green tahini"], dishPicture: 1, enrichments: { thermomixSuitable: false } }];
  await pick(["blue"]);
  await page.waitForFunction(() => document.querySelectorAll("[aria-label='Cover photo'] [aria-pressed]").length === 3 && !document.body.innerText.includes("There is no method"), { timeout: 5000 })
    .catch(() => { throw new Error("the added page wasn't read"); });
  if (asked.at(-1).images.length !== 3) return "the added page was read without the others";
  if (await field() !== "My carrots") return "adding a photo undid the cook's own title";

  await page.click(".fixed input[type=checkbox]");
  const before = asked.length;
  answer = [200, { recipe: recipe("two", "Green tahini", [step]), otherRecipes: [], dishPicture: null, enrichments: { thermomixSuitable: false } }];
  await press(page, "Save and read the next");
  await page.waitForFunction(() => document.querySelector(".fixed input[type=text]")?.value === "Green tahini", { timeout: 8000 })
    .catch(() => { throw new Error("the second recipe wasn't read"); });
  if (asked.length !== before + 1 || asked.at(-1).only !== "Green tahini") return "the second recipe wasn't asked for by name";
  if ((await saved("one"))?.title !== "My carrots") return "the first recipe wasn't saved";
  if (await saved("two")) return "the second recipe was saved without review";
  await press(page, "Save Recipe");
  await page.waitForFunction(() => location.pathname === "/recipe" && document.querySelector("main h1")?.textContent.includes("Green tahini"), { timeout: 8000 })
    .catch(() => { throw new Error("saving the last recipe didn't open it"); });
  if (!(await saved("one")) || !(await saved("two"))) return "both recipes should be saved";
}

async function timingFix(page, base) {
  const facts = [[10, 30, []], [2, 12, [0]], [13, 0, []], [20, 0, [2]], [6, 0, [1, 3]], [2, 0, [4]]]
    .map(([on, off, needs], i) => ({ on, off, needs, label: `Job ${i + 1}`, wait: "it cooks" }));
  let asked = 0;
  let delay = 0;
  await pretendApi(page, { "/cook-plan": async () => { asked++; await wait(delay); return [200, { facts }]; } });
  await start(page, base, { aiEnabled: true });
  const tikka = (await read(page, "cooked-user-recipes")).find((r) => r.slug === TIKKA);
  const mine = { ...tikka, id: "imp", slug: "user-imp", title: "Curry", steps: tikka.steps.map((s) => ({ ...s, instruction: `${s.instruction} now` })) };
  await write(page, "cooked-user-recipes", [mine]);
  const open = () => page.goto(`${base}/recipe?slug=user-imp`, { waitUntil: "load" });
  const plan = async () => (await read(page, "cooked-cook-plans")).find((p) => p.id === "imp");
  const log = async () => (await read(page, "cooked-timing-log")).filter((e) => !e.deletedAt);
  const planned = () => page.waitForFunction(() => /"facts":\[/.test(localStorage.getItem("cooked-cook-plans") ?? ""), { timeout: 5000 });

  await open();
  await planned();
  await press(page, "Timing off?");
  await page.waitForSelector("[aria-label='Step 4']");
  await page.evaluate(() => document.querySelectorAll("[aria-label='Step 4'] button")[1].click()); // cooks by itself
  await press(page, "Save timing");
  await see(page, "Timing corrected by you");
  const fixed = (await plan()).facts[3];
  if (fixed.on !== 2 || fixed.off !== 18) return `saved ${JSON.stringify(fixed)}`;
  const [entry] = await log();
  if (entry?.step !== 4 || entry.was.on !== 20 || entry.source !== "ai") return `logged ${JSON.stringify(entry)}`;

  await open();
  await see(page, "Timing corrected by you");
  await wait(300);
  if (asked !== 1) return `the AI was asked ${asked} times for one recipe`;
  await press(page, "Timing corrected by you");
  await press(page, "Undo my corrections");
  await see(page, "Timing off?");
  if ((await log()).length || (await plan()).facts[3].on !== 20) return "taking it back left something behind";

  // An answer that arrives after a correction must not undo it.
  await write(page, "cooked-cook-plans", []);
  delay = 2500;
  await open();
  await press(page, "Timing off?");
  await page.waitForSelector("[aria-label='More, busy, step 1']");
  await page.evaluate(() => document.querySelector("[aria-label='More, busy, step 1']").click());
  await press(page, "Save timing");
  await wait(3000);
  if (asked !== 2) return "the late answer wasn't tested";
  if (!(await plan()).fixed) return "a late AI answer replaced the correction";
}

async function moreNutritionIdeas(page, base) {
  const requests = [];
  const idea = (title, index) => ({ title, note: "", changes: [{ op: "remove", index }], steps: [], delta: { protein: 3 } });
  await pretendApi(page, {
    "/adjust-nutrition": async req => {
      const body = JSON.parse(req.postData());
      requests.push(body);
      if (body.direction === "less") return [200, { suggestions: [idea("Less protein", 3)] }];
      const count = requests.filter(r => r.direction === "more").length;
      if (count === 1) return [200, { suggestions: [idea("Add beans", 1)] }];
      if (count === 3) return [503, {}];
      return [200, { suggestions: [idea("Add beans", 1), idea("Add lentils", 2)] }];
    },
  });
  await start(page, base, { aiEnabled: true });
  const recipes = await read(page, "cooked-user-recipes");
  const recipe = recipes.find(r => r.slug === TIKKA);
  recipe.protein = 20;
  await write(page, "cooked-user-recipes", recipes);
  await page.goto(`${base}/recipe?slug=${TIKKA}`, { waitUntil: "load" });
  await page.waitForSelector('button[aria-label^="Protein "][aria-label$=", adjust"]');
  await page.click('button[aria-label^="Protein "][aria-label$=", adjust"]');
  await see(page, "Add beans");
  await press(page, "More ideas");
  await see(page, "Add lentils");
  const titles = await page.evaluate(() => [...document.querySelectorAll('[role="dialog"] li button > span:first-child')].map(e => e.textContent));
  if (titles.join(",") !== "Add beans,Add lentils") return `unexpected ideas: ${titles}`;
  if (requests[1]?.previousIdeas?.[0]?.title !== "Add beans") return "the second request didn't include the existing idea";
  await press(page, "More ideas");
  await see(page, "Couldn’t get more ideas. Try again.");
  await see(page, "Add lentils");
  await press(page, "Less");
  await see(page, "Less protein");
  await press(page, "More");
  await see(page, "Add lentils");
  if (requests.length !== 4) return `switching directions made ${requests.length} requests`;
}

export const COOK_CHECKS = {
  "every recipe cooks through on a phone": cookEverything(390, 664, false),
  "every recipe cooks through on a small phone with Thermomix": cookEverything(320, 640, true),
  "every recipe cooks through on a desktop with Thermomix": cookEverything(1280, 800, true),
  "recipe cards fit on a phone": cardsFit,
  "nutrition values fit on a phone": nutritionFits,
  "more nutrition ideas stay in the sidebar": moreNutritionIdeas,
  "saving an import goes straight to the recipe": savingDoesNotFlash,
  "tapping anywhere on a card opens the recipe": cardTaps,
  "timers survive a reload, finishing logs one cook": timersAndFinishing,
  "pasting text updates a saved recipe, with Undo": pasteUpdate,
  "a recipe without a method can get a suggested one, and refusals say why": suggestedMethod,
  "several photos make one recipe, and a second one is read only when asked": severalPhotos,
  "a corrected timing stays, is logged and can be taken back": timingFix,
};
