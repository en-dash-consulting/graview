import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, Store, z, type AnyGraphNode, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { judgeKindAsk, kindsKeptFromSeat, orderedKind, type KindAsk } from "../../src/kind-pages.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import type { StoragePort } from "../../src/storage/port.js";
import { windowAskOf, type WindowOpened, type WindowSocket, type WindowTold } from "../../src/storage/window-ask.js";

/*
 * A LIST WINDOW NARROWED BY A FIELD AND PUT IN ORDER THROUGH THE PORT
 * (Graview HQ feature:f-page-opens-on-windows): a page asks a kind's list
 * with `where` and `order` as `useKind` asks it, and `windowAskOf` answers
 * it as `@graview/core/kind-pages` answers over the whole store, for the
 * seat the socket was signed in as. A field or relation kept from the seat
 * is answered as one the kind lacks; counts, pages and cursors are what the
 * seat sees; a cursor serves the one ask it was handed for; and a record
 * that moves into, out of or within a narrowed window, or out of the seat's
 * sight, reaches its open windows on commit. Through the memory port and
 * the SQLite port alike.
 */

const installation = declareInstallation({ roles: ["keeper", "reader", "guest"], admin: "keeper" });
const project = defineNode("project", { fields: z.object({ label: z.string().min(1), open: z.boolean() }), plural: "Projects" });
const vault = defineNode("vault", { fields: z.object({ label: z.string().min(1) }), plural: "Vaults" });
const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed", "held"]), points: z.number().optional(), note: z.string().optional(), cost: z.number().optional() }),
  edges: { about: { to: ["project"], cardinality: "many" }, guardedBy: { to: ["vault"], cardinality: "many" } },
  plural: "Tasks",
});
const schema = createSchema([task, project, vault, ...installation.kinds]);
const TASKS = 90;
const STATUSES = ["open", "closed", "held"] as const;
const taskId = (n: number) => `task-${String(n).padStart(3, "0")}`;

const fill = defineMutation("fill", {
  title: "Fill",
  creates: ["task", "project", "vault"],
  input: z.object({}),
  apply(ctx) {
    ctx.addNode({ id: "project-a", kind: "project", label: "Alpha", open: true } as never);
    ctx.addNode({ id: "project-b", kind: "project", label: "Beta", open: false } as never);
    ctx.addNode({ id: "vault-1", kind: "vault", label: "Vault" } as never);
    for (let n = 0; n < TASKS; n++) {
      ctx.addNode({ id: taskId(n), kind: "task", label: `Task ${n}`, status: STATUSES[n % 3], ...(n % 5 === 0 ? {} : { points: n % 7 }), note: `n${n % 4}`, cost: n % 6 } as never);
      if (n % 2 === 0) ctx.addEdge({ kind: "about", from: taskId(n), to: "project-a" });
      if (n % 3 === 0) ctx.addEdge({ kind: "about", from: taskId(n), to: "project-b" });
      if (n % 10 === 0) ctx.addEdge({ kind: "guardedBy", from: taskId(n), to: "vault-1" });
    }
  },
});
const setStatus = defineMutation("set-status", {
  title: "Set the status",
  input: z.object({ id: z.string(), status: z.enum(["open", "closed", "held"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: args.status } as never);
  },
});
const setPoints = defineMutation("set-points", {
  title: "Set the points",
  input: z.object({ id: z.string(), points: z.number() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { points: args.points } as never);
  },
});
const openProject = defineMutation("open-project", {
  title: "Open or close a project",
  input: z.object({ id: z.string(), open: z.boolean() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { open: args.open } as never);
  },
});
const linkAbout = defineMutation("link-about", {
  title: "Link a task to a project",
  input: z.object({ id: z.string(), to: z.string() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "about", from: args.id, to: args.to });
  },
});
const linkNoting = defineMutation("link-about-noting", {
  title: "Link a task to a project, noting another record",
  input: z.object({ id: z.string(), to: z.string(), ref: z.string() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "about", from: args.id, to: args.to, data: { ref: args.ref } } as never);
  },
});
const policy = installation.withPolicy({
  grants: [{ roles: ["keeper"], mutations: "*" }],
  sees: [
    { roles: ["keeper"], kinds: ["task", "project", "vault", ...installation.kinds.map((kind) => kind.kind)] },
    // The reader sees every task, never its cost, and its note only where the task is held.
    { roles: ["reader"], kinds: ["task"], hide: ["note", "cost"] },
    { roles: ["reader"], kinds: ["task"], where: { field: "status", is: ["held"] }, hide: ["cost"] },
    { roles: ["reader", "guest"], kinds: ["project"], where: { field: "open", is: [true] } },
    // The guest sees the tasks open or held, whole: its read is led by the field index on status.
    { roles: ["guest"], kinds: ["task"], where: { field: "status", is: ["open", "held"] } },
  ],
});
const app = defineApp({ name: "narrowed", schema, mutations: [fill, setStatus, setPoints, openProject, linkAbout, linkNoting, ...installation.mutations] as never, policy });

