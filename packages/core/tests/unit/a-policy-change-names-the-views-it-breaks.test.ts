import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { AnySchema, GraviewApp, HostView } from "../../src/index.js";
import { checkApp } from "../../src/check.js";
import { compileDocumentWithoutCheck, editDocument, type GraviewDocument } from "../../src/document/index.js";
import { composeAppChange } from "../../src/composer.js";
import { viewsPolicyBreaks, viewsRefusedByPolicy } from "../../src/revisions.js";

/**
 * A POLICY CHANGE NAMES THE VIEWS IT BREAKS (Graview HQ
 * feature:f-places-and-views-by-role).
 *
 * The first sight an app adds keeps every kind it does not name from every
 * role it does not name; a grant taken away refuses an act a view calls.
 * Either left the views that called the act or read the kind refusing,
 * and the change's preview and the app's problems said nothing until the
 * view was saved again. Now the preview says each view by name that loses
 * an act it calls or a kind it reads, for which roles, and the app's
 * problems name a view whose calls the current policy refuses every seat
 * it is drawn for.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../document/fixtures/tasks.gdd.json"), "utf8")) as GraviewDocument;
const open: GraviewDocument = { ...tasks, policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["viewer"], mutations: ["set-status"] }] } } as GraviewDocument;
const DESK: HostView = { name: "desk", title: "The desk", attach: "task", cardinality: "many", acts: ["set-status"], reads: { kinds: ["person"] }, roles: ["viewer"] };
const TEAM: HostView = { name: "team", title: "The team", attach: "person", cardinality: "many", roles: ["owner"] };
const views = [DESK, TEAM];

const appOf = (document: GraviewDocument) => {
  const compiled = compileDocumentWithoutCheck(document);
  if (!compiled.ok) throw new Error("the document did not compile");
  return compiled.app as GraviewApp<AnySchema>;
};

const FIRST_SIGHT = { op: "add-sight", roles: ["owner"], kinds: ["task", "person"] };
const GRANT_TAKEN = { op: "remove-grant", roles: ["viewer"], mutations: ["set-status"] };

describe("a change to who may do and see what, previewed", () => {
  it("says each view by name that loses a kind it reads, and for whom, when the first sight is added", () => {
    const edited = editDocument(open, [FIRST_SIGHT], { views });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.said.join(" ")).toContain('The view "The desk" loses task for a viewer, person for a viewer');
    expect(edited.policyBreaks?.map((one) => one.view)).toEqual(["desk"]);
    expect(edited.policyBreaks?.[0]?.kinds.map((one) => one.kind)).toEqual(["task", "person"]);
    // The owners' view loses nothing: the sight is theirs.
    expect(edited.said.join(" ")).not.toContain('"The team"');
  });

  it("says each view by name that loses an act it calls when a grant is taken away", () => {
    const edited = editDocument(open, [GRANT_TAKEN], { views });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.said.join(" ")).toContain('The view "The desk" loses "set-status" for a viewer: a press of what it lost is refused.');
    expect(edited.policyBreaks).toEqual([{ view: "desk", title: "The desk", acts: [{ act: "set-status", roles: ["viewer"] }], kinds: [] }]);
  });

  it("says nothing of the views where the change takes nothing from them", () => {
    const edited = editDocument(open, [{ op: "add-grant", roles: ["viewer"], mutations: ["assign"] }], { views });
    expect(edited.ok && edited.policyBreaks).toBeUndefined();
    expect(edited.ok && edited.said.some((line) => line.includes("loses"))).toBe(false);
  });

  it("says no view loses what it never had: an act the change adds, which its seats may not run, is not a loss", () => {
    const acts = (open as { acts: Record<string, unknown> }).acts;
    const added = { ...open, acts: { ...acts, close: acts["set-status"] }, policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["viewer"], mutations: ["set-status"] }] } } as GraviewDocument;
    const calling: HostView = { ...DESK, acts: ["set-status", "close"] };
    expect(viewsPolicyBreaks(appOf(open), appOf(added), [calling]).views).toEqual([]);
  });

  it("is said in the composer's preview of the change, where the host hands its views", () => {
    const composed = composeAppChange({ document: open, edits: [GRANT_TAKEN], views });
    expect(composed.ok).toBe(true);
    expect(composed.ok && composed.said.join(" ")).toContain('The view "The desk" loses "set-status"');
  });

  it("is the same answer from the two apps alone", () => {
    const breaks = viewsPolicyBreaks(appOf(open), appOf({ ...open, policy: { grants: [{ roles: ["owner"], mutations: "*" }] } } as GraviewDocument), views);
    expect(breaks.views.map((one) => [one.view, one.acts.map((act) => act.act)])).toEqual([["desk", ["set-status"]]]);
  });
});

describe("the app's problems under the policy it has", () => {
  const after = { ...open, policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner"], kinds: ["task", "person"] }] } } as GraviewDocument;

  it("name a view whose calls the policy refuses every seat it is drawn for, and what it reads that they are not shown", () => {
    const problems = viewsRefusedByPolicy(appOf(after), views);
    expect(problems.map((one) => one.key)).toEqual(["view-act-refused:desk:set-status", "view-kind-unseen:desk:task", "view-kind-unseen:desk:person"]);
    expect(problems[0]!.says).toContain('The view "The desk" calls "set-status"');
    expect(viewsRefusedByPolicy(appOf(open), views)).toEqual([]);
  });

  it("are said by graview check with the host's views", () => {
    const found = checkApp(appOf(after) as never, { views } as never).findings.filter((one) => one.code === "view-act-refused" || one.code === "view-kind-unseen");
    expect(found.map((one) => [one.severity, one.code, one.where])).toEqual([
      ["warning", "view-act-refused", "views.desk.acts.set-status"],
      ["warning", "view-kind-unseen", "views.desk.reads.task"],
      ["warning", "view-kind-unseen", "views.desk.reads.person"],
    ]);
  });
});
