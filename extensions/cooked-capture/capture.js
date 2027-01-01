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

// Use the same on-page controls available to the viewer.
async function readYouTubeRecipe() {
  const waitFor = async (find) => {
    for (let attempt = 0; attempt < 30; attempt++) {
      const match = find();
      if (match) return match;
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    return null;
  };
  const page = await waitFor(() => document.querySelector("ytd-watch-metadata"));
  if (!page) return null;
  page.querySelector("#description-inline-expander #expand")?.click();
  const description = page.querySelector("#description-inline-expander #expanded, #description-inline-expander #attributed-snippet-text")?.innerText.trim();
  const title = page.querySelector("h1")?.innerText.trim();
  const segments = () => [...document.querySelectorAll(
    "ytd-transcript-segment-renderer .segment-text, transcript-segment-view-model .ytAttributedStringHost",
  )].map(row => row.textContent.trim()).filter(Boolean).join(" ");
  let transcript = segments();
  if (!transcript) {
    const button = await waitFor(() => page.querySelector("ytd-video-description-transcript-section-renderer button"));
    if (button) {
      button.click();
      transcript = await waitFor(segments);
    }
  }
  if (!description && !transcript) return null;
  return { text: [
    title,
    description && `Description:\n${description}`,
    transcript && `Transcript:\n${transcript}`,
  ].filter(Boolean).join("\n\n") };
}

async function capturePage(tab) {
  if (!tab.id || !/^https?:\/\//i.test(tab.url ?? "")) return;
  const url = new URL(tab.url);
  const youtubeWatch = url.pathname === "/watch" && /^(?:(?:www|m)\.)?youtube\.com$/i.test(url.hostname);
  let read;
  try {
    const [page] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: youtubeWatch ? readYouTubeRecipe : readPage,
    });
    read = page?.result;
  } catch {
    // When the browser disallows access to the page, fall back to link import.
  }
  await openCapture(tab.url, read?.text, read?.hasRecipeData);
}

chrome.action.onClicked.addListener(capturePage);
