import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { exportBundle, liveProtocol, type LivePeer, type LiveServerMessage } from "../../src/runtime.js";
import { wireOf } from "../../src/live/wire.js";

/*
 * A SEAT IS SERVED A RECORD'S CHANGES AS IT MAY SEE THE RECORD, ON THE
 * WIRE: what a page opens with, what it is caught up with when it comes
 * back, what it is pushed while it is open, and a download, for a seat
 * that came by the app's link, served the app as it is now.
 */
const note = defineNode("note", { fields: z.object({ label: z.string(), secret: z.string().optional() }), edges: { refers: { to: ["note"], description: "the notes it refers to" } } });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ id: z.string(), label: z.string(), secret: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "note", label: args.label, ...(args.secret ? { secret: args.secret } : {}) });
  },
});
const edit = defineMutation("edit", {
  title: "Edit a note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]), label: z.string().optional(), secret: z.string().optional() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { ...(args.label !== undefined ? { label: args.label } : {}), ...(args.secret !== undefined ? { secret: args.secret } : {}) });
  },
});
const remove = defineMutation("remove", {
  title: "Remove a note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
const link = defineMutation("link", {
  title: "Refer to a note",
  subject: { kinds: ["note"], arg: "id" },
  connects: ["refers"],
  input: z.object({ id: nodeRef(["note"]), to: nodeRef(["note"]) }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "refers", from: args.id, to: args.to });
  },
});
const unlink = defineMutation("unlink", {
  title: "Refer to a note no more",
  subject: { kinds: ["note"], arg: "id" },
  connects: ["refers"],
  input: z.object({ id: nodeRef(["note"]), to: nodeRef(["note"]) }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: "refers", from: args.id, to: args.to });
  },
});
const grants = [{ roles: ["editor"], mutations: "*" as const }];
const POLICIES: Record<string, Policy> = {
  "no sights": { grants },
  "an unconditional sight": { grants, sees: [{ roles: "*", kinds: ["note"] }] },
};
const pat: Principal = { kind: "human", id: "acct-pat", name: "Pat", roles: ["editor"] };
const visitors: readonly (readonly [string, Principal])[] = [
  ["signed out", { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1", roles: [] }],
  ["signed in by link only", { kind: "human", id: "acct-lee", name: "Lee", linkVisitor: true, roles: [] }],
];

/** Everything of the removed note, a value since replaced, and the member's account. */
const unsaid = /zebra|SECRET-ONE|SECRET-TWO|OLD-VALUE|acct-pat/i;

function hosted(policy: Policy) {
  const app = defineApp({ name: "notes", schema, mutations: [add, edit, remove, link, unlink], policy, version: 1 });
  const store = new Store({ schema, mutations: app.mutations ?? [], policy, snapshot: { nodes: [], edges: [] } as never });
  const live = liveProtocol({ store, version: 1 });
  const peers: LivePeer[] = [];
  const open = async (seat: Principal, seq = -1) => {
    const heard: LiveServerMessage[] = [];
    const peer: LivePeer = { ...live.open(seat, "web"), send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) };
    peers.push(peer);
    await live.receive(peer, JSON.stringify({ t: "hello", seq }), [], peers);
    return { peer, heard };
  };
  let cid = 0;
  const act = async (by: { peer: LivePeer }, name: string, args: Record<string, unknown>) => {
    const before = store.log.length;
    await live.receive(by.peer, JSON.stringify({ t: "call", cid: `c${++cid}`, calls: [{ name, args }] }), [], peers);
    live.publish(store.log.opsFrom(before), peers);
  };
  return { app, store, live, peers, open, act };
}

/** Pat adds two notes, replaces a value in the one that stays, writes into the other and removes it. */
async function history(at: ReturnType<typeof hosted>, member: { peer: LivePeer }) {
  await at.act(member, "add", { id: "kept", label: "Kept" });
  await at.act(member, "edit", { id: "kept", label: "OLD-VALUE" });
  await at.act(member, "edit", { id: "kept", label: "Kept" });
  await at.act(member, "add", { id: "zebra", label: "Zebra", secret: "SECRET-ONE" });
  await at.act(member, "edit", { id: "zebra", secret: "SECRET-TWO" });
  await at.act(member, "remove", { id: "zebra" });
}

/** The links the page holds after what it heard. */
function linksHeld(heard: readonly LiveServerMessage[]): Set<string> {
  const links = new Set<string>();
  const key = (edge: { kind: string; from: string; to: string }) => `${edge.from} ${edge.kind} ${edge.to}`;
  for (const message of heard) {
    if (message.t === "welcome" && message.state) {
      links.clear();
      for (const edge of message.state.snapshot.edges) links.add(key(edge));
    }
    if (message.t === "welcome" || message.t === "ops")
      for (const op of message.ops ?? [])
        for (const primitive of op.primitives) {
          if (primitive.op === "add-edge") links.add(key(primitive.edge));
          if (primitive.op === "remove-edge") links.delete(key(primitive.edge));
        }
  }
  return links;
}

/** The records the page holds after what it heard: its last state, and what it was pushed since. */
function held(heard: readonly LiveServerMessage[]): Set<string> {
  const ids = new Set<string>();
  for (const message of heard) {
    if (message.t === "welcome" && message.state) {
      ids.clear();
      for (const node of message.state.snapshot.nodes) ids.add(node.id);
    }
    if (message.t === "welcome" || message.t === "ops")
      for (const op of message.ops ?? [])
        for (const primitive of op.primitives) {
          if (primitive.op === "add-node") ids.add(primitive.node.id);
          if (primitive.op === "remove-node") ids.delete(primitive.node.id);
        }
  }
  return ids;
}

describe("a seat is served a record's changes as it may see the record, on the wire", () => {
  for (const [policyName, policy] of Object.entries(POLICIES)) {
    for (const [name, visitor] of visitors) {
      it(`opens a page for a visitor ${name} on the app as it is now, with ${policyName}`, async () => {
        const at = hosted(policy);
        await history(at, await at.open(pat));
        const page = await at.open(visitor);
        expect(JSON.stringify(page.heard)).not.toMatch(unsaid);
        expect([...held(page.heard)]).toEqual(["kept"]);
      });

      it(`catches up a visitor ${name} coming back on the app as it is now, with ${policyName}`, async () => {
        const at = hosted(policy);
        const member = await at.open(pat);
        await at.act(member, "add", { id: "first", label: "First" });
        await history(at, member);
        const page = await at.open(visitor, 0);
        expect(JSON.stringify(page.heard)).not.toMatch(unsaid);
      });

      it(`takes a record off a visitor ${name}'s open page as it goes, with ${policyName}`, async () => {
        const at = hosted(policy);
        const member = await at.open(pat);
        const page = await at.open(visitor);
        await at.act(member, "add", { id: "zebra", label: "Zebra", secret: "SECRET-ONE" });
        expect(held(page.heard).has("zebra")).toBe(true);
        const before = page.heard.length;
        await at.act(member, "remove", { id: "zebra" });
        expect(JSON.stringify(page.heard.slice(before))).not.toMatch(/SECRET-ONE|acct-pat/);
        expect(held(page.heard).has("zebra")).toBe(false);
        // A member's undo brings it back whole, to the member and to the page.
        const back = at.store.log.all().at(-1)!.batch;
        const undone = at.store.log.length;
        at.store.undo(back, { author: pat });
        at.live.publish(at.store.log.opsFrom(undone), at.peers);
        expect(at.store.seenBy(pat).graph.getNode("zebra")).toMatchObject({ label: "Zebra", secret: "SECRET-ONE" });
        expect(held(page.heard).has("zebra")).toBe(true);
      });

      it(`takes a link off a visitor ${name}'s open page as it goes, with ${policyName}`, async () => {
        const at = hosted(policy);
        const member = await at.open(pat);
        await at.act(member, "add", { id: "one", label: "One" });
        await at.act(member, "add", { id: "two", label: "Two" });
        const page = await at.open(visitor);
        await at.act(member, "link", { id: "one", to: "two" });
        expect(linksHeld(page.heard).has("one refers two")).toBe(true);
        await at.act(member, "unlink", { id: "one", to: "two" });
        expect(linksHeld(page.heard).has("one refers two")).toBe(false);
      });

      it(`downloads for a visitor ${name} the app as it is now, with ${policyName}`, async () => {
        const at = hosted(policy);
        await history(at, await at.open(pat));
        const wire = wireOf(at.store);
        const bundle = exportBundle(at.app, wire.seenFor(visitor), { log: wire.seenLog(visitor) });
        expect(JSON.stringify(bundle)).not.toMatch(unsaid);
        expect(bundle.snapshot.nodes.map((one) => one.id)).toEqual(["kept"]);
      });
    }

    it(`opens a member's page on the app's past, with ${policyName}`, async () => {
      const at = hosted(policy);
      const member = await at.open(pat);
      await history(at, member);
      const page = await at.open({ ...pat, session: "another-tab" } as Principal);
      expect(JSON.stringify(page.heard)).toContain("OLD-VALUE");
      expect(JSON.stringify(page.heard)).toContain("SECRET-TWO");
    });
  }
});
