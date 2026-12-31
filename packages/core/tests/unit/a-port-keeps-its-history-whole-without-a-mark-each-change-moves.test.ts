import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, logSeenBy, nodeRef, snapshotHash, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { forgetStep } from "../../src/storage/history-kept.js";
import { historyPage, momentsFrom } from "../../src/storage/history.js";
import { decodeKey, encodeKey, encodeNumber } from "../../src/storage/key.js";
import { memoryPort } from "../../src/storage/memory.js";
import type { StoragePort } from "../../src/storage/port.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { keepsSnapshotOrder, snapshotHashOf, stepSnapshotOrder } from "../../src/storage/snapshot-hash.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { trimLog } from "../../src/storage/trim.js";

/*
 * A PORT KEEPS ITS HISTORY WHOLE WITHOUT A MARK EACH CHANGE MOVES (Graview
 * HQ feature:f-port-small-writes-keep-fewer-history-rows). 0.4.15 moved two
 * marks with every change, where the moments were whole and where the
 * fingerprint's order was; this version reads both from the trail the last
 * change kept, so a relabel writes two rows fewer and reads none of them.
 * What each seat's history pages say, where the moments begin and whether a
 * fingerprint may be taken are the same: on a port 0.4.15 wrote, as this
 * version writes to it, right after a trim, and on a port this version
 * wrote that 0.4.15 then wrote to (going back a version, and forward again).
 *
 * `ports-0.4.15.json` is written by `write-ports-0.4.15.mjs` from 0.4.15's
 * core and this one's: its apps are the one declared here.
 */

const NOW = "2026-12-30T10:00:00.000Z";
const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const SEATS = [keeper, reader] as const;

const installation = declareInstallation({ roles: ["keeper", "reader"], admin: "keeper" });
const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), team: z.enum(["a", "b"]), about: z.string().optional() }),
  edges: { twin: { to: ["task"], cardinality: "many" } },
  plural: "Tasks",
});
const schema = createSchema([task, ...installation.kinds]);
const one = <I extends z.ZodType>(name: string, title: string, input: I, apply: (ctx: { patchNode: (id: string, patch: never) => void; addEdge: (edge: never) => void; removeEdge: (edge: never) => void; removeNode: (id: string) => void }, args: z.infer<I>) => void) =>
  defineMutation(name, { title, subject: { kinds: ["task"], arg: "id" }, input, apply: apply as never });
const app = defineApp({
  name: "teams",
  schema,
  mutations: [
    defineMutation("add-many", {
      title: "Add tasks",
      creates: ["task"],
      input: z.object({ from: z.number(), count: z.number() }),
      apply(ctx, args) {
        for (let n = args.from; n < args.from + args.count; n++) ctx.addNode({ id: `task-${n}`, kind: "task", label: `Task ${n}`, team: n % 2 === 0 ? "a" : "b" } as never);
      },
    }),
    one("relabel", "Relabel", z.object({ id: nodeRef(["task"]), label: z.string().min(1) }), (ctx, args) => ctx.patchNode(args.id, { label: args.label } as never)),
    one("move-team", "Move", z.object({ id: nodeRef(["task"]), team: z.enum(["a", "b"]) }), (ctx, args) => ctx.patchNode(args.id, { team: args.team } as never)),
    one("point", "Say what it is about", z.object({ id: nodeRef(["task"]), about: z.string() }), (ctx, args) => ctx.patchNode(args.id, { about: args.about } as never)),
    one("link", "Twin", z.object({ id: nodeRef(["task"]), to: nodeRef(["task"]) }), (ctx, args) => ctx.addEdge({ kind: "twin", from: args.id, to: args.to } as never)),
    one("unlink", "Untwin", z.object({ id: nodeRef(["task"]), to: nodeRef(["task"]) }), (ctx, args) => ctx.removeEdge({ kind: "twin", from: args.id, to: args.to } as never)),
    one("remove-task", "Remove", z.object({ id: nodeRef(["task"]) }), (ctx, args) => ctx.removeNode(args.id)),
    ...installation.mutations,
  ] as never,
  policy: installation.withPolicy({
    grants: [
      { roles: ["keeper"], mutations: "*" },
      { roles: ["reader"], mutations: ["relabel", "point"] },
    ],
    sees: [
      { roles: ["keeper"], kinds: ["task", ...installation.kinds.map((kind) => kind.kind)] },
      { roles: ["reader"], kinds: ["task"], where: { field: "team", is: ["a"] } },
    ],
  }),
});

