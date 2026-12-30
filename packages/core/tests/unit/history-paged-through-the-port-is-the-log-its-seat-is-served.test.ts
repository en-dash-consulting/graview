import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, logSeenBy, nodeRef, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import type { StoragePort } from "../../src/storage/port.js";
import { historyPage } from "../../src/storage/history.js";

/*
 * HISTORY PAGED THROUGH THE PORT IS THE LOG ITS SEAT IS SERVED (Graview HQ
 * feature:f-page-opens-on-windows, piece 4). An app served through its
 * storage port answers a page of its history a change at a time, newest
 * first page last, each page as the memory store's log serves the same seat
 * (`logSeenBy`): every change in its place, a change to a task the reader
 * may not see withheld, a field its sight keeps never said, a task moved
 * out of its sight and back judged where it stood, an undo judged with what
 * it took back. No page holds more than the app's `historyPage`. Through
 * the memory port and the SQLite port alike.
 */

const installation = declareInstallation({ roles: ["keeper", "reader"], admin: "keeper" });
const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]), team: z.enum(["a", "b"]), memo: z.string().optional(), about: z.string().optional() }),
  edges: { twin: { to: ["task"], cardinality: "one" } },
  plural: "Tasks",
});
const schema = createSchema([task, ...installation.kinds]);

