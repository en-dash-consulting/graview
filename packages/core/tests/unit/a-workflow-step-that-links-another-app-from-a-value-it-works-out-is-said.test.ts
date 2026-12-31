import { describe, expect, it } from "vitest";
import { documentWorkflowFindings, linksAnotherApp, reachedByWrites, workflowSetterRefusal } from "../../src/workflows.js";
import { compileDocument } from "../../src/check.js";
import type { GraviewDocument } from "../../src/document/index.js";
import type { Principal } from "../../src/index.js";

/*
 * A STEP THAT LINKS ANOTHER APP'S RECORD FROM A VALUE IT WORKS OUT AS IT
 * RUNS: `graview check` says so (`workflow-far-target-worked-out`, a
 * warning), since which app it reaches is known only when it runs; what a
 * change links is read off its writes (`reachedByWrites`), and a reach
 * found that way is judged as one the steps say (`workflowSetterRefusal`).
 */

const doc = (steps: unknown[]): GraviewDocument =>
  ({
    format: "graview-document",
    formatVersion: 2,
    name: "Desk",
    kinds: {
      note: {
        label: "{name}",
        fields: { name: { type: "string", required: true }, target: { type: "string" } },
        edges: { about: { to: ["@*"], cardinality: "one" }, next: { to: ["note"], cardinality: "one" } },
      },
    },
    acts: { "add-note": { title: "Add a note", creates: "note" } },
    roles: ["owner", "editor"],
    policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*" }] },
    workflows: { keep: { title: "Keep the link", when: [{ every: "day 18:00" }], steps } },
  }) as unknown as GraviewDocument;

const codes = (steps: unknown[]) => documentWorkflowFindings(doc(steps)).map((finding) => `${finding.severity}:${finding.code}`);

describe("a step that links another app from a value it works out", () => {
  it("is said by the checker, as a warning", () => {
    expect(codes([{ act: "edit-note", over: { kind: "note" }, args: { id: "$subject", about: { expr: "target" } } }])).toContain("warning:workflow-far-target-worked-out");
  });

  it("is not said of one written as it is, nor of a relation within the app", () => {
    expect(codes([{ act: "edit-note", over: { kind: "note" }, args: { id: "$subject", about: "@nick/house/house:h1" } }])).not.toContain("warning:workflow-far-target-worked-out");
    expect(codes([{ act: "edit-note", over: { kind: "note" }, args: { id: "$subject", next: "$subject" } }])).not.toContain("warning:workflow-far-target-worked-out");
  });

  it("reads what a change links off its writes, and judges the reach by who set it", () => {
    const compiled = compileDocument(doc([{ act: "add-note", args: { name: "x" } }]));
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const schema = compiled.app.schema;
    expect(linksAnotherApp(schema)).toBe(true);
    const reach = reachedByWrites(
      schema,
      [
        { op: "patch-node", id: "note:a", before: { about: "@nick/house/house:h1" }, after: { about: "@nick/house/house:h1" } },
        { op: "patch-node", id: "note:b", before: {}, after: { about: "@nick/org/person:p1" } },
      ],
      () => "note",
    );
    expect(reach).toEqual({ records: [{ address: "@nick/org", kind: "person", id: "p1" }], unjudged: false });
    // A record the change makes and then links is read as the kind it was made as; one cleared links nothing.
    const made = reachedByWrites(
      schema,
      [
        { op: "add-node", node: { id: "note:c", kind: "note", name: "c" } as never },
        { op: "patch-node", id: "note:c", before: {}, after: { about: "@nick/org/person:p2" } },
        { op: "patch-node", id: "note:a", before: { about: "@nick/house/house:h1" }, after: { about: "\u0000graview:unset" } },
      ],
      () => undefined,
    );
    expect(made).toEqual({ records: [{ address: "@nick/org", kind: "person", id: "p2" }], unjudged: false });
    const editor: Principal = { kind: "human", id: "u:e", name: "Ed", roles: ["editor"] };
    const owner: Principal = { kind: "human", id: "u:o", roles: ["owner"] };
    const workflow = { title: "Keep the link", runsAs: "editor", steps: [] };
    expect(workflowSetterRefusal(workflow, editor, ["owner"])).toBeUndefined();
    expect(workflowSetterRefusal(workflow, editor, ["owner"], "@nick/org")).toContain("reaches another app (@nick/org)");
    expect(workflowSetterRefusal(workflow, owner, ["owner"], "@nick/org")).toBeUndefined();
  });
});
