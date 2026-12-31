import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bindSchema, createSchema, defineApp, defineNode, logSeenBy, nodeRef, Store, TYPE_TEXT, type Operation, type Policy, type Principal } from "@graview/core";
import "@graview/core/typing";
import { suggest } from "@graview/core/tidying";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createFileAdapter, liveProtocol, openStore, SEAT_HEADERS, seatFromHeaders, seatHeaders, type LivePeer, type LiveServerMessage } from "../../src/index.js";

/*
 * Security and reliability fixes.
 */
const note = defineNode("note", { fields: z.object({ label: z.string(), body: z.string().max(5000).optional() }) });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ id: z.string(), label: z.string(), body: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "note", label: args.label, ...(args.body !== undefined ? { body: args.body } : {}) });
  },
});
const edit = defineMutation("edit", {
  title: "Edit a note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]), label: z.string().optional(), body: z.string().optional() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { ...(args.label !== undefined ? { label: args.label } : {}), ...(args.body !== undefined ? { body: args.body } : {}) });
  },
});
const grants = [{ roles: ["editor"], mutations: "*" as const }];
const POLICIES: Record<string, Policy> = {
  "no sights": { grants },
  "an unconditional sight": { grants, sees: [{ roles: "*", kinds: ["note"] }] },
};
const pat: Principal = { kind: "human", id: "acct-pat", name: "Pat", roles: ["editor"] };
const visitor: Principal = { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1", roles: [] };

/** The records a page holds once it folds what it heard. */
function folded(heard: readonly LiveServerMessage[]): Map<string, Record<string, unknown>> {
  const nodes = new Map<string, Record<string, unknown>>();
  for (const message of heard) {
    if (message.t === "welcome" && message.state) {
      nodes.clear();
      for (const node of message.state.snapshot.nodes) nodes.set(node.id, { ...node });
    }
    for (const op of (message as { ops?: readonly Operation[] }).ops ?? [])
      for (const primitive of op.primitives) {
        if (primitive.op === "add-node") nodes.set(primitive.node.id, { ...primitive.node });
        else if (primitive.op === "remove-node") nodes.delete(primitive.node.id);
        else if (primitive.op === "patch-node") Object.assign(nodes.get(primitive.id) ?? {}, primitive.after);
        else if (primitive.op === "splice-text") {
          const node = nodes.get(primitive.id);
          const text = String(node?.[primitive.field] ?? "");
          if (!node || primitive.at > text.length || text.slice(primitive.at, primitive.at + primitive.removed.length) !== primitive.removed) throw new RangeError("The text is not where the change says it was.");
          node[primitive.field] = text.slice(0, primitive.at) + primitive.inserted + text.slice(primitive.at + primitive.removed.length);
        }
      }
  }
  return nodes;
}

const TYPED: Record<string, readonly (readonly [string, Record<string, unknown>])[]> = {
  "added with its text": [
    ["add", { id: "n1", label: "One", body: "Hello" }],
    [TYPE_TEXT, { node: "n1", field: "body", at: 5, remove: 0, insert: " world" }],
  ],
  "written after it was added": [
    ["add", { id: "n1", label: "One" }],
    ["edit", { id: "n1", body: "Hello" }],
    [TYPE_TEXT, { node: "n1", field: "body", at: 5, remove: 0, insert: " world" }],
  ],
};

describe("security and reliability fixes", () => {
  for (const [name, acts] of Object.entries(TYPED)) {
    for (const [policyName, policy] of Object.entries(POLICIES)) {
      it(`pushes a visitor text typed into a record ${name} as the record holds it, with ${policyName}`, async () => {
        for (const atOnce of [true, false]) {
          const store = new Store({ schema, mutations: [add, edit], policy, snapshot: { nodes: [], edges: [] } as never });
          const live = liveProtocol({ store, version: 1 });
          const heard: LiveServerMessage[] = [];
          const peer: LivePeer = { ...live.open(visitor, "web"), send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) };
          await live.receive(peer, JSON.stringify({ t: "hello", seq: -1, opFormat: 3 }), [], [peer]);
          const before = store.log.length;
          for (const [act, args] of acts) {
            const one = store.log.length;
            store.apply({ name: act, args: args as never }, { author: pat });
            if (!atOnce) live.publish(store.log.opsFrom(one), [peer]);
          }
          if (atOnce) live.publish(store.log.opsFrom(before), [peer]);
          expect(folded(heard).get("n1")).toEqual(store.seenBy(visitor).graph.getNode("n1" as never));
          expect(folded(heard).get("n1")?.["body"]).toBe("Hello world");
        }
      });
    }
  }

  it("carries whether a seat is served the app's past to the server, and fails closed", () => {
    const owner: Principal = { kind: "human", id: "acct-oli", roles: ["owner"], seesPast: false, boundBy: { ...visitor, seesPast: true } };
    const read = seatFromHeaders(new Request("https://store.example/graview/state", { headers: seatHeaders(owner) }));
    expect(read.seesPast).toBe(false);
    expect(read.boundBy?.seesPast).toBe(true);
    const agent: Principal = { kind: "agent", id: "helper", roles: [], onBehalfOf: { ...visitor, seesPast: true } };
    expect(seatFromHeaders(new Request("https://store.example/", { headers: seatHeaders(agent) })).onBehalfOf?.seesPast).toBe(true);
    // Unsaid, nothing is said; said as anything but yes, the present alone.
    expect(seatFromHeaders(new Request("https://store.example/", { headers: seatHeaders(visitor) })).seesPast).toBeUndefined();
    expect(seatFromHeaders(new Request("https://store.example/", { headers: { ...seatHeaders(visitor), [SEAT_HEADERS.past]: "yes" } })).seesPast).toBe(false);
    const bound = encodeURIComponent(JSON.stringify({ kind: "human", id: "anonymous", shared: true, seesPast: "yes" }));
    expect(seatFromHeaders(new Request("https://store.example/", { headers: { ...seatHeaders({ kind: "human", id: "acct-oli" }), [SEAT_HEADERS.within]: bound } })).boundBy?.seesPast).toBe(false);
  });

  for (const [name, policy] of Object.entries(POLICIES)) {
    it(`pushes a visitor a record added and changed at once without the state again, with ${name}`, async () => {
      const store = new Store({ schema, mutations: [add, edit], policy, snapshot: { nodes: [], edges: [] } as never });
      const live = liveProtocol({ store, version: 1 });
      const peers: LivePeer[] = [];
      const heard: LiveServerMessage[] = [];
      const peer: LivePeer = { ...live.open(visitor, "web"), send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) };
      peers.push(peer);
      await live.receive(peer, JSON.stringify({ t: "hello", seq: -1 }), [], peers);
      const before = store.log.length;
      store.apply({ name: "add", args: { id: "one", label: "First" } }, { author: pat });
      store.apply({ name: "edit", args: { id: "one", label: "Second" } }, { author: pat });
      live.publish(store.log.opsFrom(before), peers);
      const states = heard.filter((message) => message.t === "welcome" && message.state);
      expect(states).toHaveLength(1);
      expect(JSON.stringify(heard)).toContain("Second");
      expect(JSON.stringify(heard)).not.toContain("First");
    });
  }

  it("names a change's author alike to a visitor once the app is opened again", async () => {
    // Each open as a host started again opens it: a declaration of its own.
    const appOf = () => {
      const fresh = createSchema([note]);
      const make = bindSchema(fresh).defineMutation;
      const again = make("edit", { title: "Edit a note", subject: { kinds: ["note"], arg: "id" }, input: z.object({ id: nodeRef(["note"]), label: z.string() }), apply: (ctx, args) => ctx.patchNode(args.id, { label: args.label }) });
      return defineApp({ name: "notes", schema: fresh, mutations: [again], policy: POLICIES["an unconditional sight"], version: 1 });
    };
    // Kept where the app's meta is, as a host that is started again keeps it.
    const dir = mkdtempSync(join(tmpdir(), "graview-apart-"));
    const adapter = createFileAdapter(dir);
    const seed = { nodes: [{ id: "one", kind: "note", label: "One" }], edges: [] };
    const first = await openStore({ app: appOf(), adapter, seed: seed as never });
    const asked = suggest(first.store as never, [{ name: "edit", args: { id: "one", label: "Two" } }], { author: pat, lineage: { basis: "Two reads better" } })!;
    await first.flush();
    const named = logSeenBy(first.store as never, visitor).find((op) => op.seq === asked.seq)!.author.id;
    expect(named).toMatch(/^someone~/);
    const again = await openStore({ app: appOf(), adapter });
    expect(logSeenBy(again.store as never, visitor).find((op) => op.seq === asked.seq)!.author.id).toBe(named);
    first.close();
    again.close();
    rmSync(dir, { recursive: true, force: true });
  });
});
