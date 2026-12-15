import { describe, expect, it } from "vitest";
import type { AnySchema, Lineage, Store } from "@graview/core";
import { suggestions } from "@graview/core/tidying";
import { farAppShapeOf, memoryWorkflowLog, runWorkflow, type FarApp, type FarOrigin } from "@graview/tools/workflows";
import { universeFarApps } from "../../src/runtime/far.js";
import type { UniverseSeat } from "../../src/runtime/types.js";
import { compiled, held, host, type HeldApp } from "../support/universe.js";

/*
 * A WORKFLOW STEP ACTS IN ANOTHER APP THROUGH THE UNIVERSE (Graview HQ
 * feature:f-universe-host-carries-cross-app). The hub answers `FarApps` over
 * any host: the app a step names is found by its address and opened as the
 * workflow owner's seat; an owner there consents, so the act is applied; an
 * editor's waits in that app's Suggested tray; one who may open it but not
 * change it is denied in the host's words; one who may not open it, or the
 * workflow's own app, is not reached. Every act is a step of the run, past
 * the plan's steps refused, and is said there as the workflow in its app.
 */

const PUBLIC = "@self/public";
const publicDoc = {
  format: "graview-document",
  formatVersion: 1,
  name: "Graview Public",
  roles: ["owner", "editor", "viewer"],
  kinds: { ticket: { label: "{title}", fields: { title: { type: "string", required: true }, status: { type: "enum", options: ["open", "done"] } } } },
  acts: { "set-ticket-status": { title: "Set a ticket's status", on: "ticket", args: { status: { type: "enum", options: ["open", "done"], required: true } }, sets: { status: "$status" } } },
  policy: { grants: [{ roles: ["owner", "editor"], mutations: "*" }], sees: [{ roles: ["owner", "editor", "viewer"], kinds: ["ticket"] }] },
};
const HQ_DOC = {
  format: "graview-document",
  formatVersion: 1,
  name: "HQ",
  kinds: { ticket: { label: "{title}", fields: { title: { type: "string", required: true }, status: { type: "enum", options: ["open", "done"] }, publicId: { type: "string" } } } },
  workflows: {
    "sync-tickets": {
      title: "Keep Graview Public's tickets in step",
      when: [{ every: "day 07:00" }],
      approve: "apply",
      steps: [{ act: `${PUBLIC}/set-ticket-status`, over: { kind: "ticket" }, args: { id: { expr: "publicId" }, status: { expr: "status" } }, key: "{publicId}" }],
    },
  },
};
const HQ = compiled(HQ_DOC);
const NOW = "2026-12-15T07:00:00.000Z";
const tickets = { nodes: [{ id: "t-1", kind: "ticket", title: "Login broken", status: "open" }], edges: [] };

/** Graview Public as the owner of HQ holds a seat there: `role`, or no seat at all. */
const publicFor = (role: "owner" | "editor" | "viewer" | null, extra: Partial<HeldApp> = {}): HeldApp =>
  held(PUBLIC, publicDoc, tickets, {
    unlisted: true,
    seat: (person) => (role === null ? { refused: "Not yours." } : { ...person, roles: [role] }),
    mayChange: () => (role === "owner" ? "apply" : role === "editor" ? "suggest" : { refused: "the owner of this workflow's app may not change that app, so its workflows may not either" }),
    ...extra,
  });
const owner: UniverseSeat = { person: { kind: "human", id: "user:nick" }, via: "system" };
const from = { address: "@self/hq" as const, id: "app_hq", name: "HQ" };
const origin: FarOrigin = { workflow: "sync-tickets", title: "Keep in step", run: "workflow:sync-tickets:1", step: 0, author: { kind: "system", id: "workflow:sync-tickets", automated: true } as never, dry: false };
const lineage = { basis: "HQ closed it", run: origin.run, actor: "workflow:sync-tickets" } as Lineage;
const statusOf = (store: Store<AnySchema>) => (store.graph.getNode("t-1") as unknown as { status: string }).status;
const call = (as: "apply" | "suggest" | "preview", dry = false) => ({ act: "set-ticket-status", args: { id: "t-1", status: "done" }, as, author: origin.author, lineage, origin: { ...origin, dry } });

