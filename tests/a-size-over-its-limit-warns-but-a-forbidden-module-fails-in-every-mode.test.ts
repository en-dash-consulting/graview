import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { BUDGETS, budgetFailures, measureBudgets, NO_PAGE_CARRIES, OFFLINE_LEAVES_OUT } from "../scripts/lib/bundle-budget.mjs";

/**
 * A SIZE OVER ITS LIMIT WARNS, BUT A FORBIDDEN MODULE FAILS IN EVERY MODE.
 * The limits in `scripts/sizes.json` are only bytes: on a pull request that
 * is not a batch (`GRAVIEW_BUDGET=warn`) a size over one is a warning. What
 * guards a mistake is not a size, and a bundle that comes to carry what it
 * must not fails whatever the mode says. Each claim here adds the forbidden
 * thing to a real entry and measures it, so the guard is shown to fail, not
 * assumed to.
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
type Budget = { name: string; entry: string; minified: number; gzipped: number; lazyLacks?: string[] };
type Measured = { name: string; carries: string[]; defers: string[]; over: boolean };
const WARN = { GRAVIEW_BUDGET: "warn" };
const FAIL = { GRAVIEW_BUDGET: "fail" };
const quiet = () => {};
const failuresIn = (one: Measured, env: Record<string, string>) => budgetFailures(one, { env, warn: quiet }) as string[];
const budget = (name: string) => (BUDGETS as Budget[]).find((one) => one.name === name)!;

let offlineWithChecker: Measured;
let frameWithHub: Measured;
let everyFaceWaiting: Measured;
let frameTooSmall: Measured;
beforeAll(async () => {
  const offline = budget("the offline embed handed a compiled app, as one file");
  const frame = budget("a guest view in a frame");
  const every = budget("every face");
  [offlineWithChecker, frameWithHub, everyFaceWaiting, frameTooSmall] = (await measureBudgets(repo, [
    // The checker, which the offline embed leaves out (OFFLINE_LEAVES_OUT), imported outright; room in its bytes, so only the guard can fail it.
    { ...offline, entry: `${offline.entry}\nimport * as checker from "@graview/core/check"; globalThis.checker = checker;`, minified: 100_000_000, gzipped: 100_000_000 },
    // The universe, which no page carries (NO_PAGE_CARRIES), in a guest view's frame.
    { ...frame, entry: `${frame.entry}\nimport * as hub from "@graview/hub/runtime"; globalThis.hub = hub;`, minified: 100_000_000, gzipped: 100_000_000 },
    // The studio, which must load at once here, left in a chunk fetched later.
    { ...every, minified: 100_000_000, gzipped: 100_000_000, lazyLacks: ["@graview/studio"] },
    // Only its bytes over: a limit of a kilobyte.
    { ...frame, minified: 1_000, gzipped: 500 },
  ])) as Measured[];
}, 180_000);

describe("a bundle's guards, under either mode", () => {
  it("fails the offline embed that comes to carry the checker it leaves out, in warn mode and in fail mode", () => {
    expect(OFFLINE_LEAVES_OUT).toContain("core/src/check.ts");
    expect(offlineWithChecker.carries).toContain("core/src/check.ts");
    for (const env of [WARN, FAIL]) expect(failuresIn(offlineWithChecker, env).join("\n"), env.GRAVIEW_BUDGET).toMatch(/carries .*core\/src\/check\.ts.*, which it must not/);
  });

  it("fails a page that comes to carry what no page carries, in warn mode and in fail mode", () => {
    expect(NO_PAGE_CARRIES).toContain("@graview/hub");
    expect(frameWithHub.carries).toContain("@graview/hub");
    for (const env of [WARN, FAIL]) expect(failuresIn(frameWithHub, env).join("\n"), env.GRAVIEW_BUDGET).toMatch(/carries .*@graview\/hub.*, which it must not/);
  });

  it("fails a bundle that leaves what must load at once in a chunk fetched later, in warn mode and in fail mode", () => {
    expect(everyFaceWaiting.defers).toEqual(["@graview/studio"]);
    for (const env of [WARN, FAIL]) expect(failuresIn(everyFaceWaiting, env).join("\n"), env.GRAVIEW_BUDGET).toMatch(/leaves @graview\/studio in a chunk fetched later/);
  });

  it("only warns of bytes over a limit on a pull request, and fails them on the batch", () => {
    expect(frameTooSmall.carries).toEqual([]);
    expect(frameTooSmall.over).toBe(true);
    expect(failuresIn(frameTooSmall, WARN)).toEqual([]);
    expect(failuresIn(frameTooSmall, FAIL).join("\n")).toMatch(/a guest view in a frame is .* over its budget/);
  });
});
