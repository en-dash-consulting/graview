import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { bindKindHost, declarationHash, systemDeclaration, type HostActed, type HostManifest, type HostRecord, type KindHost } from "@graview/core/host";
import { describe, expect, it } from "vitest";
import { memoryWorkflowLog, runWorkflow, workflowsOnHostChanged } from "../../src/workflows.js";

/*
 * A WORKFLOW THE HOST'S CHANGE STARTS READS AND ACTS AS ITS DECLARED SEAT
 * (Graview HQ feature:f-host-backed-kinds). The host says records of a kind
 * it keeps changed; each workflow that starts on that (`hostChanged`) runs
 * as the seat it says (`runsAs`): it reads the records the host named as
 * that seat — the host answering that seat, the sight judging what it is
 * served — runs its act steps over them, and asks the host's own acts as
 * that seat. Never as the system; a workflow that says no seat never runs.
 */

const manifest: HostManifest = { collections: { apps: { fields: { name: "string", stage: "string", secret: "string" }, acts: ["app.rename", "app.leave"] } } };

const noted = { title: "Note what changed", when: [{ hostChanged: "app" }], runsAs: "member", steps: [{ act: "add-pin", over: { kind: "app" }, args: { note: { expr: "name" } } }] };
const renamed = { title: "Rename what is new", when: [{ hostChanged: "app" }], runsAs: "member", steps: [{ act: "rename-app", over: { kind: "app", where: "stage == 'new'" }, args: { name: "Renamed" } }] };
const guarded = { title: "Pin as a guest", when: [{ hostChanged: "app" }], runsAs: "guest", steps: [{ act: "add-pin", over: { kind: "app" }, args: { note: { expr: "name" } } }] };

const documentWith = (workflows: Record<string, unknown>) => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  roles: ["member", "guest"],
  kinds: {
    app: { host: "apps", label: "{name}", fields: { name: { type: "string", required: true }, stage: { type: "string" }, secret: { type: "string" } } },
    pin: { label: "{note}", fields: { note: { type: "string" } } },
  },
  acts: {
    "add-pin": { title: "Pin it", creates: "pin", writes: ["note"] },
    "rename-app": { title: "Rename", on: "app", host: "app.rename", by: ["person", "agent"], args: { name: { type: "string" } } },
    "leave-app": { title: "Leave", on: "app", host: "app.leave", by: ["person"] },
  },
  policy: {
    grants: [{ roles: ["member"], mutations: "*" }, { roles: ["guest"], mutations: ["leave-app"] }],
    // A member is served only the apps that are new or live: the host's answer is judged by the sight too.
    sees: [
      { roles: ["member"], kinds: ["app"], where: { field: "stage", is: ["new", "live"] } },
      { roles: ["member", "guest"], kinds: ["pin"] },
      { roles: ["guest"], kinds: ["app"] },
    ],
  },
  workflows,
});

/** A host that answers every seat with a role here the same apps, and keeps what it was asked and as whom. */
class FakeHost implements KindHost {
  readonly asked: { readonly call: string; readonly seat: Principal; readonly requestId?: string; readonly args?: unknown }[] = [];
  readonly records: HostRecord[] = [
    { id: "a1", fields: { name: "Ledger", stage: "new", secret: "s1" }, version: "1" },
    { id: "a2", fields: { name: "Vault", stage: "hidden", secret: "s2" }, version: "1" },
    { id: "a3", fields: { name: "Atlas", stage: "live", secret: "s3" }, version: "1" },
  ];
  answer: () => HostActed = () => ({ ok: true, changed: [{ kind: "app", ids: ["a1"] }] });
  /** What the host does while it is acting, before it answers. */
  during: () => Promise<void> = async () => {};
  manifest(): HostManifest {
    return manifest;
  }
  async read(seat: Principal, _kind: string, ids: readonly string[]): Promise<readonly (HostRecord | null)[]> {
    this.asked.push({ call: "read", seat });
    return ids.map((id) => this.records.find((record) => record.id === id) ?? null);
  }
  async find(seat: Principal): Promise<{ records: readonly HostRecord[] }> {
    this.asked.push({ call: "find", seat });
    return { records: this.records };
  }
  async act(seat: Principal, _kind: string, act: string, id: string | null, args: Readonly<Record<string, unknown>>, meta: { readonly requestId: string }): Promise<HostActed> {
    this.asked.push({ call: `act:${act}:${id}`, seat, requestId: meta.requestId, args });
    await this.during();
    return this.answer();
  }
}

