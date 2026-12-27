import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { changelog } from "@/data/changelog";
import tailwind from "../../tailwind.config";

const json = (file: string) => JSON.parse(readFileSync(file, "utf8"));

describe("release", () => {
  const { version } = json("package.json");

  it("has the same version everywhere (npm run bump)", () => {
    const lock = json("package-lock.json");
    expect([lock.version, lock.packages[""].version, changelog[0].version]).toEqual([version, version, version]);
  });

  it("is described in CLAUDE.md, which keeps only the latest releases", () => {
    const guide = readFileSync("CLAUDE.md", "utf8");
    expect(guide).toContain(`- \`${version}\` `);
    // Loaded in full in every session: move older entries to VERSION_HISTORY.md.
    expect(guide.match(/^- `\d+\.\d+\.\d+` /gm)!.length).toBeLessThanOrEqual(10);
  });

  it("only uses colours that exist (Tailwind drops unknown ones without a word)", () => {
    const palette = tailwind.theme!.extend!.colors as Record<string, Record<string, string>>;
    const missing = readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !f.includes("__tests__"))
      .flatMap((f) => Array.from(
        readFileSync(`src/${f}`, "utf8").matchAll(/\b(?:text|bg|border|from|via|to|ring|fill|stroke|placeholder|divide)-(ink|parchment|saffron|sage)-(\d+)\b/g),
        ([name, color, shade]) => (palette[color][shade] ? "" : `${f}: ${name}`),
      )).filter(Boolean);
    expect(missing).toEqual([]);
  });
});
