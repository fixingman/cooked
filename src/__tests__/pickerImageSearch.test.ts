import { afterEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/recipes/search-images/route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function search(title: string) {
  return POST(new Request("https://cooked.example/api/recipes/search-images", {
    method: "POST", body: JSON.stringify({ title }),
  })).then(response => response.json());
}

it("picks the food article over the same-named town and credits the Commons file", async () => {
  vi.stubEnv("PEXAFY_API_KEY", "");
  vi.stubEnv("UNSPLASH_ACCESS_KEY", "");
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const url = new URL(input);
    if (url.hostname === "commons.wikimedia.org") {
      expect(url.searchParams.get("titles")).toBe("File:food.jpg");
      return Response.json({ query: { pages: [{ imageinfo: [{
        descriptionurl: "https://commons.wikimedia.org/wiki/File:food.jpg",
        extmetadata: { Artist: { value: "<b>Example Author</b>" }, LicenseShortName: { value: "CC BY-SA 4.0" },
          LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0/" } },
      }] }] } });
    }
    const page = (title: string, pageimage: string, description: string) => ({
      title, pageimage, thumbnail: { source: `https://upload.wikimedia.org/${pageimage}` },
      pageprops: { "wikibase-shortdesc": description },
    });
    return Response.json({ query: { pages: [
      page("Menemen", "town.jpg", "Town in Turkey"),
      page("Menemen (food)", "food.jpg", "Turkish egg dish"),
    ] } });
  }));
  expect((await search("Menemen")).images).toEqual([expect.objectContaining({
    alt: "Menemen (food)",
    credit: expect.objectContaining({ text: "Example Author · Wikimedia Commons · CC BY-SA 4.0" }),
  })]);
});

it("keeps stock results when Wikipedia is unavailable and retries only a dish-specific query", async () => {
  vi.stubEnv("PEXAFY_API_KEY", "fixture-key");
  vi.stubEnv("UNSPLASH_ACCESS_KEY", "");
  const queries: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: string, options: RequestInit) => {
    const url = new URL(input);
    if (url.hostname === "en.wikipedia.org") return new Response(null, { status: 429 });
    expect(url.hostname).toBe("api.pexafy.com");
    expect(options.headers).toEqual({ "x-api-key": "fixture-key" });
    expect(url.searchParams.get("source")).toBe("Pexels");
    queries.push(url.searchParams.get("q")!);
    return Response.json({ data: queries.length === 1 ? [] : [{
      source: "Pexels", alt_description: "Lemon garlic pasta",
      urls: { regular: "https://images.pexels.com/pasta.jpg", thumb: "https://images.pexels.com/pasta-small.jpg" },
      attribution: { plain: "Photo by Example on Pexels" },
    }] });
  }));
  expect((await search("Easy lemon garlic pasta")).images).toEqual([expect.objectContaining({ alt: "Lemon garlic pasta" })]);
  expect(queries).toEqual(["A photo of the prepared dish Easy lemon garlic pasta", "A photo of the prepared dish lemon garlic pasta"]);
});

it("does not fetch private source URLs", async () => {
  const { fetchSourceImageUrl } = await import("@/lib/safeSourceImage");
  for (const address of ["http://127.0.0.1/", "http://169.254.169.254/latest", "http://[::1]/", "file:///etc/passwd"]) {
    expect(await fetchSourceImageUrl(address)).toBeNull();
  }
});

it("reports failed sources while keeping results from another source", async () => {
  vi.stubEnv("PEXAFY_API_KEY", "fixture-key");
  vi.stubEnv("UNSPLASH_ACCESS_KEY", "");
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const url = new URL(input);
    if (url.hostname === "api.pexafy.com") return new Response(null, { status: 429 });
    return Response.json({ query: { pages: [] } });
  }));
  const result = await search("a unique fish soup");
  expect(result.unavailable).toContain("Pexels");
  expect(result.unavailable).not.toContain("Wikipedia");
});
