import { compileDocument } from "@graview/core/check";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import type { WorkflowSetter } from "@graview/core/workflows";
import { describe, expect, it } from "vitest";
import { createToolRuntime } from "../../src/index.js";
import { memoryWorkflowLog, runWorkflow, seatWorkflows } from "../../src/workflows.js";

/*
 * A WORKFLOW RUNS ONLY WHILE ITS SETTER MAY SET IT: a run asks the host who
 * set the workflow is now (`setter`), and goes ahead only where they hold
 * the role it runs as. Otherwise it is held, says so in words that name no
 * role, and tells only the app's owner why (`ownerNote`). Without the
 * host's word, a workflow that says its setter is judged by the roles kept
 * with it, and one that says none runs as before.
 */

const OWNER: Principal = { kind: "human", id: "u:owner", name: "Olive", roles: ["owner"] };
const EDITOR: Principal = { kind: "human", id: "u:editor", name: "Ed", roles: ["editor"] };

const fill = { title: "Fill out next week's events", when: [{ every: "sunday 18:00" }], steps: [{ act: "add-event", over: { kind: "routine", where: "active" }, args: { name: { expr: "name" } }, key: "{id}" }] };

function appWith(workflow: Record<string, unknown>, policed = true): GraviewApp<AnySchema> {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Home",
    kinds: {
      routine: { label: "{name}", fields: { name: { type: "string", required: true }, active: { type: "boolean" } } },
      event: { label: "{name}", fields: { name: { type: "string", required: true } } },
    },
    acts: {
      "add-routine": { title: "Add a routine", args: { name: { type: "string", required: true } }, effects: [{ create: "routine", set: { name: "$name", active: true } }] },
      "add-event": { title: "Add an event", args: { name: { type: "string", required: true } }, effects: [{ create: "event", set: { name: "$name" } }] },
    },
    roles: ["owner", "editor"],
    ...(policed ? { policy: { grants: [{ roles: ["owner"], mutations: "*" }, { roles: ["editor"], mutations: ["add-event"] }], sees: [{ roles: "*", kinds: ["routine", "event"] }] } } : {}),
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  // Declared on the app as a host hands it: a run is held to who set it apart from the checker.
  return Object.assign(compiled.app as GraviewApp<AnySchema>, { workflows: { fill: { ...fill, ...workflow } } });
}

function storeOf(app: GraviewApp<AnySchema>): Store<AnySchema> {
  const store = new Store({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
  store.apply({ name: "add-routine", args: { name: "Swim practice" } }, { author: OWNER });
  return store;
}

/** A run twice, so the second is past the first run's dry run after a change. */
async function twice(app: GraviewApp<AnySchema>, setter?: (setBy: WorkflowSetter | undefined) => Principal | undefined) {
  const store = storeOf(app);
  const log = memoryWorkflowLog();
  const options = { app, store, log, workflow: "fill", ...(setter ? { setter } : {}) };
  await runWorkflow(options);
  return { run: await runWorkflow(options), store, log };
}

const ownerSet = { runsAs: "owner", setBy: { id: "u:owner", name: "Olive", roles: ["owner"] } };

describe("a workflow and who set it", () => {
  it("runs as the owner while its setter, the owner, holds the role", async () => {
    const app = appWith(ownerSet);
    const asked: unknown[] = [];
    const { run } = await twice(app, (setBy) => (asked.push(setBy), OWNER));
    expect(run.outcome).toBe("ok");
    expect(run.made.length).toBe(1);
    expect(asked[0]).toEqual({ id: "u:owner", name: "Olive", roles: ["owner"] });
  });

  it("stops once the role is taken from its setter, saying so in words that name no role, and why to the owner alone", async () => {
    const app = appWith(ownerSet);
    const { run, store, log } = await twice(app, () => ({ ...OWNER, roles: [] }));
    expect(run.outcome).toBe("held");
    expect(run.made).toEqual([]);
    expect(run.notes.join(" ")).toContain("cannot run as it is set");
    expect(run.notes.join(" ")).not.toContain("owner”");
    expect(run.ownerNote).toContain("runs as “owner”");
    // The owner's seat is told why; an editor's is not.
    const workflows = seatWorkflows({ app, store, log, setter: () => ({ ...OWNER, roles: [] }) });
    const asOwner = await createToolRuntime(store, { author: OWNER, app, workflows }).call("run_workflow", { name: "fill" });
    expect((asOwner as { data?: { ownerNote?: string } }).data?.ownerNote).toContain("runs as “owner”");
    const asEditor = await createToolRuntime(store, { author: EDITOR, app, workflows }).call("run_workflow", { name: "fill" });
    expect((asEditor as { data?: object }).data).not.toHaveProperty("ownerNote");
  });

  it("stops when its setter is no longer a member", async () => {
    const { run } = await twice(appWith(ownerSet), () => undefined);
    expect(run.outcome).toBe("held");
    expect(run.ownerNote).toContain("no longer a member");
  });

  it("does not run as the owner for an editor who set it, by the host's word or by the roles kept with it", async () => {
    const editorSet = { runsAs: "owner", setBy: { id: "u:editor", roles: ["editor"] } };
    expect((await twice(appWith(editorSet), () => EDITOR)).run.outcome).toBe("held");
    expect((await twice(appWith(editorSet))).run.outcome).toBe("held");
    // Nor as the app's own actor.
    expect((await twice(appWith({ setBy: { id: "u:editor", roles: ["editor"] } }), () => EDITOR)).run.outcome).toBe("held");
  });

  it("runs one that says no setter as before, and as the host says its owner is", async () => {
    expect((await twice(appWith({ runsAs: "owner" }))).run.outcome).toBe("ok");
    expect((await twice(appWith({ runsAs: "owner" }), (setBy) => (setBy === undefined ? OWNER : undefined))).run.outcome).toBe("ok");
    expect((await twice(appWith({ runsAs: "owner" }), () => EDITOR)).run.outcome).toBe("held");
  });

  it("runs, in an app with no policy, one a member set to run as the app's own actor, as the edit let them", async () => {
    const member: Principal = { kind: "human", id: "u:m", roles: ["editor"] };
    expect((await twice(appWith({ setBy: { id: "u:m", roles: ["editor"] } }, false), () => member)).run.outcome).toBe("ok");
  });

  it("runs one the owner set to run as a narrower role", async () => {
    expect((await twice(appWith({ runsAs: "editor", setBy: { id: "u:owner", roles: ["owner"] } }), () => OWNER)).run.outcome).toBe("ok");
  });
});
