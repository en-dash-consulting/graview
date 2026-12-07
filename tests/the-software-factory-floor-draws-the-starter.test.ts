import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mergeAddOn, readAddOn } from "../packages/core/src/scaffold/add-on.js";
import { view } from "../packages/guest/src/cli.js";

/**
 * THE SOFTWARE FACTORY'S FLOOR. The starter's home view
 * (`packages/core/starters/software-factory/views/software-factory/floor.js`)
 * is what a project made from it opens on, and what graview.dev's landing
 * page draws. Run here as `graview view check` runs it in the project:
 * headless, with no network, over the starter's own examples, every control
 * it drew pressed; and again once the workers add-on is taken, when its
 * leases are handed to it and a robot stands lit at each crate held.
 */
const STARTER = resolve(import.meta.dirname, "../packages/core/starters/software-factory");
const template = JSON.parse(readFileSync(resolve(STARTER, "software-factory.template.json"), "utf8")) as {
  document: Record<string, unknown>;
  seed: { nodes: { id: string; kind: string }[]; edges: unknown[] };
  views: { name: string; attach: string; reads: { kinds: string[] } }[];
};
const floor = resolve(STARTER, "views/software-factory/floor.js");

let scratch: string;
beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), "graview-floor-"));
});
afterEach(() => rmSync(scratch, { recursive: true, force: true }));

async function check(document: unknown, seed: unknown, manifest: unknown): Promise<{ code: number; said: string }> {
  writeFileSync(join(scratch, "app.json"), JSON.stringify(document));
  writeFileSync(join(scratch, "seed.json"), JSON.stringify(seed));
  writeFileSync(join(scratch, "manifest.json"), JSON.stringify(manifest));
  const chunks: string[] = [];
  const spy = vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    chunks.push(String(chunk));
    return true;
  });
  try {
    const code = await view(["check", floor, "--app", join(scratch, "app.json"), "--manifest", join(scratch, "manifest.json"), "--seed", join(scratch, "seed.json")]);
    return { code, said: chunks.join("") };
  } finally {
    spy.mockRestore();
  }
}

describe("the Software Factory's floor", () => {
  it("is the starter's one view, of its home, reading only the starter's kinds", () => {
    expect(template.views.map((one) => [one.name, one.attach])).toEqual([["floor", "home"]]);
    expect(template.views[0]!.reads.kinds).toEqual(["request", "feature", "release", "brief", "job", "job-run"]);
    // A worker view is one plain script: nothing to bring in from elsewhere, and nothing handed out.
    expect(readFileSync(floor, "utf8")).not.toMatch(/\b(import|export)\b/);
  });

  it("draws the starter's examples, and every record it draws opens that record", async () => {
    const { code, said } = await check(template.document, { nodes: template.seed.nodes, edges: template.seed.edges }, template.views[0]);
    expect(said).toContain("every one does what it says");
    expect(said).toMatch(/The factory floor: \d+ open requests in the hopper/);
    expect(code).toBe(0);
  });

  it("draws nothing amiss on an empty floor", async () => {
    const { code, said } = await check(template.document, { nodes: [], edges: [] }, template.views[0]);
    expect(said).toContain("The factory floor: 0 open requests");
    expect(code).toBe(0);
  });

  it("stands a lit robot at each crate a worker holds, once the workers add-on is taken", async () => {
    const workers = readAddOn(JSON.parse(readFileSync(resolve(STARTER, "add-ons/workers/add-on.json"), "utf8")));
    if (!workers.ok) throw new Error(workers.problems.join("; "));
    const merged = mergeAddOn(template.document, workers.addOn);
    if (!merged.ok) throw new Error(merged.problems.join("; "));
    const until = new Date(Date.now() + 3_600_000).toISOString();
    const lease = { id: "lease-shared-folders", kind: "lease", resource: "feature-shared-folders", holder: "builder", expiresAt: until, purpose: "Building the screens" };
    const manifest = { ...template.views[0], reads: { ...template.views[0]!.reads, kinds: [...template.views[0]!.reads.kinds, ...(workers.addOn.views?.["floor"]?.reads?.kinds ?? [])] } };
    const { code, said } = await check(merged.document, { nodes: [...template.seed.nodes, lease], edges: template.seed.edges }, manifest);
    expect(manifest.reads.kinds).toContain("lease");
    expect(said).toContain("1 crate held by a worker");
    expect(code).toBe(0);
  });
});
