import { bindSchema, createSchema, defineApp, defineNode, Store, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { authoredBy, liveProtocol, presenceFrom, type LivePeer, type LiveServerMessage } from "../../src/runtime.js";
import { ownsParticipant } from "../../src/live/presence.js";

/*
 * EACH SIGNED-OUT VISITOR IS THEIR OWN ON THE WIRE. A host serves every
 * signed-out visitor as one seat and names the visitor behind it
 * (`visitorKey`): a batch, a tag and a presence are that one visitor's,
 * and which visitor made a change is served to that visitor and the host
 * alone.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }) });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.label });
  },
});
const app = defineApp({ name: "tags", schema, mutations: [add], policy: { grants: [{ roles: "*", visitors: true, mutations: "*" }] }, version: 1 });
const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const first: Principal = { ...seat, visitorKey: "first" };
const second: Principal = { ...seat, visitorKey: "second" };
const hostsStore = () => new Store({ schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: { nodes: [], edges: [] } as never });

async function peerOf(live: ReturnType<typeof liveProtocol<typeof schema>>, who: Principal) {
  const heard: string[] = [];
  const peer: LivePeer = { ...live.open(who, "web"), send: (text) => heard.push(text) };
  await live.receive(peer, JSON.stringify({ t: "hello", seq: -1 }));
  return { peer, heard, said: (cid: string) => heard.map((text) => JSON.parse(text) as LiveServerMessage).find((message) => "cid" in message && message.cid === cid) };
}
const call = (cid: string, batch: string, id: string) => JSON.stringify({ t: "call", cid, batch, calls: [{ name: "add", args: { id, label: id } }] });

describe("a batch on the seat signed-out visitors share", () => {
  it("is the visitor's whose tag it is: another visitor's change under it is refused, and theirs lands", async () => {
    const store = hostsStore();
    const live = liveProtocol({ store });
    const a = await peerOf(live, first);
    const b = await peerOf(live, second);
    await live.receive(a.peer, call("a1", "batch:atab:1", "one"));
    await live.receive(b.peer, call("b1", "batch:atab:2", "other"));
    await live.receive(a.peer, call("a2", "batch:atab:2", "two"));
    expect({ b1: b.said("b1")?.t, other: store.graph.has("other"), a2: a.said("a2")?.t, two: store.graph.has("two") }).toEqual({ b1: "refused", other: false, a2: "ack", two: true });
  });

  it("is the same visitor's, and a seat that names no visitor is never a named one", () => {
    expect(authoredBy(first, second)).toBe(false);
    expect(authoredBy(first, first)).toBe(true);
    expect(authoredBy(first, seat)).toBe(false);
    expect(authoredBy(seat, first)).toBe(false);
  });

  it("lands one change after another, and a retry, from a seat that names no visitor", async () => {
    const store = hostsStore();
    const live = liveProtocol({ store });
    const a = await peerOf(live, seat);
    await live.receive(a.peer, call("a1", "batch:ntab:1", "one"));
    await live.receive(a.peer, call("a2", "batch:ntab:2", "two"));
    await live.receive(a.peer, call("a3", "batch:ntab:1", "one"));
    expect({ a1: a.said("a1")?.t, a2: a.said("a2")?.t, a3: a.said("a3")?.t, two: store.graph.has("two") }).toEqual({ a1: "ack", a2: "ack", a3: "ack", two: true });
  });
});

describe("which visitor made a change", () => {
  it("is served to that visitor, and not to another", async () => {
    const store = hostsStore();
    const live = liveProtocol({ store });
    const a = await peerOf(live, first);
    await live.receive(a.peer, call("a1", "batch:atab:1", "one"));
    expect(a.heard.join("\n")).toContain('"visitorKey":"first"');
    const b = await peerOf(live, second);
    expect(b.heard.join("\n")).toContain('"one"');
    expect(b.heard.join("\n")).not.toContain('"visitorKey":"first"');
  });
});

describe("a presence on the seat signed-out visitors share", () => {
  it("is said gone only by the same visitor", () => {
    const mine = presenceFrom({ participant: "x", stop: "home", session: "tab-a" } as never, first);
    expect(ownsParticipant(second, mine.participant)).toBe(false);
    expect(ownsParticipant(seat, mine.participant)).toBe(false);
    expect(ownsParticipant(first, mine.participant)).toBe(true);
  });

  it("names no visitor's key", () => {
    const mine = presenceFrom({ participant: "x", stop: "home" } as never, first);
    expect(mine.participant).not.toContain("first");
  });
});
