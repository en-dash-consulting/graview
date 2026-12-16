import { describe, expect, it } from "vitest";
import type { AnySchema, Lineage, Principal, Store } from "@graview/core";
import { FAR_BATCH } from "@graview/core/linked";
import { acceptSuggestion, suggest, suggestions } from "@graview/core/tidying";
import { memoryWorkflowLog, runWorkflow, type FarApp, type FarOrigin } from "@graview/tools/workflows";
import { actInApp, universeFarApps } from "../../src/runtime/far.js";
import type { FarWrite, UniverseSeat } from "../../src/runtime/types.js";
import { compiled, held, host } from "../support/universe.js";

/*
 * A FAR ACT IS MADE ONCE EVERYWHERE (Graview HQ
 * feature:f-far-act-made-once-everywhere). A workflow step that says a key
 * for its change keys its far act by the step and the change here it
 * answers, so a retried run of one change is the same act there, and a
 * later change — a value set back included — is another; the far app's door keeps what each
 * key made past a compaction, keys a suggestion the same way, and answers a
 * key only to the author that made it. A batch in the far: space is kept by
 * a far act's door alone: a change names a batch of its own.
 */
const PUBLIC = "@self/public";
const publicDoc = {
  format: "graview-document",
  formatVersion: 1,
  name: "Graview Public",
  roles: ["owner"],
  kinds: { ticket: { label: "{title}", fields: { title: { type: "string", required: true }, count: { type: "number" } } } },
  acts: { "bump-ticket": { title: "Bump a ticket", on: "ticket", args: { count: { type: "number", required: true } }, sets: { count: "$count" } }, "add-ticket": { title: "Add a ticket", creates: "ticket" } },
  policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner"], kinds: ["ticket"] }] },
};
const tickets = { nodes: [{ id: "t-1", kind: "ticket", title: "Login broken", count: 0 }], edges: [] };
const owner: UniverseSeat = { person: { kind: "human", id: "user:nick" }, via: "system" };
const from = { address: "@self/hq" as const, id: "app_hq", name: "HQ" };
const originOf = (run: string): FarOrigin => ({ workflow: "sync", title: "Keep in step", run, step: 0, author: { kind: "system", id: "workflow:sync", automated: true } as never, dry: false });
const lineageOf = (run: string, key?: string) => ({ basis: "HQ said so", run, actor: "workflow:sync", ...(key ? { key } : {}) }) as Lineage;
const added = (store: Store<AnySchema>) => store.graph.nodesOfKind("ticket" as never).length;
const nick = { kind: "human", id: "user:nick", roles: ["owner"] } as Principal;
const write = (key: string, extra: Partial<FarWrite> = {}): FarWrite => ({ key, act: "add-ticket", args: { title: "Once" }, as: "apply", author: { id: "workflow:sync@app_hq", name: "Workflow" }, lineage: lineageOf("workflow:sync:1"), via: "workflow:sync", ...extra });

function universe() {
  const far = held(PUBLIC, publicDoc, tickets, { seat: (person) => ({ ...person, roles: ["owner"] }), mayChange: () => "apply" });
  return { far, hub: host([far], { lookup: true }) };
}

async function runOnce(hub: ReturnType<typeof host>, run: string, call: { act: string; args: Record<string, unknown>; key?: string; source?: string }, seat: UniverseSeat = owner) {
  const origin = originOf(run);
  const app = (await universeFarApps(hub, seat, { from }).otherApp(PUBLIC, origin)) as FarApp;
  return app.act({ act: call.act, args: call.args, as: "apply", author: origin.author, lineage: lineageOf(run, call.key), origin, ...(call.source ? { source: call.source } : {}) });
}

/** HQ keeps a ticket in step with Graview Public's: each run sets the far ticket's count to HQ's, keyed by the ticket. */
const HQ_DOC = {
  format: "graview-document",
  formatVersion: 1,
  name: "HQ",
  kinds: { ticket: { label: "{title}", fields: { title: { type: "string", required: true }, count: { type: "number" }, publicId: { type: "string" } } } },
  workflows: {
    "keep-count": {
      title: "Keep Graview Public's count in step",
      when: [{ every: "day 07:00" }],
      approve: "apply",
      steps: [{ act: `${PUBLIC}/bump-ticket`, over: { kind: "ticket" }, args: { id: { expr: "publicId" }, count: { expr: "count" } }, key: "{publicId}" }],
    },
  },
};

