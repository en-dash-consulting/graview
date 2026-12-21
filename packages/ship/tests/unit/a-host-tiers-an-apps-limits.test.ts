import { bindSchema, createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { DEFAULT_LIMITS, limitsHeldBy } from "@graview/core/limits";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { COPY_REACH, createStoreHandler, FIELDS_MOST, liveProtocol, type LivePeer, type LiveServerMessage } from "../../src/runtime.js";

/**
 * A HOST TIERS AN APP'S LIMITS (Graview HQ feature:f-limits-as-data).
 *
 * A host hands ship its plan's numbers — any part of `AppLimits` — and the
 * store it serves is held to them over the framework's defaults: a change
 * over them is refused whole as `limit`, in the sentence that names the
 * limit (413 over HTTP), and nothing of it is kept, flushed or sent. The
 * reads ship pages are paged by the same tier.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add tasks",
  creates: ["task"],
  input: z.object({ labels: z.array(z.string()) }),
  describe: (args) => `Add ${args.labels.length}`,
  apply(ctx, args) {
    for (const label of args.labels) ctx.addNode({ id: `task:${label}`, kind: "task", label });
  },
});
const app = defineApp({ name: "tiers", schema, mutations: [add], version: 1 });
const ada: Principal = { kind: "human", id: "ada", name: "Ada" };
const aStore = () => new Store<AnySchema>({ schema: schema as unknown as AnySchema, mutations: [add] as never, snapshot: { nodes: [{ id: "task:t0", kind: "task", label: "T0" }], edges: [] } as never });

describe("a host tiers an app's limits", () => {
  it("refuses on the socket a call past the tier's records as limit, naming it, and sends nothing of it", async () => {
    const store = aStore();
    const flushed: number[] = [];
    const live = liveProtocol({ store, limits: { records: 2 }, flush: async (ops) => void flushed.push(ops.length) });
    const heard: LiveServerMessage[] = [];
    const peer: LivePeer = { ...live.open(ada, "web"), send: (text) => void heard.push(JSON.parse(text) as LiveServerMessage) };
    await live.receive(peer, JSON.stringify({ t: "hello", seq: -1 }));
    await live.receive(peer, JSON.stringify({ t: "call", cid: "c1", calls: [{ name: "add", args: { labels: ["a", "b"] } }] }));
    expect(heard.at(-1)).toEqual({ t: "refused", cid: "c1", reason: "limit", sentence: "This app may hold 2 records, and this change would make it 3. Nothing was changed." });
    expect(store.log.length).toBe(0);
    expect(store.graph.size.nodes).toBe(1);
    expect(flushed).toEqual([]);
    await live.receive(peer, JSON.stringify({ t: "call", cid: "c2", calls: [{ name: "add", args: { labels: ["a"] } }] }));
    expect(heard.at(-1)).toMatchObject({ t: "ack", cid: "c2" });
    // The tier stands over the defaults it names and keeps the rest.
    expect(limitsHeldBy(store)).toEqual({ ...DEFAULT_LIMITS, records: 2 });
  });

  it("refuses over HTTP an op past the tier's per-op limit as 413 limit, and keeps nothing", async () => {
    const handler = await createStoreHandler({ app, store: aStore() as never, seatOf: () => ada, limits: { perOp: { primitives: 2 } } });
    const response = await handler.handle(new Request("https://store.example/graview/ops", { method: "POST", body: JSON.stringify({ calls: [{ name: "add", args: { labels: ["a", "b", "c"] } }] }) }));
    expect(response.status).toBe(413);
    expect(await response.json()).toMatchObject({ refused: true, reason: "limit", error: "One change may make 2 changes to records and links, and this one makes 3. Nothing was changed; make it in smaller parts." });
    expect(handler.store.log.length).toBe(0);
    expect(handler.store.graph.size.nodes).toBe(1);
    await handler.close();
  });

  it("pages the long text a page asks for by the tier", async () => {
    const handler = await createStoreHandler({ app, store: aStore() as never, seatOf: () => ada, limits: { fieldsPage: 2 } });
    const asked = (count: number) => handler.handle(new Request(`https://store.example/graview/fields?ids=${Array.from({ length: count }, (_, at) => `task:t${at}`).join(",")}`));
    const over = await asked(3);
    expect(over.status).toBe(400);
    expect(await over.json()).toMatchObject({ error: "Ask for at most 2 records at once." });
    expect((await asked(2)).status).toBe(200);
    await handler.close();
  });

  it("keeps the paging constants at their old defaults", () => {
    expect(COPY_REACH).toBe(300);
    expect(FIELDS_MOST).toBe(200);
  });
});
