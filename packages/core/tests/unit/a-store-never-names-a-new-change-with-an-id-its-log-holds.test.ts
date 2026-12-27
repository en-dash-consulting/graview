import { describe, expect, it } from "vitest";
import { z } from "zod";
import { bindSchema, createSchema, defineNode, Store, type Operation } from "../../src/index.js";

/*
 * FR-204, from Graview Cloud's fleet replay: three production apps' logs
 * named the same change twice. Cloud's wake opens a store on the log up to
 * its snapshot and takes the rest with `receive(tail)`; the constructor and
 * `adopt` counted past every id, `receive` did not, so the next change was
 * minted with an id the tail held. Every path that takes ops counts past
 * the ids it takes.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }) });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const addNote = defineMutation("add-note", {
  input: z.object({ label: z.string() }),
  describe: (args) => `Add ${args.label}`,
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label), kind: "note", label: args.label });
  },
});

const open = (log: readonly Operation[] = []) => new Store({ schema, mutations: [addNote], log: [...log] });

/** A store with `count` changes of its own, each its own turn. */
function written(count: number): Store<typeof schema> {
  const store = open();
  for (let index = 0; index < count; index++) store.apply({ name: "add-note", args: { label: `n${index}` } });
  return store;
}

function distinct(store: Store<typeof schema>): void {
  const ops = store.log.all();
  expect(new Set(ops.map((op) => op.id)).size).toBe(ops.length);
  // A turn is its ops: no new turn is filed under a batch the log already held.
  const turns = new Map<string, number[]>();
  ops.forEach((op, at) => turns.set(op.batch, [...(turns.get(op.batch) ?? []), at]));
  for (const seqs of turns.values()) expect(seqs).toEqual(seqs.map((_, index) => seqs[0]! + index));
}

