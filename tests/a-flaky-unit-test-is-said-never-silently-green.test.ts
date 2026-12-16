import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { annotation, excuseFor, failedIn, FLAKE_NODES, FLAKE_SHARDS, flakeArtifactNames, flakesOf, passedIn, readExcuses, repeated, rerunCleared, summaryOf } from "../scripts/lib/flakes.mjs";
import { readFileSync } from "node:fs";

/**
 * A FLAKY UNIT TEST IS SAID, NEVER SILENTLY GREEN (Graview HQ
 * f-factory-main-stays-green). CI reruns a failed test file once
 * (`scripts/test-rerun-once.mjs`); a test that failed and then passed is a
 * flake, said as an annotation, a summary line and an entry in the run's
 * flake list, and a file that flakes in two runs within a week fails outright
 * unless `tests/flakes.json` excuses it with a reason.
 */
type Flake = { file: string; test: string; at: string; run: string };
const root = "/repo";
const report = (files: { name: string; status: string; tests?: [string, string][] }[]) => ({
  testResults: files.map((one) => ({ name: `${root}/${one.name}`, status: one.status, assertionResults: (one.tests ?? []).map(([fullName, status]) => ({ fullName, status })) })),
});
const now = new Date("2026-12-16T12:00:00Z");

describe("a flaky unit test", () => {
  it("is each test that failed in a file its rerun passed, and a file that failed again is no flake", () => {
    const first = failedIn(
      report([
        { name: "a.test.ts", status: "failed", tests: [["sends a hook", "failed"], ["lists acts", "passed"]] },
        { name: "b.test.ts", status: "failed", tests: [["sweeps rota", "failed"]] },
        { name: "c.test.ts", status: "passed", tests: [["fine", "passed"]] },
        { name: "d.test.ts", status: "failed" },
      ]),
      root,
    );
    expect(first).toEqual([
      { file: "a.test.ts", tests: ["sends a hook"] },
      { file: "b.test.ts", tests: ["sweeps rota"] },
      { file: "d.test.ts", tests: ["(the file)"] },
    ]);
    const rerun = report([{ name: "a.test.ts", status: "passed" }, { name: "b.test.ts", status: "failed", tests: [["sweeps rota", "failed"]] }, { name: "d.test.ts", status: "passed" }]);
    expect(flakesOf(first, passedIn(rerun, root), now.toISOString(), "9.1").map((one: Flake) => [one.file, one.test])).toEqual([
      ["a.test.ts", "sends a hook"],
      ["d.test.ts", "(the file)"],
    ]);
    // A rerun that ran nothing passed nothing: no flake, and still failing.
    expect(flakesOf(first, passedIn(report([]), root), now.toISOString(), "9.1")).toEqual([]);
    expect(flakesOf(first, passedIn(undefined, root), now.toISOString(), "9.1")).toEqual([]);
  });

  it("is let pass only by a rerun that exited 0, erred nowhere outside a test, and ran and passed every file that failed", () => {
    const first = [{ file: "a.test.ts", tests: ["x"] }];
    const passed = new Set(["a.test.ts"]);
    expect(rerunCleared({ firstUnhandled: 0, rerunStatus: 0, rerunUnhandled: 0, first, rerunPassed: passed })).toEqual({ cleared: true });
    expect(rerunCleared({ firstUnhandled: 1, rerunStatus: 0, rerunUnhandled: 0, first, rerunPassed: passed }).cleared).toBe(false);
    expect(rerunCleared({ firstUnhandled: 0, rerunStatus: 1, rerunUnhandled: 0, first, rerunPassed: passed }).cleared).toBe(false);
    expect(rerunCleared({ firstUnhandled: 0, rerunStatus: 0, rerunUnhandled: 2, first, rerunPassed: passed }).cleared).toBe(false);
    expect(rerunCleared({ firstUnhandled: 0, rerunStatus: 0, rerunUnhandled: 0, first, rerunPassed: new Set() })).toEqual({ cleared: false, why: "failed again on the rerun, or did not run in it: a.test.ts" });
  });

  it("is read back by the artifact names ci.yml's test job uploads, for every node, shard and attempt", () => {
    const ci = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
    expect(ci).toContain("name: flakes-node${{ matrix.node }}-${{ matrix.shard }}-${{ github.run_attempt }}");
    const test = ci.slice(ci.indexOf("\n  test:"), ci.indexOf("\n  packages:"));
    expect(test).toContain(`node: [${FLAKE_NODES.join(", ")}]`);
    expect(test).toContain(`shard: [${Array.from({ length: FLAKE_SHARDS }, (_, n) => n + 1).join(", ")}]`);
    expect(test).toContain(`--shard=\${{ matrix.shard }}/${FLAKE_SHARDS}`);
    expect(flakeArtifactNames()).toContain("flakes-node24-3-1");
  });

  it("is said as a warning on its file, with the characters GitHub's commands reserve escaped", () => {
    expect(annotation("warning", { file: "tests/a.test.ts", title: "Flaky test" }, "a, b: 50%\nnext")).toBe("::warning file=tests/a.test.ts,title=Flaky test::a, b: 50%25%0Anext");
  });

  it("fails its file outright on its second run within a week, counting a run's two node shards once", () => {
    const flake = { file: "a.test.ts", test: "sends a hook", at: now.toISOString(), run: "9.1" };
    const sameRun = { ...flake, at: now.toISOString(), run: "9.1" };
    const lastWeek = { ...flake, at: "2026-12-12T08:00:00Z", run: "7.1" };
    const tooOld = { ...flake, at: "2026-12-08T08:00:00Z", run: "3.1" };
    expect(repeated([flake], [], [], now)).toEqual([]);
    expect(repeated([flake], [sameRun], [], now)).toEqual([]);
    expect(repeated([flake], [tooOld], [], now)).toEqual([]);
    expect(repeated([flake], [lastWeek], [], now)).toEqual([{ file: "a.test.ts", runs: ["7.1", "9.1"], tests: ["sends a hook"] }]);
    // Another file's flakes are not this one's.
    expect(repeated([flake], [{ ...lastWeek, file: "b.test.ts" }], [], now)).toEqual([]);
  });

  it("is let pass on its rerun again only when tests/flakes.json excuses it with a reason", () => {
    const flake = { file: "a.test.ts", test: "sends a hook", at: now.toISOString(), run: "9.1" };
    const lastWeek = { ...flake, at: "2026-12-12T08:00:00Z", run: "7.1" };
    expect(repeated([flake], [lastWeek], [{ file: "a.test.ts", reason: "the receiver is slow on a loaded runner, and a fix is under way" }], now)).toEqual([]);
    expect(repeated([flake], [lastWeek], [{ file: "a.test.ts", test: "sends a hook", reason: "known" }], now)).toEqual([]);
    expect(repeated([flake], [lastWeek], [{ file: "a.test.ts", test: "another test", reason: "known" }], now)).toHaveLength(1);
    expect(repeated([flake], [lastWeek], [{ file: "a.test.ts", reason: " " }], now)).toHaveLength(1);
    expect(repeated([flake], [lastWeek], [{ file: "a.test.ts" }], now)).toHaveLength(1);
    expect(excuseFor(flake, [{ file: "a.test.ts", reason: "known" }])).toBeTruthy();
  });

  it("is a line in the job summary saying whether it flaked, is excused, or now fails", () => {
    const flakes = [
      { file: "a.test.ts", test: "sends a hook", at: now.toISOString(), run: "9.1" },
      { file: "b.test.ts", test: "x | y", at: now.toISOString(), run: "9.1" },
      { file: "c.test.ts", test: "z", at: now.toISOString(), run: "9.1" },
    ];
    const summary = summaryOf(flakes, [{ file: "a.test.ts", runs: ["7.1", "9.1"], tests: ["sends a hook"] }], [{ file: "b.test.ts", reason: "known" }]);
    expect(summary).toContain("| `a.test.ts` | sends a hook | **fails: flaked in 2 runs this week** |");
    expect(summary).toContain("| `b.test.ts` | x \\| y | excused: known |");
    expect(summary).toContain("| `c.test.ts` | z | flaked |");
    expect(summaryOf([{ ...flakes[2]!, test: "two\nlines" }], [], [])).toContain("| two lines |");
    expect(summaryOf([], [], [])).toBe("");
  });

  it("is excused only by the committed record, which starts empty and is well formed", () => {
    const excused = readExcuses(new URL("..", import.meta.url).pathname) as { file: string; reason: string }[];
    for (const one of excused) expect(one.reason.trim().length, one.file).toBeGreaterThan(0);
  });
});
