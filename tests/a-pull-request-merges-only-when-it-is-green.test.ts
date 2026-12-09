import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module of the scripts, with no declarations.
import { decide } from "../scripts/lib/merge-when-green.mjs";

/**
 * A PULL REQUEST MERGES ONLY WHEN IT IS GREEN. `scripts/merge-when-green.mjs`
 * is what an agent runs instead of a loop of its own, so its rules are held
 * here: GitHub's CLEAN and every check done green before a merge, a branch
 * behind main updated rather than refused, and a red check stops it.
 */
const check = (name: string, conclusion: string | null, status = conclusion ? "COMPLETED" : "IN_PROGRESS") => ({ name, conclusion, status });
const nine = (conclusion: string | null) => Array.from({ length: 9 }, (_, at) => check(`check ${at}`, conclusion));

describe("a pull request merges only when it is green", () => {
  it("merges when GitHub calls it clean and every check is green", () => {
    expect(decide({ state: "OPEN", mergeStateStatus: "CLEAN", statusCheckRollup: nine("SUCCESS") }).do).toBe("merge");
  });

  it("waits while the first checks are green and the rest have not reported", () => {
    const two = [check("changeset", "SUCCESS"), check("dependencies", "SUCCESS")];
    expect(decide({ state: "OPEN", mergeStateStatus: "BLOCKED", statusCheckRollup: two }).do).toBe("wait");
  });

  it("waits on a check still running even when GitHub calls it clean", () => {
    const one = [...nine("SUCCESS"), check("photograph the progression", null)];
    expect(decide({ state: "OPEN", mergeStateStatus: "CLEAN", statusCheckRollup: one }).do).toBe("wait");
  });

  it("never merges with no checks at all", () => {
    expect(decide({ state: "OPEN", mergeStateStatus: "CLEAN", statusCheckRollup: [] }).do).toBe("wait");
  });

  it("updates a branch that is behind main", () => {
    expect(decide({ state: "OPEN", mergeStateStatus: "BEHIND", statusCheckRollup: nine("SUCCESS") }).do).toBe("update");
  });

  it("stops a release branch that is behind main rather than updating it, since its Nightly must run on the tree main gets", () => {
    for (const headRefName of ["batch/0-2-36", "changeset-release/main"]) {
      const next = decide({ state: "OPEN", headRefName, mergeStateStatus: "BEHIND", statusCheckRollup: nine("SUCCESS") });
      expect(next.do).toBe("stop");
      expect(next.why).toContain("Nightly");
    }
    expect(decide({ state: "OPEN", headRefName: "build/x", mergeStateStatus: "BEHIND", statusCheckRollup: nine("SUCCESS") }).do).toBe("update");
  });

  it("stops on a red check and names it", () => {
    const red = [...nine("SUCCESS"), check("test (2/3)", "FAILURE")];
    const next = decide({ state: "OPEN", mergeStateStatus: "UNSTABLE", statusCheckRollup: red });
    expect(next.do).toBe("stop");
    expect(next.failed).toEqual(["test (2/3)"]);
  });

  it("stops on a conflict, a closed pull request, and one already merged", () => {
    expect(decide({ state: "OPEN", mergeStateStatus: "DIRTY", statusCheckRollup: nine("SUCCESS") }).do).toBe("stop");
    expect(decide({ state: "CLOSED", statusCheckRollup: [] }).do).toBe("stop");
    expect(decide({ state: "MERGED", statusCheckRollup: [] }).why).toBe("already merged");
  });

  it("reads a status context's state as well as a check run's conclusion", () => {
    const contexts = [{ context: "ci/legacy", state: "SUCCESS" }, ...nine("SUCCESS")];
    expect(decide({ state: "OPEN", mergeStateStatus: "CLEAN", statusCheckRollup: contexts }).do).toBe("merge");
    expect(decide({ state: "OPEN", mergeStateStatus: "CLEAN", statusCheckRollup: [{ context: "ci/legacy", state: "ERROR" }] }).do).toBe("stop");
  });
});
