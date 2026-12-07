import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Graview HQ feature:f-tool-schemas-strict-subset-markdown. A host that
 * lists the Software Factory starter (Graview Cloud does) reads it as
 * `@graview/core/starters/software-factory/software-factory.template.json`,
 * through the package's `exports`, rather than reaching into node_modules
 * by path. The one pattern covers a starter's views and add-ons too.
 */
const core = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const manifest = JSON.parse(readFileSync(join(core, "package.json"), "utf8")) as { exports: Record<string, unknown>; files: string[] };
// The package resolving its own name, as a host's require does once it is installed.
const require = createRequire(join(core, "package.json"));

describe("a host resolves a starter through the package's exports", () => {
  it("finds the Software Factory template by its package name", () => {
    const file = require.resolve("@graview/core/starters/software-factory/software-factory.template.json");
    expect(file).toBe(join(core, "starters/software-factory/software-factory.template.json"));
    expect((require("@graview/core/starters/software-factory/software-factory.template.json") as { id: string }).id).toBe("software-factory");
  });

  it("finds each add-on and its skill", () => {
    for (const addOn of ["workers", "dev-sync", "public-rules", "test-plans"]) {
      expect(require.resolve(`@graview/core/starters/software-factory/add-ons/${addOn}/add-on.json`)).toBe(join(core, `starters/software-factory/add-ons/${addOn}/add-on.json`));
      expect(require.resolve(`@graview/core/starters/software-factory/add-ons/${addOn}/SKILL.md`)).toBe(join(core, `starters/software-factory/add-ons/${addOn}/SKILL.md`));
    }
  });

  it("ships the starters folder the pattern reaches, at any depth", () => {
    // One pattern, `./starters/*`: Node's `*` spans slashes, so a starter's views and add-ons resolve as the add-ons above do.
    expect(manifest.exports["./starters/*"]).toBe("./starters/*");
    expect(manifest.files).toContain("starters");
  });
});