const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const guest: Principal = { kind: "human", id: "user:gus", name: "Gus", roles: ["guest"] };
const SEATS = { keeper, reader, guest } as const;
const SYSTEM: Principal = { kind: "system" };
const NOW = "2026-12-24T10:00:00.000Z";

interface Fixture {
  readonly store: PortStore<AnySchema>;
  readonly memory: Store<AnySchema>;
  act(name: string, args: Record<string, unknown>): void;
}

function fixture(port: StoragePort, budget?: number): Fixture {
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
  const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, ...(budget ? { budget } : {}) });
  const act = (name: string, args: Record<string, unknown>) => store.commitOps(memory.apply({ name, args }, { author: SYSTEM }).ops as Operation[]);
  act("fill", {});
  return { store, memory, act };
}

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

/** What the memory store's view of the seat reads of an ask (`@graview/core/kind-pages`): every record it reaches, in order, and how many. */
function memoryReads(memory: Store<AnySchema>, seat: Principal, kind: string, ask: KindAsk) {
  const judged = judgeKindAsk(memory.schema, kind, ask, kindsKeptFromSeat(memory as never, seat), { policy: app.policy as never, principal: seat });
  if (!judged.ok) throw new Error(judged.says);
  return orderedKind(memory.seenBy(seat) as never, kind, judged);
}

const opened = (answer: ReturnType<WindowSocket["open"]>): WindowOpened => {
  if (!answer.ok) throw new Error(answer.words);
  return answer;
};
const door = (store: PortStore<AnySchema>, seat: Principal) => windowAskOf(store, { limits: { windowOpensPerSecond: 100_000, windowsPerSocket: 200, windowsPerSeat: 400 } }).connect(seat);
/** An answer as text, each sealed cursor said by its length alone. */
const said = (value: unknown): string => JSON.stringify(value).replace(/"c\.([A-Za-z0-9_-]+)"/g, (_, body: string) => `"cursor of ${body.length}"`);

/** Every page of an ask through a socket, following each cursor. */
function everyPage(socket: WindowSocket, ask: Record<string, unknown>, limit: number): { readonly items: AnyGraphNode[]; readonly first: WindowOpened } {
  const items: AnyGraphNode[] = [];
  let after: string | undefined;
  let first: WindowOpened | undefined;
  for (let pages = 0; pages < 200; pages++) {
    const page = opened(socket.open({ ...ask, limit, ...(after ? { after } : {}) }));
    first ??= page;
    items.push(...page.items);
    after = page.cursor;
    if (!after) break;
  }
  return { items, first: first! };
}

/** The asks a page makes of tasks: led by the field index, judged in memory, in an order of their own, on a field kept from some records. */
const ASKS: readonly KindAsk[] = [
  { where: { status: "open" } },
  { where: { status: ["held", "closed"] } },
  { where: { about: "project-a" } },
  { where: { about: "project-b" } },
  { where: { about: ["project-a", "project-b"], status: "held" } },
  { order: "-points" },
  { order: ["points", "-label"] },
  { where: { status: "open" }, order: "label" },
  { where: { note: "n1" } },
  { order: "note" },
  { where: { points: [2, 3] }, order: ["-note", "points"] },
];

