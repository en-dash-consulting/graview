import { createSchema, defineMutation, defineNode, PUBLISH, Store, TYPE_TEXT, UNSET, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { liveProtocol, type LivePeer } from "../../src/index.js";

/**
 * A READER'S STALE WRITE IS JUDGED AGAINST WHAT WAS PUBLISHED (Roadmap
 * f-publishing-lifecycle). A reader of an app that publishes read the app
 * as it was published: a field it read is stale only where a published
 * write moved it since, and the conflict says the value, the writer and
 * the revision it was served; the op its own write is answered with says
 * each record as it was served it.
 */
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }) });
const rename = defineMutation("rename", {
  title: "Rename a task",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label });
  },
});
const schema = createSchema([task]);
const policy = { grants: [{ roles: ["editor"], mutations: "*" as const }, { roles: ["reader"], mutations: ["rename"] }], sees: [{ roles: "*" as const, kinds: ["task"] }] };
const pat: Principal = { kind: "human", id: "pat", name: "Pat", roles: ["editor"] };
const rae: Principal = { kind: "human", id: "rae", name: "Rae", roles: ["reader"] };

/** "Hall" renamed "One" by Pat and published; then renamed again, and that not published. */
function published() {
  const store = new Store({ schema, mutations: [rename], policy, publishing: { mode: "on-publish", working: ["editor"] }, snapshot: { nodes: [{ id: "t0", kind: "task", label: "Hall" }], edges: [] } as never });
  store.apply({ name: "rename", args: { id: "t0", label: "One" } }, { author: pat });
  const renamedAt = store.log.length - 1;
  store.apply({ name: PUBLISH, args: {} }, { author: pat });
  store.apply({ name: "rename", args: { id: "t0", label: "Not yet out" } }, { author: pat });
  return { store, renamedAt };
}

const post = (store: Store<AnySchema>, label: string, rev: number, batch: string) =>
  liveProtocol({ store }).post(JSON.stringify({ calls: [{ name: "rename", args: { id: "t0", label } }], batch, base: [{ node: "t0", field: "label", rev }] }), { seat: rae, via: "web" });

describe("a reader's stale write", () => {
  it("is no conflict over a field written only since the publish", async () => {
    const { store, renamedAt } = published();
    expect((store.seenBy(rae).graph.getNode("t0") as unknown as { label: string }).label).toBe("One");
    const answer = await post(store, "Uno", renamedAt, "batch:raetab:1");
    expect(JSON.stringify(answer.body)).not.toContain("Not yet out");
    expect(answer.status).toBe(200);
    // Its own op says the record as it was served it.
    expect((answer.body as { ops: { primitives: unknown[]; inverse?: unknown[] }[] }).ops[0]).toMatchObject({ primitives: [{ op: "patch-node", before: { label: "One" }, after: { label: "Uno" } }], inverse: [{ op: "patch-node", before: { label: "Uno" }, after: { label: "One" } }] });
    expect((store.graph.getNode("t0") as unknown as { label: string }).label).toBe("Uno");
  });

  it("is a conflict, saying what was published, over a field a published write moved", async () => {
    const { store, renamedAt } = published();
    const answer = await post(store, "Uno", -1, "batch:raetab:2");
    expect(answer).toMatchObject({ status: 409, body: { conflict: true, conflicts: [{ node: "t0", field: "label", theirs: "One", by: "Pat", rev: renamedAt, saw: -1 }] } });
    expect(JSON.stringify(answer.body)).not.toContain("Not yet out");
  });
});

/**
 * AND A READER'S CHANGE OVER THE WIRE LANDS AS IT DOES IN THE STORE: judged
 * over what was published, made at the head only where the head does the
 * same, and otherwise refused as too late, in words that say nothing of
 * what is waiting to be published.
 */
