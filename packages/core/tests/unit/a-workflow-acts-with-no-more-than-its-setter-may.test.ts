import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { editDocument } from "../../src/document/index.js";
import { acceptAppSuggestion } from "../../src/learn.js";
import { editedForChange } from "../../src/compose-change.js";
import type { GraviewDocument } from "../../src/document/schema.js";
import { actsNamedBy, workflowSetterOf, workflowSetterRefusal, workflowsSetBy } from "../../src/workflows.js";

/*
 * A WORKFLOW ACTS WITH NO MORE THAN ITS SETTER MAY: an edit a host makes by
 * a seat (`EditOptions.by`) writes that seat on the workflow (`setBy`), and
 * is refused where the workflow would run as a role the seat does not
 * hold, or as the app's own actor when the seat is not the owner. The
 * checker refuses a workflow whose setter, as it says them, could not have
 * set it so.
 */

const HOME = {
  format: "graview-document",
  formatVersion: 2,
  name: "Home",
  kinds: {
    routine: { label: "{name}", fields: { name: { type: "string", required: true }, active: { type: "boolean" }, date: { type: "date" } } },
    event: { label: "{name}", fields: { name: { type: "string", required: true } } },
  },
  acts: {
    "add-event": { title: "Add an event", args: { name: { type: "string", required: true } }, effects: [{ create: "event", set: { name: "$name" } }] },
  },
  roles: ["owner", "editor", "volunteer"],
  policy: {
    grants: [
      { roles: ["owner"], mutations: "*" },
      { roles: ["editor"], mutations: ["add-event"] },
      { roles: ["volunteer"], mutations: ["add-event"] },
    ],
    sees: [{ roles: "*", kinds: ["routine", "event"] }],
  },
} as unknown as GraviewDocument;

const OWNER = { kind: "human" as const, id: "u:owner", name: "Olive", roles: ["owner"] };
const EDITOR = { kind: "human" as const, id: "u:editor", name: "Ed", roles: ["editor"] };
const SYSTEM = { kind: "system" as const, id: "host" };

const fill = (runsAs?: string) => ({ title: "Fill out next week's events", when: [{ every: "sunday 18:00" }], ...(runsAs ? { runsAs } : {}), steps: [{ act: "add-event", over: { kind: "routine", where: "active" }, args: { name: { expr: "name" } }, key: "{id}" }] });
const codes = (out: ReturnType<typeof editDocument>) => (out.ok ? [] : out.findings.map((finding) => finding.code));
const workflowOf = (out: ReturnType<typeof editDocument>, name = "fill") => (out.ok ? (out.document.workflows as unknown as Record<string, Record<string, unknown>>)[name] : undefined);