interface PortAsWritten {
  readonly head: number;
  readonly horizon?: number;
  readonly momentsFrom: number;
  readonly wroteNow?: number;
  readonly read?: { readonly head: number; readonly momentsFrom: number; readonly keepsSnapshotOrder: boolean; readonly keeper: number; readonly reader: number };
  readonly ops: readonly Operation[];
  readonly entries: readonly (readonly [string, string])[];
}
const fixture = JSON.parse(readFileSync(new URL("../fixtures/formats/ports-0.4.15.json", import.meta.url), "utf8")) as { readonly ports: Readonly<Record<"kept" | "trimmed" | "back", PortAsWritten>> };

const PORTS = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
] as const satisfies readonly (readonly [string, () => StoragePort])[];

const HISTORY_AT = encodeKey(["meta", "history-at"]);
const ORDER_AT = encodeKey(["meta", "z-at"]);
const HISTORY_FROM = encodeKey(["meta", "history-from"]);

/** A port holding what `written` held, and the memory store its log folds to, each opened here. */
function opened(make: () => StoragePort, written: PortAsWritten) {
  const port = make();
  port.batch(written.entries.map(([key, value]) => ({ put: Buffer.from(key, "base64"), value: Buffer.from(value, "base64") })));
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW, log: written.ops as Operation[] });
  return { port, memory, ...writer(port, memory) };
}

function writer(port: StoragePort, memory: Store<AnySchema>) {
  const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, undoHorizon: { keepOps: 0, keepDays: 0 } });
  const act = (name: string, args: Record<string, unknown>) => {
    const done = memory.apply({ name, args }, { author: keeper });
    store.commitOps(done.ops as Operation[]);
    return done.ops as readonly Operation[];
  };
  const undo = (ops: readonly Operation[]) => store.commitOps(memory.undo(ops.at(-1)!.batch!, { author: keeper }).ops as Operation[]);
  return { store, act, undo };
}

/** Every page from the head back to where the port's log begins, in log order. */
function backward(store: PortStore<AnySchema>, seat: Principal): readonly Operation[] {
  const pages: (readonly Operation[])[] = [];
  let before: number | undefined;
  for (;;) {
    const page = historyPage(store, seat, { limit: 3, ...(before !== undefined ? { before } : {}) });
    pages.unshift(page.ops);
    if (page.earlier === undefined) break;
    before = page.earlier;
  }
  return pages.flat();
}

/** Each seat's history as the memory store serves it, from the port's horizon on. */
function sameHistory(store: PortStore<AnySchema>, memory: Store<AnySchema>): void {
  for (const seat of SEATS) expect({ seat: seat.id, ops: backward(store, seat) }).toEqual({ seat: seat.id, ops: logSeenBy(memory, seat).slice(store.horizon) });
}

/** Acts on the same tasks again: what a history has to judge across two versions' writes. */
function moreActs(act: (name: string, args: Record<string, unknown>) => readonly Operation[], undo: (ops: readonly Operation[]) => void): void {
  for (const n of [0, 1, 2, 4, 5]) act("relabel", { id: `task-${n}`, label: `Task ${n}, here ${n}` });
  const moved = act("move-team", { id: "task-0", team: "b" });
  act("link", { id: "task-1", to: "task-0" });
  act("remove-task", { id: "task-8" });
  undo(moved);
  act("point", { id: "task-4", about: "task-0" });
}

describe.each(PORTS)("a port 0.4.15 wrote, through %s", (_name, make) => {
  it.each(["kept", "trimmed"] as const)("opens with each seat's history paged as the memory store serves it, its moments whole from where 0.4.15 began them and its fingerprint whole (%s)", (which) => {
    const written = fixture.ports[which];
    const { port, memory, store } = opened(make, written);
    expect(store.head).toBe(written.head);
    expect(momentsFrom(store)).toBe(written.momentsFrom);
    sameHistory(store, memory);
    expect(keepsSnapshotOrder(port)).toBe(true);
    expect(snapshotHashOf(port)).toBe(snapshotHash(memory.graph.snapshot()));
  });

  it.each(["kept", "trimmed"] as const)("goes on so as this version writes to it, and leaves the marks 0.4.15 moved where 0.4.15 left them (%s)", (which) => {
    const written = fixture.ports[which];
    const { port, memory, store, act, undo } = opened(make, written);
    const marks = port.get([HISTORY_AT, ORDER_AT]);
    moreActs(act, undo);
    expect(momentsFrom(store)).toBe(written.momentsFrom);
    sameHistory(store, memory);
    expect(keepsSnapshotOrder(port)).toBe(true);
    expect(snapshotHashOf(port)).toBe(snapshotHash(memory.graph.snapshot()));
    expect(port.get([HISTORY_AT, ORDER_AT])).toEqual(marks);
    // A store opened afresh, which knows nothing of what this one wrote, reads it the same.
    const again = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW });
    expect(momentsFrom(again)).toBe(written.momentsFrom);
    sameHistory(again, memory);
  });
});

