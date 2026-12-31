import { DatabaseSync } from "node:sqlite";
import { decodeKey, encodeKey, encodeNumber } from "../../src/storage/key.js";
import type { StoragePort } from "../../src/storage/port.js";
import { memoryPort } from "../../src/storage/memory.js";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, logSeenBy, nodeRef, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import type { PortHistoryArchive, PortHistoryPage } from "../../src/storage/port-find.js";
import { historyKeptBefore } from "../../src/storage/conformance-acts.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { historyPage, momentsFrom } from "../../src/storage/history.js";
import { portHistoryOf } from "../../src/storage/port-history.js";
import { trimLog } from "../../src/storage/trim.js";

/*
 * HISTORY AT ANY DEPTH IS READ BY KEY THROUGH THE PORT (Graview HQ
 * feature:f-port-log-page-for-a-seat). A reader who sees 10 of 100,000
 * tasks pages the whole history of the app through its storage port, more
 * than eleven thousand changes, and each page is the memory store's log as
 * it serves the reader (`logSeenBy`), field by field: a task the reader saw
 * once and sees no more, one it did not see and does now, a task that
 * pointed for a while at one it may not see, an undo of a change eleven
 * thousand changes back, links made and broken with a task taken out.
 * A page reads a few keys a record it judges, never the log between it and
 * the head, read backward and forward alike, and behind the horizon from
 * the host's archive. Through the SQLite port, which holds a hundred
 * thousand records as a host's does.
 */

const installation = declareInstallation({ roles: ["keeper", "reader"], admin: "keeper" });
const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), team: z.enum(["a", "b"]), memo: z.string().optional(), about: z.string().optional() }),
  edges: { twin: { to: ["task"], cardinality: "many" } },
  plural: "Tasks",
});
const schema = createSchema([task, ...installation.kinds]);

