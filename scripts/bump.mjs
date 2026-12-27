#!/usr/bin/env node
/**
 * New release: raises the version everywhere it is written and adds the user-facing notes.
 *   npm run bump -- patch "What changed for the cook." "Another note."
 * package.json + package-lock.json (by npm) and src/data/changelog.ts. See CLAUDE.md for major/minor/patch.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const [level, ...notes] = process.argv.slice(2);
if (!["major", "minor", "patch"].includes(level) || notes.length === 0) {
  console.error('Usage: npm run bump -- <major|minor|patch> "Note for the cook" ["Another note"]');
  process.exit(1);
}

const file = "src/data/changelog.ts";
const text = readFileSync(file, "utf8");
const marker = "export const changelog: ChangelogEntry[] = [\n";
if (text.split(marker).length !== 2) {
  console.error(`✖ Can't find the list in ${file}; nothing changed.`);
  process.exit(1);
}

execFileSync("npm", ["version", level, "--no-git-tag-version"], { stdio: "ignore" });
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const now = new Date();
const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
const entry = `  {\n    version: "${version}",\n    date: "${date}",\n    notes: [\n${notes.map((n) => `      ${JSON.stringify(n)},\n`).join("")}    ],\n  },\n`;
writeFileSync(file, text.replace(marker, () => marker + entry));
console.log(`${version} (${date}). Still to write: Version history in CLAUDE.md.`);
