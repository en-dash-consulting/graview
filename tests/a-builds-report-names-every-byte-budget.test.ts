import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { BUDGET_ENTRY_NAMES, budgetDeltas, deltaMarkdown } from "../scripts/lib/budget-delta.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { BUDGETS } from "../scripts/lib/bundle-budget.mjs";

/**
 * A BUILD'S REPORT NAMES EVERY BYTE BUDGET (Graview HQ
 * lesson:builds-report-growth-not-only-overs). Batch 0.2.41 measured every
 * face 14.9 KB over main where its builds had reported about 5 KB: a build
 * under a ceiling said nothing of what it added. `node
 * scripts/budget-delta.mjs` says every entry's change, and this holds its
 * list to every ceiling a test holds, so a new budget cannot be left out of
 * the table.
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const names = BUDGET_ENTRY_NAMES as string[];

/** Every test file of the repository, and the pack inspection, which holds the embed's budgets. */
function holders(): string[] {
  const found: string[] = [join(repo, "scripts/inspect-pack.mjs")];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === "dist") continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.test\.tsx?$/.test(name)) found.push(path);
    }
  };
  walk(join(repo, "tests"));
  for (const one of readdirSync(join(repo, "packages"))) {
    const tests = join(repo, "packages", one, "tests");
    try {
      if (statSync(tests).isDirectory()) walk(tests);
    } catch {
      // A package without tests.
    }
  }
  return found;
}

// The unit test of the budget mode itself holds made-up measures, not a budget; this file reads the calls, it makes none.
const NOT_HOLDERS = ["tests/a-byte-budget-over-warns-on-main-and-its-pull-requests-and-fails-on-the-batch-nightly-and-the-release.test.ts", "tests/a-builds-report-names-every-byte-budget.test.ts"];

describe("a build's report names every byte budget", () => {
  it("names every entry the embed's budgets hold", () => {
    for (const budget of BUDGETS as { name: string }[]) expect(names).toContain(budget.name);
  });

  it("names every ceiling a test holds with holdBytes, each said by its name where it is held", () => {
    const held: { file: string; name: string }[] = [];
    const unnamed: string[] = [];
    for (const path of holders()) {
      const file = relative(repo, path);
      if (NOT_HOLDERS.includes(file)) continue;
      const text = readFileSync(path, "utf8");
      for (const call of text.matchAll(/holdBytes\(([^)]{0,200})/g)) {
        const named = call[1]!.match(/^\{\s*name:\s*(?:"([^"]+)"|`([^`]+)`)/);
        if (!named) unnamed.push(`${file}: holdBytes(${call[1]!.slice(0, 60)}`);
        else held.push({ file, name: named[1] ?? named[2]! });
      }
    }
    // A ceiling held over a measure passed in a variable cannot be read here: say its name in the call.
    expect(unnamed).toEqual([]);
    expect(held.length).toBeGreaterThanOrEqual(5);
    const left = held.filter(({ name }) => {
      const pattern = new RegExp(`^${name.split(/\$\{[^}]+\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+")}$`);
      return !names.some((one) => pattern.test(one));
    });
    expect(left, "add each to BUDGET_ENTRY_NAMES and measureEveryBudget in scripts/lib/budget-delta.mjs").toEqual([]);
  });

  it("says every entry in its table, a zero row and one new on the branch too", () => {
    const entry = (name: string, minified: number) => ({ name, holds: "in all", minified, gzipped: minified / 2, upFront: { minified: minified / 2, gzipped: null }, later: null, budget: { minified: 1_000_000, gzipped: null } });
    const base = [entry("every face", 1_000), entry("a guest view in a frame", 500), entry("Cloud's worker", 2_000)];
    const now = [entry("every face", 1_200), entry("a guest view in a frame", 500), entry("a new face", 300)];
    const table = deltaMarkdown(budgetDeltas(base, now), { base: "abc", now: "def" }) as string;
    expect(table).toContain("| every face | in all | +200 | +100 | +100 | – | 1,200 / 1,000,000 |");
    expect(table).toContain("| a guest view in a frame | in all | 0 | 0 | 0 | – |");
    expect(table).toContain("| a new face (new) |");
    expect(table).toContain("| Cloud's worker (gone) |");
    expect(table).toContain("3 of 4 entries changed");
  });
});