const addMany = defineMutation("add-many", {
  title: "Add tasks",
  creates: ["task"],
  input: z.object({ from: z.number(), count: z.number(), seen: z.array(z.number()) }),
  apply(ctx, args) {
    for (let n = args.from; n < args.from + args.count; n++) ctx.addNode({ id: `task-${n}`, kind: "task", label: `Task ${n}`, team: args.seen.includes(n) ? "a" : "b", memo: `Memo ${n}` } as never);
  },
});
const relabel = defineMutation("relabel", {
  title: "Relabel",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["task"]), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
const point = defineMutation("point", {
  title: "Say what it is about",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["about"],
  input: z.object({ id: nodeRef(["task"]), about: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { about: args.about } as never);
  },
});
const moveTeam = defineMutation("move-team", {
  title: "Move",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["team"],
  input: z.object({ id: nodeRef(["task"]), team: z.enum(["a", "b"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { team: args.team } as never);
  },
});
const link = defineMutation("link", {
  title: "Twin",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), to: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "twin", from: args.id, to: args.to } as never);
  },
});
const unlink = defineMutation("unlink", {
  title: "Untwin",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), to: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: "twin", from: args.id, to: args.to } as never);
  },
});
const unlinkBoth = defineMutation("unlink-both", {
  title: "Untwin both",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), to: z.array(nodeRef(["task"])) }),
  apply(ctx, args) {
    for (const to of args.to) ctx.removeEdge({ kind: "twin", from: args.id, to } as never);
  },
});
const removeTask = defineMutation("remove-task", {
  title: "Remove",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
const appOf = (fields: boolean) =>
  defineApp({
    name: "teams",
    schema,
    mutations: [addMany, relabel, point, moveTeam, link, unlink, unlinkBoth, removeTask, ...installation.mutations] as never,
    policy: installation.withPolicy({
      grants: [
        { roles: ["keeper"], mutations: "*" },
        { roles: ["reader"], mutations: ["relabel", "point"] },
      ],
      sees: [
        { roles: ["keeper"], kinds: ["task", ...installation.kinds.map((kind) => kind.kind)] },
        { roles: ["reader"], kinds: ["task"], where: { field: "team", is: ["a"] }, ...(fields ? { fields: ["label", "team", "about"] } : {}) },
      ],
    }),
  });

const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const NOW = "2026-12-30T10:00:00.000Z";
const LIMITS = { records: 200_000, graphBytes: 1024 * 1024 * 1024, tailOps: 1_000_000, tailBytes: 1024 * 1024 * 1024 };

const RECORDS = 100_000;
/** The tasks the reader sees at the start: ten of them, then one it did not see joins and one it saw leaves. */
const SEEN = [7, 9_001, 18_002, 27_003, 36_004, 45_005, 54_006, 63_007, 72_008, 81_009];
/** How many changes to a task the reader never sees come after the deep ones: more than the walk back from the head ever reached. */
const LATER = 11_000;

interface Fixture {
  readonly store: PortStore<AnySchema>;
  readonly memory: Store<AnySchema>;
  readonly ops: readonly Operation[];
  /** Where the deep changes end: everything after it is the long run of later ones. */
  readonly deep: number;
}

function build(app: ReturnType<typeof appOf>): Fixture {
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW, limits: LIMITS as never });
  const store = openPortStore<AnySchema>({ port: sqlitePort({ database: new DatabaseSync(":memory:") }), app: app as never, now: () => NOW, undoHorizon: { keepOps: 0, keepDays: 0 } });
  const ops: Operation[] = [];
  const keep = (done: { readonly ops: readonly unknown[] }): { readonly ops: readonly Operation[] } => {
    store.commitOps(done.ops as Operation[]);
    ops.push(...(done.ops as Operation[]));
    return done as { readonly ops: readonly Operation[] };
  };
  const act = (name: string, args: Record<string, unknown>, author: Principal = keeper) => keep(memory.apply({ name, args }, { author }));
  for (let from = 0; from < RECORDS; from += 1_000) act("add-many", { from, count: 1_000, seen: SEEN });
  const [a0, a1, a2, a3, a4] = SEEN.map((n) => `task-${n}`) as [string, string, string, string, string];
  act("relabel", { id: a0, label: "Sweep the hall" });
  act("relabel", { id: "task-5", label: "Payroll run" });
  // Seen once, and no more: moved out of the reader's team for good.
  act("relabel", { id: a1, label: "Codeword marigold" });
  act("move-team", { id: a1, team: "b" });
  // Not seen then, and seen now.
  act("relabel", { id: "task-12", label: "Quarterly ledger" });
  act("move-team", { id: "task-12", team: "a" });
  // Pointed at a task the reader may not see for a while, in the keeper's words, and then in its own.
  act("point", { id: a2, about: "task-5" });
  act("point", { id: a2, about: "nothing" });
  act("point", { id: a3, about: "task-6" }, reader);
  // Linked to what it sees and to what it does not, a link broken, and a task it does not see taken out with its links.
  act("link", { id: a0, to: a4 });
  act("link", { id: a0, to: "task-5" });
  act("link", { id: "task-6", to: a4 });
  act("unlink", { id: a0, to: a4 });
  act("remove-task", { id: "task-6" });
  // Moved out and back, the move taken back far later.
  const moved = act("move-team", { id: a4, team: "b" });
  const deep = memory.log.length;
  for (let n = 0; n < LATER; n++) act("relabel", n % 1_000 === 0 ? { id: a0, label: `Sweep, take ${n}` } : { id: "task-5", label: `Payroll, take ${n}` });
  keep(memory.undo(moved.ops.at(-1)!.batch!, { author: keeper }));
  act("relabel", { id: "task-12", label: "Ledger, seen now" });
  return { store, memory, ops, deep };
}

let built: Partial<Record<"whole" | "all but the memo", Fixture>> = {};
const fixture = (which: "whole" | "all but the memo"): Fixture => (built[which] ??= build(appOf(which === "all but the memo")));

/** Every page from the newest back to the first, in log order, and the most rows a page read. */
function backward(store: PortStore<AnySchema>, seat: Principal, limit: number, archive?: PortHistoryArchive): { readonly ops: readonly Operation[]; readonly most: number } {
  const pages: (readonly Operation[])[] = [];
  let before: number | undefined;
  let most = 0;
  for (;;) {
    const read = store.rows.read;
    const page = historyPage(store, seat, { limit, ...(before !== undefined ? { before } : {}), ...(archive ? { archive } : {}) });
    most = Math.max(most, store.rows.read - read);
    pages.unshift(page.ops);
    if (page.earlier === undefined) break;
    before = page.earlier;
  }
  return { ops: pages.flat(), most };
}