describe("a workflow step in another app, through the universe", () => {
  it("applies an owner's act there, said as the workflow in its app, with the run's lineage", async () => {
    const far = publicFor("owner");
    const universe = host([far], { lookup: true });
    const apps = universeFarApps(universe, owner, { from });
    const app = (await apps.otherApp(PUBLIC, origin)) as FarApp;
    expect(await app.act(call("apply"))).toMatchObject({ as: "applied", changed: ["t-1"] });
    expect(statusOf(far.store)).toBe("done");
    const op = far.store.log.all().at(-1)!;
    expect(op.author).toMatchObject({ kind: "system", id: "workflow:sync-tickets@app_hq", name: "Workflow “Keep in step” in HQ", automated: true, onBehalfOf: { id: "user:nick", roles: ["owner"] } });
    expect(op.lineage).toMatchObject({ run: origin.run });
    expect(apps.acted()).toEqual([{ address: PUBLIC, as: "applied" }]);
  });

  it("puts an editor's act in that app's Suggested tray, and only previews a dry run", async () => {
    const far = publicFor("editor");
    const app = (await universeFarApps(host([far], { lookup: true }), owner, { from }).otherApp(PUBLIC, origin)) as FarApp;
    expect(await app.act(call("preview", true))).toMatchObject({ as: "previewed", changed: ["t-1"] });
    expect(await app.act(call("apply"))).toMatchObject({ as: "suggested" });
    expect(statusOf(far.store)).toBe("open");
    expect(suggestions(far.store)).toHaveLength(1);
  });

  it("hands the step that app's acts as the seat is offered them, and its records as it sees them", async () => {
    const far = publicFor("owner");
    const app = (await universeFarApps(host([far], { lookup: true }), owner, { from }).otherApp(PUBLIC, origin)) as FarApp;
    expect(app.shape).toEqual(farAppShapeOf(far.store, "Graview Public", { kind: "human", id: "user:nick", roles: ["owner"] }));
    expect(await app.read("ticket", { limit: 5 })).toEqual([expect.objectContaining({ id: "t-1", label: "Login broken" })]);
  });

  it("denies, in the host's words, an app the seat may open but not change: nothing read, nothing run", async () => {
    const far = publicFor("viewer");
    const universe = host([far], { lookup: true });
    const app = (await universeFarApps(universe, owner, { from }).otherApp(PUBLIC, origin)) as FarApp;
    expect(await app.read("ticket", { limit: 5 })).toEqual({ denied: true });
    expect(await app.act(call("apply"))).toEqual({ as: "refused", error: "the owner of this workflow's app may not change that app, so its workflows may not either" });
    expect(universe.recorded.writes).toEqual([]);
  });

  it("does not reach an app the seat may not open, one at no address, or the workflow's own app", async () => {
    expect(await universeFarApps(host([publicFor(null)], { lookup: true }), owner, { from }).otherApp(PUBLIC, origin)).toBeUndefined();
    expect(await universeFarApps(host([publicFor("owner")], { lookup: true }), owner, { from }).otherApp("@self/nowhere", origin)).toBeUndefined();
    expect(await universeFarApps(host([publicFor("owner")], { lookup: true }), owner, { from: { ...from, address: PUBLIC } }).otherApp(PUBLIC, origin)).toBeUndefined();
  });

  it("counts each act in another app as a step of the run, previews too, and refuses past the plan's steps", async () => {
    const far = publicFor("owner");
    const app = (await universeFarApps(host([far], { lookup: true }), owner, { from, steps: { taken: 2, most: 3, plan: "The Free plan" } }).otherApp(PUBLIC, origin)) as FarApp;
    expect(await app.act(call("preview", true))).toMatchObject({ as: "previewed" });
    expect(await app.act(call("apply"))).toEqual({ as: "refused", error: "The Free plan runs at most 3 steps in one run, counting each act in another app, so “set-ticket-status” did not run there" });
    expect(statusOf(far.store)).toBe("open");
  });

  it("runs a workflow's act step end to end: dry first, then made there", async () => {
    const far = publicFor("owner");
    const hq = held("@self/hq", HQ_DOC, { nodes: [{ id: "h-1", kind: "ticket", title: "Login broken", status: "done", publicId: "t-1" }], edges: [] });
    const farApps = universeFarApps(host([far], { lookup: true }), owner, { from });
    const log = memoryWorkflowLog();
    const first = await runWorkflow({ app: HQ, store: hq.store, log, workflow: "sync-tickets", now: NOW, farApps });
    expect(first.far?.map((one) => one.as)).toEqual(["previewed"]);
    const second = await runWorkflow({ app: HQ, store: hq.store, log, workflow: "sync-tickets", now: NOW, farApps });
    expect(second.far?.map((one) => [one.app, one.as])).toEqual([[PUBLIC, "applied"]]);
    expect(statusOf(far.store)).toBe("done");
  });
});
