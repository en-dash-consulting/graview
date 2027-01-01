import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, logSeenBy, nodeRef, snapshotHash, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { historyPage, momentsFrom } from "../../src/storage/history.js";
import { decodeKey, encodeKey, type Key } from "../../src/storage/key.js";
import { hexOf } from "../../src/storage/kept.js";
import { COPY_EVERY } from "../../src/storage/history-kept.js";
import { layout } from "../../src/storage/layouts.js";
import { memoryPort } from "../../src/storage/memory.js";
import type { StoragePort, Write } from "../../src/storage/port.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { stepHistoryRebuild, type HistoryRebuildStep } from "../../src/storage/rebuild.js";
import { keepsSnapshotOrder, snapshotHashOf, stepSnapshotOrder } from "../../src/storage/snapshot-hash.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { trimLog } from "../../src/storage/trim.js";

/*
 * A PORT'S HISTORY IS BUILT AGAIN BELOW WHERE A VERSION BEGAN IT AGAIN
 * (Graview HQ feature:f-port-history-rebuilt-after-rollback). A version that
 * cannot tell a port's history is whole at its head (0.4.16 and older over
 * a port this version wrote) begins it again at its own next change, and a
 * build that keeps no history leaves its changes without any; the rows
 * below are still in the port, and the log with them. `stepHistoryRebuild`
 * walks down from where the history is whole, a few rows a step, finds each
 * change's moments kept or writes them again from the log, and moves where
 * the history begins down only as far as it is whole: each seat's history
 * is then paged on the moments from the first change, as the store in
 * memory serves it, and the fingerprint is core's.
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
const one = <I extends z.ZodType>(name: string, title: string, input: I, apply: (ctx: { patchNode: (id: string, patch: never) => void; addEdge: (edge: never) => void; removeEdge: (edge: never) => void; removeNode: (id: string) => void}, args: z.infer<I>) => void) =>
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

const PORTS = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
] as const satisfies readonly (readonly [string, () => StoragePort])[];

interface PortAsWritten {
  readonly head: number;
  readonly wroteNow?: number;
  readonly ops: readonly Operation[];
  readonly entries: readonly (readonly [string, string])[];
}
const fixture = JSON.parse(readFileSync(new URL("../fixtures/formats/ports-0.4.15.json", import.meta.url), "utf8")) as { readonly ports: Readonly<Record<"kept" | "trimmed" | "back", PortAsWritten>> };

/** A port this version writes through a store, the memory store beside it, and every batch the port is handed counted. */
function written(make: () => StoragePort, log: readonly Operation[] = []) {
  const inner = make();
  let batches = 0;
  let during: (() => void) | undefined;
  const port: StoragePort = {
    get: (keys) => {
      // A change another writer commits while a step reads, once: the step's batch finds the head moved.
      const now = during;
      if (now && keys.some((key) => decodeKey(key)[0] === "log")) {
        during = undefined;
        now();
      }
      return inner.get(keys);
    },
    scan: (range) => inner.scan(range),
    formats: () => inner.formats(),
    batch: (writes, expect) => {
      batches++;
      inner.batch(writes, expect);
    },
  };
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW, log: log as Operation[] });
  const store = () => openPortStore<AnySchema>({ port: inner, app: app as never, now: () => NOW, undoHorizon: { keepOps: 0, keepDays: 0 } });
  const act = (name: string, args: Record<string, unknown>) => {
    const done = memory.apply({ name, args }, { author: keeper });
    store().commitOps(done.ops as Operation[]);
    return done.ops as readonly Operation[];
  };
  const undo = (ops: readonly Operation[]) => {
    const done = memory.undo(ops.at(-1)!.batch!, { author: keeper });
    store().commitOps(done.ops as Operation[]);
    return done.ops as readonly Operation[];
  };
  return { inner, port, memory, store, act, undo, batches: () => batches, meanwhile: (change: () => void) => (during = change) };
}

/** Every key a history or the fingerprint's order is kept under: what a build that keeps no history never writes. */
const HISTORY_KEYS: readonly { readonly from: Key; readonly to: Key }[] = [...layout.H.all(), layout.Z.all()];
const HISTORY_MARKS: readonly Key[] = [encodeKey(["meta", "history-from"]), encodeKey(["meta", "history-at"]), encodeKey(["meta", "z-at"])];

/** What the port holds of its history, by key. */
function historyRows(port: StoragePort): Map<string, readonly [Key, Uint8Array]> {
  const rows = new Map<string, readonly [Key, Uint8Array]>();
  for (const range of HISTORY_KEYS) for (const [key, value] of port.scan({ ...range, limit: Number.MAX_SAFE_INTEGER })) rows.set(hexOf(key), [key, value]);
  for (const [at, value] of port.get(HISTORY_MARKS).entries()) if (value !== undefined) rows.set(hexOf(HISTORY_MARKS[at]!), [HISTORY_MARKS[at]!, value]);
  return rows;
}