describe("history at any depth, through the port", { timeout: 600_000 }, () => {
  it.each(["whole", "all but the memo"] as const)("is, page by page from the head back to the first change, the log the memory store serves the reader who sees 10 of 100,000 tasks, and the keeper, where it sees them %s", (which) => {
    const { store, memory } = fixture(which);
    expect(store.head).toBeGreaterThan(LATER + 100);
    for (const seat of [reader, keeper]) {
      const { ops } = backward(store, seat, 50);
      expect(ops.length).toBe(store.head);
      const wanted = logSeenBy(memory, seat);
      // Compared a page's worth at a time, so a difference says where it is.
      for (let at = 0; at < wanted.length; at += 50) expect(ops.slice(at, at + 50), `${seat.roles![0]}, from seq ${at}`).toEqual(wanted.slice(at, at + 50));
    }
  });

  it("reads a page deep in the history in a few rows a record it touches, never the changes between it and the head", () => {
    const { store, deep, ops } = fixture("whole");
    // The deep changes alone, then three of them with the last three thousand tasks added.
    for (const before of [deep, deep - 12]) {
      const read = store.rows.read;
      const page = historyPage(store, reader, { before, limit: 15 });
      const rows = store.rows.read - read;
      const touched = ops.slice(before - 15, before).reduce((sum, op) => sum + op.primitives.length, 0);
      expect(page.ops.length).toBe(15);
      expect(rows, `the page before seq ${before}, touching ${touched} records and links`).toBeLessThan(40 + 4 * touched);
      expect(store.head - before).toBeGreaterThan(LATER);
    }
  });

  it("pages forward from the first change as it pages back from the head, each page the length asked wherever the reader sees nothing", () => {
    const { store } = fixture("whole");
    const back = backward(store, reader, 37).ops;
    const forward: Operation[] = [];
    let from: number | undefined = 0;
    while (from !== undefined) {
      const page: PortHistoryPage = historyPage(store, reader, { from, limit: 37 });
      expect(page.ops.length).toBe(Math.min(37, store.head - from));
      forward.push(...page.ops);
      from = page.later;
    }
    expect(forward).toEqual(back);
  });

  it("judges an undo with the change it took back, eleven thousand changes back, by its id", () => {
    const { store, memory } = fixture("whole");
    const at = memory.log.all().findIndex((op) => op.undoes !== undefined);
    const read = store.rows.read;
    const page = historyPage(store, reader, { from: at, limit: 1 });
    expect(store.rows.read - read).toBeLessThan(200);
    expect(page.ops).toEqual(logSeenBy(memory, reader).slice(at, at + 1));
  });

  it("holds a page to the app's historyPage however many are asked, and its positions are seqs alone", () => {
    const { store } = fixture("whole");
    const page = historyPage(store, reader, { from: 10, limit: 10_000 });
    expect(page.ops.map((op) => op.seq)).toEqual(Array.from({ length: 50 }, (_, n) => 10 + n));
    expect(page.later).toBe(60);
    expect(page.earlier).toBe(10);
    expect(page.reached).toBe(0);
  });

  it("keeps nothing of the history behind the horizon once the log is trimmed, and pages behind it only from the host's archive, as far back as the walk reads", () => {
    const { store, memory, ops } = fixture("whole");
    const trimmed = trimLog(store, { below: 5_000, archived: 5_000, steps: 1_000, step: 1_000, budgetMs: 600_000 });
    expect(trimmed.horizon ?? store.horizon).toBeGreaterThan(0);
    expect(store.horizon).toBeGreaterThan(1_000);
    expect(historyKeptBefore(store.port, store.horizon)).toBe(0);
    const wanted = logSeenBy(memory, reader);
    // In front of the horizon, judged on the moments as before.
    const front = historyPage(store, reader, { from: 0, limit: 50 });
    expect(front.ops[0]!.seq).toBe(store.horizon);
    expect(front.reached).toBe(store.horizon);
    expect(front.ops).toEqual(wanted.slice(store.horizon, store.horizon + 50));
    // Behind it, from the archive, as far back as the walk reads from the head.
    const archive: PortHistoryArchive = { ops: (from, to) => ops.slice(from, to) };
    const behind = historyPage(store, reader, { before: store.horizon, limit: 5, archive });
    expect(behind.reached).toBe(Math.max(0, store.head - 10_000));
    expect(behind.ops).toEqual(wanted.slice(store.horizon - 5, store.horizon));
  });

  it("writes nothing", () => {
    const { store } = fixture("whole");
    const written = store.rows.written;
    historyPage(store, reader, { from: 100, limit: 50 });
    historyPage(store, reader, { before: store.head });
    expect(store.rows.written).toBe(written);
  });
});

