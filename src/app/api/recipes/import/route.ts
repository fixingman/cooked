import { linkingReady, needsClaude, withClaude } from "@/lib/claude/server";
import { parseRecipeFromHtml, stripHtmlToText } from "@/lib/parseJsonLd";
import { fetchPage, friendlyFetchError, streamFetch, GOOGLEBOT_UA, BASE_HEADERS } from "@/lib/fetchPage";
import { PARSER_VERSION } from "@/lib/parserVersion";
import { extractWithClaude, buildImportResponse, RECIPE_SIGNAL_WORDS } from "@/lib/recipeImport";
import type { RecipeTags } from "@/lib/recipeEnrichment";
import { isYouTubeUrl, extractVideoId, fetchYouTubeVideoData } from "@/lib/youtubeImport";
import { isNotionUrl, extractNotionPageId, fetchNotionPageData } from "@/lib/notionImport";

export const maxDuration = 30;

const ALLOWED_PROTOCOLS = ["http:", "https:"];

export const POST = withClaude(async (req, claude) => {
  let url: string;
  try {
    ({ url } = await req.json());
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (!url || typeof url !== "string") {
    return Response.json({ error: "URL is required" }, { status: 400 });
  }

  let parsed: URL;
  try { parsed = new URL(url); }
  catch { return Response.json({ error: "Invalid URL" }, { status: 400 }); }

  if (!ALLOWED_PROTOCOLS.includes(parsed.protocol)) {
    return Response.json({ error: "Only HTTP/HTTPS URLs are supported" }, { status: 400 });
  }

  const id = crypto.randomUUID();
  const opts = { claude, unsplashKey: process.env.UNSPLASH_ACCESS_KEY };

  async function finalise(recipe: import("@/types/recipe").Recipe, pageText: string, tags?: RecipeTags | null) {
    // Stamp which parser produced this import so "Refresh imported recipes" can tell old from new.
    return Response.json(await buildImportResponse({ ...recipe, parserVersion: PARSER_VERSION }, pageText, { ...opts, tags }));
  }

  // --- Notion import path ----------------------------------------------------
  // Notion pages are SPAs — HTML fetch returns an empty JS shell. Instead we
  // call Notion's internal loadPageChunk API, which works for all public pages,
  // convert the block tree to plain text, and pass it to Claude for extraction.
  if (isNotionUrl(parsed)) {
    if (!claude) return needsClaude();
    const notionPageId = extractNotionPageId(parsed);
    if (!notionPageId) {
      return Response.json({ error: "Could not extract Notion page ID from this URL." }, { status: 422 });
    }
    const notionData = await fetchNotionPageData(notionPageId);
    if (!notionData) {
      return Response.json({ error: "Could not read this Notion page — make sure it is shared publicly." }, { status: 422 });
    }
    const { text: notionText, imageUrl: notionImageUrl } = notionData;
    const lower = notionText.toLowerCase();
    if (!RECIPE_SIGNAL_WORDS.some(w => lower.includes(w))) {
      return Response.json({ error: "This Notion page doesn't appear to contain a recipe." }, { status: 422 });
    }
    try {
      const read = await extractWithClaude(notionText, url, id, claude);
      if (!read) {
        return Response.json({ error: "Could not extract a recipe from this Notion page." }, { status: 422 });
      }
      const { recipe, tags } = read;
      // Use the page's image as hero if present and the recipe has none
      if (notionImageUrl && !recipe.heroImageUrl) {
        recipe.heroImageUrl = notionImageUrl;
      }
      return finalise(recipe, notionText, tags);
    } catch {
      return Response.json({ error: "Could not extract a recipe from this Notion page." }, { status: 422 });
    }
  }
  // --------------------------------------------------------------------------

  // --- YouTube import path ---------------------------------------------------
  if (isYouTubeUrl(parsed)) {
    const videoId = extractVideoId(parsed);
    if (!videoId) {
      return Response.json({ error: "Could not extract video ID from this YouTube URL." }, { status: 422 });
    }
    if (!claude) return needsClaude();
    const videoData = await fetchYouTubeVideoData(url, videoId);
    if (!videoData) {
      return Response.json({ error: "Could not fetch video details from YouTube." }, { status: 422 });
    }
    if (!videoData.description) {
      return Response.json({
        error: "This video has no description. Copy the recipe text and paste it here instead.",
      }, { status: 422 });
    }
    const videoText = `Video: ${videoData.title}\nChannel: ${videoData.channelName}\n\n${videoData.description}`;
    const lower = videoText.toLowerCase();
    if (!RECIPE_SIGNAL_WORDS.some(w => lower.includes(w))) {
      return Response.json({
        error: "This video description doesn't appear to contain a recipe. Copy the recipe text and paste it here instead.",
      }, { status: 422 });
    }
    try {
      const read = await extractWithClaude(videoText, url, id, claude);
      if (!read) {
        return Response.json({ error: "Could not extract a recipe from this video description." }, { status: 422 });
      }
      const { recipe, tags } = read;
      return finalise(
        { ...recipe, heroImageUrl: videoData.thumbnailUrl, authorName: recipe.authorName || videoData.channelName },
        videoText,
        tags,
      );
    } catch {
      return Response.json({ error: "Could not extract a recipe from this video." }, { status: 422 });
    }
  }
  // --------------------------------------------------------------------------

  let html: string;
  try {
    html = await fetchPage(url);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    return Response.json({ error: friendlyFetchError(msg), code: /HTTP (402|403|451)/.test(msg) ? "blocked" : "fetch" }, { status: 422 });
  }

  let pageText = stripHtmlToText(html);

  let jsonLdRecipe = parseRecipeFromHtml(html, url, id);

  // Some SPA/SSR sites (e.g. coop.se) prerender full HTML including JSON-LD
  // only for Googlebot. Retry with crawler UA when the browser fetch yielded
  // no JSON-LD — costs one extra request but avoids falling through to Claude.
  if (!jsonLdRecipe) {
    try {
      const botHtml = await streamFetch(url, { "User-Agent": GOOGLEBOT_UA, ...BASE_HEADERS });
      const botRecipe = parseRecipeFromHtml(botHtml, url, id);
      if (botRecipe) {
        html = botHtml;
        pageText = stripHtmlToText(botHtml);
        jsonLdRecipe = botRecipe;
      } else {
        // No JSON-LD but Googlebot may return richer HTML for Claude fallback
        const botPageText = stripHtmlToText(botHtml);
        if (botPageText.length > pageText.length + 200) pageText = botPageText;
      }
    } catch {}
  }

  if (jsonLdRecipe && jsonLdRecipe.steps.length > 0) return finalise(jsonLdRecipe, pageText);

  // JSON-LD has metadata but no steps — try Claude for steps
  if (jsonLdRecipe && claude) {
    try {
      const read = await extractWithClaude(pageText, url, id, claude);
      const claudeRecipe = read?.recipe;
      if (claudeRecipe && claudeRecipe.steps.length > 0) {
        // Also take times from Claude if JSON-LD had 0 times
        const merged: import("@/types/recipe").Recipe = {
          ...jsonLdRecipe,
          steps: claudeRecipe.steps,
          ...(jsonLdRecipe.prepTimeMinutes === 0 && claudeRecipe.prepTimeMinutes > 0
            ? { prepTimeMinutes: claudeRecipe.prepTimeMinutes } : {}),
          ...(jsonLdRecipe.cookTimeMinutes === 0 && claudeRecipe.cookTimeMinutes > 0
            ? { cookTimeMinutes: claudeRecipe.cookTimeMinutes } : {}),
          ...(jsonLdRecipe.totalTimeMinutes <= 30 && claudeRecipe.totalTimeMinutes > 0
            ? { totalTimeMinutes: claudeRecipe.totalTimeMinutes, ...(claudeRecipe.timesEstimated ? { timesEstimated: true } : {}) } : {}),
        };
        return finalise(merged, pageText, read?.tags);
      }
    } catch {}
    return finalise(jsonLdRecipe, pageText);
  }
  if (jsonLdRecipe) return finalise(jsonLdRecipe, pageText);

  // Full Claude fallback
  if (!claude && linkingReady() && RECIPE_SIGNAL_WORDS.some(w => pageText.toLowerCase().includes(w))) return needsClaude();
  if (claude) {
    try {
      // Guard against non-recipe pages. Check common ingredient words across languages
      // so Swedish (ingredienser), French (ingrédients), German (zutaten), etc. all pass.
      const lower = pageText.toLowerCase();
      const hasRecipeSignal = RECIPE_SIGNAL_WORDS.some(w => lower.includes(w));
      if (!hasRecipeSignal) {
        return Response.json({ error: "This page doesn't appear to contain a recipe." }, { status: 422 });
      }
      const read = await extractWithClaude(pageText, url, id, claude);
      if (read) return finalise(read.recipe, pageText, read.tags);
    } catch {}
  }

  return Response.json(
    { error: "Couldn't find a recipe on this page — it may load its content with JavaScript. Copy the recipe text from the page and paste it here instead." },
    { status: 422 }
  );
}, { optional: true });