/** Changes written as a build that keeps no history writes them: its records, links, indexes, log and head, and not one row of its history or of the fingerprint's order. */
function withoutHistory<T>(port: StoragePort, write: () => T): T {
  const before = historyRows(port);
  const done = write();
  const after = historyRows(port);
  const writes: Write[] = [];
  for (const [hex, [key]] of after) if (!before.has(hex)) writes.push({ delete: key });
  for (const [hex, [key, value]] of before) if (after.get(hex)?.[1].join() !== value.join()) writes.push({ put: key, value });
  port.batch(writes);
  return done;
}

/** A row's value as it reads: JSON where it is, its bytes where it is a number. */
function said(value: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(value)) as unknown;
  } catch {
    return [...value];
  }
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

/** Steps until one says it is done, each with at most `limit` rows: every step's answer. */
function rebuilt(port: StoragePort, limit: number): readonly HistoryRebuildStep[] {
  const steps: HistoryRebuildStep[] = [];
  for (let n = 0; n < 1_000; n++) {
    const step = stepHistoryRebuild(port, { limit });
    steps.push(step);
    if (step.done) return steps;
  }
  throw new Error("The history's rebuild took a thousand steps.");
}

/** The fingerprint's order built again where it must be, then the fingerprint, against core's of the memory store's graph. */
function sameFingerprint(port: StoragePort, memory: Store<AnySchema>): void {
  for (let steps = 0; steps < 1_000 && !stepSnapshotOrder(port, { entries: 8 }).done; ) steps++;
  expect(snapshotHashOf(port)).toBe(snapshotHash(memory.graph.snapshot()));
}

/** This version writes a dozen tasks and changes to them; a build that keeps no history then writes changes of every shape; then this version again. */
function rolledBackAndForward(make: () => StoragePort) {
  const made = written(make);
  const { act, undo, inner } = made;
  act("add-many", { from: 0, count: 12 });
  act("relabel", { id: "task-1", label: "By this version" });
  act("link", { id: "task-2", to: "task-3" });
  const start = made.store().head;
  const removed = withoutHistory(inner, () => {
    act("relabel", { id: "task-2", label: "Kept no history" });
    // Said about a task the reader may not see (team b): judged by who wrote it, where it stood.
    act("point", { id: "task-4", about: "task-1" });
    act("link", { id: "task-4", to: "task-6" });
    act("unlink", { id: "task-2", to: "task-3" });
    act("move-team", { id: "task-6", team: "b" });
    act("add-many", { from: 12, count: 2 });
    return act("remove-task", { id: "task-8" });
  });
  const end = made.store().head;
  act("relabel", { id: "task-4", label: "Back on this version" });
  undo(removed);
  act("point", { id: "task-0", about: "task-8" });
  act("remove-task", { id: "task-10" });
  return { ...made, start, end };
}

