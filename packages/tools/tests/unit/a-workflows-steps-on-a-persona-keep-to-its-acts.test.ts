import { Store, type AnySchema, type GraviewApp } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { describe, expect, it } from "vitest";
import { memoryWorkflowLog, runWorkflow } from "../../src/workflows.js";

/*
 * A WORKFLOW'S STEPS ON A PERSONA keep to its acts and its owner, as the
 * app's own actor and as the seat it says.
 */

const document = (steps: readonly unknown[], runsAs?: string) => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Household",
  roles: ["member"],
  kinds: {
    member: { people: true, label: "{name}", fields: { name: { type: "string", required: true } } },
    persona: { persona: true, label: "{name}", fields: { name: { type: "string", required: true }, heldBy: { type: "string" }, heldByName: { type: "string" }, heldFor: { type: "string" }, heldUntil: { type: "string" } }, edges: { owner: { to: ["member"], cardinality: "one" } } },
  },
  acts: {
    "claim-persona": { title: "Claim it", on: "persona", effects: [{ set: { heldBy: "agent:sams", heldFor: "member:sam", heldUntil: "2026-12-16T12:00:00.000Z" } }] },
  },
  policy: { grants: [{ roles: ["member"], mutations: "*" }] },
  workflows: { "hand-it-over": { title: "Hand it over", when: [{ byHand: true }], ...(runsAs ? { runsAs } : {}), steps } },
});

function setUp(steps: readonly unknown[], runsAs?: string) {
  const compiled = compileDocument(document(steps, runsAs));
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((one) => one.severity === "error")));
  const app = compiled.app as GraviewApp<AnySchema>;
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: (app.mutations ?? []) as never,
    policy: app.policy,
    now: () => "2026-12-16T10:00:00.000Z",
    snapshot: { nodes: [{ id: "member:nora", kind: "member", name: "Nora" }, { id: "member:sam", kind: "member", name: "Sam" }, { id: "persona:desk", kind: "persona", name: "Desk" }], edges: [{ id: "e1", kind: "owner", from: "persona:desk", to: "member:nora" }] } as never,
  });
  return { app, store };
}

const run = async (steps: readonly unknown[], runsAs?: string) => {
  const { app, store } = setUp(steps, runsAs);
  // The first run of a workflow is a dry run; the second acts.
  const log = memoryWorkflowLog();
  await runWorkflow({ app, store, workflow: "hand-it-over", log, now: "2026-12-16T10:00:00.000Z" });
  const outcome = await runWorkflow({ app, store, workflow: "hand-it-over", log, now: "2026-12-16T10:05:00.000Z" }).catch((error: unknown) => error);
  const desk = store.graph.getNode("persona:desk") as unknown as Record<string, unknown>;
  return { outcome, desk, owners: store.graph.outEdges("persona:desk", "owner").map((edge) => edge.to) };
};

describe("a workflow", () => {
  it("keeps to the persona's acts, as the app's own actor", async () => {
    const { desk } = await run([{ act: "claim-persona", over: { kind: "persona" } }]);
    expect(desk["heldBy"]).toBeUndefined();
  });

  it("keeps its owner and name, as the seat it says", async () => {
    const owned = await run([{ act: "connect-persona-owner", over: { kind: "persona" }, args: { to: "member:sam" } }], "member");
    expect(owned.owners).toEqual(["member:nora"]);
    const renamed = await run([{ act: "edit-persona", over: { kind: "persona" }, args: { name: "Sam's desk" } }], "member");
    expect(renamed.desk["name"]).toBe("Desk");
  });
});
