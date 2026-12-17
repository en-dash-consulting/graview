import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PARTS, splitUnit, unitsOf } from "../scripts/lib/parts.mjs";

/*
 * A GREEN NIGHTLY MEANS EVERY CLAIM HELD. The chain (`pnpm verify --list`)
 * grew by forty-odd harnesses that no Nightly shard named, so a green
 * Nightly said nothing about them: `typed-together` was in none, 0.3.2's
 * Nightly was green, and words typed offline landed scrambled on npm.
 *
 * A harness counts as run when a shard of Nightly's `harnesses` job names
 * it, or names every part it runs in (lib/parts.mjs: `quiet.webkit-rest`);
 * the journeys count when the shards' `verify-journeys.mjs` lines name every
 * app it walks. The weekly `engines` job is not a shard of the chain: it is
 * `pnpm engines`, a core subset looked at again in WebKit and Firefox, and
 * every chain harness that walks three engines does so itself in its shard.
 */

/** Left out of Nightly on purpose, each with why. A new harness never joins this to go green. */
const LEFT_OUT: Record<string, string> = {
  shrunk: "the GPU capture path it holds needs Chrome Canary, which the runner does not have",
  panning: "it times frames against a GPU the runner does not have; it holds on a real machine through `pnpm verify`",
  scale: "it times sixty frames a second against a GPU the runner does not have; it holds on a real machine through `pnpm verify`",
};

const repo = resolve(__dirname, "..");
const nightly = readFileSync(resolve(repo, ".github/workflows/nightly.yml"), "utf8");
const chain = execFileSync(process.execPath, [resolve(repo, "scripts/verify-all.mjs"), "--list"], { cwd: repo, encoding: "utf8" }).split("\n").filter(Boolean);
// A shard commented out runs nothing, so a comment's line names no harness.
const harnessesJob = nightly
  .slice(nightly.indexOf("\n  harnesses:"), nightly.indexOf("\n  whole:"))
  .split("\n")
  .filter((line) => !line.trim().startsWith("#"))
  .join("\n");
const shardNames = [...harnessesJob.matchAll(/run: "node scripts\/verify-all\.mjs --serial ([^"]+)"/g)].flatMap((match) => (match[1] ?? "").split(/\s+/).filter((word) => word && !word.startsWith("-")));
const journeyApps = [...harnessesJob.matchAll(/run: "node scripts\/verify-journeys\.mjs ([^"]+)"/g)].flatMap((match) => (match[1] ?? "").split(/\s+/).filter(Boolean));
const appsJourneysWalk = [...new Set([...readFileSync(resolve(repo, "scripts/verify-journeys.mjs"), "utf8").matchAll(/\bdir: "([a-z-]+)"/g)].map((match) => match[1] ?? ""))];

const runsInNightly = (name: string): boolean => {
  if (shardNames.includes(name)) return true;
  if (name === "journeys" && appsJourneysWalk.every((app) => journeyApps.includes(app))) return true;
  const parts = unitsOf([name]).filter((unit: string) => splitUnit(unit).part);
  return parts.length > 0 && parts.every((unit: string) => shardNames.includes(unit));
};

describe("Nightly", () => {
  it("runs every harness in the chain in one of its shards, but those left out on purpose", () => {
    expect(chain.length).toBeGreaterThan(40);
    expect(shardNames.length).toBeGreaterThan(20);
    expect(chain.filter((name) => !(name in LEFT_OUT) && !runsInNightly(name))).toEqual([]);
  });

  it("names no harness the chain does not have, and leaves out only harnesses still in it and still out of every shard", () => {
    const known = new Set(chain.flatMap((name) => [name, ...unitsOf([name])]));
    expect(shardNames.filter((name) => !known.has(name))).toEqual([]);
    for (const name of Object.keys(LEFT_OUT)) {
      expect(chain, name).toContain(name);
      expect(runsInNightly(name), name).toBe(false);
    }
  });

  it("judges a harness it runs in parts on several shards as a whole, from artifacts rooted at docs/", () => {
    const split = Object.keys(PARTS).filter((name) => !shardNames.includes(name) && unitsOf([name]).some((unit: string) => shardNames.includes(unit)));
    expect(split).toContain("quiet");
    expect(nightly).toMatch(/needs: harnesses\n\s+if: always\(\)\n\s+name: The harnesses made of their parts/);
    expect(nightly).toContain("pattern: verdicts-dom-*");
    expect(nightly).toContain("node scripts/verify-whole.mjs verdicts");
    const root = mkdtempSync(join(tmpdir(), "nightly-whole-"));
    try {
      const shards = (unmade: string[], passed = true) => {
        rmSync(join(root, "verdicts"), { recursive: true, force: true });
        PARTS.site.parts.forEach(({ part }: { part: string }, at: number) => {
          // Nightly uploads docs/*.json and docs/watch/, so its artifact is rooted at docs/.
          const shard = join(root, `verdicts/verdicts-dom-${at}`);
          mkdirSync(shard, { recursive: true });
          writeFileSync(join(shard, `site-check.part-${part}.json`), JSON.stringify({ passed: passed || at > 0, criteria: { [`by-${part}`]: passed || at > 0 }, unmade }));
        });
        return () => execFileSync(process.execPath, [resolve(repo, "scripts/verify-whole.mjs"), join(root, "verdicts")], { encoding: "utf8", stdio: "pipe" });
      };
      expect(shards([])()).toMatch(/ok {3}site, made of its \d+ parts/);
      expect(shards(["everyViewportIsClean"])).toThrow(/Command failed/);
      // A part that failed has failed its own shard; the whole does not say it again.
      expect(shards(["everyViewportIsClean"], false)()).not.toMatch(/FAIL/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