describe.each(PORTS)("going back to 0.4.15 and forward again, through %s", (_name, make) => {
  const written = fixture.ports.back;

  it("0.4.15 opened what this version wrote and paged every seat's history, with its moments begun again where it went back and its fingerprint to be built again", () => {
    // What 0.4.15 read of the port this version wrote, before it wrote to it: every change, judged by the walk back from the head.
    expect(written.read).toEqual({ head: written.wroteNow, momentsFrom: written.wroteNow, keepsSnapshotOrder: false, keeper: written.wroteNow, reader: written.wroteNow });
  });

  it("opens here with each seat's history paged as the memory store serves it, its moments whole from 0.4.15's first change, and its fingerprint whole once its order is built again", () => {
    const { port, memory, store, act, undo } = opened(make, written);
    expect(momentsFrom(store)).toBe(written.wroteNow);
    sameHistory(store, memory);
    expect(keepsSnapshotOrder(port)).toBe(false);
    for (let steps = 0; steps < 100 && !stepSnapshotOrder(port, { entries: 4 }).done; ) steps++;
    expect(snapshotHashOf(port)).toBe(snapshotHash(memory.graph.snapshot()));
    moreActs(act, undo);
    expect(momentsFrom(store)).toBe(written.wroteNow);
    sameHistory(store, memory);
    expect(snapshotHashOf(port)).toBe(snapshotHash(memory.graph.snapshot()));
  });
});

/** A port this version writes, every key each batch writes and reads recorded. */
function recorded(make: () => StoragePort) {
  const inner = make();
  const wrote: string[][] = [];
  const read: string[] = [];
  const said = (key: Uint8Array) => (decodeKey(key) as unknown[]).slice(0, 2).join("/");
  const port: StoragePort = {
    get: (keys) => (read.push(...keys.map(said)), inner.get(keys)),
    scan: (range) => inner.scan(range),
    formats: () => inner.formats(),
    batch: (writes, expect) => {
      wrote.push(writes.map((write) => said("put" in write ? write.put : "delete" in write ? write.delete : write.deleteRange.from)));
      inner.batch(writes, expect);
    },
  };
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
  return { port, memory, wrote, read, ...writer(port, memory) };
}