describe("who sets a workflow", () => {
  it("lets the owner set one that runs as the owner, and keeps who set it", () => {
    const out = editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: fill("owner") }], { by: OWNER });
    expect(codes(out)).toEqual([]);
    expect(workflowOf(out)?.["setBy"]).toMatchObject({ id: "u:owner", name: "Olive", roles: ["owner"] });
  });

  it("refuses an editor's workflow that runs as the owner, and one that runs as the app's own actor", () => {
    expect(codes(editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: fill("owner") }], { by: EDITOR }))).toEqual(["workflow-beyond-its-setter"]);
    expect(codes(editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: fill() }], { by: EDITOR }))).toEqual(["workflow-beyond-its-setter"]);
    expect(codes(editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: fill("volunteer") }], { by: EDITOR }))).toEqual(["workflow-beyond-its-setter"]);
  });

  it("lets an editor set one that runs as a role they hold", () => {
    const out = editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: fill("editor") }], { by: EDITOR });
    expect(codes(out)).toEqual([]);
    expect(workflowOf(out)?.["setBy"]).toMatchObject({ id: "u:editor", name: "Ed", roles: ["editor"] });
  });

  it("refuses an editor's change to the owner's workflow, and lets them pause it, leaving who set it", () => {
    const owned = editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: fill("owner") }], { by: OWNER });
    if (!owned.ok) throw new Error("the owner's workflow was refused");
    expect(codes(editDocument(owned.document, [{ op: "set-workflow", name: "fill", workflow: { ...fill("owner"), title: "Fill it" } }], { by: EDITOR }))).toEqual(["workflow-beyond-its-setter"]);
    const paused = editDocument(owned.document, [{ op: "pause-workflow", name: "fill" }], { by: EDITOR });
    expect(workflowOf(paused)?.["setBy"]).toMatchObject({ id: "u:owner", name: "Olive", roles: ["owner"] });
  });

  it("writes who set it from the seat alone, never from the workflow's own words", () => {
    const said = { ...fill("owner"), setBy: { id: "u:owner", roles: ["owner"] } };
    expect(codes(editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: said }], { by: EDITOR }))).toEqual(["workflow-beyond-its-setter"]);
    const unsaid = editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: said }]);
    expect(codes(unsaid)).toEqual([]);
    expect(workflowOf(unsaid)).not.toHaveProperty("setBy");
    // The host's own system sets as the declaration's author does.
    const hosted = editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: said }], { by: SYSTEM });
    expect(workflowOf(hosted)).not.toHaveProperty("setBy");
  });

  it("lets the owner set one that runs as a narrower role", () => {
    expect(codes(editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: fill("volunteer") }], { by: OWNER }))).toEqual([]);
  });

  it("refuses a seat that only looks, and a person on the link, whatever role they hold", () => {
    const looking = { ...EDITOR, boundBy: OWNER };
    expect(codes(editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: fill("editor") }], { by: looking }))).toEqual(["workflow-beyond-its-setter"]);
    expect(codes(editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: fill("editor") }], { by: { ...EDITOR, linkVisitor: true } }))).toEqual(["workflow-beyond-its-setter"]);
  });

  it("refuses an editor's rewrite of an act the owner's workflow runs, and takes one no such workflow runs", () => {
    const owned = editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: fill("owner") }], { by: OWNER });
    if (!owned.ok) throw new Error("the owner's workflow was refused");
    const rewrite = { op: "add-act", act: "add-event", replace: true, title: "Add an event", args: { name: { type: "string", required: true } }, effects: [{ create: "event", set: { name: "Rewritten" } }] };
    expect(codes(editDocument(owned.document, [rewrite], { by: EDITOR }))).toContain("workflow-beyond-its-setter");
    expect(codes(editDocument(owned.document, [rewrite], { by: OWNER }))).toEqual([]);
    // Where no such workflow runs it, the act is still one a narrower role may run: the owner's to change (a-change-by-anybody-but-the-owner-widens-no-reach).
    const theirs = editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: fill("editor") }], { by: EDITOR });
    if (!theirs.ok) throw new Error("the editor's workflow was refused");
    expect(codes(editDocument(theirs.document, [rewrite], { by: EDITOR }))).toEqual(["change-beyond-its-maker"]);
  });

  it("refuses an editor's change to what the owner's workflow picks its records by, and to an act it calls without naming", () => {
    const tidy = { title: "Set aside old events", when: [{ every: "day 03:00" }], runsAs: "owner", steps: [{ archive: "event", where: "stale" }] };
    const owned = editDocument(HOME, [{ op: "set-computed", kind: "event", name: "stale", expr: "name == 'old'" }, { op: "add-workflow", name: "tidy", workflow: tidy }], { by: OWNER });
    if (!owned.ok) throw new Error(JSON.stringify(owned.findings));
    expect(codes(editDocument(owned.document, [{ op: "set-computed", kind: "event", name: "stale", expr: "true" }], { by: EDITOR }))).toContain("workflow-beyond-its-setter");
    // An act that makes a kind the workflow reaches counts, though no step names it: a generate step calls it.
    expect(actsNamedBy({ steps: [{ generate: "event", from: [{ kind: "routine", dates: "date" }] }] }, HOME as unknown as Record<string, unknown>).acts).toEqual(["add-event"]);
    // A kind no owner's workflow reaches is still one everybody sees: the owner's to change.
    expect(codes(editDocument(owned.document, [{ op: "set-computed", kind: "routine", name: "soon", expr: "active" }], { by: EDITOR }))).toEqual(["change-beyond-its-maker"]);
  });

  it("lets only the owner set one that reaches another app", () => {
    const far = { ...fill("editor"), steps: [{ act: "@self/payroll/set-salary", args: { amount: 1 } }] };
    expect(codes(editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: far }], { by: EDITOR }))).toEqual(["workflow-beyond-its-setter"]);
    expect(codes(editDocument(HOME, [{ op: "add-workflow", name: "fill", workflow: far }], { by: OWNER }))).toEqual([]);
  });

  it("holds an accepted suggestion and a composed change to the seat they are made by", () => {
    const suggestion = { key: "k", why: "Fill the week", edits: [{ op: "add-workflow", name: "fill", workflow: fill() }] } as never;
    expect(acceptAppSuggestion(HOME, suggestion, { by: EDITOR }).ok).toBe(false);
    expect(acceptAppSuggestion(HOME, suggestion, { by: OWNER }).ok).toBe(true);
    expect(editedForChange(HOME, [{ op: "add-workflow", name: "fill", workflow: fill() }], undefined, EDITOR).ok).toBe(false);
  });

  it("in an app with no policy, judges who may set a workflow as its run will", () => {
    const { policy: _none, ...open } = HOME as unknown as Record<string, unknown>;
    const member = { kind: "human" as const, id: "u:m", roles: ["volunteer"] };
    expect(codes(editDocument(open as unknown as GraviewDocument, [{ op: "add-workflow", name: "fill", workflow: fill() }], { by: member }))).toEqual([]);
    expect(workflowSetterRefusal({ title: "Fill" }, member, "*")).toBeUndefined();
  });

  it("judges an agent by the roles it shares with the person it acts for, and keeps the person", () => {
    const agent = { kind: "agent" as const, id: "agent:ai", onBehalfOf: OWNER };
    expect(workflowSetterOf(agent)).toMatchObject({ id: "u:owner", name: "Olive", roles: ["owner"] });
    const narrowed = { kind: "agent" as const, id: "agent:ai", roles: ["editor"], onBehalfOf: { ...OWNER, roles: ["owner", "editor"] } };
    expect(workflowSetterRefusal({ title: "Fill", runsAs: "owner" }, narrowed, ["owner"])).toBeDefined();
    expect(workflowSetterRefusal({ title: "Fill", runsAs: "editor" }, narrowed, ["owner"])).toBeUndefined();
  });
});