describe("a store never names a new change with an id its log holds (FR-204)", () => {
  it("counts past the ids it receives: opened on part of a log, it takes the rest and mints a fresh id", () => {
    const whole = written(5).log.all();
    const woken = open(whole.slice(0, 2));
    woken.receive(whole.slice(2));
    const made = woken.apply({ name: "add-note", args: { label: "after" } });
    expect(whole.map((op) => op.id)).not.toContain(made.ops[0]!.id);
    expect(whole.map((op) => op.batch)).not.toContain(made.batch);
    distinct(woken);
  });

  it("counts past the ids it receives when it already wrote some of its own", () => {
    const whole = written(6).log.all();
    const woken = open();
    woken.apply({ name: "add-note", args: { label: "mine" } });
    woken.receive(whole.slice(1));
    woken.apply({ name: "add-note", args: { label: "after" } });
    distinct(woken);
  });

  it("counts past the ids it receives as already applied", () => {
    const whole = written(4).log.all();
    const woken = open(whole.slice(0, 1));
    const rest = whole.slice(1);
    woken.receive(rest);
    const again = open(whole.slice(0, 1));
    again.graph.load(woken.graph.snapshot());
    again.receive(rest, { applied: true });
    again.apply({ name: "add-note", args: { label: "after" } });
    distinct(again);
  });

  it("counts past the server's ids a rebase lands, before it applies what is pending again", () => {
    const server = written(4);
    const client = open(server.log.all().slice(0, 1));
    const pending = client.apply({ name: "add-note", args: { label: "pending" } });
    // The server's op for it, and others' changes besides.
    const theirs = server.apply({ name: "add-note", args: { label: "theirs" } });
    client.rebase({ confirmed: server.log.all().slice(1), pending: [pending.batch] });
    distinct(client);
    client.apply({ name: "add-note", args: { label: "after" } });
    distinct(client);
    expect(client.log.all().filter((op) => op.id === theirs.ops[0]!.id)).toHaveLength(1);
  });

  it("counts past the ids an adopted log holds", () => {
    const server = written(5);
    const client = open();
    const pending = client.apply({ name: "add-note", args: { label: "pending" } });
    client.adopt({ log: server.log.all(), snapshot: server.graph.snapshot(), pending: [pending.batch] });
    client.apply({ name: "add-note", args: { label: "after" } });
    distinct(client);
  });

  it("counts past the ids of the log it is opened on", () => {
    const reopened = open(written(5).log.all());
    reopened.apply({ name: "add-note", args: { label: "after" } });
    distinct(reopened);
  });

  it("counts past the ids a host's own ops name", () => {
    const store = open();
    store.append([{ id: "op7", batch: "batch:host:9", author: { kind: "system", id: "host" }, intent: "Seed", primitives: [{ op: "add-node", node: { id: "note:seed", kind: "note", label: "Seed" } }] }]);
    for (let index = 0; index < 8; index++) store.apply({ name: "add-note", args: { label: `n${index}` } });
    distinct(store);
  });
  it("counts only its own batches: a batch named otherwise, digits and all, does not wind its counter on", () => {
    const store = open();
    const first = store.apply({ name: "add-note", args: { label: "mine" } });
    const [, tag, n] = first.batch.split(":");
    // A withheld op's opaque batch whose hash ends in thirteen digits, another client's, a host's: none is a count of this store's.
    store.append([
      { id: "op90", batch: "withheld:b4d4521181198747", author: { kind: "system", id: "withheld" }, intent: "A change you cannot see", primitives: [{ op: "add-node", node: { id: "note:w", kind: "note", label: "W" } }] },
      { id: "op91", batch: "batch:othertag:77", author: { kind: "system", id: "host" }, intent: "Theirs", primitives: [{ op: "add-node", node: { id: "note:t", kind: "note", label: "T" } }] },
      { id: "op92", batch: "setup:4521181198747", author: { kind: "system", id: "host" }, intent: "Seed", primitives: [{ op: "add-node", node: { id: "note:s", kind: "note", label: "S" } }] },
    ]);
    const next = store.apply({ name: "add-note", args: { label: "after" } });
    expect(next.batch).toBe(`batch:${tag}:${Number(n) + 1}`);
    distinct(store);
  });

  it("counts only its own batches: a linked app's change it receives, its key ending in digits, does not wind its counter on", () => {
    const store = open();
    const first = store.apply({ name: "add-note", args: { label: "mine" } });
    const [, tag, n] = first.batch.split(":");
    // Another app's change, kept under its door's own key (`far:<key>`), as the server sends it.
    store.receive([{ id: "op90", seq: store.log.length, batch: "far:door-4521181198747", author: { kind: "system", id: "host" }, intent: "From another app", primitives: [{ op: "add-node", node: { id: "note:f", kind: "note", label: "F" } }] } as never]);
    expect(store.log.all().some((op) => op.batch === "far:door-4521181198747")).toBe(true);
    const next = store.apply({ name: "add-note", args: { label: "after" } });
    expect(next.batch).toBe(`batch:${tag}:${Number(n) + 1}`);
    distinct(store);
  });

  it("counts past its own batches it takes back from a log", () => {
    const store = open();
    const first = store.apply({ name: "add-note", args: { label: "mine" } });
    const [, tag] = first.batch.split(":");
    store.append([{ id: "op50", batch: `batch:${tag}:41`, author: { kind: "system", id: "host" }, intent: "Mine, as the server kept it", primitives: [{ op: "add-node", node: { id: "note:k", kind: "note", label: "K" } }] }]);
    expect(store.apply({ name: "add-note", args: { label: "after" } }).batch).toBe(`batch:${tag}:42`);
    distinct(store);
  });
  /** The shape a server takes a client's batch in (`CLIENT_BATCH`, `@graview/ship`). */
  const CLIENT_BATCH = /^(?:batch|undo):[0-9a-z]{1,24}:[0-9]{1,12}$/;
  const HUGE = ["9007199254740993", "100000000000000000000000", "1e21", "9".repeat(30)];
  const foreign = (id: string, batch: string): Operation =>
    ({ id, batch, author: { kind: "system", id: "host" }, intent: "Theirs", primitives: [{ op: "add-node", node: { id: `note:${id}:${batch}`, kind: "note", label: "T" } }] }) as never;

  it("counts only its own batches: batches named with huge numbers leave its next batch a client's shape, each distinct", () => {
    const store = open();
    const first = store.apply({ name: "add-note", args: { label: "mine" } });
    const [, tag] = first.batch.split(":");
    store.append(HUGE.flatMap((n, at) => [foreign(`op${at + 10}`, `batch:othertag:${n}`), foreign(`op${at + 20}`, `x:y:${n}`), foreign(`op${at + 30}`, `batch:${tag}:${n}`), foreign(`op${at + 40}`, `undo:${tag}:${n}`)]));
    const batches = Array.from({ length: 5 }, (_, index) => store.apply({ name: "add-note", args: { label: `after${index}` } }).batch);
    for (const batch of batches) expect(batch).toMatch(CLIENT_BATCH);
    expect(batches).toEqual([2, 3, 4, 5, 6].map((n) => `batch:${tag}:${n}`));
    distinct(store);
  });

  it("counts only ids of the shape it mints: ids named with huge numbers leave its next ids exact and distinct", () => {
    const store = open();
    store.apply({ name: "add-note", args: { label: "mine" } });
    store.append(HUGE.flatMap((n, at) => [foreign(`op${n}`, `x:a:${at}`), foreign(`host-${n}`, `x:b:${at}`), foreign(n, `x:c:${at}`), foreign(`note:op${n}`, `x:d:${at}`)]));
    const ids = Array.from({ length: 5 }, (_, index) => store.apply({ name: "add-note", args: { label: `after${index}` } }).ops[0]!.id);
    for (const id of ids) expect(id).toMatch(/^op[1-9][0-9]{0,14}$/);
    expect(new Set(ids).size).toBe(ids.length);
    distinct(store);
  });

  it("counts only ids of the shape it mints, received over the wire too, and still counts past the ones it could mint", () => {
    const store = open();
    store.receive([foreign(`op${"9".repeat(30)}`, "x:a:1"), foreign("op41", "x:b:1")].map((op, at) => ({ ...op, seq: at })) as never);
    expect(store.apply({ name: "add-note", args: { label: "after" } }).ops[0]!.id).toBe("op42");
    distinct(store);
  });
  it("counts its own batches as high as a batch may say, and mints on under a tag drawn again", () => {
    const store = open();
    const first = store.apply({ name: "add-note", args: { label: "mine" } });
    const [, tag] = first.batch.split(":");
    store.append([foreign("op60", `batch:${tag}:999999999999`)]);
    const batches = Array.from({ length: 3 }, (_, index) => store.apply({ name: "add-note", args: { label: `after${index}` } }).batch);
    for (const batch of batches) expect(batch).toMatch(CLIENT_BATCH);
    expect(batches.every((batch) => !batch.startsWith(`batch:${tag}:`))).toBe(true);
    // And a store opened on that log names none of them again.
    const reopened = open(store.log.all());
    reopened.apply({ name: "add-note", args: { label: "reopened" } });
    distinct(store);
    distinct(reopened);
  });

  it("counts its own ids as high as they go, and mints on under a tag drawn again, which a store opened on its log names none of", () => {
    const store = open();
    store.append([foreign("op999999999999999", "x:a:1")]);
    const ids = Array.from({ length: 3 }, (_, index) => store.apply({ name: "add-note", args: { label: `after${index}` } }).ops[0]!.id);
    for (const id of ids) expect(id).toMatch(/^op[0-9a-z]+-[1-9][0-9]{0,14}$/);
    const reopened = open(store.log.all());
    const again = Array.from({ length: 3 }, (_, index) => reopened.apply({ name: "add-note", args: { label: `again${index}` } }).ops[0]!.id);
    for (const id of again) expect(ids).not.toContain(id);
    distinct(store);
    distinct(reopened);
  });
  it("counts past a batch of its own a caller names", () => {
    const store = open();
    const first = store.apply({ name: "add-note", args: { label: "mine" } });
    const [, tag] = first.batch.split(":");
    store.apply({ name: "add-note", args: { label: "named" } }, { batch: `batch:${tag}:3` });
    store.apply({ name: "add-note", args: { label: "after" } });
    store.apply({ name: "add-note", args: { label: "and after" } });
    distinct(store);
  });
});
