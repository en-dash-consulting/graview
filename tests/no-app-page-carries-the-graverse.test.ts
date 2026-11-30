import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * NO APP'S PAGE CARRIES THE GRAVERSE (Graview HQ feature:f-graverse-page).
 * The Graverse page is the local hub's, and `three` is its drawing's alone.
 * An app's page is whatever `@graview/embed` reaches, so nothing in that
 * closure may name either: not as a dependency, and not as an import in
 * its sources. The bundle budgets hold the same of every measured page
 * (`NO_PAGE_CARRIES`); this holds it of the packages themselves.
 */

const repo = resolve(__dirname, "..");
const FORBIDDEN = ["@graview/graverse", "three"];

interface Manifest {
  readonly name: string;
  readonly dependencies?: Record<string, string>;
  readonly peerDependencies?: Record<string, string>;
  readonly optionalDependencies?: Record<string, string>;
}

const manifests = new Map<string, { readonly dir: string; readonly manifest: Manifest }>();
for (const dir of readdirSync(join(repo, "packages"))) {
  const manifest = JSON.parse(readFileSync(join(repo, "packages", dir, "package.json"), "utf8")) as Manifest;
  manifests.set(manifest.name, { dir, manifest });
}

/** Every workspace package a package reaches at run time, itself included. */
function closureOf(name: string): Set<string> {
  const seen = new Set<string>();
  const walk = (one: string) => {
    if (seen.has(one)) return;
    seen.add(one);
    const found = manifests.get(one);
    if (!found) return;
    const { dependencies = {}, peerDependencies = {}, optionalDependencies = {} } = found.manifest;
    for (const next of Object.keys({ ...dependencies, ...peerDependencies, ...optionalDependencies })) walk(next);
  };
  walk(name);
  return seen;
}

function sourcesOf(dir: string): string[] {
  const out: string[] = [];
  const walk = (at: string) => {
    for (const entry of readdirSync(at)) {
      const path = join(at, entry);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx|js|mjs)$/.test(entry)) out.push(path);
    }
  };
  walk(join(repo, "packages", dir, "src"));
  return out;
}

describe("no app's page carries the Graverse", () => {
  const closure = closureOf("@graview/embed");

  it("nothing the embed depends on imports @graview/graverse or three", () => {
    // Every package an app's page reaches, and every third-party name it reaches.
    expect(closure.has("@graview/embed")).toBe(true);
    expect(closure.has("@graview/core")).toBe(true);
    for (const forbidden of FORBIDDEN) expect([...closure].filter((name) => name === forbidden), `${forbidden} is in the embed's dependencies`).toEqual([]);
    const importing: string[] = [];
    for (const name of closure) {
      const found = manifests.get(name);
      if (!found) continue;
      for (const file of sourcesOf(found.dir)) {
        const text = readFileSync(file, "utf8");
        for (const forbidden of FORBIDDEN) {
          const named = new RegExp(`(?:from\\s+|import\\s*\\(\\s*|import\\s+)["']${forbidden.replace("/", "\\/")}(?:/[^"']*)?["']`);
          if (named.test(text)) importing.push(`${file.slice(repo.length + 1)} imports ${forbidden}`);
        }
      }
    }
    expect(importing).toEqual([]);
  });

  it("the Graverse's main entry names three only through the lazy drawing", () => {
    const main = readFileSync(join(repo, "packages/graverse/src/index.ts"), "utf8");
    expect(main).not.toMatch(/from\s+["']three["']/);
    expect(main).toMatch(/import\(\s*["']\.\/space\.js["']\s*\)/);
    // Only the drawing imports three.
    const importers = sourcesOf("graverse").filter((file) => /from\s+["']three["']/.test(readFileSync(file, "utf8")));
    expect(importers.map((file) => file.slice(repo.length + 1))).toEqual(["packages/graverse/src/space.ts"]);
  });
});
