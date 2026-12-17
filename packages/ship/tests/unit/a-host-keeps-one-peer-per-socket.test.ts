import { createSchema, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { liveProtocol, type LivePeer, type LiveServerMessage } from "../../src/index.js";

/**
 * A HOST KEEPS ONE PEER PER SOCKET (Graview HQ feature:f-livepeer-identity-said).
 *
 * Since 0.3.2 the protocol remembers what each page holds by the `LivePeer`
 * object it is handed, so a push can be weighed against it. A host that
 * builds a fresh peer for every publish hands it a page it knows nothing
 * of: where a sight follows another record, every write then sends that
 * page its whole state again. A host that keeps the one peer for the
 * socket's life sends it the ops alone; one rebuilt once after the host
 * slept sends a whole welcome once, then ops.
 */
const room = defineNode("room", { fields: z.object({ title: z.string() }) });
const thread = defineNode("thread", { fields: z.object({ title: z.string(), room: z.string().optional() }) });
const schema = createSchema([room, thread]) as unknown as AnySchema;
const host: Principal = { kind: "system", id: "host" };
const reader: Principal = { kind: "human", id: "reader:ada", roles: ["reader"] };

/** Rooms and their threads; the reader sees a thread through the room it follows, or, with `follows` false, by its kind alone. */
const opened = (follows = true) =>
  new Store<AnySchema>({
    schema,
    policy: {
      grants: [{ roles: "*", mutations: "*" }],
      sees: [{ roles: ["reader"], kinds: ["room"] }, follows ? { roles: ["reader"], kinds: ["thread"], follows: "room" } : { roles: ["reader"], kinds: ["thread"] }],
    },
    snapshot: {
      nodes: [
        { id: "room:r", kind: "room", title: "Room" },
        { id: "thread:t", kind: "thread", title: "Thread", room: "room:r" },
      ] as never,
      edges: [],
    },
  });

/** A socket whose page says hello, and what it was sent after that: `welcome` (with state) or `ops`. */
async function socket(store: Store<AnySchema>) {
  const live = liveProtocol({ store });
  const sent: string[] = [];
  let hello = true;
  const peer: LivePeer = {
    ...live.open(reader, "web"),
    send: (text) => {
      const message = JSON.parse(text) as LiveServerMessage;
      if (hello) return;
      if (message.t === "welcome" && "state" in message && message.state) sent.push("welcome");
      else if (message.t === "ops") sent.push("ops");
    },
  };
  await live.receive(peer, JSON.stringify({ t: "hello" }));
  hello = false;
  return { live, peer, sent };
}

const renamed = (store: Store<AnySchema>, title: string) => {
  const was = store.graph.getNode("thread:t")?.["title"] as string;
  return store.applyPrimitives([{ op: "patch-node", id: "thread:t", before: { title: was }, after: { title } }], { author: host }).ops;
};

describe("a host keeps one peer per socket", () => {
  it("sends a kept peer only the ops of each write", async () => {
    const store = opened();
    const open = await socket(store);
    for (const title of ["One", "Two", "Three"]) open.live.publish(renamed(store, title), [open.peer]);
    expect(open.sent).toEqual(["ops", "ops", "ops"]);
  });

  it("sends a peer built afresh for each publish the whole state on every write", async () => {
    const store = opened();
    const open = await socket(store);
    for (const title of ["One", "Two", "Three"]) {
      const ops = renamed(store, title);
      // What a host that builds a peer per publish hands it: the socket's state as it kept it, in a new object.
      const fresh: LivePeer = { ...open.peer };
      open.live.publish(ops, [fresh]);
      open.peer.cursor = fresh.cursor;
    }
    // Each write's ops, then the whole state again after them.
    expect(open.sent).toEqual(["ops", "welcome", "ops", "welcome", "ops", "welcome"]);
  });

  it("sends even a peer built afresh only ops where no sight follows another record or reads the clock", async () => {
    const store = opened(false);
    const open = await socket(store);
    for (const title of ["One", "Two", "Three"]) {
      const fresh: LivePeer = { ...open.peer };
      open.live.publish(renamed(store, title), [fresh]);
      open.peer.cursor = fresh.cursor;
    }
    expect(open.sent).toEqual(["ops", "ops", "ops"]);
  });

  it("sends a peer rebuilt once after the host slept the whole state once, then ops", async () => {
    const store = opened();
    const open = await socket(store);
    // The host woke: a protocol with no memory, and the peer rebuilt once from what the socket's attachment kept.
    const woken = liveProtocol({ store });
    const rebuilt: LivePeer = { ...open.peer };
    for (const title of ["One", "Two", "Three"]) woken.publish(renamed(store, title), [rebuilt]);
    expect(open.sent).toEqual(["ops", "welcome", "ops", "ops"]);
  });
});
