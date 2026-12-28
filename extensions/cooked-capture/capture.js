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

function openCapture(url, text = "") {
  const params = new URLSearchParams({ url, text: text.trim().slice(0, 40_000) });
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

function readVisibleRecipe() {
  const root = document.querySelector("main, [role='main'], article") ?? document.body;
  return root?.innerText ?? "";
}

async function capturePage(tab) {
  if (!tab.id || !/^https?:\/\//i.test(tab.url ?? "")) return;
  let text = "";
  try {
    const [page] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: readVisibleRecipe,
    });
    text = page?.result ?? "";
  } catch {
    // When the browser disallows access to the page, fall back to link import.
  }
  await openCapture(tab.url, text);
}

chrome.action.onClicked.addListener(capturePage);
