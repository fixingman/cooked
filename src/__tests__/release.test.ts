import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { changelog } from "@/data/changelog";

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
});
