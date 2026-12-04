import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { BUDGETS, budgetFailures, measureBudgets, OFFLINE_LEAVES_OUT } from "../scripts/lib/bundle-budget.mjs";

/**
 * THE OFFLINE EMBED CARRIES ONLY WHAT A READER SEES (Graview HQ
 * feature:f-embed-smaller-offline-entry). Graview Cloud ships an app as one
 * HTML file: the embed mounted from a seed, the app its server compiled
 * handed in, no model, bundled without splitting — so every door the embed
 * has is in the file. `@graview/embed/offline` lends the frame its faces and
 * nothing else, and this walks it built that way, module by module.
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const NAME = "the offline embed handed a compiled app, as one file";
type Budget = { name: string; entry: string; minified: number; gzipped: number; split?: boolean; lacks?: string[]; lacksModules?: string[] };
type Measured = { name: string; minified: number; gzipped: number; chunks: number; carries: string[]; over: boolean; guarded: boolean };

const offline = (BUDGETS as Budget[]).find((one) => one.name === NAME)!;
/* `@graview/embed` built the same way, held to nothing but the same list: what the offline entry leaves out, it carries. */
const whole: Budget = { ...offline, name: "the whole embed, as one file", entry: offline.entry.replace(`"@graview/embed/offline"`, `"@graview/embed"`), minified: 10_000_000, gzipped: 10_000_000 };

/*
 * A HOST THAT HANDS A VIEW IN A FRAME: Cloud's shell registers one with
 * `guestView` (`@graview/guest/host`), as the hosted page does; the embed
 * draws worker views itself.
 */
const framing: Budget = {
  ...offline,
  name: "the offline embed with a view in a frame, as one file",
  entry: offline.entry.replace(`globalThis.a = [mount, appFrom];`, `import { guestView } from "@graview/guest/host"; globalThis.a = [mount, appFrom, guestView];`),
  minified: 10_000_000,
  gzipped: 10_000_000,
};

/** What a reader sees: every face, a worker view and a frame view, a list and the declared lenses, and the app read from what its host compiled. */
const DRAWS = [
  "embed/src/scene-face.tsx",
  "embed/src/pages-content.tsx",
  "embed/src/picture-face.tsx",
  "guest/src/host/worker.ts",
  "guest/src/host/frame.ts",
  "pages/src/page-list.tsx",
  "primitives/src/declared-lenses.tsx",
  "core/src/document/compiled.ts",
];

let measured: Promise<Measured[]> | undefined;
const both = () => (measured ??= measureBudgets(repo, [offline, whole]) as Promise<Measured[]>);

describe("the offline embed, built as one file", () => {
  it("is one file, measured unsplit, and named in the package's exports", () => {
    expect(offline.split).toBe(false);
    expect(offline.entry).toContain(`from "@graview/embed/offline"`);
    expect(offline.entry).toContain(`from "@graview/core/compiled"`);
    const manifest = JSON.parse(readFileSync(resolve(repo, "packages/embed/package.json"), "utf8")) as { exports: Record<string, { default: string }> };
    expect(manifest.exports["./offline"]?.default).toBe("./dist/offline.js");
  });

  it("names only modules that exist, so no claim is about a file that is not there", () => {
    expect(OFFLINE_LEAVES_OUT.length).toBeGreaterThan(20);
    expect((OFFLINE_LEAVES_OUT as string[]).filter((module) => !existsSync(resolve(repo, "packages", module)))).toEqual([]);
    expect(DRAWS.filter((module) => !existsSync(resolve(repo, "packages", module)))).toEqual([]);
  });

  it("carries no document compiler or checker, no AI desk, seat, inline AI or composer, and no agent tool surface, where the whole embed carries every one", async () => {
    const [off, all] = await both();
    expect(off.chunks).toBe(1);
    // What it must not carry fails everywhere, on a pull request too; its bytes over only warn there (`budget-mode.mjs`).
    expect(off.carries).toEqual([]);
    expect(budgetFailures(off)).toEqual([]);
    // The claim can fail: the whole embed, built the same way, carries the studio and every module named.
    expect(all.carries).toEqual(["@graview/studio", ...OFFLINE_LEAVES_OUT]);
  }, 180_000);

  it("still draws every face, worker and frame views and lists, from the app its host compiled, and a view in a frame brings none of what it leaves out", async () => {
    const [framed, drawn] = (await measureBudgets(repo, [framing, { ...framing, lacks: [], lacksModules: DRAWS }])) as Measured[];
    expect(framed!.carries).toEqual([]);
    // Each module a reader's page draws with is in the file: held to lacking them, the same build fails on every one.
    expect(drawn!.carries).toEqual(DRAWS);
  }, 180_000);

  it("is under two thirds of the whole embed built the same way", async () => {
    const [off, all] = await both();
    expect(off.minified).toBeLessThan(all.minified * (2 / 3));
    expect(off.gzipped).toBeLessThan(all.gzipped * (2 / 3));
  }, 180_000);
});