describe("a far act keyed by its step and the change it answers", () => {
  it("writes a value set back to what an earlier run wrote: A, then B, then A again, three times", async () => {
    const { far, hub } = universe();
    const hq = held("@self/hq", HQ_DOC, { nodes: [{ id: "h-1", kind: "ticket", title: "Login broken", count: 1, publicId: "t-1" }], edges: [] });
    const app = compiled(HQ_DOC);
    const log = memoryWorkflowLog();
    const run = () => runWorkflow({ app, store: hq.store, log, workflow: "keep-count", now: "2026-12-15T07:00:00.000Z", farApps: universeFarApps(hub, owner, { from }) });
    const set = (count: number) => hq.store.applyPrimitives([{ op: "patch-node", id: "h-1", before: {}, after: { count } } as never]);
    await run(); // The first run after the workflow is added is dry.
    const counts: unknown[] = [];
    for (const count of [1, 2, 1]) {
      if (count !== 1 || counts.length > 0) set(count);
      expect((await run()).far?.map((one) => one.as)).toEqual(["applied"]);
      counts.push((far.store.graph.getNode("t-1") as unknown as { count: number }).count);
    }
    expect(counts).toEqual([1, 2, 1]);
    const keys = hub.recorded.writes.filter((one) => one.write.as === "apply").map((one) => one.write.key);
    expect(new Set(keys).size).toBe(3);
    // Run again with nothing changed in HQ: the same change, under the same key, made once.
    await run();
    const again = hub.recorded.writes.filter((one) => one.write.as === "apply").map((one) => one.write.key);
    expect(again.at(-1)).toBe(keys.at(-1));
  });

  it("is made once when a run of the same change is tried again", async () => {
    const { far, hub } = universe();
    await runOnce(hub, "workflow:sync:1", { act: "bump-ticket", args: { id: "t-1", count: 3 }, key: "t-1", source: "op:41" });
    far.store.apply({ name: "bump-ticket", args: { id: "t-1", count: 9 } }, { author: nick });
    const again = await runOnce(hub, "workflow:sync:2", { act: "bump-ticket", args: { id: "t-1", count: 3 }, key: "t-1", source: "op:41" });
    const [one, two] = hub.recorded.writes.map((it) => it.write.key);
    expect(one).toMatch(/^wf\.[0-9a-f]{40}$/);
    expect(two).toBe(one);
    expect(again).toMatchObject({ as: "applied" });
    expect((far.store.graph.getNode("t-1") as unknown as { count: number }).count).toBe(9);
  });

  it("keys a run for another person apart, so their same change is theirs and not refused", async () => {
    const { far, hub } = universe();
    await runOnce(hub, "workflow:sync:1", { act: "add-ticket", args: { title: "From HQ" }, key: "hq-42", source: "op:7" });
    const ada: UniverseSeat = { person: { kind: "human", id: "user:ada" }, via: "system" };
    expect(await runOnce(hub, "workflow:sync:2", { act: "add-ticket", args: { title: "From HQ" }, key: "hq-42", source: "op:7" }, ada)).toMatchObject({ as: "applied" });
    const [one, two] = hub.recorded.writes.map((it) => it.write.key);
    expect(two).not.toBe(one);
    expect(added(far.store)).toBe(3);
  });

  it("is a new act in every run where the step says no key", async () => {
    const { far, hub } = universe();
    await runOnce(hub, "workflow:sync:3", { act: "add-ticket", args: { title: "Unkeyed" }, source: "op:7" });
    await runOnce(hub, "workflow:sync:4", { act: "add-ticket", args: { title: "Unkeyed" }, source: "op:7" });
    expect(new Set(hub.recorded.writes.map((it) => it.write.key)).size).toBe(2);
    expect(added(far.store)).toBe(3);
  });
});