const card = defineNode("card", { fields: z.object({ label: z.string().min(1), count: z.number().optional(), notes: z.string().max(5000).optional() }), edges: { tag: { to: ["card"] } } });
const cards = createSchema([card]);
const relabel = defineMutation("relabel", { title: "Relabel", subject: { kinds: ["card"], arg: "id" }, writes: ["label"], input: z.object({ id: z.string(), label: z.string().min(1) }), apply: (ctx, args) => ctx.patchNode(args.id, { label: args.label }) });
const bump = defineMutation("bump", {
  title: "Bump",
  subject: { kinds: ["card"], arg: "id" },
  writes: ["count"],
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    const now = ctx.graph.getNode(args.id) as unknown as { count?: number };
    ctx.patchNode(args.id, { count: (now.count ?? 0) + 1 });
  },
});
const drop = defineMutation("drop", { title: "Drop", subject: { kinds: ["card"], arg: "id" }, input: z.object({ id: z.string() }), apply: (ctx, args) => ctx.removeNode(args.id) });
const make = defineMutation("make", { title: "Make", creates: ["card"], input: z.object({ id: z.string(), label: z.string() }), apply: (ctx, args) => ctx.addNode({ id: args.id, kind: "card", label: args.label }) });
const tag = defineMutation("tag", { title: "Tag", input: z.object({ from: z.string(), to: z.string() }), apply: (ctx, args) => ctx.addEdge({ kind: "tag", from: args.from, to: args.to }) });
const cardPolicy = { grants: [{ roles: ["editor"], mutations: "*" as const }, { roles: ["reader"], mutations: ["relabel", "bump", "drop", TYPE_TEXT] }], sees: [{ roles: "*" as const, kinds: ["card"] }] };

/** Two cards published; then, not yet published, one relabeled, bumped, typed into and tagged to a card made since. */
function drafted() {
  const store = new Store({
    schema: cards,
    mutations: [relabel, bump, drop, make, tag] as never,
    policy: cardPolicy,
    publishing: { mode: "on-publish", working: ["editor"] },
    snapshot: { nodes: [{ id: "c0", kind: "card", label: "One", count: 1, notes: "Old words" }, { id: "c1", kind: "card", label: "Other" }], edges: [] } as never,
  });
  store.apply({ name: PUBLISH, args: {} }, { author: pat });
  store.apply({ name: "relabel", args: { id: "c0", label: "Kept back" } }, { author: pat });
  store.apply({ name: "bump", args: { id: "c0" } }, { author: pat });
  store.apply({ name: TYPE_TEXT, args: { node: "c0", field: "notes", at: 0, remove: 0, insert: "Kept back " } }, { author: pat });
  store.apply({ name: "make", args: { id: "c9", label: "Kept back" } }, { author: pat });
  store.apply({ name: "tag", args: { from: "c0", to: "c9" } }, { author: pat });
  return store;
}
const sent = (store: object, body: object) => liveProtocol({ store: store as Store<AnySchema> }).post(JSON.stringify(body), { seat: rae, via: "web" });
const saysNothingKept = (answer: { body: unknown }) => {
  expect(JSON.stringify(answer.body)).not.toContain("Kept back");
  expect(JSON.stringify(answer.body)).not.toContain("c9");
};

describe("a reader's change over the wire", () => {
  it("lands as the head does it where the head holds otherwise than what was published, and says nothing kept back", async () => {
    for (const [n, calls] of [
      [1, [{ name: "bump", args: { id: "c0" } }]],
      [2, [{ name: "drop", args: { id: "c0" } }]],
    ] as const) {
      const store = drafted();
      const answer = await sent(store, { calls, batch: `batch:raetab:${n}` });
      expect(answer.status).toBe(200);
      saysNothingKept(answer);
      if (n === 1) expect(store.graph.getNode("c0")).toMatchObject({ count: 3 });
      else expect(store.graph.getNode("c0")).toBeUndefined();
    }
  });

  it("is told its typing as it was published, read in any op format, and again when it sends it again", async () => {
    for (const opFormat of [1, 2, 3]) {
      const store = drafted();
      const live = liveProtocol({ store });
      const body = JSON.stringify({ calls: [{ name: TYPE_TEXT, args: { node: "c0", field: "notes", at: 3, remove: 1, insert: "X", rev: 0 } }], batch: `batch:raetab:${opFormat}`, opFormat });
      const answer = await live.post(body, { seat: rae, via: "web" });
      expect(answer.status).toBe(200);
      saysNothingKept(answer);
      saysNothingKept(await live.post(body, { seat: rae, via: "web" }));
    }
  });

  it("is acked over a socket as it was published, and when it sends the same batch again", async () => {
    const store = drafted();
    const live = liveProtocol({ store, version: 1 });
    const heard: unknown[] = [];
    const peer: LivePeer = { ...live.open(rae, "web"), send: (text) => heard.push(JSON.parse(text)) };
    await live.receive(peer, JSON.stringify({ t: "hello", seq: -1 }));
    const call = (cid: string) => JSON.stringify({ t: "call", cid, batch: "batch:raetab:40", calls: [{ name: "bump", args: { id: "c0" } }] });
    await live.receive(peer, call("r1"));
    await live.receive(peer, call("r2"));
    expect(store.graph.getNode("c0")).toMatchObject({ count: 3 });
    const acks = heard.filter((one) => (one as { t?: string }).t === "ack");
    expect(acks).toHaveLength(2);
    for (const ack of acks) saysNothingKept({ body: ack });
    expect(JSON.stringify(acks)).not.toMatch(/"count":3\b/);
  });

  it("lands where the head does the same, and its undo says nothing kept back", async () => {
    const store = drafted();
    const made = await sent(store, { calls: [{ name: "relabel", args: { id: "c0", label: "Uno" } }], batch: "batch:raetab:4" });
    expect(made.status).toBe(200);
    saysNothingKept(made);
    expect((store.graph.getNode("c0") as unknown as { label: string }).label).toBe("Uno");
    const undone = await sent(store, { undo: ["batch:raetab:4"], batch: "batch:raetab:5" });
    saysNothingKept(undone);
  });

  it("is told text it typed behind the horizon as it was published, by whoever published it", async () => {
    const store = drafted();
    store.compact(store.checkpoint({ seq: 2 })!);
    const answer = await sent(store, { calls: [{ name: TYPE_TEXT, args: { node: "c0", field: "notes", at: 0, remove: 0, insert: "So. ", rev: -5 } }], batch: "batch:raetab:6" });
    saysNothingKept(answer);
    expect(JSON.stringify(answer.body)).not.toContain("Pat");
  });
});