describe.each(PORTS)("a port's history built again in steps, through %s", (_name, make) => {
  it("reaches back to the first change once a build that kept no history wrote in the middle, each seat's history paged on the moments as the store in memory serves it", () => {
    const made = rolledBackAndForward(make);
    const { inner, memory, store, act, end } = made;
    // Before: the history begins again after the last change kept without it.
    expect(momentsFrom(store())).toBe(end);
    // After every step, what it claims is served: each seat's history paged as the store in memory serves it.
    const steps: HistoryRebuildStep[] = [];
    for (let n = 0; n < 1_000 && !steps.at(-1)?.done; n++) {
      steps.push(stepHistoryRebuild(made.port, { limit: 4 }));
      expect(momentsFrom(store())).toBe(steps.at(-1)!.from);
      sameHistory(store(), memory);
    }
    expect(steps.length).toBeGreaterThan(2);
    // Each step moves where the history begins down, never up, and never claims more than it wrote.
    const froms = steps.map((step) => step.from);
    expect([...froms].sort((a, b) => b - a)).toEqual(froms);
    expect(steps.at(-1)).toMatchObject({ done: true, from: 0 });
    expect(steps.at(-1)!.stopped).toBeUndefined();
    expect(steps.reduce((sum, step) => sum + step.rewritten, 0)).toBe(end - made.start);
    for (const opened of [store(), openPortStore<AnySchema>({ port: inner, app: app as never, now: () => NOW })]) {
      expect(momentsFrom(opened)).toBe(0);
      sameHistory(opened, memory);
    }
    sameFingerprint(inner, memory);
    // And this version goes on writing to it, its history whole from the first change.
    act("relabel", { id: "task-2", label: "After the rebuild" });
    expect(momentsFrom(store())).toBe(0);
    sameHistory(store(), memory);
    sameFingerprint(inner, memory);
    // Done, a step after it writes nothing.
    const batches = made.batches();
    expect(stepHistoryRebuild(made.port)).toMatchObject({ done: true, from: 0, rewritten: 0 });
    expect(made.batches()).toBe(batches);
  });

  it("writes each change that kept no history its moments as this version writes them, row for row", () => {
    const made = rolledBackAndForward(make);
    // The same changes, every one written by this version.
    const kept = make();
    const keeping = openPortStore<AnySchema>({ port: kept, app: app as never, now: () => NOW, undoHorizon: { keepOps: 0, keepDays: 0 } });
    for (const op of made.memory.log.all()) keeping.commitOps([op]);
    rebuilt(made.port, 4);
    // A record's copies, and its count to the next, belong to its latest changes: not written again.
    const moments = (port: StoragePort) => new Map([...historyRows(port)].filter(([, [key]]) => ["H", "Hr", "Hl", "Hn", "Hs", "Hq", "Hx"].includes(decodeKey(key)[0] as string)).map(([hex, [key, value]]) => [hex, [decodeKey(key), said(value)]]));
    expect(moments(made.inner)).toEqual(moments(kept));
  });

  it("goes on from where it stood once a change is written between two steps, and takes again a step a change got ahead of", () => {
    const made = rolledBackAndForward(make);
    const { inner, memory, store, act } = made;
    const first = stepHistoryRebuild(made.port, { limit: 2 });
    expect(first.done).toBe(false);
    act("relabel", { id: "task-5", label: "Between two steps" });
    const second = stepHistoryRebuild(made.port, { limit: 2 });
    expect(second.done).toBe(false);
    expect(second.from).toBeLessThanOrEqual(first.from);
    // A change committed while a step reads the log: its batch is refused whole, and the step taken again goes on.
    made.meanwhile(() => act("relabel", { id: "task-7", label: "While a step read" }));
    expect(() => stepHistoryRebuild(made.port, { limit: 2 })).toThrow(/another writer committed/);
    const steps = rebuilt(made.port, 2);
    expect(steps.at(-1)).toMatchObject({ done: true, from: 0 });
    expect(momentsFrom(store())).toBe(0);
    sameHistory(store(), memory);
    sameFingerprint(inner, memory);
  });

  it("keeps a copy of a record a copy's worth of changes apart, so a record changed more often than that is paged to the bottom on its moments", { timeout: 60_000 }, () => {
    const made = written(make);
    const { act, inner, memory, store } = made;
    act("add-many", { from: 0, count: 4 });
    const many = COPY_EVERY + 176;
    withoutHistory(inner, () => {
      // One store writes them all, as one writer would.
      const one = store();
      for (let n = 0; n < many; n++) one.commitOps(memory.apply({ name: "relabel", args: { id: "task-2", label: `Relabeled ${n}` } }, { author: keeper }).ops as Operation[]);
    });
    act("relabel", { id: "task-2", label: "Back on this version" });
    const steps = rebuilt(made.port, 1_000);
    expect(steps.at(-1)).toMatchObject({ done: true, from: 0 });
    // No step reads much more than it was asked: one change past its budget at most.
    for (const step of steps) expect(step.read).toBeLessThan(1_000 + COPY_EVERY + 200);
    expect([...inner.scan({ ...layout.H.copiesFrom("task-2", 0), limit: 100 })].length).toBeGreaterThan(0);
    const opened = store();
    expect(momentsFrom(opened)).toBe(0);
    // The first page, judged on the moments: a record walked back from its nearest copy, never past a page's reads.
    for (const seat of SEATS) expect(historyPage(opened, seat, { from: 0, limit: 10 }).ops).toEqual(logSeenBy(memory, seat).slice(0, 10));
  });

  it("leaves the fingerprint's order whole where it was built after the changes it writes again", () => {
    const made = rolledBackAndForward(make);
    const { inner, memory } = made;
    sameFingerprint(inner, memory);
    expect(keepsSnapshotOrder(inner)).toBe(true);
    expect(rebuilt(made.port, 50).at(-1)).toMatchObject({ done: true, from: 0 });
    expect(keepsSnapshotOrder(inner)).toBe(true);
    expect(snapshotHashOf(inner)).toBe(snapshotHash(memory.graph.snapshot()));
  });

  it("stops at its wall time, at least one change on", () => {
    const made = rolledBackAndForward(make);
    let clock = 0;
    const step = stepHistoryRebuild(made.port, { now: () => (clock += 10), wallMs: 5 });
    expect(step.done).toBe(false);
    expect(step.from).toBeLessThan(made.store().head);
  });

  it("stops where a trim began the log, and says so", () => {
    const made = written(make);
    const { act, inner, memory, store } = made;
    act("add-many", { from: 0, count: 12 });
    for (const n of [0, 1, 2, 3, 4, 5]) act("relabel", { id: `task-${n}`, label: `Task ${n}, before the trim` });
    const below = store().head - 2;
    for (let calls = 0, trimmed = trimLog(store(), { below, archived: below }); !trimmed.done && calls < 1_000; calls++) trimmed = trimLog(store(), { below, archived: below });
    const horizon = store().horizon;
    expect(horizon).toBeGreaterThan(0);
    withoutHistory(inner, () => act("relabel", { id: "task-6", label: "Kept no history" }));
    act("relabel", { id: "task-7", label: "Back on this version" });
    expect(momentsFrom(store())).toBe(store().head - 1);
    const steps = rebuilt(made.port, 3);
    expect(steps.at(-1)).toMatchObject({ done: true, from: horizon, stopped: { seq: horizon, reason: "log-start" } });
    expect(steps.at(-1)!.stopped!.words).toMatch(/where the log begins/);
    expect(momentsFrom(store())).toBe(horizon);
    sameHistory(store(), memory);
    sameFingerprint(inner, memory);
  });

  it("stops above a change the log does not hold, and claims nothing below it", () => {
    const made = written(make);
    const { act, inner, store } = made;
    act("add-many", { from: 0, count: 6 });
    const [lost] = withoutHistory(inner, () => act("relabel", { id: "task-1", label: "Kept no history" }));
    act("relabel", { id: "task-2", label: "Back on this version" });
    inner.batch([{ delete: layout.log.entry(lost!.seq) }]);
    const steps = rebuilt(made.port, 50);
    expect(steps.at(-1)).toMatchObject({ done: true, from: lost!.seq + 1, rewritten: 0, stopped: { seq: lost!.seq + 1, reason: "change-missing" } });
    expect(momentsFrom(store())).toBe(lost!.seq + 1);
  });

  it("writes nothing over a port whose history is whole from its first change", () => {
    const made = written(make);
    made.act("add-many", { from: 0, count: 6 });
    made.act("relabel", { id: "task-1", label: "Kept" });
    const before = historyRows(made.inner);
    const step = stepHistoryRebuild(made.port);
    expect(step).toEqual({ done: true, from: 0, head: made.store().head, checked: 0, rewritten: 0, read: expect.any(Number) });
    expect(made.batches()).toBe(0);
    expect(historyRows(made.inner)).toEqual(before);
  });
});