describe("a far key at the app's door", () => {
  it("is still made once after the change it made went behind a compaction, and after a second", async () => {
    const { far } = universe();
    const first = await actInApp(far.store, nick, write("run:1:0:1"));
    expect(first).toMatchObject({ as: "applied", batch: "far:run:1:0:1" });
    far.store.apply({ name: "bump-ticket", args: { id: "t-1", count: 1 } }, { author: nick });
    far.store.compact(far.store.checkpoint({ seq: far.store.log.length })!);
    expect(far.store.log.opsInBatch("far:run:1:0:1")).toEqual([]);
    expect(await actInApp(far.store, nick, write("run:1:0:1"))).toMatchObject({ as: "applied", op: (first as { op: string }).op, batch: "far:run:1:0:1" });
    far.store.apply({ name: "bump-ticket", args: { id: "t-1", count: 2 } }, { author: nick });
    far.store.compact(far.store.checkpoint({ seq: far.store.log.length })!);
    expect(await actInApp(far.store, nick, write("run:1:0:1"))).toMatchObject({ as: "applied", batch: "far:run:1:0:1" });
    expect(added(far.store)).toBe(2);
  });

  it("keeps what each key made out of what a seat is served past a compaction", async () => {
    const { far } = universe();
    await actInApp(far.store, nick, write("run:1:0:4"));
    far.store.compact(far.store.checkpoint({ seq: far.store.log.length })!);
    expect(far.store.log.horizonEpoch()?.far).toBeDefined();
    expect(far.store.seenBy(nick).log.epochs()[0]).not.toHaveProperty("far");
  });

  it("answers a keyed suggestion a person accepted there as applied", async () => {
    const { far } = universe();
    const asked = write("run:1:0:5", { as: "suggest", act: "bump-ticket", args: { id: "t-1", count: 8 } });
    const first = (await actInApp(far.store, nick, asked)) as { op: string };
    acceptSuggestion(far.store, first.op, { author: nick });
    expect(await actInApp(far.store, nick, asked)).toMatchObject({ as: "applied" });
  });

  it("puts a keyed suggestion in the tray once, however often it arrives, under its key's batch", async () => {
    const { far } = universe();
    const asked = write("run:1:0:2", { as: "suggest", act: "bump-ticket", args: { id: "t-1", count: 7 } });
    const first = await actInApp(far.store, nick, asked);
    expect(first).toMatchObject({ as: "suggested", batch: "far:run:1:0:2" });
    expect(await actInApp(far.store, nick, asked)).toEqual(first);
    expect(suggestions(far.store)).toHaveLength(1);
  });

  it("answers a key only to the author that made it, for the same person", async () => {
    const { far } = universe();
    await actInApp(far.store, nick, write("run:1:0:3"));
    expect(await actInApp(far.store, nick, write("run:1:0:3", { author: { id: "workflow:other@app_hq", name: "Another" } }))).toMatchObject({ as: "refused" });
    expect(await actInApp(far.store, { ...nick, id: "user:ada" }, write("run:1:0:3"))).toMatchObject({ as: "refused" });
    expect(added(far.store)).toBe(2);
  });
});

describe("a batch in the far: space", () => {
  it("is kept by a far act's door alone: a change, a host's primitives, an undo and a suggestion each name a batch of their own", () => {
    const { far } = universe();
    const store = far.store;
    const calls = [{ name: "bump-ticket", args: { id: "t-1", count: 4 } }];
    expect(() => store.applyAll(calls, { author: nick, batch: "far:run:1:0:1" })).toThrow(/batch of its own/);
    expect(() => store.applyPrimitives([{ op: "patch-node", id: "t-1", before: { count: 0 }, after: { count: 4 } } as never], { batch: "far:x" })).toThrow(/batch of its own/);
    const made = store.applyAll(calls, { author: nick });
    expect(() => store.undo([made.batch], { author: nick, batch: "far:x" })).toThrow(/batch of its own/);
    // The door names it, through the store's own key for it.
    expect(store.applyAll([{ name: "bump-ticket", args: { id: "t-1", count: 5 } }], { author: nick, [FAR_BATCH]: "far:door:1" }).batch).toBe("far:door:1");
    const suggested = suggest(store, [{ name: "bump-ticket", args: { id: "t-1", count: 6 } }], { author: nick, lineage: { basis: "asked" }, [FAR_BATCH]: "far:door:2" });
    expect(suggested?.batch).toBe("far:door:2");
    expect(() => store.applyAll(calls, { author: nick, [FAR_BATCH]: "batch:x:1" })).toThrow();
    // A far batch already made is never joined, and a host's own ops name a batch of their own too.
    expect(() => store.applyAll(calls, { author: nick, [FAR_BATCH]: "far:door:1" })).toThrow(/already made/);
    expect(() => store.append([{ author: nick, primitives: [] } as never], { batch: "far:y" })).toThrow(/batch of their own/);
  });
});
