import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import type { GraviewDocument } from "../../src/document/schema.js";
import { declaredWorkflows, documentWorkflowFindings, kindNoun, MOST_NUDGE_SAYS, STEP_KINDS, workflowReach, workflowWorldOfApp, workflowWorldOfDocument, workflowWords } from "../../src/workflows.js";

/*
 * A NUDGE STEP (Graview HQ feature:f-workflow-nudge-step) is one of the
 * step kinds: it tells the person a record names — through a relation to
 * the people kind, or a field holding a person's id — what the owner wrote
 * (`says`), for each record of a kind a rule picks. The framework makes the
 * step and the host delivers it; the checker refuses a kind the app lacks,
 * a `to` that reaches no person, and words that are empty or too long.
 */

const TEAM = {
  format: "graview-document",
  formatVersion: 2,
  name: "Team",
  kinds: {
    member: { label: "{name}", people: true, fields: { name: { type: "string", required: true }, buddy: { type: "string" } } },
    task: {
      label: "{title}",
      fields: { title: { type: "string", required: true }, status: { type: "enum", options: ["open", "done"] }, reviewer: { type: "string" }, done: { type: "boolean" } },
      edges: { owner: { to: ["member"], cardinality: "one" }, tags: { to: ["tag"] }, anything: { to: "*" } },
    },
    tag: { label: "{name}", fields: { name: { type: "string", required: true } } },
  },
  workflows: {
    "chase-open-tasks": { title: "Chase open tasks", when: [{ every: "weekday 09:00" }], steps: [{ nudge: "task", where: "status == 'open'", to: "owner", says: "A task of yours is still open." }] },
  },
} as unknown as GraviewDocument;

const withSteps = (steps: unknown[], document: GraviewDocument = TEAM) => ({ ...document, workflows: { chase: { title: "Chase", when: [{ byHand: true }], steps } } }) as unknown as GraviewDocument;
const codes = (document: GraviewDocument) => documentWorkflowFindings(document).map((finding) => finding.code);
const nudge = (step: Record<string, unknown>) => withSteps([{ nudge: "task", to: "owner", says: "Still open.", ...step }]);

describe("a nudge step is a step kind, checked and said", () => {
  it("is one of the step kinds, compiles as written, and has nothing to say of a sound one", () => {
    expect(Object.keys(STEP_KINDS)).toContain("nudge");
    const compiled = compileDocument(TEAM);
    expect(compiled.ok && declaredWorkflows(compiled.app)?.["chase-open-tasks"]?.steps[0]).toEqual({ nudge: "task", where: "status == 'open'", to: "owner", says: "A task of yours is still open." });
    expect(codes(TEAM)).toEqual([]);
    // A field that holds a person's id, the people kind's own records (`to: "id"`), and its own approve.
    expect(codes(nudge({ to: "reviewer" }))).toEqual([]);
    expect(codes(withSteps([{ nudge: "member", to: "id", says: "Update your profile.", approve: "apply" }]))).toEqual([]);
    expect(codes(withSteps([{ nudge: "member", to: "buddy", says: "Check in with your buddy." }]))).toEqual([]);
  });

  it("is said in a line by the kind's noun and what it names, never the owner's words, and reads the kind and the people", () => {
    const world = workflowWorldOfDocument(TEAM);
    expect(STEP_KINDS.nudge.words({ nudge: "task", where: "status == 'open'", to: "owner", says: "<b>hi</b>" }, kindNoun)).toBe("Nudge the owner of each task where status == 'open'");
    expect(STEP_KINDS.nudge.words({ nudge: "member", to: "id", says: "Hi" }, kindNoun)).toBe("Nudge each member");
    expect(workflowReach([{ nudge: "task", to: "owner", says: "Hi" }], world)).toMatchObject({ reads: ["task", "member"], writes: [], sendsOut: false });
    expect(workflowWords({ title: "Chase open tasks", when: [{ every: "weekday 09:00" }] })).toContain("chase open tasks");
  });

  it("refuses a kind the app does not have", () => {
    const findings = documentWorkflowFindings(withSteps([{ nudge: "chore", to: "owner", says: "Hi" }]));
    expect(findings.map((one) => one.code)).toEqual(["workflow-kind-unknown"]);
    expect((findings[0] as { path?: string }).path).toBe("workflows.chase.steps.0.nudge");
  });

  it("refuses a `to` that reaches no person: no such field or relation, a relation to another kind or to any kind, a field that holds no id, the record itself of a kind that is not the people", () => {
    for (const to of ["assignee", "tags", "anything", "done", "id"]) {
      const findings = documentWorkflowFindings(nudge({ to }));
      expect(findings.map((one) => one.code), to).toEqual(["workflow-nudge-to"]);
      expect((findings[0] as { path?: string }).path).toBe("workflows.chase.steps.0.to");
    }
  });

  it("refuses a `to` in an app that declares no people kind, and says to declare one", () => {
    const kinds = { ...(TEAM.kinds as Record<string, unknown>), member: { label: "{name}", fields: { name: { type: "string", required: true } } } };
    const findings = documentWorkflowFindings(withSteps([{ nudge: "task", to: "owner", says: "Hi" }], { ...TEAM, kinds } as unknown as GraviewDocument));
    expect(findings.map((one) => one.code)).toEqual(["workflow-nudge-to"]);
    expect(findings[0]?.fix).toContain('"people": true');
  });

  it("refuses words that are empty, only spaces, or longer than the cap", () => {
    expect(codes(nudge({ says: "" }))).toEqual(["workflow-nudge-says"]);
    expect(codes(nudge({ says: "   \n " }))).toEqual(["workflow-nudge-says"]);
    expect(codes(nudge({ says: "x".repeat(MOST_NUDGE_SAYS) }))).toEqual([]);
    const long = documentWorkflowFindings(nudge({ says: "x".repeat(MOST_NUDGE_SAYS + 1) }));
    expect(long.map((one) => one.code)).toEqual(["workflow-nudge-says"]);
    expect(long[0]?.message).toContain(String(MOST_NUDGE_SAYS));
  });

  it("refuses a `where` that does not read, and a step of the wrong shape", () => {
    expect(codes(nudge({ where: "colour == 'red'" }))).toEqual(["workflow-where-invalid"]);
    expect(codes(nudge({ says: undefined }))).toEqual(["workflow-shape"]);
    expect(codes(nudge({ to: undefined }))).toEqual(["workflow-shape"]);
    expect(codes(nudge({ tell: "everyone" }))).toEqual(["workflow-shape"]);
  });

  it("reads the same off a compiled app as off its document", () => {
    const compiled = compileDocument(TEAM);
    const world = workflowWorldOfApp(compiled.ok ? compiled.app : (undefined as never));
    expect(world.people).toBe("member");
    expect(world.relationTo("task", "owner")).toEqual(["member"]);
    const check = (to: string) => STEP_KINDS.nudge.findings({ nudge: "task", to, says: "Hi" }, { world, workflow: "chase", index: 0, said: "Step 1", declared: {} }).map((one) => one.code);
    expect(check("owner")).toEqual([]);
    expect(check("reviewer")).toEqual([]);
    expect(check("tags")).toEqual(["workflow-nudge-to"]);
  });
});
