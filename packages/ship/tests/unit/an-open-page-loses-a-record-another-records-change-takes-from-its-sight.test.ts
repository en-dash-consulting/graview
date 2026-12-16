import { createSchema, defineNode, Graph, Store, type AnySchema, type GraphSnapshot, type Operation, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { liveProtocol, type LivePeer, type LiveServerMessage } from "../../src/index.js";

/**
 * AN OPEN PAGE LOSES A RECORD ANOTHER RECORD'S CHANGE TAKES FROM ITS SIGHT
 * (Graview HQ feature:f-sights-say-a-control-plane).
 *
 * A thread follows its room, and a note its thread. Closing the room is an
 * op on the room alone: the thread and the note are never touched, and
 * still leave the seat's sight. A socket open on them is told — what its
 * page holds afterwards is what the seat is served now, with neither the
 * thread nor the note in it — without the page loading again.
 */
const room = defineNode("room", { fields: z.object({ title: z.string(), open: z.boolean() }) });
const thread = defineNode("thread", { fields: z.object({ title: z.string(), room: z.string().optional() }) });
const note = defineNode("note", { fields: z.object({ title: z.string(), thread: z.string().optional() }) });
const schema = createSchema([room, thread, note]) as unknown as AnySchema;
const host: Principal = { kind: "system", id: "host" };
const reader: Principal = { kind: "human", id: "reader:ada", roles: ["reader"] };

const sights = (roomSight: Policy["sees"] extends readonly (infer S)[] | undefined ? S : never): Policy => ({
  grants: [{ roles: "*", mutations: "*" }],
  sees: [roomSight, { roles: ["reader"], kinds: ["thread"], follows: "room" }, { roles: ["reader"], kinds: ["note"], follows: "thread" }],
});

const opened = (policy: Policy) =>
  new Store<AnySchema>({
    schema,
    policy,
    snapshot: {
      nodes: [
        { id: "room:r", kind: "room", title: "Room", open: true },
        { id: "thread:t", kind: "thread", title: "Thread", room: "room:r" },
        { id: "note:n", kind: "note", title: "Note", thread: "thread:t" },
      ] as never,
      edges: [],
    },
  });

/** A page on a socket: the state a welcome brings, and every op after it folded on. */
async function page(store: Store<AnySchema>, from?: { held: GraphSnapshot; seq: number }) {
  const live = liveProtocol({ store });
  let held: GraphSnapshot = from?.held ?? { nodes: [], edges: [] };
  let welcomes = 0;
  const peer: LivePeer = {
    ...live.open(reader, "web"),
    send: (text) => {
      const message = JSON.parse(text) as LiveServerMessage;
      if (message.t === "welcome") {
        const state = (message as { state?: { snapshot: GraphSnapshot } }).state;
        if (state) {
          held = state.snapshot;
          welcomes++;
        }
        held = folded(held, (message as unknown as { ops?: Operation[] }).ops ?? []);
      } else if (message.t === "ops") held = folded(held, message.ops as Operation[]);
    },
  };
  await live.receive(peer, JSON.stringify(from ? { t: "hello", seq: from.seq } : { t: "hello" }));
  return { live, peer, held: () => held, holds: () => held.nodes.map((node) => node.id).sort(), welcomes: () => welcomes };
}

const folded = (from: GraphSnapshot, ops: readonly Operation[]): GraphSnapshot => {
  const graph = Graph.from(schema, from as never);
  for (const op of ops) graph.applyPrimitives(op.primitives);
  return graph.snapshot();
};

describe("an open page loses a record another record's change takes from its sight", () => {
  it("once the room the thread follows is closed", async () => {
    const store = opened(sights({ roles: ["reader"], kinds: ["room"], where: { field: "open", is: [true] } }));
    const open = await page(store);
    expect(open.holds()).toEqual(["note:n", "room:r", "thread:t"]);
    const closed = store.applyPrimitives([{ op: "patch-node", id: "room:r", before: { open: true }, after: { open: false } }], { author: host });
    open.live.publish(closed.ops, [open.peer]);
    expect(store.seenBy(reader).graph.allNodes().map((node) => node.id)).toEqual([]);
    expect(open.holds()).toEqual([]);
  });

  it("once the room the thread follows is removed", async () => {
    const store = opened(sights({ roles: ["reader"], kinds: ["room"] }));
    const open = await page(store);
    expect(open.holds()).toEqual(["note:n", "room:r", "thread:t"]);
    const removed = store.applyPrimitives([{ op: "remove-node", node: { id: "room:r", kind: "room", title: "Room", open: true } as never }], { author: host });
    open.live.publish(removed.ops, [open.peer]);
    expect(store.seenBy(reader).graph.allNodes().map((node) => node.id)).toEqual([]);
    expect(open.holds()).toEqual([]);
  });

  it("and is told nothing again while nothing it holds moves", async () => {
    const store = opened(sights({ roles: ["reader"], kinds: ["room"] }));
    const open = await page(store);
    const welcomed = open.welcomes();
    const renamed = store.applyPrimitives([{ op: "patch-node", id: "note:n", before: { title: "Note" }, after: { title: "Note, renamed" } }], { author: host });
    open.live.publish(renamed.ops, [open.peer]);
    expect(open.welcomes()).toBe(welcomed);
    expect(open.holds()).toEqual(["note:n", "room:r", "thread:t"]);
  });

  it("once it comes back to a room closed while it was away", async () => {
    const store = opened(sights({ roles: ["reader"], kinds: ["room"], where: { field: "open", is: [true] } }));
    const first = await page(store);
    store.applyPrimitives([{ op: "patch-node", id: "room:r", before: { title: "Room" }, after: { title: "Room, renamed" } }], { author: host });
    const away = { held: first.held(), seq: store.log.length - 1 };
    // Closed while the page was gone: an op on the room alone, which the seat is not served.
    store.applyPrimitives([{ op: "patch-node", id: "room:r", before: { open: true }, after: { open: false } }], { author: host });
    const back = await page(store, away);
    expect(back.holds()).toEqual([]);
  });

  it("once a host that kept no memory of it wakes to the next change after the room closed", async () => {
    const store = opened(sights({ roles: ["reader"], kinds: ["room"], where: { field: "open", is: [true] } }));
    const open = await page(store);
    // Closed while the host slept, its sockets told nothing.
    store.applyPrimitives([{ op: "patch-node", id: "room:r", before: { open: true }, after: { open: false } }], { author: host });
    // The host made again, as a sleeping one is: a protocol with nothing of what the page was sent, woken by the next change.
    const woken = liveProtocol({ store });
    const peer = { ...open.peer, ...woken.open(reader, "web"), cursor: store.log.length - 1, send: open.peer.send };
    const next = store.applyPrimitives([{ op: "add-node", node: { id: "room:other", kind: "room", title: "Other", open: false } as never }], { author: host });
    woken.publish(next.ops, [peer as LivePeer]);
    expect(open.holds()).toEqual([]);
  });
});
