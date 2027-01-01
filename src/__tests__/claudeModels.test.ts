import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Every model has its own way to turn thinking off and answers 400 to the others; no other test asks
// the real Claude. Left on, thinking costs tokens and comes before the text in the answer.
// https://platform.claude.com/docs/en/build-with-claude/thinking/reference/configuration
const THINKING_OFF: Record<string, string | undefined> = {
  "claude-haiku-5-5": "disabled",
  "claude-sonnet-5-5": "between_tools",
  "claude-haiku-4-5-20251001": undefined, // off unless asked for
};

const src = join(__dirname, "..");
const requests = readdirSync(src, { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/.test(file) && !file.includes("__tests__"))
  .flatMap((file) => readFileSync(join(src, file), "utf8").split(/claude\.ask\(/).slice(1)
    .map((rest) => ({ file, body: rest.slice(0, rest.indexOf("messages:")) })));

describe("requests to Claude", () => {
  it("are found", () => expect(requests.length).toBeGreaterThanOrEqual(10));

  it.each(requests)("$file turns thinking off the way its model accepts", ({ body }) => {
    const model = body.match(/model: "([^"]+)"/)?.[1] ?? "";
    expect(Object.keys(THINKING_OFF)).toContain(model);
    expect(body.match(/thinking: \{ type: "([^"]+)" \}/)?.[1]).toBe(THINKING_OFF[model]);
  });
});