const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string().min(1), team: z.enum(["a", "b"]), memo: z.string().optional(), twin: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.label, status: "open", team: args.team, ...(args.memo !== undefined ? { memo: args.memo } : {}) } as never);
    if (args.twin) ctx.addEdge({ kind: "twin", from: args.id, to: args.twin } as never);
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
const setMemo = defineMutation("set-memo", {
  title: "Set the memo",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["memo"],
  input: z.object({ id: nodeRef(["task"]), memo: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { memo: args.memo } as never);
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
const MUTATIONS = [addTask, relabel, point, moveTeam, setMemo, removeTask];
/** The reader sees team A's tasks: whole, or all but their memo. */
const appOf = (fields: boolean) =>
  defineApp({
    name: "teams",
    schema,
    mutations: [...MUTATIONS, ...installation.mutations] as never,
    policy: installation.withPolicy({
      grants: [
        { roles: ["keeper"], mutations: "*" },
        { roles: ["reader"], mutations: ["relabel", "point"] },
      ],
      sees: [
        { roles: ["keeper"], kinds: ["task", ...installation.kinds.map((kind) => kind.kind)] },
        { roles: ["reader"], kinds: ["task"], where: { field: "team", is: ["a"] }, ...(fields ? { fields: ["label", "status", "team", "about"] } : {}) },
      ],
    }),
  });
const APPS = { whole: appOf(false), "all but the memo": appOf(true) };

const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const NOW = "2026-12-29T10:00:00.000Z";

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

interface Fixture {
  readonly store: PortStore<AnySchema>;
  readonly memory: Store<AnySchema>;
}

/** A history with something kept from the reader in most of its changes. */
function teams(port: StoragePort, { limits, app = APPS.whole }: { readonly limits?: { readonly historyPage: number }; readonly app?: (typeof APPS)["whole"] } = {}): Fixture {
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
  const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, ...(limits ? { limits: limits as never } : {}) });
  const act = (name: string, args: Record<string, unknown>, author: Principal = keeper) => {
    const done = memory.apply({ name, args }, { author });
    store.commitOps(done.ops as Operation[]);
    return done;
  };
  act("add-task", { id: "task-b1", label: "Payroll run", team: "b", memo: "Quarterly ledger" });
  act("add-task", { id: "task-a1", label: "Sweep the hall", team: "a", memo: "Codeword marigold", twin: "task-b1" });
  act("add-task", { id: "task-a2", label: "Lock up", team: "a" });
  act("relabel", { id: "task-b1", label: "Payroll, March" });
  act("relabel", { id: "task-a2", label: "Lock up early" });
  act("move-team", { id: "task-a2", team: "b" });
  act("relabel", { id: "task-a2", label: "Lock up at six" });
  act("move-team", { id: "task-a2", team: "a" });
  act("set-memo", { id: "task-a1", memo: "Codeword tulip" });
  // The reader's own words name a task it may not see; the keeper's naming it are not the reader's.
  act("point", { id: "task-a1", about: "task-b1" }, reader);
  act("point", { id: "task-a2", about: "task-b1" });
  const moved = act("move-team", { id: "task-a1", team: "b" });
  const back = memory.undo(moved.ops.at(-1)!.batch!, { author: keeper });
  store.commitOps(back.ops as Operation[]);
  act("relabel", { id: "task-b1", label: "Payroll, April" });
  act("remove-task", { id: "task-b1" });
  for (let n = 0; n < 12; n++) act("relabel", { id: "task-a2", label: `Lock up, take ${n}` });
  return { store, memory };
}

/** Every page, from the newest back to the first, put back in log order. */
function everyPage(store: PortStore<AnySchema>, seat: Principal, limit?: number): { readonly ops: readonly Operation[]; readonly pages: number } {
  const pages: (readonly Operation[])[] = [];
  let before: number | undefined;
  for (let n = 0; n < 100; n++) {
    const page = historyPage(store, seat, { ...(before !== undefined ? { before } : {}), ...(limit !== undefined ? { limit } : {}) });
    pages.unshift(page.ops);
    if (page.earlier === undefined) break;
    before = page.earlier;
  }
  return { ops: pages.flat(), pages: pages.length };
}

describe.each(PORTS)("history paged through %s", (_, makePort) => {
  it.each(Object.keys(APPS) as (keyof typeof APPS)[])("is, page by page, the log the memory store serves the reader, and the keeper, where the reader sees team A's tasks %s", (which) => {
    const { store, memory } = teams(makePort(), { app: APPS[which] });
    for (const seat of [reader, keeper])
      for (const limit of [1, 3, 7, 50]) {
        const { ops, pages } = everyPage(store, seat, limit);
        expect(pages).toBe(Math.ceil(store.head / limit));
        expect(ops, `${seat.roles![0]}, ${limit} a page`).toEqual(logSeenBy(memory, seat));
      }
  });

  it("never says a task the reader may not see, but in the reader's own words, and says each other change", () => {
    const { store, memory } = teams(makePort());
    const { ops } = everyPage(store, reader, 5);
    expect(ops.length).toBe(memory.log.length);
    const said = JSON.stringify(ops.filter((op) => op.author?.id !== reader.id));
    expect(said).not.toMatch(/Payroll|Quarterly/);
    // Team A's task relabeled: said. Team B's: withheld.
    expect(ops[4]!.withheld).toBeFalsy();
    expect(ops[3]!.withheld).toBe(true);
    expect(ops.at(-1)!.withheld).toBeFalsy();
  });

  it("never says a field the reader's sight keeps", () => {
    const { store } = teams(makePort(), { app: APPS["all but the memo"] });
    const { ops } = everyPage(store, reader, 5);
    expect(JSON.stringify(ops.filter((op) => op.author?.id !== reader.id))).not.toMatch(/Payroll|Quarterly|marigold|tulip/);
  });

  it("judges an undo with the change it took back, however far back that was", () => {
    const { store, memory } = teams(makePort());
    const moved = memory.apply({ name: "move-team", args: { id: "task-a1", team: "b" } }, { author: keeper });
    store.commitOps(moved.ops as Operation[]);
    for (let n = 0; n < 150; n++) store.commitOps(memory.apply({ name: "relabel", args: { id: "task-a2", label: `Again ${n}` } }, { author: keeper }).ops as Operation[]);
    store.commitOps(memory.undo(moved.ops.at(-1)!.batch!, { author: keeper }).ops as Operation[]);
    const page = historyPage(store, reader, { limit: 1 });
    expect(page.ops).toEqual(logSeenBy(memory, reader).slice(-1));
    expect(page.ops[0]!.undoes).toBeDefined();
  });

  it("holds a page to the app's historyPage, however many are asked", () => {
    const { store } = teams(makePort(), { limits: { historyPage: 4 } });
    const page = historyPage(store, reader, { limit: 1000 });
    expect(page.ops.length).toBe(4);
    expect(page.asOf).toBe(store.head);
    expect(page.earlier).toBe(store.head - 4);
    expect(page.ops.map((op) => op.seq)).toEqual([store.head - 4, store.head - 3, store.head - 2, store.head - 1]);
  });

  it("writes nothing", () => {
    const { store } = teams(makePort());
    const written = store.rows.written;
    everyPage(store, reader, 3);
    expect(store.rows.written).toBe(written);
  });
});