const setUp = (workflows: Record<string, unknown>) => {
  const raw = documentWith(workflows);
  const system = systemDeclaration({ manifest, hashes: [declarationHash(raw)], app: "app_yours" });
  const compiled = compileDocument(raw, { system, app: "app_yours" });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((f) => f.severity === "error")));
  const app = compiled.app as GraviewApp<AnySchema>;
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}) });
  const host = new FakeHost();
  return { app, store, host, binding: bindKindHost(app, host, { name: "Graview Cloud" }), log: memoryWorkflowLog() };
};

const NOW = "2026-12-18T10:00:00.000Z";
const LATER = "2026-12-18T10:05:00.000Z";

describe("a workflow the host's change starts", () => {
  it("reads the records the host named as its declared seat, judged by the sight, and acts on each it is served", async () => {
    const { app, store, host, binding, log } = setUp({ noted });
    const changed = { kind: "app", ids: ["a1", "a2"] };
    const [first] = await workflowsOnHostChanged({ app, store, log, host: binding, changed, now: NOW });
    // The first run after a change is dry, as every workflow's is.
    expect(first).toMatchObject({ workflow: "noted", dry: true, trigger: { kind: "hostChanged", of: "app", records: ["a1", "a2"] } });
    const [run] = await workflowsOnHostChanged({ app, store, log, host: binding, changed, now: LATER });
    expect(run).toMatchObject({ outcome: "ok", dry: false });
    // Vault is answered by the host but kept from a member by the sight: only Ledger is pinned.
    expect(store.graph.allNodes().map((node) => (node as { note?: string }).note)).toEqual(["Ledger"]);
    expect(store.graph.allNodes()).toHaveLength(1);
    // The host was asked as the declared seat, every time: an agent holding the role alone, never the system.
    expect(host.asked.length).toBeGreaterThan(0);
    for (const one of host.asked) expect(one.seat).toMatchObject({ kind: "agent", id: "workflow:noted", automated: true, roles: ["member"] });
    expect(store.log.all().at(-1)!.author).toMatchObject({ kind: "agent", id: "workflow:noted", roles: ["member"] });
  });

  it("asks the host's own act as the seat, over the records the step picks, under a request id that names the run", async () => {
    const { app, store, host, binding, log } = setUp({ renamed });
    const changed = { kind: "app", ids: ["a1", "a3"] };
    const [dry] = await workflowsOnHostChanged({ app, store, log, host: binding, changed, now: NOW });
    expect(dry!.notes).toContain("Step 1: it would ask Graview Cloud to “Rename” (“Rename what is new” for Ledger); nothing was asked.");
    expect(host.asked.filter((one) => one.call.startsWith("act:"))).toEqual([]);
    const [run] = await workflowsOnHostChanged({ app, store, log, host: binding, changed, now: LATER });
    const acts = host.asked.filter((one) => one.call.startsWith("act:"));
    // Atlas is live, not new: only Ledger is renamed.
    expect(acts.map((one) => [one.call, one.args])).toEqual([["act:app.rename:a1", { name: "Renamed" }]]);
    expect(acts[0]!.seat).toMatchObject({ kind: "agent", id: "workflow:renamed", roles: ["member"] });
    expect(acts[0]!.requestId!.startsWith(`${run!.id}:0:`)).toBe(true);
    expect(run).toMatchObject({ outcome: "ok", changed: ["a1"] });
    // The host's act is kept under the run, so Activity says it with the run.
    expect(store.log.all().at(-1)).toMatchObject({ hostActed: { kind: "app", act: "rename-app" }, lineage: { run: run!.id } });
    // The host's change that act made, said back with its request, starts nothing again.
    expect(await workflowsOnHostChanged({ app, store, log, host: binding, changed: { kind: "app", ids: ["a1"], by: acts[0]!.requestId! }, now: LATER })).toEqual([]);
    // Said back plainly, with no request, it does not either: the run changed Ledger a moment ago.
    expect(await workflowsOnHostChanged({ app, store, log, host: binding, changed: { kind: "app", ids: ["a1"] }, now: "2026-12-18T10:05:10.000Z" })).toEqual([]);
    expect(host.asked.filter((one) => one.call.startsWith("act:"))).toHaveLength(1);
  });

  it("is not started again by its own change the host says plainly while its run is still waiting on the host", async () => {
    const { app, store, host, binding, log } = setUp({ renamed });
    const changed = { kind: "app", ids: ["a1"] };
    await workflowsOnHostChanged({ app, store, log, host: binding, changed, now: NOW });
    const meanwhile: unknown[] = [];
    host.during = async () => void meanwhile.push(...(await workflowsOnHostChanged({ app, store, log, host: binding, changed, now: LATER })));
    await workflowsOnHostChanged({ app, store, log, host: binding, changed, now: LATER });
    expect(meanwhile).toEqual([]);
    expect(host.asked.filter((one) => one.call.startsWith("act:"))).toHaveLength(1);
  });

  it("holds its seat to the role's grants: an act the role is not granted is refused, and said", async () => {
    const { app, store, binding, log } = setUp({ guarded });
    const changed = { kind: "app", ids: ["a1"] };
    await workflowsOnHostChanged({ app, store, log, host: binding, changed, now: NOW });
    const [run] = await workflowsOnHostChanged({ app, store, log, host: binding, changed, now: LATER });
    expect(run!.outcome).toBe("partial");
    expect(run!.heldBack).toHaveLength(1);
    expect(store.graph.allNodes()).toEqual([]);
  });

  it("never runs one that reaches the host's kind with no seat to act as, and never asks the host for it", async () => {
    const { app, store, host, binding, log } = setUp({ noted });
    const { runsAs: _none, ...unseated } = noted;
    Object.assign(app, { workflows: { noted: unseated } });
    expect(await workflowsOnHostChanged({ app, store, log, host: binding, changed: { kind: "app" }, now: NOW })).toEqual([]);
    const run = await runWorkflow({ app, store, log, workflow: "noted", host: binding, trigger: { kind: "hostChanged", of: "app", records: ["a1"] }, now: NOW });
    expect(run).toMatchObject({ outcome: "held", notes: ["“Note what changed” reaches app, which the host keeps, and says no seat to act as (runsAs): it did not run."] });
    expect(host.asked).toEqual([]);
  });

  it("never reads the host for a workflow that does not start on its change, even handed such a trigger directly", async () => {
    const { app, store, host, binding, log } = setUp({ noted, plain: { title: "Pin by hand", when: [{ byHand: true }], steps: [{ act: "add-pin", args: { note: "x" } }] } });
    await runWorkflow({ app, store, log, workflow: "plain", host: binding, trigger: { kind: "hostChanged", of: "app", records: ["a1"] }, now: NOW });
    expect(host.asked).toEqual([]);
  });

  it("says so when no host was handed to the run, and reads nothing", async () => {
    const { app, store, log } = setUp({ noted });
    const run = await runWorkflow({ app, store, log, workflow: "noted", trigger: { kind: "hostChanged", of: "app", records: ["a1"] }, now: NOW });
    expect(run.notes).toContain("The host was not handed to this run, so the app records it said changed were not read.");
    expect(store.graph.allNodes()).toEqual([]);
  });
});