describe("history through the port, on a few tasks", () => {
  const small = () => {
    const app = appOf(false);
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
    const port = memoryPort();
    const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW });
    const act = (name: string, args: Record<string, unknown>) => {
      const done = memory.apply({ name, args }, { author: keeper });
      store.commitOps(done.ops as Operation[]);
      return done.ops as readonly Operation[];
    };
    act("add-many", { from: 0, count: 20, seen: [1, 2, 3] });
    return { memory, port, store, act };
  };

  it("serves the links a record held as the memory store does where one change broke several of them after the reader came to see it", () => {
    const { memory, store, act } = small();
    act("link", { id: "task-9", to: "task-1" });
    act("link", { id: "task-9", to: "task-2" });
    act("link", { id: "task-9", to: "task-3" });
    act("move-team", { id: "task-9", team: "a" });
    act("unlink-both", { id: "task-9", to: ["task-2", "task-3", "task-1"] });
    act("move-team", { id: "task-9", team: "a" });
    expect(momentsFrom(store)).toBe(0);
    expect(backward(store, reader, 2).ops).toEqual(logSeenBy(memory, reader));
  });

  it("begins its moments again from the first change after one written without them, and judges an undo of a change before it along the log", () => {
    const { memory, port, store: first, act: actFirst } = small();
    const moved = actFirst("move-team", { id: "task-1", team: "b" });
    actFirst("relabel", { id: "task-2", label: "Written by a build that keeps no moments" });
    // As a build that keeps none leaves the port: the head moved on, the moments not with it, and no trail kept of the change. Such a change is
    // another writer's, so it is served by a store opened since: the store that wrote the change before it knows its own moments whole, and a
    // writer that moves the head under it has its next batch refused.
    port.batch([{ put: encodeKey(["meta", "history-at"]), value: encodeNumber(first.head - 1) }, { delete: encodeKey(["Hx", first.head - 1]) }]);
    const store = openPortStore<AnySchema>({ port, app: appOf(false) as never, now: () => NOW });
    const act = (name: string, args: Record<string, unknown>) => store.commitOps(memory.apply({ name, args }, { author: keeper }).ops as Operation[]);
    expect(momentsFrom(store)).toBe(store.head);
    const restart = store.head;
    act("relabel", { id: "task-3", label: "After" });
    expect(momentsFrom(store)).toBe(restart);
    const undone = memory.undo(moved.at(-1)!.batch!, { author: keeper });
    store.commitOps(undone.ops as Operation[]);
    act("relabel", { id: "task-1", label: "Back in the team" });
    for (const seat of [reader, keeper]) expect(backward(store, seat, 2).ops).toEqual(logSeenBy(memory, seat));
  });

  it("keeps of a keystroke into a long text about the keystroke, never the text, and pages the text's history as the memory store serves it", { timeout: 120_000 }, () => {
    const app = appOf(false);
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
    const inner = memoryPort();
    let history = 0;
    const port: StoragePort = {
      get: (keys) => inner.get(keys),
      scan: (range) => inner.scan(range),
      formats: () => inner.formats(),
      batch(writes, expect) {
        // The bytes the history's moments take: every key of theirs begins with an "H" family.
        for (const write of writes) if ("put" in write && /^H/.test(String(decodeKey(write.put)[0]))) history += write.put.length + write.value.length;
        inner.batch(writes, expect);
      },
    };
    const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW });
    const commit = (primitives: unknown[]) => store.commitOps(memory.applyPrimitives(primitives as never, { author: { kind: "system" } }).ops as Operation[]);
    commit([{ op: "add-node", node: { id: "task-1", kind: "task", label: "Long", team: "a", memo: "m".repeat(100_000) } }]);
    const before = history;
    for (let n = 0; n < 300; n++) commit([{ op: "splice-text", id: "task-1", field: "memo", at: n, removed: "", inserted: "k" }]);
    // A copy of the record now and then, once its keystrokes since hold as many bytes as it does or a thousand of them: well under a kilobyte a keystroke.
    expect((history - before) / 300).toBeLessThan(1_000);
    for (const seat of [reader, keeper]) expect(backward(store, seat, 7).ops).toEqual(logSeenBy(memory, seat));
  });

  it("rebuilds a record taken out and made again by another seat as the port held it before, who had written it included, and pages it as the memory store does", () => {
    const { memory, store, act } = small();
    const commit = (primitives: unknown[], author: Principal) => store.commitOps(memory.applyPrimitives(primitives as never, { author }).ops as Operation[]);
    // The record as the port holds it, who wrote each field included: read through the store's own rebuild, which a test may reach.
    const internal = store as unknown as { recordOf(id: string): { node: unknown; wrote?: unknown } | undefined };
    const history = portHistoryOf(store) as unknown as { recordAt(id: string, seq: number, reads: unknown): { node?: unknown; wrote?: unknown } };
    act("relabel", { id: "task-2", label: "Kay's words" });
    commit([{ op: "patch-node", id: "task-2", before: { label: "Kay's words" }, after: { label: "Rea's words" } }], reader);
    const at = store.head;
    const then = internal.recordOf("task-2")!;
    act("remove-task", { id: "task-2" });
    commit([{ op: "add-node", node: { id: "task-2", kind: "task", label: "Made again", team: "a", memo: "Rea's memo" } }], reader);
    act("relabel", { id: "task-2", label: "Kay's again" });
    const rebuilt = history.recordAt("task-2", at, { spend() {}, left: () => Number.MAX_SAFE_INTEGER, rebuilt: new Map() });
    expect(rebuilt.node).toEqual(then.node);
    expect(rebuilt.wrote ?? {}).toEqual(then.wrote ?? {});
    for (const seat of [reader, keeper]) for (const limit of [1, 2, 3]) expect(backward(store, seat, limit).ops).toEqual(logSeenBy(memory, seat));
  });

  it("takes out the history of a change that touched more records than a trim's step, a step at a time, each batch held to the step", () => {
    const app = appOf(false);
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
    const inner = memoryPort();
    const batches: number[] = [];
    const port: StoragePort = { get: (keys) => inner.get(keys), scan: (range) => inner.scan(range), formats: () => inner.formats(), batch: (writes, expect) => (batches.push(writes.length), inner.batch(writes, expect)) };
    const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, undoHorizon: { keepOps: 0, keepDays: 0 } });
    const commit = (primitives: unknown[]) => store.commitOps(memory.applyPrimitives(primitives as never, { author: keeper }).ops as Operation[]);
    commit(Array.from({ length: 300 }, (_, n) => ({ op: "add-node", node: { id: `task-${n}`, kind: "task", label: `Task ${n}`, team: "a" } })));
    commit(Array.from({ length: 300 }, (_, n) => ({ op: "patch-node", id: `task-${n}`, before: { label: `Task ${n}` }, after: { label: `Renamed ${n}`, memo: `task-${n + 1}:said` } })));
    for (let n = 0; n < 5; n++) commit([{ op: "patch-node", id: "task-0", before: { label: n === 0 ? "Renamed 0" : `Again ${n - 1}` }, after: { label: `Again ${n}` } }]);
    const head = store.head;
    batches.length = 0;
    let trimmed = trimLog(store, { below: head - 1, archived: head - 1, step: 4, steps: 3 });
    expect(trimmed.done).toBe(false);
    for (let calls = 0; !trimmed.done && calls < 1_000; calls++) trimmed = trimLog(store, { below: head - 1, archived: head - 1, step: 4, steps: 3 });
    expect(trimmed).toMatchObject({ horizon: head - 1, done: true });
    expect(historyKeptBefore(port, head - 1)).toBe(0);
    // Each batch takes out at most sixteen parts of a change's history, each a few rows.
    expect(Math.max(...batches)).toBeLessThanOrEqual(80);
    expect(backward(store, keeper, 3).ops).toEqual(logSeenBy(memory, keeper).slice(head - 1));
  });

  it("pages a change to twenty records each changed a thousand times since, as the memory store does", { timeout: 300_000 }, () => {
    const { memory, store, act } = small();
    const commit = (primitives: unknown[]) => store.commitOps(memory.applyPrimitives(primitives as never, { author: keeper }).ops as Operation[]);
    const ids = Array.from({ length: 20 }, (_, n) => `task-${n}`);
    const labels = new Map(ids.map((id) => [id, `Task ${id.slice(5)}`]));
    const relabel = (id: string, label: string) => {
      const before = labels.get(id)!;
      labels.set(id, label);
      return { op: "patch-node", id, before: { label: before }, after: { label } };
    };
    commit(ids.map((id) => relabel(id, `All at once ${id}`)));
    const at = store.head;
    for (let n = 0; n < 1_000; n++) commit(ids.map((id) => relabel(id, `${id} take ${n}`)));
    act("relabel", { id: "task-1", label: "Last" });
    const page = historyPage(store, keeper, { before: at, limit: 1 });
    expect(page.ops).toEqual(logSeenBy(memory, keeper).slice(at - 1, at));
    expect(historyPage(store, reader, { before: at, limit: 1 }).ops).toEqual(logSeenBy(memory, reader).slice(at - 1, at));
  });
});
