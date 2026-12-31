import { compileDocument } from "@graview/core/check";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import type { WorkflowSetter } from "@graview/core/workflows";
import { describe, expect, it } from "vitest";
import { memoryWorkflowLog, runWorkflow } from "../../src/workflows.js";

/*
 * A WORKFLOW STEP'S ADDRESS IS JUDGED AS IT RUNS: what a step links is read
 * off the change it would make, each run, whether the step writes it as it
 * is or works it out from a field, a computed value or another record.
 * Another app's record is linked only by a workflow its owner set; a link
 * within the app runs for any member who may set the workflow.
 */

const OWNER: Principal = { kind: "human", id: "u:owner", name: "Olive", roles: ["owner"] };
const EDITOR: Principal = { kind: "human", id: "u:editor", name: "Ed", roles: ["editor"] };
const FAR = "@nick/house/house:h1";

function appWith(workflow: Record<string, unknown>): GraviewApp<AnySchema> {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Desk",
    kinds: {
      source: { label: "{name}", fields: { name: { type: "string", required: true }, address: { type: "string" } } },
      note: {
        label: "{name}",
        fields: { name: { type: "string", required: true }, target: { type: "string" } },
        edges: { from: { to: ["source"], cardinality: "one" }, about: { to: ["@*"], cardinality: "one" }, next: { to: ["note"], cardinality: "one" } },
        computed: { aim: "target" },
      },
    },
    acts: {
      "add-source": { title: "Add a source", creates: "source" },
      "add-note": { title: "Add a note", creates: "note" },
    },
    roles: ["owner", "editor"],
    policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: "*" }], sees: [{ roles: "*", kinds: ["source", "note"] }] },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return Object.assign(compiled.app as GraviewApp<AnySchema>, { workflows: { keep: { title: "Keep the link", when: [{ every: "day 18:00" }], runsAs: "editor", ...workflow } } });
}

function storeOf(app: GraviewApp<AnySchema>): { store: Store<AnySchema>; note: string } {
  const store = new Store({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
  store.apply({ name: "add-source", args: { name: "Listing", address: FAR } }, { author: OWNER });
  store.apply({ name: "add-note", args: { name: "Look at it", target: FAR } }, { author: EDITOR });
  const source = (store.graph.nodesOfKind("source" as never)[0] as unknown as { id: string }).id;
  const note = (store.graph.nodesOfKind("note" as never)[0] as unknown as { id: string }).id;
  store.apply({ name: "connect-note-from", args: { id: note, to: source } }, { author: OWNER });
  return { store, note };
}

/** A run twice, so the second is past the first run's dry run after a change. */
async function twice(app: GraviewApp<AnySchema>, setter?: (setBy: WorkflowSetter | undefined) => Principal | undefined) {
  const { store, note } = storeOf(app);
  const log = memoryWorkflowLog();
  const options = { app, store, log, workflow: "keep", ...(setter ? { setter } : {}) };
  const first = await runWorkflow(options);
  return { first, run: await runWorkflow(options), store, note };
}

const linking = (about: unknown) => [{ act: "edit-note", over: { kind: "note" }, args: { id: "$subject", about } }];
const editorSet = { setBy: { id: "u:editor", name: "Ed", roles: ["editor"] } };
const ownerSet = { setBy: { id: "u:owner", name: "Olive", roles: ["owner"] } };
const linked = (store: Store<AnySchema>) => store.graph.nodesOfKind("note").map((node) => (node as Record<string, unknown>)["about"] ?? null);
const heldBack = (run: { readonly heldBack: readonly { readonly why: string }[] }) => run.heldBack.map((one) => one.why).join(" ");

describe("a workflow step's address", () => {
  for (const [said, about] of [
    ["a field", { expr: "target" }],
    ["a computed value", { expr: "aim" }],
    ["another record", { expr: "from.address" }],
  ] as const) {
    it(`is judged as it runs where it is read from ${said}`, async () => {
      const { first, run, store } = await twice(appWith({ ...editorSet, steps: linking(about) }));
      // The dry run after a change says it as well.
      expect(heldBack(first)).toContain("cannot run as it is set");
      expect(run.changed).toEqual([]);
      expect(linked(store)).toEqual([null]);
      expect(heldBack(run)).toContain("cannot run as it is set");
      expect(heldBack(run)).not.toContain("@nick/house");
      expect(run.ownerNote).toContain("reaches another app (@nick/house)");
      // The same step, set by the owner, links it.
      const owned = await twice(appWith({ ...ownerSet, steps: linking(about) }));
      expect(owned.run.outcome).toBe("ok");
      expect(linked(owned.store)).toEqual([FAR]);
    });
  }

  it("is judged as it stands when the step runs, not as it stood when the workflow was set", async () => {
    const app = appWith({ ...editorSet, steps: linking({ expr: "target" }) });
    const { store, note } = storeOf(app);
    store.apply({ name: "edit-note", args: { id: note, target: "" } }, { author: EDITOR });
    const log = memoryWorkflowLog();
    const options = { app, store, log, workflow: "keep", setter: () => EDITOR };
    await runWorkflow(options);
    store.apply({ name: "edit-note", args: { id: note, target: FAR } }, { author: EDITOR });
    const run = await runWorkflow(options);
    expect(linked(store)).toEqual([null]);
    expect(run.ownerNote).toContain("reaches another app");
  });

  it("is judged by who set the workflow as the host says they are now", async () => {
    const { run, store } = await twice(appWith({ ...ownerSet, steps: linking({ expr: "target" }) }), () => ({ ...OWNER, roles: ["editor"] }));
    expect(linked(store)).toEqual([null]);
    expect(run.ownerNote).toContain("reaches another app");
  });

  it("is refused where who set the workflow cannot be told", async () => {
    const { run, store } = await twice(appWith({ ...ownerSet, steps: linking({ expr: "target" }) }), () => {
      throw new Error("the directory is down");
    });
    expect(run.outcome).toBe("held");
    expect(linked(store)).toEqual([null]);
    expect(run.ownerNote).toContain("could not be told");
  });

  it("written as it is, holds the workflow before it runs, as before", async () => {
    const { run, store } = await twice(appWith({ ...editorSet, steps: linking(FAR) }));
    expect(run.outcome).toBe("held");
    expect(linked(store)).toEqual([null]);
    const owned = await twice(appWith({ ...ownerSet, steps: linking(FAR) }));
    expect(owned.run.outcome).toBe("ok");
    expect(linked(owned.store)).toEqual([FAR]);
  });

  it("cleared, takes nothing out of the app, whoever set the workflow", async () => {
    for (const workflow of [ownerSet, {}, editorSet]) {
      const app = appWith({ ...workflow, steps: linking(null) });
      const { store, note } = storeOf(app);
      store.apply({ name: "edit-note", args: { id: note, about: FAR } }, { author: OWNER });
      const log = memoryWorkflowLog();
      await runWorkflow({ app, store, log, workflow: "keep" });
      const run = await runWorkflow({ app, store, log, workflow: "keep" });
      expect(heldBack(run)).toBe("");
      expect(linked(store)).toEqual([null]);
    }
  });

  it("within the app runs for a member who set the workflow", async () => {
    const steps = [{ act: "connect-note-next", over: { kind: "note" }, args: { id: "$subject", to: "$subject" } }];
    const { run, store, note } = await twice(appWith({ ...editorSet, steps }));
    expect(heldBack(run)).toBe("");
    expect(run.outcome).not.toBe("held");
    expect(store.graph.out(note, "next").map((node) => node.id)).toEqual([note]);
  });
});
