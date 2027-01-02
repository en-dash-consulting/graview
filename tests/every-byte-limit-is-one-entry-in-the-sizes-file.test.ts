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
  bytesSaid,
  FIRST_LOAD,
  FIRST_LOAD_RULE,
  limitChanges,
  limitFrom,
  limitOf,
  readSizes,
  RULE,
  sizesTable,
  unsaidLimitChanges,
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
type Entry = { limit: Size; warnAt?: Size; reason: string; base: Size; measured: Size; previous: Size; raised?: { limit: Size; why: string; by: string } };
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
      // A limit past the rule's is its raise, said beside it, never a base written higher.
      if (entry.raised) for (const size of Object.keys(entry.limit) as (keyof Size)[]) expect(entry.raised.limit[size]!, name).toBeGreaterThanOrEqual(entry.limit[size]!);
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

  it("refuses a budget it measured with no entry: the release writes no limit", () => {
    expect(() => withMeasured(before, { "a new face": { minified: 200_000, gzipped: 50_000 } }, "0.4.21")).toThrow(/"a new face" has no entry in scripts\/sizes\.json: the release writes no limit/);
  });

  it("`--add` counts a budget that never had an entry from its size now, and adds only that", () => {
    const added = withAdded(before, { "every face": { minified: 9, gzipped: 9 }, "a new face": { minified: 200_000, gzipped: 50_000 } }, "0.4.21") as Sizes;
    expect(added.sizes["every face"]).toEqual(before.sizes["every face"]);
    expect([added.measured, added.previous]).toEqual(["0.4.20", "0.4.19"]);
    expect(added.sizes["a new face"]).toEqual({
      limit: { minified: 210_000, gzipped: 50_000 + 8 * 1024 },
      reason: "5% over its size at 0.4.21 minified, 8 KB over gzipped",
      base: { minified: 200_000, gzipped: 50_000 },
      measured: { minified: 200_000, gzipped: 50_000 },
      previous: { minified: 200_000, gzipped: 50_000 },
    });
  });

  it("`--add` refuses a name the file had at the merge base, so a limit deleted and added again is never reset unseen", () => {
    const deleted = { ...before, sizes: { "a guest view in a frame": before.sizes["a guest view in a frame"]! } };
    expect(() => withAdded(deleted, { "every face": { minified: 2_000, gzipped: 2_000 } }, "0.4.21", { before })).toThrow(/"every face" had an entry at the merge base: put it back/);
    expect(readFileSync(join(repo, "scripts/write-sizes.mjs"), "utf8")).toMatch(/withAdded\(sizes, measures, version, \{ before: atMergeBase\(\) \}\)/);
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

describe("a limit raised, or moved", () => {
  const entry = { limit: { minified: 10_000, gzipped: 5_000 }, reason: "8 KB over its size at 0.4.18", base: { minified: 1_808, gzipped: 0 }, measured: { minified: 1, gzipped: 1 }, previous: { minified: 1, gzipped: 1 } };
  const why = "The 0.4.22 batch carries the new lists, and there is nothing left to cut.";

  it("holds a budget to its raise where it has one, said beside the rule's limit with why and who approved it", () => {
    const raised = { ...entry, raised: { limit: { minified: 12_000, gzipped: 5_500 }, why, by: "the owner" } };
    expect(limitOf("every face", { sizes: { "every face": raised } })).toEqual({ minified: 12_000, gzipped: 5_500 });
    expect(limitOf("every face", { sizes: { "every face": entry } })).toEqual(entry.limit);
  });

  it("refuses a raise under the rule's limit, or without why, or without who approved it", () => {
    const dir = mkdtempSync(join(tmpdir(), "graview-raised-"));
    const read = (raised: unknown) => {
      const path = join(dir, `${Math.random()}.json`);
      writeFileSync(path, JSON.stringify({ sizes: { "every face": { ...entry, raised } } }));
      return () => readSizes(path);
    };
    try {
      expect(read({ limit: { minified: 9_000, gzipped: 5_500 }, why, by: "the owner" })).toThrow(/under the rule's 10000: a raise is never a lowering/);
      expect(read({ limit: { minified: 12_000, gzipped: 5_500 }, by: "the owner" })).toThrow(/raised with no reason/);
      expect(read({ limit: { minified: 12_000, gzipped: 5_500 }, why })).toThrow(/without saying who approved it/);
      expect(read({ limit: { minified: 12_000, gzipped: 5_500 }, why, by: "the owner" })).not.toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  const file = (sizes: Record<string, unknown>) => ({ sizes });
  const was = file({ "every face": entry, "a guest view in a frame": entry, "a host's bar alone": entry });

  it("finds every entry whose base, limit or raise moved, that is gone or that is new, and no measure the release writes", () => {
    const now = file({
      "every face": { ...entry, raised: { limit: { minified: 11_229, gzipped: 5_410 }, why, by: "the owner" } },
      "a guest view in a frame": { ...entry, measured: { minified: 7, gzipped: 7 } },
      "a new face": entry,
    });
    expect(limitChanges(was, now)).toEqual([
      { budget: "every face", kind: "changed", minified: 1_229, gzipped: 410, base: { minified: 0, gzipped: 0 }, said: ["1.2 KB", "0.4 KB gzipped"] },
      { budget: "a host's bar alone", kind: "removed", said: ["removed"] },
      { budget: "a new face", kind: "added", minified: 10_000, gzipped: 5_000, said: ["9.8 KB", "4.9 KB gzipped"] },
    ]);
    expect(limitChanges(null, now)).toEqual([]);
  });

  it("asks a base edited under a raise to say its bytes, though the limit it holds does not move", () => {
    const raised = { ...entry, raised: { limit: { minified: 20_000, gzipped: 9_000 }, why, by: "the owner" } };
    const [change] = limitChanges(file({ "every face": raised }), file({ "every face": { ...raised, base: { minified: 2_832, gzipped: 0 } } }));
    expect(change).toMatchObject({ kind: "changed", minified: 0, gzipped: 0, said: ["1.0 KB"] });
    expect(unsaidLimitChanges([change], ["`every face` is moved."])).toEqual([change]);
    expect(unsaidLimitChanges([change], ["`every face` is counted from 1.0 KB more."])).toEqual([]);
  });

  it("asks a budget renamed to say the old name removed and the new one's limit, so a rename never resets a limit unseen", () => {
    const renamed = file({ "a guest view in a frame": entry, "a host's bar alone": entry, "all the faces": { ...entry, base: { minified: 1, gzipped: 1 } } });
    const changes = limitChanges(was, renamed);
    expect(changes.map((one: { budget: string; kind: string }) => [one.budget, one.kind])).toEqual([["every face", "removed"], ["all the faces", "added"]]);
    // Naming the old one alone, with no bytes, is not enough: the empty list of bytes said no longer lets it pass.
    expect(unsaidLimitChanges(changes, ["`every face` is measured under another name."]).map((one: { budget: string }) => one.budget)).toEqual(["every face", "all the faces"]);
    expect(unsaidLimitChanges(changes, ["`every face` is removed, and `all the faces` is held to 9.8 KB (4.9 KB gzipped)."])).toEqual([]);
  });

  it("is said only by a changeset that names the entry, quoted, and says its bytes", () => {
    const change = { budget: "every face", kind: "changed", minified: 1_229, gzipped: 410, said: ["1.2 KB", "0.4 KB gzipped"] };
    expect(bytesSaid(change)).toEqual(["1.2 KB", "0.4 KB gzipped"]);
    expect(unsaidLimitChanges([change], ["`every face` carries 1.2 KB more (0.4 KB gzipped)."])).toEqual([]);
    expect(unsaidLimitChanges([change], ['"every face" carries 1.2 KB more (0.4 KB gzipped).'])).toEqual([]);
    expect(unsaidLimitChanges([change], ["`something` carries 1.2 KB more (0.4 KB gzipped)."])).toEqual([change]);
    expect(unsaidLimitChanges([change], ["`every face` carries 1.2 KB more."])).toEqual([change]);
  });

  it("never credits a shorter name with a longer one's words", () => {
    const change = { budget: "a hosted page", kind: "changed", minified: 1_229, gzipped: 0, said: ["1.2 KB"] };
    expect(unsaidLimitChanges([change], ["`a hosted page handed a compiled app` rises 1.2 KB."])).toEqual([change]);
    expect(unsaidLimitChanges([change], ["`a hosted page` rises 1.2 KB."])).toEqual([]);
  });

  it("is asked for by the changeset check on a pull request", () => {
    const check = readFileSync(join(repo, "scripts/require-changeset.mjs"), "utf8");
    expect(check).toContain("limitChanges(sizesAt(mergeBase), sizesHere)");
    expect(check).toContain("unsaidLimitChanges(");
    // Only a base that predates the file reads as no file; any other git failure fails.
    expect(check).toMatch(/does not exist in\|exists on disk, but not in/);
    expect(check).toContain("throw error;");
  });
});
