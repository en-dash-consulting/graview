import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineMutation, defineNode, z, type AnySchema, type Principal } from "../../src/index.js";
import { BatchNamedRefused, memoryPort, openPortStore, sqlitePort, type StoragePort } from "../../src/storage/index.js";
import { trimLog } from "../../src/storage/trim.js";

/*
 * A GESTURE NAMED A BATCH THROUGH THE PORT IS ANSWERED BY THAT NAME (Graview
 * HQ feature:f-page-opens-on-windows, piece 7). A page names the batch each
 * of its changes lands in, so a change it sends again after the answer was
 * lost is answered with what it made the first time. The port keeps the
 * name beside the ops (`namedBatch`), refuses a second gesture under it,
 * records what the change came through on each op, and forgets the name
 * once the log is trimmed past its ops.
 */

const note = defineNode("note", { fields: z.object({ title: z.string().min(1) }), plural: "Notes" });
const addNote = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ title: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.title, "note"), kind: "note", title: args.title } as never);
  },
});
const retitle = defineMutation("retitle", {
  title: "Retitle",
  input: z.object({ id: z.string(), title: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { title: args.title } as never);
  },
});
const app = defineApp({ name: "notes", schema: createSchema([note]), mutations: [addNote, retitle] as never });
const ada: Principal = { kind: "human", id: "user:ada", name: "Ada" };

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

describe.each(PORTS)("a gesture named a batch, through %s", (_, makePort) => {
  it("lands in the batch it names, recording what it came through, and is answered by that name", () => {
    const store = openPortStore<AnySchema>({ port: makePort(), app: app as never });
    const made = store.applyAll([{ name: "add-note", args: { title: "One" } }, { name: "add-note", args: { title: "Two" } }], { author: ada, via: "web", batch: "batch:page1:1" });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    // One batch, the name made the seat's own.
    const landed = made.ops[0]!.batch!;
    expect(landed).toMatch(/^batch:page1:1~[0-9a-f]{16}$/);
    expect(made.ops.map((op) => [op.batch, op.via])).toEqual([
      [landed, "web"],
      [landed, "web"],
    ]);
    const named = store.namedBatch("batch:page1:1", ada);
    expect(named?.batch).toBe(landed);
    expect(named?.author).toMatchObject({ kind: "human", id: "user:ada" });
    expect(named?.ops.map((op) => op.id)).toEqual(made.ops.map((op) => op.id));
    expect(store.namedBatch("batch:page1:2", ada)).toBeUndefined();
  });

  it("refuses a second gesture under a batch made already, and changes nothing", () => {
    const store = openPortStore<AnySchema>({ port: makePort(), app: app as never });
    store.applyAll([{ name: "add-note", args: { title: "One" } }], { author: ada, batch: "batch:page1:1" });
    const head = store.head;
    const again = store.applyAll([{ name: "add-note", args: { title: "One" } }], { author: ada, batch: "batch:page1:1" });
    expect(again.ok).toBe(false);
    expect(!again.ok && again.error).toBeInstanceOf(BatchNamedRefused);
    expect(store.head).toBe(head);
    expect(store.countSeen(ada, "note").count).toBe(1);
  });

  it("takes back a batch under a name of its own, answered by that name too", () => {
    const store = openPortStore<AnySchema>({ port: makePort(), app: app as never });
    const made = store.applyAll([{ name: "add-note", args: { title: "One" } }], { author: ada, batch: "batch:page1:1" });
    const landed = made.ok ? made.ops[0]!.batch! : "";
    const undone = store.undo([landed], { author: ada, via: "web", batch: "undo:page1:2" });
    expect(undone.ok).toBe(true);
    expect(store.namedBatch("undo:page1:2", ada)?.ops.map((op) => op.batch)).toEqual([undone.ok && undone.ops[0]!.batch]);
    expect(store.namedBatch("undo:page1:2", ada)?.batch).toMatch(/^undo:page1:2~/);
    expect(store.undo([landed], { author: ada, batch: "undo:page1:2" }).ok).toBe(false);
  });

  it("forgets the name once the log is trimmed past its ops", () => {
    const store = openPortStore<AnySchema>({ port: makePort(), app: app as never, now: () => "2026-12-30T10:00:00.000Z", undoHorizon: { keepOps: 0, keepDays: 0 } });
    store.applyAll([{ name: "add-note", args: { title: "One" } }], { author: ada, batch: "batch:page1:1" });
    store.applyAll([{ name: "add-note", args: { title: "Two" } }], { author: ada, batch: "batch:page1:2" });
    const head = store.head;
    expect(trimLog(store, { below: head - 1, archived: head - 1 })).toMatchObject({ horizon: head - 1 });
    expect(store.namedBatch("batch:page1:1", ada)).toBeUndefined();
    expect(store.namedBatch("batch:page1:2", ada)?.ops).toHaveLength(1);
  });
});
