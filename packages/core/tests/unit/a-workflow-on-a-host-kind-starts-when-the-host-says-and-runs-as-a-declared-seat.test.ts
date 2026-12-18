import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import type { GraviewDocument } from "../../src/document/index.js";
import { declarationHash, systemDeclaration } from "../../src/host.js";
import { triggeredBy, workflowSeat, workflowWords, workflowsOf } from "../../src/workflows.js";
import { APP_ID, compiledYours, manifest, storeOf, yours } from "../support/host-kinds.js";

/*
 * A WORKFLOW ON A KIND THE HOST KEEPS (Graview HQ feature:f-host-backed-kinds):
 * it starts when the host says records of the kind changed (`hostChanged`),
 * and it says the seat it acts as (`runsAs`), a role judged by sight and
 * grants like any seat — never the app's own actor, which the host would
 * answer as the system. The checker refuses one that says no seat, one whose
 * seat cannot see the kind, and every other way of reaching the kind.
 */

type Doc = Record<string, unknown> & { workflows?: Record<string, Record<string, unknown>>; policy: { grants: unknown[]; sees: Record<string, unknown>[] } };
const doc = (workflows: Record<string, Record<string, unknown>>, more: (one: Doc) => void = () => {}): Doc => {
  const one = structuredClone(yours) as unknown as Doc;
  one.workflows = workflows;
  more(one);
  return one;
};
const findingsOf = (one: Doc) => {
  const system = systemDeclaration({ manifest, hashes: [declarationHash(one as unknown as GraviewDocument)], app: APP_ID });
  return compileDocument(one as unknown as GraviewDocument, { system, app: APP_ID }).findings.filter((finding) => finding.severity === "error").map((finding) => `${finding.code} ${finding.path}`);
};
const noted = { title: "Note what changed", when: [{ hostChanged: "app" }], runsAs: "member", steps: [{ act: "add-pin", over: { kind: "app" }, args: { note: { expr: "name" } } }] };

describe("a workflow on a kind the host keeps, checked", () => {
  it("compiles when it starts on the host's change and runs as a role whose sight sees the kind", () => {
    expect(findingsOf(doc({ noted }))).toEqual([]);
    // One of the host's own acts, for agents too, asked over the records the host named.
    expect(findingsOf(doc({ renamed: { title: "Rename", when: [{ hostChanged: "app" }], runsAs: "member", steps: [{ act: "rename-app", over: { kind: "app", where: "stage == 'new'" }, args: { name: "Renamed" } }] } }))).toEqual([]);
  });

  it("refuses one that says no seat to act as, and one whose seat cannot see the kind", () => {
    const { runsAs: _none, ...unseated } = noted;
    expect(findingsOf(doc({ noted: unseated }))).toEqual(["workflow-runs-as-missing workflows.noted"]);
    expect(findingsOf(doc({ noted: { ...noted, runsAs: "watcher" } }, (one) => (one["roles"] = ["member", "guest", "watcher"])))).toEqual(["workflow-runs-as-unseeing workflows.noted.runsAs"]);
    expect(findingsOf(doc({ noted: { ...noted, runsAs: "nobody" } }))).toEqual(expect.arrayContaining(["workflow-runs-as-unknown workflows.noted.runsAs"]));
  });

  it("refuses a made or changed trigger on a host kind, and hostChanged on a kind kept here", () => {
    expect(findingsOf(doc({ noted: { ...noted, when: [{ changed: "app" }] } }))).toEqual(expect.arrayContaining(["workflow-host-trigger workflows.noted.when.0.changed"]));
    expect(findingsOf(doc({ noted: { ...noted, when: [{ made: "app" }] } }))).toEqual(expect.arrayContaining(["workflow-host-trigger workflows.noted.when.0.made"]));
    expect(findingsOf(doc({ pinned: { title: "Pinned", when: [{ hostChanged: "pin" }], steps: [{ act: "add-pin" }] } }))).toEqual(["workflow-host-trigger workflows.pinned.when.0.hostChanged"]);
  });

  it("refuses a step over every record of the kind, a step of another kind on it, and a host act only people may run", () => {
    expect(findingsOf(doc({ noted: { ...noted, when: [{ every: "day" }] } }))).toEqual(["host-kind-in-workflow workflows.noted.steps.0.over.kind"]);
    expect(findingsOf(doc({ noted: { ...noted, steps: [{ archive: "app" }] } }))).toEqual(expect.arrayContaining(["host-kind-in-workflow workflows.noted.steps.0"]));
    expect(findingsOf(doc({ noted: { ...noted, steps: [{ act: "leave-app", over: { kind: "app" } }] } }))).toEqual(["workflow-host-act-by workflows.noted.steps.0.act"]);
    // A host act over records of another kind would hand the host an id it never made.
    expect(findingsOf(doc({ noted: { ...noted, steps: [{ act: "rename-app", over: { kind: "pin" }, args: { name: "x" } }] } }))).toEqual(["host-kind-in-workflow workflows.noted.steps.0.over.kind"]);
  });

  it("says it in words", () => {
    expect(workflowWords({ title: "Note what changed", when: [{ hostChanged: "app" }] })).toBe("When the host changes an app: note what changed");
  });
});

