import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, VOTE_SUGGESTION, voterApart, type Author, type Operation, type Principal } from "@graview/core";
import { suggest, suggestions, voteSuggestion } from "@graview/core/tidying";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { liveProtocol, type LivePeer, type LiveServerMessage } from "../../src/runtime.js";
import { wireOf } from "../../src/live/wire.js";

/*
 * ADVISORY VOTES ARE COUNTED ALIKE ON THE WIRE (Roadmap f-votes-shared-seat).
 * A host serves every signed-out visitor as one seat and names the visitor
 * behind it (`visitorKey`); each visitor's advisory vote is kept under that
 * key. The live wire serves a vote as its voter's to that voter and the
 * host, and to anybody else under the name a seat's view gives it
 * (`voterApart`), so a page counts the votes it is sent as the store does.
 */
const task = defineNode("task", { fields: z.object({ label: z.string(), done: z.boolean() }) });
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const finish = defineMutation("finish", {
  title: "Finish it",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["done"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { done: true });
  },
});
const app = defineApp({ name: "votes", schema, mutations: [finish], policy: { roles: ["keeper", "reader"], grants: [{ roles: ["keeper"], mutations: "*" }] }, version: 1 });
const actor: Author = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true };
const seat: Principal = { kind: "human", id: "anonymous", roles: ["reader"], shared: true };
const ann: Principal = { ...seat, visitorKey: "key-of-ann-7f3a" };
const ben: Principal = { ...seat, visitorKey: "key-of-ben-91c2" };
const host: Principal = { kind: "system", id: "host" };
const annNames = ["key-of-ann-7f3a", "visitor~key-of-ann-7f3a"];

function hostsStore() {
  const store = new Store({ schema, mutations: app.mutations ?? [], ...(app.policy ? { policy: app.policy } : {}), votes: { advisory: "visitors" }, snapshot: { nodes: [{ id: "t1", kind: "task", label: "Book the hall", done: false }], edges: [] } as never });
  const op = suggest(store as never, [{ name: "finish", args: { id: "t1" } }], { author: actor, lineage: { basis: "It was booked by phone", confidence: 0.5 } })!;
  return { store, op };
}

async function peerOf(live: ReturnType<typeof liveProtocol<typeof schema>>, who: Principal) {
  const heard: string[] = [];
  const peer: LivePeer = { ...live.open(who, "web"), send: (text) => heard.push(text) };
  await live.receive(peer, JSON.stringify({ t: "hello", seq: -1 }));
  // What it was sent: each push's ops, and the log a welcome's state carries.
  const ops = (): Operation[] => heard.flatMap((text) => {
    const message = JSON.parse(text) as LiveServerMessage & { ops?: Operation[]; state?: { log?: Operation[] } };
    return [...(message.state?.log ?? []), ...(message.ops ?? [])];
  });
  return { peer, heard, ops };
}
const settle = async () => {
  for (let tries = 0; tries < 30; tries++) await new Promise((done) => setTimeout(done, 1));
};
const votersIn = (ops: readonly Operation[]) => ops.flatMap((op) => (op.vote?.voter !== undefined ? [op.vote.voter] : []));

describe("an advisory vote, live", () => {
  it("is sent to another visitor under a name that is not the voter's key, as it lands and on joining", async () => {
    const { store, op } = hostsStore();
    const live = liveProtocol({ store });
    const b = await peerOf(live, ben);
    const a = await peerOf(live, ann);
    await live.receive(a.peer, JSON.stringify({ t: "call", cid: "v1", batch: "batch:anntab:1", calls: [{ name: VOTE_SUGGESTION, args: { suggestion: op.id, vote: "for" } }] }));
    // The host sends what landed to every other socket.
    live.publish(store.log.all().slice(-1), [b.peer]);
    expect(store.log.all().some((one) => one.vote?.voter === "key-of-ann-7f3a")).toBe(true);
    await settle();
    for (const name of annNames) expect(b.heard.join("\n")).not.toContain(name);
    expect(votersIn(b.ops())).toEqual([voterApart("key-of-ann-7f3a")]);
    // And to a visitor who joins after it.
    const late = await peerOf(live, { ...seat, visitorKey: "key-of-cat-04d9" });
    for (const name of annNames) expect(late.heard.join("\n")).not.toContain(name);
    expect(votersIn(late.ops())).toEqual([voterApart("key-of-ann-7f3a")]);
    // The voter is sent her own.
    expect(votersIn(a.ops())).toContain("key-of-ann-7f3a");
  });

  it("is served alike by every door of the wire, the voter and the host told whose it is", () => {
    const { store, op } = hostsStore();
    voteSuggestion(store as never, op.id, "for", { author: ann });
    voteSuggestion(store as never, op.id, "against", { author: ben });
    const wire = wireOf(store);
    for (const read of [wire.since(ben, -1), wire.seenLog(ben), wire.shown(ben, store.log.all())]) {
      for (const name of annNames) expect(JSON.stringify(read)).not.toContain(name);
      expect(votersIn(read)).toEqual([voterApart("key-of-ann-7f3a"), "key-of-ben-91c2"]);
    }
    expect(votersIn(wire.since(ann, -1))).toEqual(["key-of-ann-7f3a", voterApart("key-of-ben-91c2")]);
    expect(votersIn(wire.since(host, -1))).toEqual(["key-of-ann-7f3a", "key-of-ben-91c2"]);
    // What the wire sends counts as the store counts it.
    const advisory = { for: 1, against: 1 };
    expect(suggestions(store as never, ben)[0]!.tally).toEqual({ for: 0, against: 0, mine: "against", advisory });
    expect(suggestions(store as never, host)[0]!.tally).toEqual({ for: 0, against: 0, advisory });
  });
});