describe.each(PORTS)("this version's history, through %s", (_name, make) => {
  it("keeps no mark of where the moments or the fingerprint's order stand as a relabel is written, and reads none", () => {
    const { wrote, read, act, store, memory, port } = recorded(make);
    act("add-many", { from: 0, count: 12 });
    act("relabel", { id: "task-1", label: "First label" });
    read.length = 0;
    const [relabeled] = act("relabel", { id: "task-2", label: "Second label" });
    const last = wrote.at(-1)!;
    expect(last).not.toContain("meta/history-at");
    expect(last).not.toContain("meta/z-at");
    expect(last).not.toContain("meta/history-from");
    // What the moments keep of a relabel: the record as it stood, its count to the next copy, the change's id and its trail.
    expect(last.filter((key) => /^H/.test(key)).sort()).toEqual(["H/task-2", "Hk/task-2", `Hq/${relabeled!.id}`, "Hx/" + (store.head - 1)].sort());
    expect(read.filter((key) => key.startsWith("meta/history") || key === "meta/z-at" || key.startsWith("Hx/"))).toEqual([]);
    expect(momentsFrom(store)).toBe(0);
    expect(keepsSnapshotOrder(port)).toBe(true);
    sameHistory(store, memory);
  });

  it("keeps the moments and the fingerprint's order whole across a trim, each seat's history after it paged as the memory store serves it", () => {
    const { port, memory, store, act, undo } = recorded(make);
    act("add-many", { from: 0, count: 12 });
    moreActs(act, undo);
    const head = store.head;
    let trimmed = trimLog(store, { below: head, archived: head });
    for (let calls = 0; !trimmed.done && calls < 1_000; calls++) trimmed = trimLog(store, { below: head, archived: head });
    expect(store.horizon).toBe(head - 1);
    for (const one of [store, openPortStore<AnySchema>({ port, app: app as never, now: () => NOW })]) {
      expect(momentsFrom(one)).toBe(0);
      sameHistory(one, memory);
    }
    expect(keepsSnapshotOrder(port)).toBe(true);
    act("relabel", { id: "task-4", label: "After the trim" });
    expect(momentsFrom(store)).toBe(0);
    sameHistory(store, memory);
    expect(snapshotHashOf(port)).toBe(snapshotHash(memory.graph.snapshot()));
  });

  it("says the moments are whole at the head where their forgetting takes out the last change's trail, as a trim to the head would", () => {
    const { port, memory, store, act, undo } = recorded(make);
    act("add-many", { from: 0, count: 12 });
    moreActs(act, undo);
    const head = store.head;
    for (let steps = 0; steps < 1_000 && !forgetStep(port, head, head, 1_000); ) steps++;
    expect(port.get([encodeKey(["Hx", head - 1])])[0]).toBeUndefined();
    expect(port.get([HISTORY_AT])[0]).toEqual(encodeNumber(head));
    const again = writer(port, memory);
    expect(momentsFrom(again.store)).toBe(0);
    expect(keepsSnapshotOrder(port)).toBe(true);
    again.act("relabel", { id: "task-4", label: "After the moments were forgotten" });
    expect(momentsFrom(again.store)).toBe(0);
    expect(snapshotHashOf(port)).toBe(snapshotHash(memory.graph.snapshot()));
  });

  it("refuses a change from a store a build that keeps no history has got ahead of, and a store opened again begins the history again after that change", () => {
    const { port, memory, store, act } = recorded(make);
    act("add-many", { from: 0, count: 12 });
    act("relabel", { id: "task-1", label: "Kept" });
    // A change as a build that keeps no history writes it: the op in the log and the head moved, no row of its history. The task it relabels is relabeled again below, so the graph is the same either way.
    const [raw] = memory.apply({ name: "relabel", args: { id: "task-3", label: "Written without history" } }, { author: keeper }).ops as readonly Operation[];
    port.batch([{ put: encodeKey(["log", raw!.seq]), value: new TextEncoder().encode(JSON.stringify(raw)) }, { put: encodeKey(["meta", "head"]), value: encodeNumber(raw!.seq + 1) }], { head: raw!.seq });
    // This store knew the history whole at the head it last wrote: its next change is refused whole by the port, never written on that.
    const before = port.get([HISTORY_FROM]);
    expect(() => store.apply({ name: "relabel", args: { id: "task-3", label: "After" } }, { author: keeper })).toThrow(/another writer committed/);
    expect(port.get([HISTORY_FROM])).toEqual(before);
    // Opened again, it reads what stands: the history is not whole at the head, the fingerprint's order is built again, and the history begins again with its next change.
    const again = writer(port, memory);
    expect(momentsFrom(again.store)).toBe(again.store.head);
    expect(keepsSnapshotOrder(port)).toBe(false);
    again.act("relabel", { id: "task-3", label: "After" });
    expect(momentsFrom(again.store)).toBe(raw!.seq + 1);
    for (let steps = 0; steps < 100 && !stepSnapshotOrder(port, { entries: 8 }).done; ) steps++;
    expect(snapshotHashOf(port)).toBe(snapshotHash(memory.graph.snapshot()));
    sameHistory(again.store, memory);
  });

  it("keeps the history whole as two stores write the same port in turn, each refused once the other is ahead and opened again to go on", () => {
    const { port, memory, act } = recorded(make);
    act("add-many", { from: 0, count: 12 });
    const first = writer(port, memory);
    const second = writer(port, memory);
    first.act("relabel", { id: "task-1", label: "By the first store" });
    // The second store was opened before the first wrote: refused whole, and opened again it writes on what stands.
    const ops = memory.apply({ name: "relabel", args: { id: "task-2", label: "By the second store" } }, { author: keeper }).ops as Operation[];
    expect(() => second.store.commitOps(ops)).toThrow();
    writer(port, memory).store.commitOps(ops);
    // Now the first store knows a head that is no longer the port's: its next change is refused, never written on what it knew.
    expect(() => first.store.apply({ name: "relabel", args: { id: "task-4", label: "Too late" } }, { author: keeper })).toThrow(/another writer committed/);
    const fresh = writer(port, memory);
    expect(momentsFrom(fresh.store)).toBe(0);
    fresh.act("relabel", { id: "task-5", label: "After both" });
    expect(momentsFrom(fresh.store)).toBe(0);
    expect(keepsSnapshotOrder(port)).toBe(true);
    sameHistory(fresh.store, memory);
  });
});
