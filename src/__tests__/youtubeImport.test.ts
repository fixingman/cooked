import { afterEach, expect, it, vi } from "vitest";
import { fetchYouTubeVideoData } from "@/lib/youtubeImport";

afterEach(() => vi.unstubAllGlobals());

it("combines a public description with an original caption track", async () => {
  const fetchMock = vi.fn(async (input: string | URL) => {
    const url = new URL(input);
    if (url.pathname === "/watch") return new Response(
      '<meta content="Ingredients: eggs &amp; cocoa" name="description">' +
      '"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=3Fd1dKuM-ZY","vssId":"tr-orig"}]',
    );
    if (url.pathname === "/api/timedtext") {
      expect(url.searchParams.get("fmt")).toBe("json3");
      return Response.json({ events: [{ segs: [{ utf8: "Whisk and bake." }] }] });
    }
    return new Response(null, { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
  expect(await fetchYouTubeVideoData("3Fd1dKuM-ZY")).toMatchObject({
    description: "Ingredients: eggs & cocoa",
    transcript: "Whisk and bake.",
  });
});

it("keeps the description when YouTube rejects the caption request", async () => {
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL) =>
    new URL(input).pathname === "/watch"
      ? new Response('"shortDescription":"Ingredients and steps" ' +
        '"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=3Fd1dKuM-ZY"}]')
      : new Response(null, { status: 429 }),
  ));
  expect(await fetchYouTubeVideoData("3Fd1dKuM-ZY")).toMatchObject({
    description: "Ingredients and steps",
    transcript: "",
  });
});

it("reads the expanded watch-page description when player details are unavailable", async () => {
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL) =>
    new URL(input).pathname === "/watch"
      ? new Response(String.raw`"playabilityStatus":{"status":"LOGIN_REQUIRED"},"attributedDescriptionBodyText":{"content":"Ingredients\n2 eggs\nWhisk and bake."}`)
      : new Response(null, { status: 404 }),
  ));
  expect(await fetchYouTubeVideoData("3Fd1dKuM-ZY")).toMatchObject({
    description: "Ingredients\n2 eggs\nWhisk and bake.",
    transcript: "",
  });
});
