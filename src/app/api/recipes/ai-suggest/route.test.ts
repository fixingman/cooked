import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const recipes = [
  { id: "3f0c9a52-7d1e-4b7a-9c55-0a2f4d9b1e11", slug: "a", title: "Dal", description: "x".repeat(300), cuisine: "indian", mealTimes: ["dinner"], tags: [], dietaryTags: ["vegan"] },
  { id: "8b21d7c4-1a3f-4e0b-8d6a-5c9e2f7a4b22", slug: "b", title: "Toast", description: "", cuisine: "any", mealTimes: [], tags: [], dietaryTags: [] },
];

async function ask(body: object, reply: object) {
  vi.stubEnv("ANTHROPIC_API_KEY", "test");
  const fetch = vi.fn(async () => Response.json({ content: [{ text: JSON.stringify(reply) }] }));
  vi.stubGlobal("fetch", fetch);
  const res = await POST(new Request("http://localhost", { method: "POST", body: JSON.stringify(body) }));
  const sent = JSON.parse((fetch.mock.calls[0] as unknown as [string, { body: string }])[1].body);
  return { prompt: sent.messages[0].content as string, data: await res.json() };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("ai-suggest library", () => {
  it("sends numbered compact lines and maps the answer back to real ids", async () => {
    const { prompt, data } = await ask(
      { prompt: "dinner?", recipes },
      { mode: "suggest", results: [{ id: "2", reason: "quick" }, { id: "9", reason: "made up" }] },
    );
    expect(prompt).toContain('{"id":"2","title":"Toast"}');
    expect(prompt).not.toContain(recipes[0].id);
    expect(prompt).not.toContain("x".repeat(101));
    expect(data.results).toEqual([{ id: recipes[1].id, reason: "quick" }]);
  });

  it("leaves the library out when a new recipe is forced", async () => {
    const { prompt } = await ask({ prompt: "soup", recipes, forceGenerate: true }, { mode: "suggest", results: [] });
    expect(prompt).not.toContain("recipe library");
    expect(prompt).not.toContain("Toast");
  });
});