describe("what the host's change starts", () => {
  const app = () => {
    const compiled = compiledYours();
    return Object.assign(compiled, { workflows: { noted, other: { ...noted, title: "Other" }, unseated: { title: "Unseated", when: [{ hostChanged: "app" }], steps: [{ act: "add-pin" }] } } });
  };

  it("fires a hostChanged trigger with the records the host named, only on its kind and only for a workflow that says its seat", () => {
    const compiled = app();
    const store = storeOf(compiled);
    const [first, , unseated] = workflowsOf(compiled);
    expect(triggeredBy(first!, { hostChanged: { kind: "app", ids: ["a1", "a1", "a2"] } }, store)).toEqual([{ trigger: { hostChanged: "app" }, records: ["a1", "a2"] }]);
    expect(triggeredBy(first!, { hostChanged: { kind: "pin" } }, store)).toEqual([]);
    // Records named, none readable: nothing to run over, never the kind's whole window.
    expect(triggeredBy(first!, { hostChanged: { kind: "app", ids: ["", ""] } }, store)).toEqual([]);
    expect(triggeredBy(first!, { hostChanged: { kind: "app" } }, store)).toEqual([{ trigger: { hostChanged: "app" }, records: [] }]);
    expect(triggeredBy(unseated!, { hostChanged: { kind: "app" } }, store)).toEqual([]);
  });

  it("is not started again by a change its own run asked the host for, and carries the chain of another's", () => {
    const compiled = app();
    const store = storeOf(compiled);
    const [first] = workflowsOf(compiled);
    const ownRun = "workflow:noted:2026-12-18T10:00:00.000Z";
    expect(triggeredBy(first!, { hostChanged: { kind: "app", ids: ["a1"], by: `${ownRun}:0:1` } }, store)).toEqual([]);
    const otherRun = "workflow:other:2026-12-18T10:00:00.000Z";
    expect(triggeredBy(first!, { hostChanged: { kind: "app", ids: ["a1"], by: `${otherRun}:0:1` } }, store)).toEqual([{ trigger: { hostChanged: "app" }, records: ["a1"], by: { workflow: "other", run: otherRun } }]);
  });

  it("runs as an agent seat holding the declared role alone, never the system", () => {
    expect(workflowSeat({ name: "noted", title: "Note what changed", runsAs: "member" })).toEqual({ kind: "agent", id: "workflow:noted", name: "Note what changed", automated: true, roles: ["member"] });
    expect(workflowSeat({ name: "noted", title: "Note what changed" }).kind).toBe("system");
  });
});