describe.each(PORTS)("a list window narrowed and put in order through %s", (_, makePort) => {
  it("answers a field or relation the seat is not served exactly as one the kind lacks: the same sentence, the same answer, nothing read", () => {
    const { store } = fixture(makePort());
    const socket = door(store, reader);
    const answers = (key: string, ask: (key: string) => Record<string, unknown>) => {
      const before = store.rows.read;
      const out: unknown[] = [socket.open({ kind: "task", limit: 10, ...ask(key) }), socket.page({ kind: "task", limit: 10, ...ask(key) }), socket.catchUp({ kind: "task", limit: 10, ...ask(key) }, { from: 0, held: [] })];
      if ("where" in ask(key)) out.push(socket.count("task", ask(key)["where"]));
      return { said: said(out).replaceAll(`"${key}"`, '"X"').replaceAll(`\\"${key}\\"`, '\\"X\\"'), rows: store.rows.read - before };
    };
    for (const shape of [(key: string) => ({ where: { [key]: 3 } }), (key: string) => ({ order: key }), (key: string) => ({ order: `-${key}` }), (key: string) => ({ where: { status: "open", [key]: [1, 2] } })]) {
      // `cost` is kept from the reader on every task; `nope` is no field of a task.
      const kept = answers("cost", shape);
      const lacking = answers("nope", shape);
      expect(kept.said).toBe(lacking.said);
      expect(kept.rows).toBe(lacking.rows);
      expect(kept.rows).toBe(0);
      expect(JSON.parse(kept.said)[0]).toMatchObject({ ok: false, reason: "invalid" });
      // The sentence lists the fields the kind has for the seat, never the one kept from it.
      expect(kept.said).not.toContain("cost");
    }
    // A relation that leads only to a kind the seat sees none of is one the kind does not have for it.
    const guarded = answers("guardedBy", (key) => ({ where: { [key]: "vault-1" } }));
    expect(guarded.said).toBe(answers("nowhere", (key) => ({ where: { [key]: "vault-1" } })).said);
    // The keeper, shown all of it, is answered.
    expect(door(store, keeper).open({ kind: "task", limit: 10, where: { cost: 3 }, order: "-cost" }).ok).toBe(true);
  });

  it("answers a narrowed list of a kind the seat sees none of exactly as one of a kind the app does not declare", () => {
    const { store } = fixture(makePort());
    const [a, b] = [door(store, reader), door(store, reader)];
    for (const ask of [{ where: { label: "Vault" } }, { order: "-label" }, { where: { nothing: [1] } }]) {
      const before = store.rows.read;
      const hidden = said([a.open({ kind: "vault", limit: 5, ...ask }), a.count("vault", ask.where)]);
      const rowsHidden = store.rows.read - before;
      const again = store.rows.read;
      const absent = said([b.open({ kind: "nothing-by-this-name", limit: 5, ...ask }), b.count("nothing-by-this-name", ask.where)]);
      expect(hidden).toBe(absent);
      expect(rowsHidden).toBe(store.rows.read - again);
    }
  });

  it("matches a relation to a record the seat may not see exactly as one to a record that does not exist", () => {
    const { store } = fixture(makePort());
    const [a, b] = [door(store, reader), door(store, reader)];
    // project-b is closed: the reader does not see it.
    expect(store.shownTo(reader, "project-b")).toBeUndefined();
    const hidden = said([a.open({ kind: "task", limit: 10, where: { about: "project-b" } }), a.count("task", { about: "project-b" })]);
    const absent = said([b.open({ kind: "task", limit: 10, where: { about: "project-z" } }), b.count("task", { about: "project-z" })]);
    expect(hidden).toBe(absent);
    expect(JSON.parse(hidden)[1]).toEqual({ ok: true, count: { count: 0, exact: true, asOf: 0 } });
  });

  it("counts what the seat sees, and pages it through by cursor, as the memory store reads each ask for that seat", () => {
    const { store, memory } = fixture(makePort());
    for (const [name, seat] of Object.entries(SEATS)) {
      for (const ask of ASKS) {
        const expected = memoryReads(memory, seat, "task", ask);
        const socket = door(store, seat);
        const { items, first } = everyPage(socket, { kind: "task", ...ask }, 7);
        const at = `${name}, ${JSON.stringify(ask)}`;
        expect(items.map((node) => node.id), at).toEqual(expected.records.map((node) => node.id));
        // Each record as the seat is served it: a field kept from it is not there.
        expect(items, at).toEqual(expected.records);
        expect({ count: first.count.count, exact: first.count.exact }, at).toEqual({ count: expected.count.count, exact: true });
        if (ask.where) expect(socket.count("task", ask.where), at).toEqual({ ok: true, count: { count: expected.count.count, exact: true, asOf: 0 } });
      }
    }
    // The reader sees fewer held-note tasks than the keeper: a note kept from a record matches nothing.
    expect(memoryReads(memory, reader, "task", { where: { note: "n1" } }).count.count).toBeLessThan(memoryReads(memory, keeper, "task", { where: { note: "n1" } }).count.count);
  });

  it("reads a `where` on a field the index keeps from the index, for a seat that sees the kind whole and one whose own `where` leads with the same field", () => {
    const { store } = fixture(makePort());
    const where = [{ field: "status", values: ["open"] }] as const;
    expect(store.listPage(keeper, { kind: "task", limit: 5, where }).led).toBe("F");
    expect(store.listPage(guest, { kind: "task", limit: 5, where }).led).toBe("F");
    expect(store.listPage(reader, { kind: "task", limit: 5, where }).narrowed).toBeUndefined();
    // A relation, an order and a field some sight keeps from some role are judged in memory.
    expect(store.listPage(keeper, { kind: "task", limit: 5, where: [{ relation: "about", direction: "out", values: ["project-a"] }] }).narrowed).toBe(true);
    expect(store.listPage(keeper, { kind: "task", limit: 5, order: [{ field: "points", down: true }] }).ordered).toBe(true);
    expect(store.listPage(keeper, { kind: "task", limit: 5, where: [{ field: "note", values: ["n1"] }] }).narrowed).toBe(true);
    // The guest may not be shown a closed task: asked, the index reads none.
    expect(store.listPage(guest, { kind: "task", limit: 50, where: [{ field: "status", values: ["closed"] }] }).count).toEqual({ count: 0, exact: true, asOf: store.head });
  });

  it("serves a cursor only for the ask it was handed for: on another kind, filter, order or seat it is refused as a cursor made up is", () => {
    const { store } = fixture(makePort());
    const socket = door(store, keeper);
    const base = { kind: "task", limit: 5, where: { status: "open" }, order: "-points" };
    const first = opened(socket.open(base));
    expect(first.cursor).toBeDefined();
    const madeUp = socket.open({ ...base, after: "c.AAAA" });
    expect(madeUp).toMatchObject({ ok: false, reason: "invalid" });
    const words = (madeUp as { words: string }).words;
    for (const other of [
      { ...base, where: { status: "held" } },
      { ...base, where: { status: ["open", "held"] } },
      { ...base, order: "points" },
      { ...base, order: ["-points", "label"] },
      { kind: "task", limit: 5, where: { status: "open" } },
      { kind: "task", limit: 5, order: "-points" },
      { kind: "task", limit: 5 },
      { kind: "task", limit: 5, arrangement: "declared" },
      { kind: "project", limit: 5, where: { open: true }, order: "-label" },
    ]) {
      expect(socket.open({ ...other, after: first.cursor }), JSON.stringify(other)).toEqual({ ok: false, reason: "invalid", words });
      expect(socket.page({ ...other, after: first.cursor }), JSON.stringify(other)).toEqual({ ok: false, reason: "invalid", words });
    }
    // The same ask, its keys said in another order, is the same ask.
    expect(socket.open({ ...base, where: { status: ["open"] }, after: first.cursor }).ok).toBe(true);
    // Another seat's socket refuses it.
    expect(door(store, reader).open({ ...base, after: first.cursor })).toMatchObject({ ok: false, reason: "invalid" });
    // A rank-order narrowed list's cursor is its own too.
    const narrowed = opened(socket.open({ kind: "task", limit: 5, where: { about: "project-a" } }));
    expect(socket.open({ kind: "task", limit: 5, where: { about: "project-b" }, after: narrowed.cursor })).toEqual({ ok: false, reason: "invalid", words });
    expect(socket.open({ kind: "task", limit: 5, after: narrowed.cursor })).toEqual({ ok: false, reason: "invalid", words });
  });

  it("tells an open narrowed window of a record moving into, out of and within it on commit, and of one leaving the seat's sight, as a fresh page reads it", () => {
    const { store, act } = fixture(makePort());
    const asks: readonly [Principal, Record<string, unknown>][] = [
      [keeper, { where: { status: "open" } }],
      [guest, { where: { status: "open" } }],
      [keeper, { where: { about: "project-a" } }],
      [reader, { where: { about: "project-a" } }],
      [keeper, { order: "-points" }],
      [reader, { where: { note: "n1" }, order: "label" }],
      [guest, { where: { status: ["open", "closed"] }, order: ["points", "label"] }],
    ];
    const windows = asks.map(([seat, ask]) => {
      const socket = door(store, seat);
      const told: WindowTold[] = [];
      socket.onUpdate((one) => told.push(one));
      const first = opened(socket.open({ kind: "task", limit: 200, ...ask }));
      const held = new Map(first.items.map((node) => [node.id, node]));
      let order = first.items.map((node) => node.id);
      let count = first.count.count;
      const fold = () => {
        for (const one of told.splice(0)) {
          for (const id of one.left) held.delete(id);
          for (const node of [...one.entered, ...one.changed]) held.set(node.id, node);
          count = one.count.count;
          if (one.order) order = [...one.order];
          else order = [...order.filter((id) => held.has(id)), ...[...held.keys()].filter((id) => !order.includes(id))];
        }
      };
      const fresh = () => opened(door(store, seat).open({ kind: "task", limit: 200, ...ask }));
      return { seat, ask, fold, fresh, state: () => ({ held, order, count }) };
    });
    const check = (when: string) => {
      for (const one of windows) {
        one.fold();
        const now = one.fresh();
        const { held, order, count } = one.state();
        const at = `${when}: ${one.seat.id} ${JSON.stringify(one.ask)}`;
        expect(new Set(held.keys()), at).toEqual(new Set(now.items.map((node) => node.id)));
        for (const node of now.items) expect(held.get(node.id), at).toEqual(node);
        if ("order" in one.ask) expect(order, at).toEqual(now.items.map((node) => node.id));
        expect(count, at).toBe(now.count.count);
      }
    };
    // Into `status: open` and out of it; a held task leaves the guest's closed-or-open list and a closed one enters it.
    act("set-status", { id: taskId(1), status: "open" });
    check("a closed task opened");
    act("set-status", { id: taskId(0), status: "closed" });
    check("an open task closed");
    act("set-status", { id: taskId(2), status: "held" });
    check("a task held, its note now shown to the reader");
    // Within an order: a task's points move it.
    act("set-points", { id: taskId(4), points: 99 });
    check("a task's points raised");
    act("set-points", { id: taskId(6), points: -1 });
    check("a task's points lowered");
    // Into a relation's list.
    act("link-about", { id: taskId(3), to: "project-a" });
    check("a task linked to project-a");
    // Out of the seat's sight: project-a closed, the reader and the guest no longer see it, and nothing about it reaches them.
    act("open-project", { id: "project-a", open: false });
    check("project-a closed");
    const readerAbout = windows[3]!.state();
    expect(readerAbout.held.size).toBe(0);
    expect(readerAbout.count).toBe(0);
    act("open-project", { id: "project-a", open: true });
    check("project-a opened again");
    // A task that leaves the guest's sight leaves its windows.
    const guestOpen = windows[1]!.state();
    expect(guestOpen.held.has(taskId(1))).toBe(true);
    act("set-status", { id: taskId(1), status: "closed" });
    check("the task closed again, out of the guest's sight");
    expect(windows[1]!.state().held.has(taskId(1))).toBe(false);
  });

  it("orders a list longer than it reads within the records it read, and says so: not exact, partly", () => {
    const { store } = fixture(makePort(), 20);
    const page = store.listPage(keeper, { kind: "task", limit: 5, order: [{ field: "label", down: true }] });
    expect(page.partly).toBe(true);
    expect(page.count.exact).toBe(false);
    // The first twenty in rank order, put in order: every one of them, and none past them.
    const first = store.listPage(keeper, { kind: "task", limit: 20 }).items;
    expect(page.items.map((node) => node.id)).toEqual([...first].sort((a, b) => String(b["label"]).localeCompare(String(a["label"]), "en", { numeric: true })).slice(0, 5).map((node) => node.id));
    // The field index's read is not cut so: a `where` it leads is counted whole.
    expect(store.listPage(keeper, { kind: "task", limit: 5, where: [{ field: "status", values: ["open"] }] }).count).toMatchObject({ count: TASKS / 3, exact: true });
  });

  it("answers a relation's list the same however many records the seat may not see are linked to the records it names", () => {
    const { store, memory, act } = fixture(makePort(), 60);
    act("open-project", { id: "project-b", open: true });
    const ask = { kind: "task", limit: 100, where: { about: ["project-a", "project-b"] } };
    const before = said([door(store, guest).open(ask), door(store, guest).count("task", ask.where)]);
    const expected = memoryReads(memory, guest, "task", { where: ask.where });
    expect(opened(door(store, guest).open(ask)).items.map((node) => node.id)).toEqual(expected.records.map((node) => node.id));
    // Closed tasks, which the guest may not see, linked to project-a: nothing the guest is answered changes.
    for (const n of [1, 7, 13, 19, 25]) act("link-about", { id: taskId(n), to: "project-a" });
    expect(said([door(store, guest).open(ask), door(store, guest).count("task", ask.where)])).toBe(before);
  });

  it("matches no link whose own data names a record the seat may not see, as the memory store's view of the seat drops it", () => {
    const { store, memory, act } = fixture(makePort());
    // project-b is closed: the reader may not see it. task-005 is linked to project-a noting it.
    act("link-about-noting", { id: taskId(5), to: "project-a", ref: "project-b" });
    const expected = memoryReads(memory, reader, "task", { where: { about: "project-a" } });
    expect(expected.records.some((node) => node.id === taskId(5))).toBe(false);
    const { items } = everyPage(door(store, reader), { kind: "task", where: { about: "project-a" } }, 50);
    expect(items.map((node) => node.id)).toEqual(expected.records.map((node) => node.id));
    // The keeper sees project-b, and the link.
    expect(everyPage(door(store, keeper), { kind: "task", where: { about: "project-a" } }, 50).items.some((node) => node.id === taskId(5))).toBe(true);
  });

  it("refuses an order of more than eight fields and a list naming more than sixteen records by its relations, and orders by a field once", () => {
    const { store } = fixture(makePort());
    const socket = door(store, keeper);
    expect(socket.open({ kind: "task", limit: 5, order: Array.from({ length: 9 }, () => "label") })).toMatchObject({ ok: false, reason: "invalid" });
    expect(socket.open({ kind: "task", limit: 5, where: { about: Array.from({ length: 17 }, (_, n) => `project-${n}`) } })).toMatchObject({ ok: false, reason: "invalid" });
    const once = opened(socket.open({ kind: "task", limit: 5, order: ["-points", "label"] }));
    const again = opened(socket.open({ kind: "task", limit: 5, order: ["-points", "label", "points", "-label"] }));
    expect(again.items).toEqual(once.items);
    // The same ask: a cursor of one serves the other.
    expect(socket.open({ kind: "task", limit: 5, order: ["-points", "label", "points"], after: once.cursor }).ok).toBe(true);
  });

  it("tells a narrowed window nothing of a change to a record the seat may not see", () => {
    const { store, act } = fixture(makePort());
    const socket = door(store, guest);
    const told: WindowTold[] = [];
    socket.onUpdate((one) => told.push(one));
    opened(socket.open({ kind: "task", limit: 200, where: { status: "open" } }));
    opened(socket.open({ kind: "task", limit: 200, where: { about: "project-a" }, order: "-points" }));
    // A closed task, which the guest may not see, renumbered and linked.
    act("set-points", { id: taskId(1), points: 50 });
    act("link-about", { id: taskId(4), to: "project-b" });
    expect(told.filter((one) => one.entered.length + one.changed.length + one.left.length > 0)).toEqual([]);
  });
});