/** A reader that acts as itself, and makes records named as it likes, between two publishes. */
const entry = defineNode("entry", { fields: z.object({ label: z.string().min(1), owner: z.string().optional(), ownerName: z.string().optional(), parent: z.string().optional() }) });
const member = defineNode("member", { fields: z.object({ label: z.string().min(1), bio: z.string().optional() }), label: (node) => node.label, people: true });
const entries = createSchema([entry, member]);
const add = defineMutation("add", {
  title: "Add an entry",
  creates: ["entry"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "entry"), kind: "entry", label: args.label });
  },
});
const mine = defineMutation("mine", { title: "Take it", subject: { kinds: ["entry"], arg: "id" }, writes: ["owner"], input: z.object({ id: z.string() }), apply: (ctx, args) => ctx.patchNode(args.id, { owner: ctx.me }) });
const sign = defineMutation("sign", {
  title: "Sign it",
  subject: { kinds: ["entry"], arg: "id" },
  writes: ["ownerName"],
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    const me = ctx.me === undefined ? undefined : (ctx.graph.getNode(ctx.me) as unknown as { label?: string; bio?: string; updatedBy?: string } | undefined);
    ctx.patchNode(args.id, { ownerName: me ? `${me.label}|${me.bio ?? ""}|${me.updatedBy ?? ""}` : "nobody" });
  },
});
const pair = defineMutation("pair", {
  title: "Add two",
  creates: ["entry"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    const first = ctx.freshId(args.label, "entry");
    ctx.addNode({ id: first, kind: "entry", label: args.label });
    ctx.addNode({ id: ctx.freshId(`${args.label} child`, "entry"), kind: "entry", label: `${args.label} child`, parent: first });
  },
});
const entryPolicy = { grants: [{ roles: ["editor"], mutations: "*" as const }, { roles: ["reader"], mutations: ["add", "mine", "sign", "pair"] }], sees: [{ roles: "*" as const, kinds: ["entry", "member"] }] };
const signedUp: Principal = { ...rae, profile: { id: "prf_rae", name: "Rae" } } as Principal;

function entered(admit?: () => void) {
  const store = new Store({
    schema: entries,
    mutations: [add, mine, sign, pair] as never,
    policy: entryPolicy,
    publishing: { mode: "on-publish", working: ["editor"] },
    snapshot: { nodes: [{ id: "e0", kind: "entry", label: "First" }, { id: "e1", kind: "entry", label: "Second" }], edges: [] } as never,
  });
  store.apply({ name: PUBLISH, args: {} }, { author: pat });
  store.apply({ name: "add", args: { label: "Kept back" } }, { author: pat });
  const live = liveProtocol({ store, ...(admit ? { admit: () => (admit(), undefined) } : {}) });
  return { store, post: (body: object) => live.post(JSON.stringify(body), { seat: signedUp, via: "web" }) };
}