describe.each(PORTS)("a port this version wrote that 0.4.15 then wrote to, through %s", (_name, make) => {
  /** The fixture's port, as `written` opens one. */
  function opened(which: "back" | "kept") {
    const port = written(make, fixture.ports[which].ops);
    port.inner.batch(fixture.ports[which].entries.map(([key, value]) => ({ put: Buffer.from(key, "base64"), value: Buffer.from(value, "base64") })));
    return port;
  }

  it("has its history whole again from the first change, every change found kept and no row written again, and its fingerprint core's once its order is built", () => {
    const made = opened("back");
    const { inner, memory, store } = made;
    expect(momentsFrom(store())).toBe(fixture.ports.back.wroteNow);
    expect(keepsSnapshotOrder(inner)).toBe(false);
    const steps = rebuilt(made.port, 5);
    expect(steps.at(-1)).toMatchObject({ done: true, from: 0 });
    expect(steps.reduce((sum, step) => sum + step.rewritten, 0)).toBe(0);
    expect(steps.reduce((sum, step) => sum + step.checked, 0)).toBe(fixture.ports.back.wroteNow);
    expect(momentsFrom(store())).toBe(0);
    sameHistory(store(), memory);
    // 0.4.15 left the fingerprint's order to be built again: it still is, and the fingerprint is core's once it is.
    expect(keepsSnapshotOrder(inner)).toBe(false);
    sameFingerprint(inner, memory);
  });

  it("writes nothing over the port 0.4.15 wrote alone, whole from its first change", () => {
    const made = opened("kept");
    expect(momentsFrom(made.store())).toBe(0);
    expect(stepHistoryRebuild(made.port)).toMatchObject({ done: true, from: 0, checked: 0, rewritten: 0 });
    expect(made.batches()).toBe(0);
  });
});

describe("a step of the history's rebuild", () => {
  it("refuses a budget of no rows or no time", () => {
    const port = memoryPort();
    expect(() => stepHistoryRebuild(port, { limit: 0 })).toThrow(RangeError);
    expect(() => stepHistoryRebuild(port, { wallMs: 0 })).toThrow(RangeError);
    expect(stepHistoryRebuild(port)).toMatchObject({ done: true, from: 0, head: 0 });
  });
});
