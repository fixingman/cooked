// The fragment keeps the selection out of the request for the Cooked page.
const cookedOrigin = "https://coooked.netlify.app";
const captureMenu = "cooked-capture";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: captureMenu,
    title: "Send recipe text to Cooked",
    contexts: ["selection"],
    documentUrlPatterns: ["http://*/*", "https://*/*"],
  });
});

function openCapture(url, text = "", hasRecipeData = false) {
  const params = new URLSearchParams({ url, ...(hasRecipeData && { link: "1" }), text: text.trim().slice(0, 40_000) });
  const path = params.get("text").length >= 50
    ? `/#capture?${params}`
    : `/?share_url=${encodeURIComponent(url)}`;
  return chrome.tabs.create({ url: new URL(path, cookedOrigin).href });
}

function captureSelection(info) {
  if (info.menuItemId !== captureMenu || !info.selectionText?.trim()) return;
  return openCapture(info.frameUrl ?? info.pageUrl ?? "", info.selectionText);
}

chrome.contextMenus.onClicked.addListener(captureSelection);

// Runs inside the page, so it can't use anything from outside itself.
function readPage() {
  const root = document.querySelector("main, [role='main'], article") ?? document.body;
  // Many sites also publish the recipe as data. Cooked can read that from the link: faster, and without AI.
  const isRecipe = (value) => !!value && typeof value === "object" && (
    ([value["@type"]].flat().includes("Recipe") && value.recipeIngredient?.length > 0 && value.recipeInstructions?.length > 0)
    || Object.values(value).some(isRecipe));
  const hasRecipeData = [...document.querySelectorAll("script[type='application/ld+json' i]")].some((script) => {
    try {
      return isRecipe(JSON.parse(script.textContent));
    } catch {
      return false;
    }
  });
  return { text: root?.innerText ?? "", hasRecipeData };
}

async function capturePage(tab) {
  if (!tab.id || !/^https?:\/\//i.test(tab.url ?? "")) return;
  let read;
  try {
    const [page] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: readPage,
    });
    read = page?.result;
  } catch {
    // When the browser disallows access to the page, fall back to link import.
  }
  await openCapture(tab.url, read?.text, read?.hasRecipeData);
}

chrome.action.onClicked.addListener(capturePage);