describe("a reader acting between two publishes", () => {
  it("acts as itself more than once", async () => {
    const { store, post } = entered();
    expect((await post({ calls: [{ name: "mine", args: { id: "e0" } }], batch: "batch:raetab:20" })).status).toBe(200);
    expect((await post({ calls: [{ name: "mine", args: { id: "e1" } }], batch: "batch:raetab:21" })).status).toBe(200);
    const owner = (id: string) => (store.graph.getNode(id) as unknown as { owner?: string }).owner;
    expect(owner("e1")).toBe(owner("e0"));
    expect(owner("e0")).toBe(store.personOf(signedUp));
  });

  it("reads its own person as it made it, more than once, and never as somebody has since changed it", async () => {
    const { store, post } = entered();
    expect((await post({ calls: [{ name: "sign", args: { id: "e0" } }], batch: "batch:raetab:26" })).status).toBe(200);
    expect((await post({ calls: [{ name: "sign", args: { id: "e1" } }], batch: "batch:raetab:27" })).status).toBe(200);
    expect((store.graph.getNode("e1") as unknown as { ownerName?: string }).ownerName).toMatch(/^Rae\|\|/);
    // Somebody renames that person, or only takes a field of it away, and it is not published.
    const person = store.personOf(signedUp)!;
    for (const [n, after] of [[28, { bio: UNSET }], [29, { label: "Kept back" }]] as const) {
      store.append([{ primitives: [{ op: "patch-node", id: person, before: {}, after }], author: pat, intent: "Change Rae" }] as never);
      const answer = await post({ calls: [{ name: "sign", args: { id: "e0" } }], batch: `batch:raetab:${n}` });
      saysNothingKept(answer);
      expect(JSON.stringify(answer.body)).not.toContain("|pat");
      expect(JSON.stringify(store.seenBy(signedUp).preview({ name: "sign", args: { id: "e0" } }))).not.toMatch(/Kept back|\|pat/);
    }
  });

  it("never reads its own person as somebody left it, though it touched that person again since", async () => {
    const { store, post } = entered();
    expect((await post({ calls: [{ name: "sign", args: { id: "e0" } }], batch: "batch:raetab:33" })).status).toBe(200);
    const person = store.personOf(signedUp)!;
    const write = (author: Principal, after: object) => store.append([{ primitives: [{ op: "patch-node", id: person, before: {}, after }], author, intent: "Change Rae" }] as never);
    write(signedUp, { bio: "Mine" });
    write(pat, { bio: UNSET });
    write(signedUp, { label: "Rae" });
    const preview = JSON.stringify(store.seenBy(signedUp).preview({ name: "sign", args: { id: "e1" } }));
    expect(preview).not.toContain("Rae||");
  });

  it("makes a record named as one waiting to be published as it makes any other, and two of one name", async () => {
    const { store, post } = entered();
    const kept = await post({ calls: [{ name: "add", args: { label: "Kept back" } }], batch: "batch:raetab:22" });
    const other = await post({ calls: [{ name: "add", args: { label: "Nothing" } }], batch: "batch:raetab:23" });
    const again = await post({ calls: [{ name: "add", args: { label: "Nothing" } }], batch: "batch:raetab:24" });
    expect([kept.status, other.status, again.status]).toEqual([200, 200, 200]);
    const madeOf = (answer: { body: unknown }) => (answer.body as { ops: { primitives: { op: string; node?: { id: string } }[] }[] }).ops.flatMap((op) => op.primitives.filter((one) => one.op === "add-node" && one.node!.id.startsWith("entry:")).map((one) => one.node!.id));
    const [keptId] = madeOf(kept);
    const [otherId] = madeOf(other);
    expect(keptId!.replace("kept-back", "")).toBe(otherId!.replace("nothing", ""));
    expect(store.graph.getNode(madeOf(again)[0]!)).toBeDefined();
    expect(madeOf(again)[0]).not.toBe(otherId);
  });

  it("makes two records that name each other, twice", async () => {
    const { store, post } = entered();
    for (const n of [30, 31]) expect((await post({ calls: [{ name: "pair", args: { label: "Same" } }], batch: `batch:raetab:${n}` })).status).toBe(200);
    const answer = await post({ calls: [{ name: "pair", args: { label: "Same" } }], batch: "batch:raetab:32" });
    const made = (answer.body as { ops: { primitives: { op: string; node?: { id: string; parent?: string } }[] }[] }).ops.flatMap((op) => op.primitives.filter((one) => one.op === "add-node" && one.node!.id.startsWith("entry:")).map((one) => one.node!));
    expect(made).toHaveLength(2);
    for (const node of made) expect(store.graph.getNode(node.id)).toBeDefined();
    expect(made[1]!.parent).toBe(made[0]!.id);
  });

  it("is asked of the host's caps once a change", async () => {
    let asked = 0;
    const { post } = entered(() => void asked++);
    await post({ calls: [{ name: "add", args: { label: "Nothing" } }], batch: "batch:raetab:25" });
    expect(asked).toBe(1);
  });
});