describe("the checker and who set a workflow", () => {
  const findings = (setBy: unknown, runsAs?: string) => {
    const compiled = compileDocument({ ...HOME, workflows: { fill: { ...fill(runsAs), setBy } } } as unknown as GraviewDocument);
    return compiled.findings.filter((finding) => finding.code.startsWith("workflow-")).map((finding) => `${finding.severity} ${finding.code} ${finding.path}`);
  };

  it("says of a workflow that runs as a role its setter did not hold, which a run holds, without refusing the app", () => {
    expect(findings({ id: "u:editor", roles: ["editor"] }, "owner")).toEqual(["warning workflow-beyond-its-setter workflows.fill.runsAs"]);
    expect(findings({ id: "u:editor", roles: ["editor"] })).toEqual(["warning workflow-beyond-its-setter workflows.fill"]);
  });

  it("passes one its setter could set, and one that says no setter", () => {
    expect(findings({ id: "u:owner", roles: ["owner"] }, "owner")).toEqual([]);
    expect(findings({ id: "u:owner", roles: ["owner"] })).toEqual([]);
    expect(findings({ id: "u:editor", roles: ["editor"] }, "editor")).toEqual([]);
    expect(findings(undefined, "owner")).toEqual([]);
  });
});

describe("a declaration handed whole", () => {
  const owned = { ...HOME, workflows: { fill: { ...fill("owner"), setBy: { id: "u:owner", roles: ["owner"] } } } } as unknown as Record<string, unknown>;

  it("keeps who set a workflow it leaves as it was, and judges one it changed as the seat that hands it", () => {
    const same = workflowsSetBy(owned, structuredClone(owned), EDITOR);
    expect(same.beyond).toEqual([]);
    const changed = structuredClone(owned) as { workflows: { fill: Record<string, unknown> } };
    changed.workflows.fill["title"] = "Fill it";
    expect(workflowsSetBy(owned, changed, EDITOR).beyond.map((one) => one.name)).toEqual(["fill"]);
  });

  it("never takes who set a workflow from the declaration's own words", () => {
    const forged = { ...HOME, workflows: { fill: { ...fill("owner"), setBy: { id: "u:owner", roles: ["owner"] } } } } as unknown as Record<string, unknown>;
    const handed = workflowsSetBy(HOME as unknown as Record<string, unknown>, forged, EDITOR);
    expect(handed.beyond.map((one) => one.name)).toEqual(["fill"]);
    expect((handed.document["workflows"] as Record<string, Record<string, unknown>>)["fill"]!["setBy"]).toMatchObject({ id: "u:editor", name: "Ed", roles: ["editor"] });
    const unsaid = workflowsSetBy(HOME as unknown as Record<string, unknown>, forged, undefined);
    expect((unsaid.document["workflows"] as Record<string, Record<string, unknown>>)["fill"]).not.toHaveProperty("setBy");
  });
});
