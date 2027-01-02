import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { BUDGET_ENTRY_NAMES } from "../scripts/lib/budget-delta.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { BASES, budgetFailures, withLimits } from "../scripts/lib/bundle-budget.mjs";
import {
  BASE_VERSION,
  FIRST_LOAD,
  FIRST_LOAD_RULE,
  limitFrom,
  limitOf,
  readSizes,
  RULE,
  sizesTable,
  withAdded,
  withMeasured,
  WORKER_LIMIT,
  WORKER_NAME,
  // @ts-expect-error — a plain .mjs module, without types.
} from "../scripts/lib/sizes.mjs";

/**
 * EVERY BYTE LIMIT IS ONE ENTRY IN THE SIZES FILE (`scripts/sizes.json`).
 * Each budget was raised by a file of its own, set at the size of the day,
 * so nearly any change went over and every batch wrote raises. Now a limit
 * is counted once from 0.4.18 — 5% over, or 8 KB if that is more; 2% for
 * what every visitor loads first; Cloud's own 3,000 KiB gzipped for its
 * worker — and stays put, and the release writes only what it measured.
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
type Size = { minified?: number; gzipped?: number };
type Entry = { limit: Size; warnAt?: Size; reason: string; base: Size; measured: Size; previous: Size };
type Sizes = { base: string; measured: string; previous: string; sizes: Record<string, Entry> };
const sizes = readSizes() as Sizes;

describe("the sizes file", () => {
  it("has one entry for every byte budget a test holds, and none for a budget nobody holds", () => {
    expect(Object.keys(sizes.sizes).sort()).toEqual([...(BUDGET_ENTRY_NAMES as string[])].sort());
  });

  it(`counts every limit from ${BASE_VERSION}: 5% over its size or 8 KB over if that is more, 2% for a hosted page's first load`, () => {
    expect(sizes.base).toBe("0.4.18");
    for (const [name, entry] of Object.entries(sizes.sizes)) {
      if (name === WORKER_NAME) continue;
      expect(entry.limit, name).toEqual(limitFrom(entry.base, FIRST_LOAD.includes(name) ? FIRST_LOAD_RULE : RULE));
      // A budget added later is counted from its size when it was added (`write-sizes.mjs --add`).
      expect(entry.reason, name).toMatch(/over its size at \d+\.\d+\.\d+/);
    }
    expect(limitFrom({ minified: 10_000, gzipped: 1_000_000 })).toEqual({ minified: 10_000 + 8 * 1024, gzipped: 1_050_000 });
    expect(limitFrom({ minified: 100_000 }, FIRST_LOAD_RULE)).toEqual({ minified: 102_000 });
  });

  it("holds Cloud's worker to Cloud's own limit: 3,000 KiB gzipped, with a warning from 2,800 KiB", () => {
    const worker = sizes.sizes[WORKER_NAME]!;
    expect(worker.limit).toEqual({ gzipped: 3_000 * 1024 });
    expect(worker.warnAt).toEqual({ gzipped: 2_800 * 1024 });
    expect(worker).toMatchObject(WORKER_LIMIT);
  });

  it("keeps each size beside the last release's, and names both versions", () => {
    expect(typeof sizes.measured).toBe("string");
    expect(typeof sizes.previous).toBe("string");
    for (const [name, entry] of Object.entries(sizes.sizes)) {
      expect(Number.isInteger(entry.measured.minified), name).toBe(true);
      expect(Number.isInteger(entry.previous.minified), name).toBe(true);
    }
    const table = sizesTable(sizes) as string;
    expect(table).toContain(`| Budget | ${sizes.previous} | ${sizes.measured} | Limit | Why |`);
    expect(table).toContain("| every face |");
  });

  it("is the only place a limit is kept: the raise files are gone", () => {
    expect(existsSync(join(repo, "scripts/budget-raises"))).toBe(false);
  });
});

describe("a release's measures", () => {
  const before: Sizes = {
    base: "0.4.18",
    measured: "0.4.20",
    previous: "0.4.19",
    sizes: {
      "every face": { limit: { minified: 1_050, gzipped: 9_192 }, reason: "5% over its size at 0.4.18 minified, 8 KB over gzipped", base: { minified: 1_000, gzipped: 1_000 }, measured: { minified: 1_010, gzipped: 1_001 }, previous: { minified: 1_005, gzipped: 1_000 } },
      "a guest view in a frame": { limit: { minified: 9_192, gzipped: 9_192 }, reason: "8 KB over its size at 0.4.18", base: { minified: 1_000, gzipped: 1_000 }, measured: { minified: 990, gzipped: 990 }, previous: { minified: 995, gzipped: 995 } },
    },
  };

  it("moves each size to `previous`, writes what it measured, and leaves every limit, base and reason where it was", () => {
    const next = withMeasured(before, { "every face": { minified: 1_040, gzipped: 1_020 } }, "0.4.21") as Sizes;
    expect([next.previous, next.measured, next.base]).toEqual(["0.4.20", "0.4.21", "0.4.18"]);
    const face = next.sizes["every face"]!;
    expect(face.previous).toEqual({ minified: 1_010, gzipped: 1_001 });
    expect(face.measured).toEqual({ minified: 1_040, gzipped: 1_020 });
    expect([face.limit, face.base, face.reason]).toEqual([before.sizes["every face"]!.limit, before.sizes["every face"]!.base, before.sizes["every face"]!.reason]);
    // An entry nothing measured is kept as it was.
    expect(next.sizes["a guest view in a frame"]).toEqual(before.sizes["a guest view in a frame"]);
  });

  it("counts a budget it measured with no entry from its size now, and `--add` adds only that", () => {
    const next = withMeasured(before, { "a new face": { minified: 200_000, gzipped: 50_000 } }, "0.4.21") as Sizes;
    expect(next.sizes["a new face"]).toEqual({
      limit: { minified: 210_000, gzipped: 50_000 + 8 * 1024 },
      reason: "5% over its size at 0.4.21 minified, 8 KB over gzipped",
      base: { minified: 200_000, gzipped: 50_000 },
      measured: { minified: 200_000, gzipped: 50_000 },
      previous: { minified: 200_000, gzipped: 50_000 },
    });
    const added = withAdded(before, { "every face": { minified: 9, gzipped: 9 }, "a new face": { minified: 200_000, gzipped: 50_000 } }, "0.4.21") as Sizes;
    expect(added.sizes["every face"]).toEqual(before.sizes["every face"]);
    expect([added.measured, added.previous]).toEqual(["0.4.20", "0.4.19"]);
    expect(Object.keys(added.sizes)).toContain("a new face");
  });

  it("is written by the release step, after the version is taken", () => {
    const prepare = readFileSync(join(repo, "scripts/release-prepare.mjs"), "utf8");
    expect(prepare).toMatch(/step\("node", \["scripts\/write-sizes\.mjs", "--version", version\]\)/);
    expect(prepare.indexOf(`step("node", ["scripts/write-sizes.mjs"`)).toBeGreaterThan(prepare.indexOf(`step("pnpm", ["exec", "changeset", "version"])`));
    expect(readFileSync(join(repo, "scripts/write-sizes.mjs"), "utf8")).toContain("withMeasured(");
    // And by the Version packages step, for a changeset merged outside a batch.
    expect(JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).scripts["version-packages"]).toMatch(/changeset version && .*node scripts\/write-sizes\.mjs/);
  });
});

describe("a limit that is not there", () => {
  const dir = mkdtempSync(join(tmpdir(), "graview-sizes-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  let count = 0;
  const written = (file: unknown) => {
    const path = join(dir, `sizes-${count++}.json`);
    writeFileSync(path, JSON.stringify(file));
    return () => readSizes(path);
  };

  it("fails a budget with no entry, naming the file", () => {
    expect(() => limitOf("every faces", sizes)).toThrow(/"every faces" has no limit in scripts\/sizes\.json/);
  });

  it("refuses an entry without a limit of whole bytes, or without a reason", () => {
    expect(written({ sizes: { "every face": { reason: "5% over its size at 0.4.18" } } })).toThrow(/"every face" has no limit/);
    expect(written({ sizes: { "every face": { limit: { minified: 1.5 }, reason: "5% over its size at 0.4.18" } } })).toThrow(/as a whole number of bytes/);
    expect(written({ sizes: { "every face": { limit: { minified: 1_000 } } } })).toThrow(/says no reason/);
  });

  it("fails a bundle entry whose limit is missing in warn mode too: it is a mistake, not a size", () => {
    const [face] = withLimits((BASES as { name: string }[]).filter((one) => one.name === "every face"), { sizes: {} }) as { name: string; noLimit: string }[];
    expect(face!.noLimit).toMatch(/has no limit/);
    const measured = { name: face!.name, minified: 1, gzipped: 1, budget: {}, carries: [], defers: [], noLimit: face!.noLimit };
    for (const GRAVIEW_BUDGET of ["warn", "fail"]) expect(budgetFailures(measured, { env: { GRAVIEW_BUDGET }, warn: () => {} })).toEqual([face!.noLimit]);
  });
});

describe("Cloud's worker, held gzipped alone", () => {
  it("is said past where its warning starts, not over its budget, and its summary and a build's report read its gzipped limit", async () => {
    // @ts-expect-error — a plain .mjs module, without types.
    const { oversMarkdown, warnPast } = await import("../scripts/lib/budget-mode.mjs");
    // @ts-expect-error — a plain .mjs module, without types.
    const { budgetDeltas, deltaMarkdown } = await import("../scripts/lib/budget-delta.mjs");
    const said: { name: string; minified: number; gzipped: number; budget: Size; level?: string; over: Size }[] = [];
    const measure = { name: WORKER_NAME, minified: 9_000_000, gzipped: 2_900 * 1024 };
    expect(warnPast(measure, WORKER_LIMIT.warnAt, { env: {}, warn: (one: (typeof said)[number]) => said.push(one) })).toBe(true);
    expect(said[0]!.level).toBe("where its warning starts");
    const summary = oversMarkdown(said) as string;
    expect(summary).not.toContain("NaN");
    expect(summary).toContain("2,867,200 gzipped");
    const row = { name: WORKER_NAME, holds: "one bundle, gzipped", minified: 9_000_000, gzipped: 3_200_000, upFront: null, later: null, budget: { minified: null, gzipped: 3_072_000 } };
    expect(deltaMarkdown(budgetDeltas([row], [row])) as string).toContain("3,200,000 / 3,072,000 gzipped **over**");
  });
});
