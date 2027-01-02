import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { bundleEntry, bundleWorker, IMPORT_BUDGET, leastOf, measureAgainst, REFERENCE, RUNNER_SPREAD, WORKER_BUDGET, WORKER_LEAVES_OUT } from "../scripts/lib/import-cost.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { holdBytes, warnPast } from "../scripts/lib/budget-mode.mjs";

/**
 * IMPORTING THE FRAMEWORK COSTS LITTLE (Roadmap f-smaller-worker). A Worker's
 * cold isolate runs every module's top level before it answers its first
 * request, so a framework entry that builds its zod schemas, tables and
 * templates at import makes every cold start pay for them. Cloud's own limit
 * is its startup, one second, and production starts in about 238 ms; the
 * budgets here are far inside that, a tripwire for a module that starts doing
 * its work at import again rather than a limit Cloud would meet. Each entry
 * Graview Cloud's worker imports is bundled as wrangler bundles it and loaded
 * in a fresh Node process, and its CPU (not wall time; the least of several
 * loads) is held to a budget (`scripts/lib/import-cost.mjs`). `node
 * scripts/import-cost.mjs --bundled --profile <entry>` says where the time goes.
 *
 * WHAT IT HOLDS ON A SHARED RUNNER. A budget is milliseconds on the machine
 * it was set on. Each load is taken turn about with a load of a fixed
 * reference (the whole of zod), and the least of each kept: a busy neighbor
 * only ever adds CPU, so the least is the load it touched least, and the
 * entry's is said in the budgets' machine's milliseconds by how much slower
 * the reference's least was. An entry may then come to `RUNNER_SPREAD` (1.25)
 * of its budget, because a runner does not run every module's top level at
 * the reference's ratio (CI read two entries 15% heavier than a Mac did). A
 * module that builds its schemas at import again costs 2.5 to 3 times its
 * budget in every load, the least included, and fails here on any machine —
 * but for `@graview/ship/runtime`, whose budget sits at 1.25 of its cost and
 * catches growth of about 18 ms or more (its bytes are held by the byte
 * budget; `import-cost.mjs` says why).
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const budget = IMPORT_BUDGET as Record<string, number>;
type Bundle = { file: string; bytes: number; gzipped: number; zod: number; classicZod: number; modules: string[]; fetched: string[] };
type Measured = { scaled: number; cpu: number; factor: number; samples: { cpu: number; ref: number }[] };

let dir: string;
let worker: Bundle;
let reference: Bundle;
const bundles = new Map<string, Bundle>();
beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "graview-import-cost-"));
  reference = (await bundleEntry(REFERENCE, dir)) as Bundle;
  worker = (await bundleWorker(dir)) as Bundle;
  for (const entry of Object.keys(budget)) bundles.set(entry, (await bundleEntry(entry, dir)) as Bundle);
}, 120_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("importing the framework", () => {
  it(`the names Cloud's worker imports load together in under ${WORKER_BUDGET.cpu} ms of CPU`, () => {
    const { scaled, cpu, factor } = measureAgainst(worker.file, reference.file, 5) as Measured;
    expect(scaled, `${cpu.toFixed(1)} ms here, this machine ${factor.toFixed(2)}x the budgets'`).toBeLessThanOrEqual(WORKER_BUDGET.cpu * RUNNER_SPREAD);
  }, 60_000);

  it(`the names Cloud's worker imports come to at most ${WORKER_BUDGET.gzipped / 1024} KiB gzipped, warned of past ${WORKER_BUDGET.warnAt.gzipped / 1024}, at most ${WORKER_BUDGET.zod / 1000} KB of it zod's`, () => {
    // Cloud's own limit on its worker (scripts/sizes.json): past where its warning starts, a warning everywhere; past the limit, a warning on a pull request that is not a batch, a failure on the batch. zod's share is held everywhere.
    warnPast({ name: "Cloud's worker", minified: worker.bytes, gzipped: worker.gzipped }, WORKER_BUDGET.warnAt);
    expect(holdBytes({ name: "Cloud's worker", minified: worker.bytes, gzipped: worker.gzipped, budget: { gzipped: WORKER_BUDGET.gzipped } })).toEqual([]);
    expect(worker.zod, `${Math.round(worker.zod / 1024)} KB of zod`).toBeLessThanOrEqual(WORKER_BUDGET.zod);
  });

  it("the names Cloud's worker imports carry none of classic zod: the framework's own shapes, a template's among them, are built with zod/mini", () => {
    // One classic schema the worker reaches keeps classic zod's methods and the JSON Schema writer each classic schema carries: some 66 KB minified, 19 KB gzipped.
    expect(worker.classicZod, `${worker.classicZod} bytes of classic zod`).toBe(0);
    // And the measure sees zod at all.
    expect(worker.zod).toBeGreaterThan(0);
  });

  it("the names Cloud's worker imports carry none of the storage port, its migration jobs and windows, SQLite's adapter, the door to a host's own kinds, or a kind read a page at a time", () => {
    const leavesOut = WORKER_LEAVES_OUT as string[];
    // Each one named is built, so the claim can fail.
    for (const module of leavesOut) expect(existsSync(join(repo, "packages", module)), `packages/${module} is built`).toBe(true);
    const carried = worker.modules.filter((module) => leavesOut.some((out) => (out.endsWith("/") ? module.startsWith(out) : module === out)));
    expect(carried).toEqual([]);
    // And the measure sees modules at all: the store is in it.
    expect(worker.modules).toContain("core/dist/store.js");
  });

  /*
   * A Worker ships as one file, so an `import()` in it fetches nothing, and
   * esbuild wraps the fetched module and every module it reaches in a lazy
   * initializer whose bytes the Worker carries: about 8 KB before the seat's
   * parts and the compiler came to be imported up front under `workerd`
   * (`#graview-tools/tool-parts`, `#graview-tools/conversation-parts`,
   * `#graview-tools/model-parts`, `#graview-core/compiler`). A page still fetches
   * them. A site here that is not named below fails by name; one named that
   * is gone fails too, so the list stays what the worker makes.
   */
  it("the names Cloud's worker imports fetch with import() only at the sites named here: none in the seat's tools or the compiled app, where workerd imports each part up front", () => {
    expect(worker.fetched).toEqual([
      "packages/guest/dist/headless/index.js -> packages/core/dist/describe.js",
      "packages/guest/dist/headless/index.js -> packages/guest/dist/audit/index.js",
      "packages/guest/dist/headless/index.js -> packages/guest/dist/host/computed.js",
      "packages/guest/dist/host/session.js -> packages/guest/dist/host/links.js",
      "packages/ship/dist/remote.js -> packages/ship/dist/remote-typing.js",
      // Cloud's own (the fixture's `lazily`), of entries it also imports up front.
      "scripts/fixtures/cloud-worker-imports.mjs -> packages/core/dist/describe.js",
      "scripts/fixtures/cloud-worker-imports.mjs -> packages/core/dist/revisions.js",
    ]);
  });

  // That a page still fetches them is held by the pages' budgets (`a-hosted-page-keeps-to-its-budget.test.ts`, `the-embed-keeps-to-its-budget.test.ts`).
  it("each package's own imports fetch their parts by default and import the same parts up front only under workerd", () => {
    const own = ["core", "tools"].flatMap((dir) => {
      const manifest = JSON.parse(readFileSync(join(repo, "packages", dir, "package.json"), "utf8")) as { imports?: Record<string, Record<string, string>> };
      return Object.entries(manifest.imports ?? {}).map(([specifier, targets]) => ({ dir, specifier, targets }));
    });
    expect(own.map((one) => one.specifier).sort()).toEqual(["#graview-core/compiler", "#graview-tools/conversation-parts", "#graview-tools/model-parts", "#graview-tools/tool-parts"]);
    const source = (dir: string, target: string) => readFileSync(join(repo, "packages", dir, target.replace(/^\.\/dist\//, "src/").replace(/\.js$/, ".ts")), "utf8");
    const named = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map((match) => match[1]).sort();
    for (const { dir, specifier, targets } of own) {
      // A page and Node take `default`, which fetches; only workerd takes the half that imports.
      expect(Object.keys(targets), specifier).toEqual(["types", "workerd", "default"]);
      const lazy = source(dir, targets["default"]!);
      const eager = source(dir, targets["workerd"]!);
      expect(named(eager, /^export const (\w+)/gm), specifier).toEqual(named(lazy, /^export const (\w+)/gm));
      expect(named(eager, /^import \* as \w+ from "([^"]+)"/gm), specifier).toEqual([...new Set(named(lazy, /(?<!typeof )\bimport\("([^"]+)"\)/g))]);
      expect(eager, specifier).not.toMatch(/\bimport\(/);
    }
  });

  it("a view's manifest is judged on a server with none of the React or the view host a page registers views with: @graview/guest/host/manifest, which Cloud's worker imports lazily and a bundler then keeps whole", () => {
    const carried = bundles.get("@graview/guest/host/manifest")!.modules;
    // Every guest module it carries reaches neither React nor @graview/react, read from what each built module imports, so a new one that does fails here by name.
    const drawing = carried.filter((module) => module.startsWith("guest/dist/") && /from "(react|react-dom|react\/jsx-runtime|@graview\/react[^"]*)"/.test(readFileSync(join(repo, "packages", module), "utf8")));
    expect(drawing).toEqual([]);
    // Nor the view's runtime a page hands its worker, nor the view host and the deck.
    for (const module of ["guest/dist/host/view-runtime.generated.js", "guest/dist/host/view.js", "guest/dist/host/present.js", "guest/dist/host/worker-react.js"]) {
      expect(existsSync(join(repo, "packages", module)), `packages/${module} is built`).toBe(true);
      expect(carried).not.toContain(module);
    }
    // And the measure sees the checks at all.
    expect(carried).toContain("guest/dist/host/manifest.js");
  });

  it("each entry Cloud's worker imports starts within its budget of CPU, far inside Cloud's one-second startup: the least of five loads beside the reference, and of nine more where that is over", () => {
    const over: string[] = [];
    for (const [entry, most] of Object.entries(budget)) {
      const file = bundles.get(entry)!.file;
      // Where five loads all met a busy neighbor, nine more are pooled with them; an entry that is really over is over in every one.
      let measured = measureAgainst(file, reference.file, 5) as Measured;
      if (measured.scaled > most * RUNNER_SPREAD) measured = leastOf([...measured.samples, ...(measureAgainst(file, reference.file, 9) as Measured).samples]) as Measured;
      const { scaled, cpu, factor } = measured;
      if (scaled > most * RUNNER_SPREAD) over.push(`${entry}: ${cpu.toFixed(1)} ms here, ${scaled.toFixed(1)} ms on the budgets' machine (this one ${factor.toFixed(2)}x), budget ${most} ms within ${RUNNER_SPREAD}x`);
    }
    expect(over).toEqual([]);
  }, 120_000);

  it("reading the document format brings in only the zod it calls: @graview/core/document carries under 260 KB of it", () => {
    const zod = bundles.get("@graview/core/document")!.zod;
    expect(zod, `${Math.round(zod / 1024)} KB of zod`).toBeLessThanOrEqual(260_000);
  });

  it('no framework module imports zod\'s `z` by name, which makes a bundler keep all of zod; it is `import * as z from "zod"`, and only the main entry re-exports `z` for a product', () => {
    const named: string[] = [];
    const walk = (at: string) => {
      for (const name of readdirSync(at)) {
        const path = join(at, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.tsx?$/.test(name) && !name.endsWith(".d.ts")) {
          const text = readFileSync(path, "utf8");
          if (/^import \{[^}]*\bz\b[^}]*\} from "zod";/m.test(text)) named.push(relative(repo, path));
        }
      }
    };
    for (const pkg of readdirSync(join(repo, "packages"))) {
      const src = join(repo, "packages", pkg, "src");
      try {
        walk(src);
      } catch {
        // a package without src/
      }
    }
    expect(named).toEqual([]);
  });
});
