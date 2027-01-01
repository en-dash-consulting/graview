import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { DEFAULT_LIMITS } from "../../src/limits.js";
import { decodeKey, encodeKey } from "../../src/storage/key.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { windowAskOf, type WindowAskOptions, type WindowOpened, type WindowSocket, type WindowTold } from "../../src/storage/window-ask.js";
import { cursorAfter, type Cursor } from "../../src/storage/seams.js";
import type { StoragePort } from "../../src/storage/port.js";
import { portWindows } from "../../src/storage/windows.js";

/*
 * A WINDOW ANSWERS ONLY WHAT ITS SEAT SEES (Graview HQ
 * feature:f-page-opens-on-windows, piece 1). Every window a page opens on
 * an app served through its port, every page it asks for and every window
 * it catches up goes through `windowAskOf`, for the seat its host signed
 * the socket in as. A reader who sees only open tasks, and no secrets, is
 * answered for a kind it may not see, a record it may not see and a cursor
 * it made up exactly as for ones that do not exist; it is counted what it
 * sees; it cannot ask as anybody else; and its windows are held to the
 * app's limits. Through the memory port and the SQLite port alike.
 */

const installation = declareInstallation({ roles: ["keeper", "reader"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]) }), plural: "Tasks" });
const secret = defineNode("secret", { fields: z.object({ label: z.string().min(1) }), plural: "Secrets" });
const orphan = defineNode("orphan", { fields: z.object({ label: z.string().min(1), about: z.string().optional() }), plural: "Orphans" });
const note = defineNode("note", { fields: z.object({ label: z.string().min(1), about: z.string() }), plural: "Notes" });
const schema = createSchema([task, secret, orphan, note, ...installation.kinds]);
const addTasks = defineMutation("add-tasks", {
  title: "Add tasks",
  creates: ["task"],
  input: z.object({ count: z.number().int(), from: z.number().int() }),
  apply(ctx, args) {
    for (let at = args.from; at < args.from + args.count; at++) ctx.addNode({ id: `task-${String(at).padStart(4, "0")}`, kind: "task", label: `Task ${at}`, status: at % 2 === 0 ? "open" : "closed" } as never);
  },
});
const addSecret = defineMutation("add-secret", {
  title: "Add a secret",
  creates: ["secret"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "secret"), kind: "secret", label: args.label } as never);
  },
});
const addOrphan = defineMutation("add-orphan", {
  title: "Add an orphan",
  creates: ["orphan"],
  input: z.object({ id: z.string(), label: z.string().min(1), about: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "orphan", label: args.label, ...(args.about ? { about: args.about } : {}) } as never);
  },
});
const addNote = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ id: z.string(), label: z.string().min(1), about: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "note", label: args.label, about: args.about } as never);
  },
});
const addNotes = defineMutation("add-notes", {
  title: "Add notes",
  creates: ["note"],
  input: z.object({ prefix: z.string(), count: z.number().int(), about: z.string() }),
  apply(ctx, args) {
    for (let at = 0; at < args.count; at++) ctx.addNode({ id: `${args.prefix}-${String(at).padStart(5, "0")}`, kind: "note", label: `Note ${at}`, about: args.about } as never);
  },
});
const point = defineMutation("point", {
  title: "Point at another task",
  input: z.object({ id: z.string(), about: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { about: args.about } as never);
  },
});
const relabel = defineMutation("relabel", {
  title: "Relabel",
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
const reopen = defineMutation("reopen", {
  title: "Reopen",
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: "open" } as never);
  },
});
const closeTask = defineMutation("close-task", {
  title: "Close",
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: "closed" } as never);
  },
});
const policy = installation.withPolicy({
  grants: [{ roles: ["keeper"], mutations: "*" }],
  sees: [
    { roles: ["keeper"], kinds: ["task", "secret", ...installation.kinds.map((kind) => kind.kind)] },
    { roles: ["reader"], kinds: ["task"], where: { field: "status", is: ["open"] } },
  ],
});
const app = defineApp({ name: "ledger", schema, mutations: [addTasks, addSecret, addOrphan, addNote, addNotes, point, relabel, reopen, closeTask, ...installation.mutations] as never, policy });

/** The same app with one sight that reads the clock, for a seat no test sits in. */
const clockedApp = defineApp({ ...app, policy: { ...policy, sees: [...(policy.sees ?? []), { roles: ["timer"], kinds: ["secret"], where: { field: "label", after: "now" } }] } as never });

const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const readerNo = (n: number): Principal => ({ kind: "human", id: `user:reader-${n}`, name: `Reader ${n}`, roles: ["reader"] });
const NOW = "2026-12-24T10:00:00.000Z";
/** The host's own system, which fills the ledger. */
const SYSTEM: Principal = { kind: "system" };
/** The seat every signed-out visitor shares. */
const visitor: Principal = { kind: "human", id: "anonymous", name: "Visitor", roles: ["reader"], shared: true };
const TASKS = 230;

interface Fixture {
  readonly store: PortStore<AnySchema>;
  readonly memory: Store<AnySchema>;
  /** Acts as the system, through the memory store, and commits what it made through the port. */
  act(name: string, args: Record<string, unknown>): void;
}

/** The ledger with `TASKS` tasks, every other one closed, and three secrets, kept through a port. */
function ledger(port: StoragePort, { clocked = false, clock: sightClock }: { readonly clocked?: boolean; readonly clock?: () => number } = {}): Fixture {
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
  // Clocked, the app's sights read the clock and the host's clock moves on every reading.
  let tick = Date.parse(NOW);
  const store = clocked ? openPortStore<AnySchema>({ port, app: clockedApp as never, now: () => NOW, sightClock: sightClock ?? (() => ++tick) }) : openPortStore<AnySchema>({ port, app: app as never, now: () => NOW });
  const act = (name: string, args: Record<string, unknown>) => {
    // The ledger is filled as its host fills it, under the ids it names: the keeper does not see every kind, so it could ask for none of them.
    store.commitOps(memory.apply({ name, args }, { author: SYSTEM }).ops as Operation[]);
  };
  act("add-tasks", { count: TASKS, from: 0 });
  for (const label of ["Vault code", "Payroll", "Board minutes"]) act("add-secret", { label });
  // A kind no sight names: no seat sees it unless its host shows it one. One names a closed task, one an open one.
  act("add-orphan", { id: "orphan-1", label: "Imported row", about: "task-0101" });
  act("add-orphan", { id: "orphan-2", label: "Imported row two", about: "task-0100" });
  act("add-orphan", { id: "orphan-3", label: "Imported row three" });
  // Another, whose every record must name a task: one naming a closed task is not served to the reader at all.
  act("add-note", { id: "note-a", label: "About an open task", about: "task-0100" });
  act("add-note", { id: "note-b", label: "About a closed task", about: "task-0101" });
  act("add-note", { id: "note-c", label: "About another open task", about: "task-0102" });
  return { store, memory, act };
}

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

/** A clock that moves only when told, for the opens-a-second limit. */
function clock() {
  let at = 1_000_000;
  return { now: () => at, pass: (ms: number) => void (at += ms) };
}

/** An answer as text, each sealed cursor said by its length alone: two sealed at one place read differently. */
const said = (value: unknown): string => JSON.stringify(value).replace(/"c\.([A-Za-z0-9_-]+)"/g, (_, body: string) => `"cursor of ${body.length}"`);
/** A count without the socket's own seq. */
const counted = (count: { readonly count: number; readonly exact: boolean }) => ({ count: count.count, exact: count.exact });
const opened = (answer: ReturnType<WindowSocket["open"]>): WindowOpened => {
  if (!answer.ok) throw new Error(answer.words);
  return answer;
};

/** Two doors on one store, each a socket as the seat, so the same ask on each is answered with the same window id. */
function twoSockets(store: PortStore<AnySchema>, seat: Principal, options: WindowAskOptions = {}) {
  return [windowAskOf(store, options).connect(seat), windowAskOf(store, options).connect(seat)] as const;
}

/** The K key of a record as the keeper's list page says it: the cursor after the page that ends on it. */
function cursorEndingOn(store: PortStore<AnySchema>, kind: string, id: string, seat: Principal = keeper): Cursor {
  let after: Cursor | undefined;
  for (;;) {
    const page = store.listPage(seat, { kind, limit: 1, ...(after ? { after } : {}) });
    if (!page.cursor) throw new Error(`no cursor ends on ${id}`);
    if (page.items[0]?.id === id) return page.cursor;
    after = page.cursor;
  }
}

/** A cursor at the same place as one that ends on a record, ending on an id no record has. */
function cursorBeside(cursor: Cursor, id: string): Cursor {
  const bytes = Uint8Array.from(atob(cursor.after.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (cursor.after.length % 4)) % 4)), (c) => c.charCodeAt(0));
  const parts = decodeKey(bytes);
  parts[parts.length - 1] = id;
  return cursorAfter(encodeKey(parts), cursor.asOf);
}

describe.each(PORTS)("a window answers only what its seat sees, through %s", (_, makePort) => {
  it("answers a kind the seat sees none of exactly as a kind the app does not declare, and reads the same rows for each", () => {
    const { store } = ledger(makePort());
    expect(store.countSeen(keeper, "secret").count).toBe(3);
    const [hidden, absent] = twoSockets(store, reader);
    const answers = (socket: WindowSocket, kind: string) => {
      const before = store.rows.read;
      const out = [
        socket.open({ kind, limit: 20 }),
        socket.page({ kind, limit: 20 }),
        socket.count(kind),
        socket.catchUp({ kind, limit: 20 }, { from: 0, held: [] }),
        socket.catchUp({ kind, limit: 20 }, { from: store.head, held: [] }),
      ];
      return { said: said(out), rows: store.rows.read - before };
    };
    const secret = answers(hidden, "secret");
    const nothing = answers(absent, "nothing-by-this-name");
    expect(secret.said).toBe(nothing.said);
    expect(secret.rows).toBe(nothing.rows);
    expect(JSON.parse(secret.said)[0]).toEqual({ ok: true, window: "w1", items: [], count: { count: 0, exact: true, asOf: 0 }, asOf: 0 });
  });

  it("refuses a made-up cursor alike for a kind the seat may not see and one that does not exist, and answers one inside the kind alike", () => {
    const { store } = ledger(makePort());
    const [hidden, absent] = twoSockets(store, reader);
    const forged = { after: "AAAA", asOf: 0 };
    expect(said(hidden.open({ kind: "secret", limit: 5, after: forged }))).toBe(said(absent.open({ kind: "nothing-by-this-name", limit: 5, after: forged })));
    expect(hidden.open({ kind: "secret", limit: 5, after: forged })).toMatchObject({ ok: false, reason: "invalid" });
    // A cursor that ends on a secret, made from the keeper's page, and one the same shape inside a kind that does not exist.
    const onSecret = cursorEndingOn(store, "secret", store.listPage(keeper, { kind: "secret", limit: 1 }).items[0]!.id);
    const inNothing = (() => {
      const bytes = Uint8Array.from(atob(onSecret.after.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (onSecret.after.length % 4)) % 4)), (c) => c.charCodeAt(0));
      const parts = decodeKey(bytes);
      parts[1] = "nothing-by-this-name";
      return cursorAfter(encodeKey(parts), onSecret.asOf);
    })();
    const [a, b] = twoSockets(store, reader);
    expect(said(a.open({ kind: "secret", limit: 5, after: onSecret }))).toBe(said(b.open({ kind: "nothing-by-this-name", limit: 5, after: inNothing })));
  });

  it("answers a cursor ending on a record the seat may not see exactly as one ending on a record that does not exist", () => {
    const { store } = ledger(makePort());
    const closed = "task-0101";
    expect(store.seesRecord(reader, store.node(closed)!)).toBe(false);
    const onHidden = cursorEndingOn(store, "task", closed);
    const onNothing = cursorBeside(onHidden, `${closed}~`);
    expect(store.node(`${closed}~`)).toBeUndefined();
    for (const limit of [0, 3, 40]) {
      const answered = (after: Cursor) => {
        const socket = windowAskOf(store).connect(reader);
        const before = store.rows.read;
        return { said: said([socket.open({ kind: "task", limit, after }), socket.page({ kind: "task", limit, after })]), rows: store.rows.read - before };
      };
      // Once each so the store's record cache holds what either reads, then again: what is left to tell them apart is only what a cache would.
      answered(onHidden);
      answered(onNothing);
      const one = answered(onHidden);
      const other = answered(onNothing);
      expect(one.said, `limit ${limit}`).toBe(other.said);
      expect(one.rows, `limit ${limit}`).toBe(other.rows);
    }
  });

  it("catches up a window that says it held a record the seat may not see exactly as one that says it held a record that does not exist", () => {
    const { store, act } = ledger(makePort());
    const from = store.head;
    act("relabel", { id: "task-0101", label: "Moved, closed" });
    act("relabel", { id: "task-0100", label: "Moved, open" });
    const [a, b] = twoSockets(store, reader);
    const hiddenIds = ["task-0100", "task-0101", "task-0103"];
    const absentIds = ["task-0100", "task-0101~", "task-0103~"];
    const one = said(a.catchUp({ kind: "task", limit: 200 }, { from, held: hiddenIds }));
    const other = said(b.catchUp({ kind: "task", limit: 200 }, { from, held: absentIds }));
    expect(one.replaceAll("task-0101", "X").replaceAll("task-0103", "Y")).toBe(other.replaceAll("task-0101~", "X").replaceAll("task-0103~", "Y"));
    const caught = JSON.parse(one);
    // The open task it held and that changed is sent again; the closed ones it says it held are gone from the page, as an id nothing has is.
    expect(caught.changed.map((node: { id: string }) => node.id)).toEqual(["task-0100"]);
    expect(caught.left).toEqual(["task-0101", "task-0103"]);
    // The same for a kind it may not see: what it says it held is gone, and nothing else is said.
    const [c, d] = twoSockets(store, reader);
    const secretId = store.listPage(keeper, { kind: "secret", limit: 1 }).items[0]!.id;
    expect(said(c.catchUp({ kind: "secret", limit: 5 }, { from, held: [secretId] })).replaceAll(secretId, "X")).toBe(said(d.catchUp({ kind: "nothing-by-this-name", limit: 5 }, { from, held: ["nothing-1"] })).replaceAll("nothing-1", "X"));
  });

  it("tells an open window nothing when a record the seat may not see changes, and nothing ever of a kind it may not see", () => {
    const { store, act } = ledger(makePort());
    const told: WindowTold[] = [];
    const socket = windowAskOf(store).connect(reader);
    socket.onUpdate((one) => told.push(one));
    opened(socket.open({ kind: "task", limit: 200 }));
    opened(socket.open({ kind: "secret", limit: 20 }));
    opened(socket.open({ kind: "nothing-by-this-name", limit: 20 }));
    act("relabel", { id: "task-0101", label: "Still closed" });
    act("relabel", { id: store.listPage(keeper, { kind: "secret", limit: 1 }).items[0]!.id, label: "Moved" });
    act("add-secret", { label: "Another" });
    expect(told).toEqual([]);
    // A closed task reopened enters the reader's window, counted as the seat sees it.
    act("reopen", { id: "task-0101" });
    expect(told.map((one) => [one.window, one.entered.map((node) => node.id), one.left, counted(one.count)])).toEqual([["w1", ["task-0101"], [], counted(store.countSeen(reader, "task"))]]);
  });

  it("never says which index led a read, nor that records the seat may not see moved since its cursor", () => {
    const { store, act } = ledger(makePort());
    const socket = windowAskOf(store).connect(reader);
    const first = opened(socket.open({ kind: "task", limit: 5 }));
    const raw = cursorEndingOn(store, "task", first.items.at(-1)!.id, reader);
    act("relabel", { id: "task-0101", label: "Moved while the reader paged" });
    act("add-secret", { label: "Another" });
    const answers = [socket.open({ kind: "task", limit: 5, after: first.cursor }), socket.page({ kind: "task", limit: 5, after: first.cursor }), socket.open({ kind: "secret", limit: 5 })];
    // The store's own page says the kind moved; the window's never does.
    expect(store.listPage(reader, { kind: "task", limit: 5, after: raw }).moved).toBe(true);
    for (const answer of answers) {
      expect(answer.ok).toBe(true);
      expect(Object.keys(answer).filter((key) => !["ok", "window", "items", "cursor", "count", "asOf", "partly"].includes(key))).toEqual([]);
    }
  });

  it("counts what the seat sees, page by page, as countSeen does, and fewer than the keeper", () => {
    const { store, act } = ledger(makePort());
    const socket = windowAskOf(store, { limits: { windowOpensPerSecond: 1000 } }).connect(reader);
    const seen: string[] = [];
    let after: string | undefined;
    let first: WindowOpened | undefined;
    do {
      const page = opened(socket.open({ kind: "task", limit: 30, ...(after ? { after } : {}) }));
      first ??= page;
      seen.push(...page.items.map((node) => node.id));
      for (const node of page.items) expect(store.seesRecord(reader, store.node(node.id)!)).toBe(true);
      after = page.cursor;
    } while (after);
    expect(new Set(seen).size).toBe(seen.length);
    expect(first!.count).toEqual({ count: seen.length, exact: true, asOf: 0 });
    expect(counted(first!.count)).toEqual(counted(store.countSeen(reader, "task")));
    expect(socket.count("task")).toEqual({ ok: true, count: { ...counted(store.countSeen(reader, "task")), asOf: 0 } });
    expect(seen.length).toBe(TASKS / 2);
    expect(store.countSeen(keeper, "task").count).toBe(TASKS);
    // Told after a change, the count is still what the seat sees.
    const told: WindowTold[] = [];
    socket.onUpdate((one) => told.push(one));
    act("reopen", { id: "task-0001" });
    expect(told.length).toBeGreaterThan(0);
    for (const one of told) expect(counted(one.count)).toEqual(counted(store.countSeen(reader, "task")));
    expect(told.map((one) => one.asOf)).toEqual(told.map((_, at) => at + 1));
  });

  it("serves a page of at most 200 records, and fewer where the host says", () => {
    const { store } = ledger(makePort());
    const socket = windowAskOf(store).connect(keeper);
    expect(windowAskOf(store).limits.windowPage).toBe(200);
    expect(opened(socket.open({ kind: "task", limit: 200 })).items).toHaveLength(200);
    expect(opened(socket.open({ kind: "task", limit: 201 })).items).toHaveLength(200);
    expect(opened(socket.open({ kind: "task", limit: 100_000 })).items).toHaveLength(200);
    const lowered = windowAskOf(store, { limits: { windowPage: 25 } }).connect(keeper);
    expect(opened(lowered.open({ kind: "task", limit: 26 })).items).toHaveLength(25);
    // A tier never lifts a page past a host kind's window.
    expect(windowAskOf(store, { limits: { windowPage: 10_000 } }).limits.windowPage).toBe(500);
  });

  it("holds a socket to 48 windows open, and refuses the 49th in words", () => {
    const { store } = ledger(makePort());
    const time = clock();
    const door = windowAskOf(store, { now: time.now });
    const socket = door.connect(reader);
    for (let at = 0; at < 48; at++) {
      time.pass(50);
      expect(socket.open({ kind: "task", limit: 1 }).ok, `window ${at + 1}`).toBe(true);
    }
    time.pass(50);
    expect(socket.open({ kind: "task", limit: 1 })).toEqual({ ok: false, reason: "limit", words: "A page may hold 48 windows open at once, and this one holds that many. Close one to open another." });
    expect(socket.catchUp({ kind: "task", limit: 1 }, { from: 0, held: [] })).toMatchObject({ ok: false, reason: "limit" });
    expect(socket.windows).toBe(48);
    socket.close("w1");
    time.pass(50);
    expect(socket.open({ kind: "task", limit: 1 }).ok).toBe(true);
    // Another socket of the same seat holds its own 48.
    time.pass(50);
    expect(door.connect(reader).open({ kind: "task", limit: 1 }).ok).toBe(true);
  });

  it("holds a socket to 20 asks a second, and refuses the 21st in words", () => {
    const { store } = ledger(makePort());
    const time = clock();
    const socket = windowAskOf(store, { now: time.now }).connect(reader);
    const asks = [() => socket.open({ kind: "task", limit: 1 }), () => socket.page({ kind: "task", limit: 1 }), () => socket.count("task"), () => socket.catchUp({ kind: "task", limit: 1 }, { from: 0, held: [] })];
    for (let at = 0; at < 20; at++) expect(asks[at % 4]!().ok, `ask ${at + 1}`).toBe(true);
    expect(socket.open({ kind: "task", limit: 1 })).toEqual({ ok: false, reason: "limit", words: "A page may ask for 20 windows, pages or counts a second, and this one asked for more. Ask again in a moment." });
    expect(socket.page({ kind: "task", limit: 1 }).ok).toBe(false);
    // An ask it could not read costs it as one it could.
    time.pass(1000);
    for (let at = 0; at < 20; at++) expect(socket.open({ nonsense: true }).ok).toBe(false);
    expect(socket.open({ kind: "task", limit: 1 })).toMatchObject({ reason: "limit" });
    time.pass(50);
    expect(socket.open({ kind: "task", limit: 1 }).ok).toBe(true);
  });

  it("holds a seat to 128 different windows across its sockets, counting windows asked alike once", () => {
    const { store } = ledger(makePort());
    const door = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000 } });
    const sockets = [door.connect(reader), door.connect(reader), door.connect(reader)];
    for (let at = 0; at < 128; at++) expect(sockets[at % 3]!.open({ kind: `nothing-${at}`, limit: 1 }).ok, `window ${at + 1}`).toBe(true);
    expect(sockets[2]!.open({ kind: "nothing-128", limit: 1 })).toEqual({ ok: false, reason: "limit", words: "One person may hold 128 different windows open at once, across every page they have open, and you hold that many. Close one to open another." });
    // A cursor or a page size made different is a different window.
    expect(sockets[2]!.open({ kind: "task", limit: 7 }).ok).toBe(false);
    // One asked as another already open shares its state, and opens.
    expect(sockets[2]!.open({ kind: "nothing-0", limit: 1 }).ok).toBe(true);
    // Another seat holds its own.
    expect(door.connect(readerNo(1)).open({ kind: "nothing-128", limit: 1 }).ok).toBe(true);
    // A socket that ends gives its windows back.
    sockets[1]!.end();
    expect(sockets[2]!.open({ kind: "nothing-128", limit: 1 }).ok).toBe(true);
  });

  it("holds the app to 2,000 different windows across every seat", () => {
    const { store } = ledger(makePort());
    const door = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000 } });
    let open = 0;
    for (let seat = 0; open < 2_000; seat++) {
      const sockets = [0, 1, 2].map(() => door.connect(readerNo(seat)));
      for (let at = 0; at < 125 && open < 2_000; at++, open++) expect(sockets[at % 3]!.open({ kind: `nothing-${at}`, limit: 1 }).ok).toBe(true);
    }
    expect(door.windows).toBe(2_000);
    expect(door.storeWindows).toBe(2_000);
    const late = door.connect(readerNo(999));
    expect(late.open({ kind: "task", limit: 1 })).toEqual({ ok: false, reason: "limit", words: "This app may hold 2,000 different windows open at once, and it holds that many now. Try again in a moment." });
    // A window asked as one already open, by its seat, still opens.
    expect(door.connect(readerNo(0)).open({ kind: "nothing-0", limit: 1 }).ok).toBe(true);
  });

  it("holds every window limit to the design's defaults, and to a host's lower tier", () => {
    const { store } = ledger(makePort());
    expect(windowAskOf(store).limits).toEqual({ windowsPerSocket: 48, windowsPerSeat: 128, windowsPerApp: 2_000, windowsForVisitors: 500, windowOpensPerSecond: 20, windowPage: 200, recordNeighbors: 24, asksPerSecond: 10 });
    expect(DEFAULT_LIMITS).toMatchObject({ windowsPerSocket: 48, windowsPerSeat: 128, windowsPerApp: 2_000, windowsForVisitors: 500, windowOpensPerSecond: 20, windowPage: 200 });
    const time = clock();
    const door = windowAskOf(store, { now: time.now, limits: { windowsPerSocket: 2, windowsPerSeat: 3, windowsPerApp: 4, windowOpensPerSecond: 5 } });
    const a = door.connect(reader);
    expect([a.open({ kind: "n1", limit: 1 }).ok, a.open({ kind: "n2", limit: 1 }).ok, a.open({ kind: "n3", limit: 1 })]).toEqual([true, true, expect.objectContaining({ words: expect.stringContaining("2 windows open") })]);
    const b = door.connect(reader);
    expect([b.open({ kind: "n3", limit: 1 }).ok, b.open({ kind: "n4", limit: 1 })]).toEqual([true, expect.objectContaining({ words: expect.stringContaining("3 different windows") })]);
    time.pass(1000);
    const c = door.connect(readerNo(1));
    expect([c.open({ kind: "n1", limit: 1 }).ok, c.open({ kind: "n2", limit: 1 })]).toEqual([true, expect.objectContaining({ words: expect.stringContaining("4 different windows") })]);
    // The store's own tier is the door's where the host hands none.
    const held = openPortStore<AnySchema>({ port: makePort(), app: app as never, now: () => NOW, limits: { windowsPerSocket: 1 } });
    expect(windowAskOf(held).limits.windowsPerSocket).toBe(1);
  });

  it("asks as the seat the socket was connected as, whatever an ask names", () => {
    const { store } = ledger(makePort());
    const [plain, dressed] = twoSockets(store, reader);
    const asKeeper = { seat: keeper, author: keeper, principal: keeper, onBehalfOf: keeper, roles: ["keeper"], as: "user:kay" };
    for (const [kind, limit] of [["secret", 20], ["task", 200]] as const) {
      expect(said(dressed.open({ kind, limit, ...asKeeper }))).toBe(said(plain.open({ kind, limit })));
      expect(said(dressed.page({ kind, limit, ...asKeeper }))).toBe(said(plain.page({ kind, limit })));
      expect(said(dressed.catchUp({ kind, limit, ...asKeeper }, { from: 0, held: [], ...asKeeper }))).toBe(said(plain.catchUp({ kind, limit }, { from: 0, held: [] })));
    }
    expect(opened(dressed.open({ kind: "secret", limit: 20, seat: keeper })).items).toEqual([]);
    // No socket is the system's, and none is connected without a seat.
    const door = windowAskOf(store);
    expect(() => door.connect({ kind: "system" } as Principal)).toThrow(/system opens no window/);
    expect(() => door.connect(undefined as never)).toThrow(/seat its host signed it in as/);
    // A window id another socket holds is not this socket's to close.
    const mine = door.connect(keeper);
    const theirs = door.connect(reader);
    const held = opened(mine.open({ kind: "task", limit: 1 }));
    theirs.close(held.window);
    expect(mine.windows).toBe(1);
  });

  it("refuses an ask a window cannot read, saying nothing of the kind it names", () => {
    const { store } = ledger(makePort());
    const socket = windowAskOf(store, { limits: { windowOpensPerSecond: 1000 } }).connect(reader);
    for (const bad of [undefined, null, "task", [], { kind: "" }, { kind: "task" }, { kind: "task", limit: -1 }, { kind: "task", limit: Number.NaN }, { kind: "task", limit: "5" }, { kind: "x".repeat(300), limit: 1 }, { kind: "task", limit: 1, after: "AAAA" }, { kind: "task", limit: 1, after: { after: "!!", asOf: 0 } }, { kind: "task", limit: 1, after: { after: "AAAA", asOf: -1 } }, { kind: "task", limit: 1, after: cursorEndingOn(store, "task", "task-0100", reader) }, { kind: "task", limit: 1, after: cursorEndingOn(store, "task", "task-0100", reader).after }]) {
      const answer = socket.open(bad);
      expect(answer, JSON.stringify(bad)).toMatchObject({ ok: false, reason: "invalid" });
      expect((answer as { words: string }).words).not.toMatch(/task|secret/);
    }
    expect(socket.catchUp({ kind: "task", limit: 2 }, { from: 0, held: ["a", "b", "c"] })).toMatchObject({ ok: false, reason: "invalid" });
    expect(socket.catchUp({ kind: "task", limit: 2 }, { from: -1, held: [] })).toMatchObject({ ok: false, reason: "invalid" });
    expect(socket.windows).toBe(0);
  });

  it("catches up by sending again every record it held that is on the page, never saying which of them an op touched", () => {
    const { store, act } = ledger(makePort());
    const socket = windowAskOf(store).connect(reader);
    const from = store.head;
    act("relabel", { id: "task-0000", label: "One" });
    act("relabel", { id: "task-0002", label: "Two" });
    const caught = socket.catchUp({ kind: "task", limit: 3 }, { from, held: ["task-0000", "task-0004", "task-0101"] });
    expect(caught).toMatchObject({ ok: true, left: ["task-0101"] });
    if (!caught.ok) return;
    expect(caught.changed.map((node) => node.id)).toEqual(["task-0000", "task-0004"]);
    expect(caught.entered.map((node) => node.id)).toEqual(["task-0002"]);
  });

  it("counts the seat every signed-out visitor shares a socket at a time, so one visitor cannot spend it for the rest", () => {
    const { store } = ledger(makePort());
    const door = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000, windowsPerSeat: 3 } });
    const one = door.connect(visitor);
    expect([0, 1, 2].map((at) => one.open({ kind: `nothing-${at}`, limit: 1 }).ok)).toEqual([true, true, true]);
    expect(one.open({ kind: "nothing-3", limit: 1 })).toMatchObject({ ok: false, reason: "limit" });
    // Another visitor, on the same shared seat, has its own.
    const another = door.connect(visitor);
    expect([3, 4, 5].map((at) => another.open({ kind: `nothing-${at}`, limit: 1 }).ok)).toEqual([true, true, true]);
    // A person signed in is one seat across their sockets.
    const mine = [door.connect(reader), door.connect(reader)];
    expect([0, 1, 2].map((at) => mine[0]!.open({ kind: `nothing-${at}`, limit: 1 }).ok)).toEqual([true, true, true]);
    expect(mine[1]!.open({ kind: "nothing-3", limit: 1 }).ok).toBe(false);
    // At the defaults, three visitors hold more than one seat's 128 between them.
    const wide = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000 } });
    for (let socket = 0; socket < 3; socket++) {
      const each = wide.connect(visitor);
      for (let at = 0; at < 48; at++) expect(each.open({ kind: `nothing-${socket}-${at}`, limit: 1 }).ok).toBe(true);
    }
    expect(wide.windows).toBe(144);
  });

  it("shows a seat a kind no sight names only where its host handed it, served as the seat is served and counted from the port's count", () => {
    const { store, act } = ledger(makePort());
    const door = windowAskOf(store);
    const held = door.connect(reader, { heldKinds: ["orphan"] });
    const page = opened(held.open({ kind: "orphan", limit: 20 }));
    expect(page.items.map((node) => node.id)).toEqual(["orphan-1", "orphan-2", "orphan-3"]);
    expect(counted(page.count)).toEqual(counted(store.countKind("orphan", { reason: "test" })));
    expect(held.count("orphan")).toEqual({ ok: true, count: { ...counted(store.countKind("orphan", { reason: "test" })), asOf: 0 } });
    // A field naming a closed task the reader may not see is cleared; one naming an open task is kept.
    const [first, second] = page.items as unknown as { about?: string }[];
    expect(first!.about).toBeUndefined();
    expect(second!.about).toBe("task-0100");
    // Caught up, what it held is sent again as the seat is served it.
    const caught = held.catchUp({ kind: "orphan", limit: 20 }, { from: 0, held: ["orphan-1", "orphan-gone"] });
    if (!caught.ok) throw new Error(caught.words);
    expect([caught.entered.map((node) => node.id), caught.changed.map((node) => [node.id, (node as { about?: string }).about]), caught.left]).toEqual([["orphan-2", "orphan-3"], [["orphan-1", undefined]], ["orphan-gone"]]);
    held.close(caught.window);
    // A change to the kind reaches its window, served alike.
    const told: WindowTold[] = [];
    held.onUpdate((one) => told.push(one));
    act("add-orphan", { id: "orphan-4", label: "Late row", about: "task-0103" });
    expect(told.map((one) => [one.entered.map((node) => [node.id, (node as { about?: string }).about]), one.count.count])).toEqual([[[["orphan-4", undefined]], 4]]);
  });

  it("tells a seat its host did not hand a kind no sight names nothing of it, as for a kind that does not exist", () => {
    const { store, act } = ledger(makePort());
    const door = windowAskOf(store);
    const keeperHeld = door.connect(keeper, { heldKinds: ["orphan"] });
    opened(keeperHeld.open({ kind: "orphan", limit: 20 }));
    const answers = (socket: WindowSocket, kind: string) => said([socket.open({ kind, limit: 20 }), socket.page({ kind, limit: 20 }), socket.count(kind), socket.catchUp({ kind, limit: 20 }, { from: 0, held: [] })]);
    const [plain, absent] = twoSockets(store, reader);
    expect(answers(plain, "orphan")).toBe(answers(absent, "nothing-by-this-name"));
    // Nor does an ask that names the kinds itself, nor kinds handed that a sight names or the app does not declare.
    const [asked, other] = twoSockets(store, reader);
    expect(said(asked.open({ kind: "orphan", limit: 20, heldKinds: ["orphan"] }))).toBe(said(other.open({ kind: "nothing-by-this-name", limit: 20 })));
    const [named, bare] = [windowAskOf(store).connect(reader, { heldKinds: ["task", "secret", "nothing-by-this-name"] }), windowAskOf(store).connect(reader)];
    for (const kind of ["task", "secret", "nothing-by-this-name"]) expect(answers(named, kind), kind).toBe(answers(bare, kind));
    // A change to it while another seat's window is open on it tells this one nothing.
    const told: WindowTold[] = [];
    plain.onUpdate((one) => told.push(one));
    act("add-orphan", { id: "orphan-5", label: "Unseen row" });
    expect(told).toEqual([]);
  });

  it("never hands a seat, by a cursor, a count or a gap, a record of a kind its host shows it whole that it is not served", () => {
    const { store, act } = ledger(makePort());
    const socket = windowAskOf(store).connect(reader, { heldKinds: ["note"] });
    const first = opened(socket.open({ kind: "note", limit: 1 }));
    expect(first.items.map((node) => node.id)).toEqual(["note-a"]);
    expect(first.cursor).toMatch(/^c\.[A-Za-z0-9_-]+$/);
    const second = opened(socket.open({ kind: "note", limit: 1, after: first.cursor }));
    // The page past it holds the next record the seat is served, as though the one it is not were never there.
    expect(second.items.map((node) => node.id)).toEqual(["note-c"]);
    expect(second.cursor).toBeUndefined();
    expect(first.count).toEqual({ count: 2, exact: true, asOf: 0 });
    expect(socket.count("note")).toEqual({ ok: true, count: first.count });
    expect(opened(socket.open({ kind: "note", limit: 2 })).items.map((node) => node.id)).toEqual(["note-a", "note-c"]);
    // A change only to what it may not see tells it nothing; one that makes a record servable enters it.
    const told: WindowTold[] = [];
    socket.onUpdate((one) => told.push(one));
    act("point", { id: "note-b", about: "task-0103" });
    expect(told).toEqual([]);
    act("point", { id: "note-b", about: "task-0104" });
    expect(told.map((one) => [one.entered.map((node) => node.id), one.count.count])).toContainEqual([["note-b"], 3]);
  });

  it("tells a window on a kind its host shows the seat whole nothing when only a field the seat is not told changes", () => {
    const { store, act } = ledger(makePort());
    const socket = windowAskOf(store).connect(reader, { heldKinds: ["orphan"] });
    opened(socket.open({ kind: "orphan", limit: 20 }));
    const told: WindowTold[] = [];
    socket.onUpdate((one) => told.push(one));
    act("point", { id: "orphan-1", about: "task-0103" });
    expect(told).toEqual([]);
    act("point", { id: "orphan-1", about: "task-0104" });
    expect(told.map((one) => one.changed.map((node) => [node.id, (node as { about?: string }).about]))).toEqual([[["orphan-1", "task-0104"]]]);
  });

  it("opens one window on the store for a seat's windows asked alike, however many sockets ask", () => {
    const { store } = ledger(makePort());
    const door = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000 } });
    const before = portWindows(store).openWindows;
    const sockets = Array.from({ length: 20 }, () => door.connect(reader));
    for (const socket of sockets) for (let at = 0; at < 48; at++) expect(socket.open({ kind: "task", limit: 5 }).ok).toBe(true);
    expect(door.windows).toBe(960);
    expect(door.storeWindows).toBe(1);
    expect(portWindows(store).openWindows - before).toBe(1);
    // Each socket's windows are told, from the one on the store.
    for (const socket of sockets) socket.end();
    expect(portWindows(store).openWindows - before).toBe(0);
  });

  it("holds every signed-out visitor together to their own share of the app's windows, leaving the rest to its members", () => {
    const { store } = ledger(makePort());
    const door = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000 } });
    expect(door.limits.windowsForVisitors).toBe(500);
    let open = 0;
    for (let socket = 0; open < 500; socket++) {
      const each = door.connect(visitor);
      for (let at = 0; at < 48 && open < 500; at++, open++) expect(each.open({ kind: `nothing-${open}`, limit: 1 }).ok).toBe(true);
    }
    expect(door.connect(visitor).open({ kind: "nothing-500", limit: 1 })).toEqual({ ok: false, reason: "limit", words: "People who are not signed in may hold 500 different windows open at once between them, and they hold that many now. Try again in a moment." });
    // At their share, a visitor is answered alike whatever window it asks for, and a member opens their own.
    expect(door.connect(visitor).open({ kind: "nothing-0", limit: 1 })).toEqual(door.connect(visitor).open({ kind: "nothing-501", limit: 1 }));
    expect(door.connect(reader).open({ kind: "nothing-500", limit: 1 }).ok).toBe(true);
  });

  it("tells every other socket a change though one socket's listener throws, and never throws into the change", () => {
    const { store, act } = ledger(makePort());
    const errors: unknown[] = [];
    const door = windowAskOf(store, { onError: (error) => errors.push(error) });
    const other = windowAskOf(store, { onError: (error) => errors.push(error) });
    const gone = door.connect(reader);
    const here = door.connect(keeper);
    const there = other.connect(reader);
    gone.onUpdate(() => {
      throw new Error("socket gone");
    });
    const told: string[] = [];
    here.onUpdate((one) => told.push(`here ${one.window}`));
    there.onUpdate((one) => told.push(`there ${one.window}`));
    opened(gone.open({ kind: "task", limit: 200 }));
    opened(here.open({ kind: "task", limit: 200 }));
    opened(there.open({ kind: "task", limit: 200 }));
    expect(() => act("reopen", { id: "task-0001" })).not.toThrow();
    expect(told.sort()).toEqual(["here w1", "there w1"]);
    expect(errors).toHaveLength(1);
  });

  it("fills a socket's asks only as its clock goes forward, never again as it steps back", () => {
    const { store } = ledger(makePort());
    const time = clock();
    const socket = windowAskOf(store, { now: time.now }).connect(reader);
    for (let at = 0; at < 20; at++) expect(socket.count("task").ok).toBe(true);
    for (let swing = 0; swing < 5; swing++) {
      time.pass(-10_000);
      expect(socket.count("task").ok).toBe(false);
      time.pass(10_000);
      expect(socket.count("task").ok).toBe(false);
    }
    time.pass(100);
    expect(socket.count("task").ok).toBe(true);
    // A door closed connects nothing more.
    const door = windowAskOf(store);
    door.close();
    expect(() => door.connect(reader)).toThrow(/closed/);
  });

  it("refuses a cursor on a kind its host shows the seat whole alike whether it ends on a record the seat is not served or on none", () => {
    const { store } = ledger(makePort());
    const socket = windowAskOf(store, { limits: { windowOpensPerSecond: 1000 } }).connect(reader, { heldKinds: ["note"] });
    const onWithheld = cursorEndingOn(store, "note", "note-b", { kind: "system" });
    const onNothing = cursorBeside(onWithheld, "note-b~");
    const one = [socket.open({ kind: "note", limit: 1, after: onWithheld }), socket.page({ kind: "note", limit: 1, after: onWithheld }), socket.catchUp({ kind: "note", limit: 1, after: onWithheld }, { from: 0, held: [] })];
    const other = [socket.open({ kind: "note", limit: 1, after: onNothing }), socket.page({ kind: "note", limit: 1, after: onNothing }), socket.catchUp({ kind: "note", limit: 1, after: onNothing }, { from: 0, held: [] })];
    expect(said(one)).toBe(said(other));
    expect(one[0]).toMatchObject({ ok: false, reason: "invalid" });
    // One it was handed, ending on a record it is served, reads on.
    const first = opened(socket.open({ kind: "note", limit: 1 }));
    expect(opened(socket.open({ kind: "note", limit: 1, after: first.cursor })).items.map((node) => node.id)).toEqual(["note-c"]);
  });

  it("hears a change to a record of a kind its host shows the seat whole however many records it is not served lie before it", () => {
    const { store, act } = ledger(makePort());
    act("add-notes", { prefix: "note-m", count: 700, about: "task-0101" });
    act("add-note", { id: "note-z", label: "Late, about an open task", about: "task-0100" });
    const socket = windowAskOf(store).connect(reader, { heldKinds: ["note"] });
    const page = opened(socket.open({ kind: "note", limit: 10 }));
    expect(page.items.map((node) => node.id)).toEqual(["note-a", "note-c", "note-z"]);
    expect(page.count).toEqual({ count: 3, exact: true, asOf: 0 });
    const told: WindowTold[] = [];
    socket.onUpdate((one) => told.push(one));
    act("point", { id: "note-z", about: "task-0102" });
    expect(told.map((one) => one.changed.map((node) => [node.id, (node as { about?: string }).about]))).toEqual([[["note-z", "task-0102"]]]);
  });

  it("reads a kind its host shows a seat whole once a change, however many of its windows are open", () => {
    const { store, act } = ledger(makePort());
    const door = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000 } });
    const sockets = [0, 1, 2].map(() => door.connect(reader, { heldKinds: ["note"] }));
    let pointed = false;
    const costOf = () => {
      const before = store.rows.read;
      // Between two open tasks, so each change reads what the last one did.
      act("point", { id: "note-a", about: (pointed = !pointed) ? "task-0102" : "task-0100" });
      return store.rows.read - before;
    };
    opened(sockets[0]!.open({ kind: "note", limit: 1 }));
    const one = costOf();
    for (let at = 2; at < 100; at++) opened(sockets[at % 3]!.open({ kind: "note", limit: at }));
    const many = costOf();
    expect(many).toBeLessThanOrEqual(one + 2);
  });

  it("counts one person's windows as one seat's, whatever else its host put in each socket's seat", () => {
    const { store } = ledger(makePort());
    const door = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000 } });
    const sockets = Array.from({ length: 20 }, (_, at) => door.connect({ ...reader, name: `Rea on tab ${at}` }));
    let opened = 0;
    sockets.forEach((socket, tab) => {
      for (let at = 0; at < 48; at++) if (socket.open({ kind: `nothing-${tab}-${at}`, limit: 1 }).ok) opened++;
    });
    expect(door.storeWindows).toBe(128);
    expect(opened).toBe(128);
    // And windows its tabs ask alike are one on the store.
    const alike = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000 } });
    for (let tab = 0; tab < 20; tab++) expect(alike.connect({ ...reader, name: `Rea on tab ${tab}` }).open({ kind: "task", limit: 5 }).ok).toBe(true);
    expect(alike.storeWindows).toBe(1);
  });

  it("holds one person to more asks a second than a socket, and no more, however many sockets they open", () => {
    const { store } = ledger(makePort());
    const time = clock();
    const door = windowAskOf(store, { now: time.now });
    const sockets = Array.from({ length: 10 }, () => door.connect(reader));
    let answered = 0;
    for (const socket of sockets) for (let at = 0; at < 20; at++) if (socket.count("task").ok) answered++;
    expect(answered).toBe(60);
    // Another person has their own.
    expect(door.connect(keeper).count("task").ok).toBe(true);
  });

  it("hands a page that stopped under its budget a cursor that reads on, page by page, to every record the seat is shown", () => {
    const port = makePort();
    const { store: kept } = ledger(port);
    const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, budget: 10 });
    expect(kept.head).toBe(store.head);
    const bounded: Principal = { ...reader, boundBy: keeper } as Principal;
    const seen = kept.listPage(keeper, { kind: "task", limit: 500 }).items.filter((node) => store.seesRecord(bounded, store.node(node.id)!)).map((node) => node.id);
    expect(seen.length).toBe(TASKS / 2);
    for (const ask of ["page", "open"] as const) {
      const socket = windowAskOf(store, { limits: { windowOpensPerSecond: 10_000, windowsPerSocket: 10_000, windowsPerSeat: 10_000 } }).connect(bounded);
      const read: string[] = [];
      let after: string | undefined;
      let pages = 0;
      let stopped = 0;
      do {
        const answer = socket[ask]({ kind: "task", limit: 200, ...(after ? { after } : {}) });
        if (!answer.ok) throw new Error(answer.words);
        read.push(...answer.items.map((node) => node.id));
        if (answer.partly) stopped++;
        after = answer.cursor;
        // What a page holds says nothing a page can read: no id, of a record shown or not. An id, not the kind's bare
        // word: a sealed cursor is random text, and four letters of it spelled "task" by chance in 2 runs in 7 days.
        if (after) expect(after).not.toMatch(/task-\d{4}/);
        pages++;
      } while (after && pages < 500);
      expect(stopped, ask).toBeGreaterThan(0);
      expect(read, ask).toEqual(seen);
    }
  });

  it("holds every visitor's asks together, and a person who connects again to no fuller a bucket", () => {
    const { store } = ledger(makePort());
    const time = clock();
    const door = windowAskOf(store, { now: time.now });
    let answered = 0;
    for (let at = 0; at < 50; at++) {
      const one = door.connect(visitor);
      for (let ask = 0; ask < 20; ask++) if (one.count("task").ok) answered++;
    }
    // As many sockets' worth as visitors' windows are: 500 windows, 48 a socket, so eleven sockets' 20 a second.
    expect(answered).toBe(220);
    let again = 0;
    for (let cycle = 0; cycle < 20; cycle++) {
      const one = door.connect(reader);
      for (let ask = 0; ask < 20; ask++) if (one.count("task").ok) again++;
      one.end();
    }
    expect(again).toBe(60);
  });

  it("reads a kind its host shows a seat whole once a change though the sight clock moves on every reading", () => {
    const { store, act } = ledger(makePort(), { clocked: true });
    expect(store.sightInstant).not.toBe(store.sightInstant);
    const door = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000 } });
    const socket = door.connect(reader, { heldKinds: ["note"] });
    let pointed = false;
    const costOf = () => {
      const before = store.rows.read;
      // Between two open tasks, so each change reads what the last one did.
      act("point", { id: "note-a", about: (pointed = !pointed) ? "task-0102" : "task-0100" });
      return store.rows.read - before;
    };
    opened(socket.open({ kind: "note", limit: 1 }));
    const one = costOf();
    for (let at = 2; at < 40; at++) opened(socket.open({ kind: "note", limit: at }));
    expect(costOf()).toBeLessThanOrEqual(one + 2);
  });

  it("tells every socket the changes to a kind its host shows a seat whole in the order they were made, though a listener makes one", () => {
    const { store, act } = ledger(makePort());
    const door = windowAskOf(store);
    const first = door.connect(reader, { heldKinds: ["orphan"] });
    const second = door.connect(reader, { heldKinds: ["orphan"] });
    opened(first.open({ kind: "orphan", limit: 50 }));
    opened(second.open({ kind: "orphan", limit: 50 }));
    let made = false;
    first.onUpdate(() => {
      if (made) return;
      made = true;
      act("add-orphan", { id: "orphan-zz2", label: "Second" });
    });
    const heard: number[] = [];
    second.onUpdate((one) => heard.push(one.count.count));
    act("add-orphan", { id: "orphan-zz1", label: "First" });
    expect(heard).toEqual([4, 5]);
  });

  it("shows a seat bounded by another's sight nothing of a kind its host shows it whole", () => {
    const { store } = ledger(makePort());
    const bounded: Principal = { ...keeper, boundBy: reader } as Principal;
    const [held, bare] = [windowAskOf(store).connect(bounded, { heldKinds: ["orphan"] }), windowAskOf(store).connect(bounded)];
    expect(said(held.open({ kind: "orphan", limit: 20 }))).toBe(said(bare.open({ kind: "orphan", limit: 20 })));
    expect(opened(held.open({ kind: "orphan", limit: 20 })).items).toEqual([]);
  });

  it("stops telling a listener that changes the kind on every change it hears, and tells the host", () => {
    const { store, act } = ledger(makePort());
    const errors: unknown[] = [];
    const door = windowAskOf(store, { onError: (error) => errors.push(error) });
    const socket = door.connect(reader, { heldKinds: ["orphan"] });
    opened(socket.open({ kind: "orphan", limit: 200 }));
    let made = 0;
    let echoing = true;
    socket.onUpdate(() => {
      if (echoing) act("add-orphan", { id: `orphan-echo-${++made}`, label: "Echo" });
    });
    act("add-orphan", { id: "orphan-start", label: "Start" });
    expect(made).toBe(16);
    expect(errors.length).toBeGreaterThan(0);
    echoing = false;
    // What it changed since is read again before a window is handed it: another socket opens on the app as it is.
    const another = windowAskOf(store).connect(reader, { heldKinds: ["orphan"] });
    const fresh = another.page({ kind: "orphan", limit: 200 });
    const again = door.connect(reader, { heldKinds: ["orphan"] }).open({ kind: "orphan", limit: 200 });
    if (!fresh.ok || !again.ok) throw new Error("refused");
    expect([again.count, again.asOf, again.items.length]).toEqual([fresh.count, fresh.asOf, fresh.items.length]);
  });

  it("keeps a sight clock that fails out of every change while no window shows a seat a kind whole", () => {
    let fails = false;
    const { store, act } = ledger(makePort(), { clocked: true, clock: () => {
      if (fails) throw new Error("the clock failed");
      return Date.parse(NOW);
    } });
    // The door hears the store, and no window is open on it.
    windowAskOf(store).connect(reader);
    fails = true;
    expect(() => act("relabel", { id: "task-0000", label: "Changed while the clock failed" })).not.toThrow();
  });

  it("counts a window back however the windows read again before it opens are told", () => {
    const { store, act } = ledger(makePort());
    const door = windowAskOf(store, { onError: () => undefined });
    const echo = door.connect(reader, { heldKinds: ["orphan"] });
    opened(echo.open({ kind: "orphan", limit: 200 }));
    let echoing = true;
    let made = 0;
    echo.onUpdate(() => {
      if (echoing) act("add-orphan", { id: `orphan-echo-${++made}`, label: "Echo" });
    });
    act("add-orphan", { id: "orphan-start", label: "Start" });
    echoing = false;
    // Behind now: the socket opening is ended by a listener told as the windows are read again.
    const opening = door.connect(reader, { heldKinds: ["orphan"] });
    echo.onUpdate(() => opening.end());
    expect(opening.open({ kind: "orphan", limit: 200 })).toMatchObject({ ok: false });
    echo.end();
    expect([door.windows, door.storeWindows]).toEqual([0, 0]);
  });

  it("never hands a new socket a held window's page from before a change it could not be told", () => {
    const { store, act } = ledger(makePort());
    const door = windowAskOf(store, { onError: () => undefined });
    opened(door.connect(reader, { heldKinds: ["note"] }).open({ kind: "note", limit: 20 }));
    const scan = store.scanKind.bind(store);
    let failures = 2;
    store.scanKind = ((...args: Parameters<typeof scan>) => {
      if (failures > 0) {
        failures--;
        throw new Error("the port failed");
      }
      return scan(...args);
    }) as typeof store.scanKind;
    // Pointed at a closed task, note-a is no longer served to the reader; the change's read fails, and so does the next.
    act("point", { id: "note-a", about: "task-0101" });
    const first = door.connect(reader, { heldKinds: ["note"] }).open({ kind: "note", limit: 20 });
    expect(first).toMatchObject({ ok: false, reason: "limit" });
    const second = opened(door.connect(reader, { heldKinds: ["note"] }).open({ kind: "note", limit: 20 }));
    expect(second.items.map((node) => node.id)).toEqual(["note-c"]);
  });

  it("tells every socket in order the changes a listener makes while a window behind a change is read again", () => {
    const { store, act } = ledger(makePort());
    const door = windowAskOf(store, { onError: () => undefined });
    act("point", { id: "note-a", about: "task-0101" });
    const first = door.connect(reader, { heldKinds: ["note"] });
    const second = door.connect(reader, { heldKinds: ["note"] });
    opened(first.open({ kind: "note", limit: 20 }));
    const holding = new Set(opened(second.open({ kind: "note", limit: 20 })).items.map((node) => node.id));
    second.onUpdate((one) => {
      for (const node of one.entered) holding.add(node.id);
      for (const id of one.left) holding.delete(id);
    });
    const scan = store.scanKind.bind(store);
    let failures = 1;
    store.scanKind = ((...args: Parameters<typeof scan>) => {
      if (failures > 0) {
        failures--;
        throw new Error("the port failed");
      }
      return scan(...args);
    }) as typeof store.scanKind;
    act("point", { id: "note-a", about: "task-0100" });
    let pointed = false;
    first.onUpdate((one) => {
      if (pointed || !one.entered.some((node) => node.id === "note-a")) return;
      pointed = true;
      act("point", { id: "note-a", about: "task-0101" });
    });
    opened(door.connect(reader, { heldKinds: ["note"] }).open({ kind: "note", limit: 20 }));
    expect(pointed).toBe(true);
    expect([...holding].sort()).toEqual(["note-c"]);
  });

  it("never hands a socket opened while windows are read again a page from before a change its window missed", () => {
    const { store, act } = ledger(makePort());
    const door = windowAskOf(store, { onError: () => undefined });
    const wide = door.connect(reader, { heldKinds: ["note"] });
    opened(wide.open({ kind: "note", limit: 20 }));
    opened(door.connect(reader, { heldKinds: ["note"] }).open({ kind: "note", limit: 10 }));
    const scan = store.scanKind.bind(store);
    let failures = 2;
    store.scanKind = ((...args: Parameters<typeof scan>) => {
      if (failures > 0) {
        failures--;
        throw new Error("the port failed");
      }
      return scan(...args);
    }) as typeof store.scanKind;
    act("point", { id: "note-a", about: "task-0101" });
    let handed: readonly string[] | undefined;
    wide.onUpdate(() => {
      if (handed) return;
      const answer = door.connect(reader, { heldKinds: ["note"] }).open({ kind: "note", limit: 10 });
      handed = answer.ok ? answer.items.map((node) => node.id) : [];
    });
    opened(door.connect(reader, { heldKinds: ["note"] }).open({ kind: "note", limit: 20 }));
    expect(handed).toEqual(["note-c"]);
  });

  /** Slots a reader sees until they end, and memos no sight names, which a host shows a seat whole. */
  const timedLedger = (memos = 1) => {
    const slot = defineNode("slot", { fields: z.object({ label: z.string().min(1), until: z.string() }), plural: "Slots" });
    const memo = defineNode("memo", { fields: z.object({ label: z.string().min(1), about: z.string().optional() }), plural: "Memos" });
    const timedSchema = createSchema([slot, memo, ...installation.kinds]);
    const addSlot = defineMutation("add-slot", { title: "Add a slot", creates: ["slot"], input: z.object({ id: z.string(), until: z.string() }), apply: (ctx, args) => ctx.addNode({ id: args.id, kind: "slot", label: `Slot ${args.id.slice(5)}`, until: args.until } as never) });
    const addMemo = defineMutation("add-memo", { title: "Add a memo", creates: ["memo"], input: z.object({ id: z.string(), about: z.string().optional() }), apply: (ctx, args) => ctx.addNode({ id: args.id, kind: "memo", label: `Memo ${args.id.slice(5)}`, ...(args.about ? { about: args.about } : {}) } as never) });
    const timed = defineApp({ name: "timed", schema: timedSchema, mutations: [addSlot, addMemo, ...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }], sees: [{ roles: ["reader"], kinds: ["slot"], where: { field: "until", after: "now" } }] }) });
    const clock = { at: Date.parse("2026-12-24T10:00:00.000Z") };
    const store = openPortStore<AnySchema>({ port: makePort(), app: timed as never, now: () => NOW, sightClock: () => clock.at });
    const memory = new Store<AnySchema>({ schema: timed.schema, mutations: timed.mutations as never, policy: timed.policy, now: () => NOW });
    const make = (name: string, args: Record<string, unknown>) => store.commitOps(memory.apply({ name, args }, { author: SYSTEM }).ops as Operation[]);
    make("add-slot", { id: "slot-soon", until: "2026-12-24T11:00:00.000Z" });
    make("add-slot", { id: "slot-late", until: "2026-12-25T11:00:00.000Z" });
    make("add-memo", { id: "memo-1", about: "slot-soon" });
    for (let n = 2; n <= memos; n++) make("add-memo", { id: `memo-${n}` });
    return { store, clock, make };
  };
  const pairs = (answer: ReturnType<WindowSocket["open"]> | ReturnType<WindowSocket["page"]>) => (answer.ok ? answer.items.map((node) => [node.id, (node as { about?: string }).about ?? null]) : answer.words);

  it("hands a new socket a window open already as the sight clock judges it now, not as it judged at the last change", () => {
    const { store, clock } = timedLedger();
    const door = windowAskOf(store);
    expect((pairs(door.connect(reader).open({ kind: "slot", limit: 20 })) as unknown[]).map(String).sort()).toEqual(["slot-late,", "slot-soon,"]);
    expect(pairs(door.connect(reader, { heldKinds: ["memo"] }).open({ kind: "memo", limit: 20 }))).toEqual([["memo-1", "slot-soon"]]);
    // Past slot-soon's end, with no change and no tick of the host's clock yet.
    clock.at = Date.parse("2026-12-24T12:00:00.000Z");
    const slots = door.connect(reader);
    expect(pairs(slots.open({ kind: "slot", limit: 20 }))).toEqual([["slot-late", null]]);
    const memos = door.connect(reader, { heldKinds: ["memo"] });
    expect(pairs(memos.open({ kind: "memo", limit: 20 }))).toEqual([["memo-1", null]]);
  });

  it("hands a socket that opens while a change is being told the window as it stands after the change", () => {
    const { store, clock, make } = timedLedger();
    const door = windowAskOf(store);
    const first = door.connect(reader, { heldKinds: ["memo"] });
    expect(pairs(first.open({ kind: "memo", limit: 20 }))).toEqual([["memo-1", "slot-soon"]]);
    const watching = door.connect(reader);
    watching.open({ kind: "slot", limit: 20 });
    clock.at = Date.parse("2026-12-24T12:00:00.000Z");
    const opened: unknown[] = [];
    watching.onUpdate(() => {
      if (opened.length > 0) return;
      const late = door.connect(reader, { heldKinds: ["memo"] });
      opened.push(pairs(late.open({ kind: "memo", limit: 20 })), pairs(late.open({ kind: "slot", limit: 20 })));
    });
    make("add-slot", { id: "slot-next", until: "2026-12-26T11:00:00.000Z" });
    expect(opened.length).toBe(2);
    for (const answer of opened) expect(JSON.stringify(answer)).not.toContain("slot-soon");
    expect(pairs(door.connect(reader, { heldKinds: ["memo"] }).open({ kind: "memo", limit: 20 }))).toEqual([["memo-1", null]]);
  });

  it("reads only the asking seat's own window when it opens one already open, whatever other seats hold", () => {
    const { store, clock } = timedLedger(400);
    const door = windowAskOf(store);
    // Every seat a host shows the memos whole.
    for (let n = 0; n < 8; n++) door.connect({ ...keeper, id: `user:k${n}`, name: `K${n}` } as Principal, { heldKinds: ["memo"] }).open({ kind: "memo", limit: 20 });
    const one = door.connect(visitor);
    one.open({ kind: "slot", limit: 20 });
    const before = store.rows.read;
    for (let n = 0; n < 10; n++) {
      clock.at += 1;
      const again = one.open({ kind: "slot", limit: 20 });
      if (again.ok) one.close(again.window);
    }
    expect(store.rows.read - before).toBeLessThan(50);
  });

  const KEY = "a host's own secret, kept from every page it serves";

  it("refuses a cursor handed to another seat or list, sealed under another key, changed, or ending on a record the seat is no longer shown, in the words a malformed one is refused in", () => {
    const { store, act } = ledger(makePort());
    const open = (seat: Principal, ask: Record<string, unknown>, key = KEY) => windowAskOf(store, { cursorKey: key, cursorScope: "app-ledger" }).connect(seat).open(ask);
    const first = opened(open(reader, { kind: "task", limit: 5 }));
    const cursor = first.cursor!;
    const malformed = said(open(reader, { kind: "task", limit: 5, after: "AAAA" }));
    expect(JSON.parse(malformed)).toMatchObject({ ok: false, reason: "invalid" });
    // Good on any door the host opens with its key, after a restart too.
    expect(opened(open(reader, { kind: "task", limit: 5, after: cursor })).items[0]!.id).not.toBe(first.items[0]!.id);
    const changed = cursor.slice(0, 20) + (cursor[20] === "A" ? "B" : "A") + cursor.slice(21);
    const refusals: unknown[] = [
      open(readerNo(2), { kind: "task", limit: 5, after: cursor }),
      open(keeper, { kind: "task", limit: 5, after: cursor }),
      open(reader, { kind: "secret", limit: 5, after: cursor }),
      open(reader, { kind: "nothing-by-this-name", limit: 5, after: cursor }),
      open(reader, { kind: "task", limit: 5, after: cursor }, "another host's secret, as long as the first"),
      open(reader, { kind: "task", limit: 5, after: changed }),
      open(reader, { kind: "task", limit: 5, after: cursor + "AA" }),
    ];
    // A cursor a host's showing a kind whole handed is no cursor where the host does not show it.
    const whole = opened(windowAskOf(store, { cursorKey: KEY, cursorScope: "app-ledger" }).connect(keeper, { heldKinds: ["orphan"] }).open({ kind: "orphan", limit: 1 }));
    refusals.push(windowAskOf(store, { cursorKey: KEY, cursorScope: "app-ledger" }).connect(keeper).page({ kind: "orphan", limit: 5, after: whole.cursor }));
    expect(said(windowAskOf(store, { cursorKey: KEY, cursorScope: "app-ledger" }).connect(keeper, { heldKinds: ["orphan"] }).page({ kind: "orphan", limit: 5, after: whole.cursor }))).toContain('"ok":true');
    for (const refusal of refusals) expect(said(refusal)).toBe(malformed);
    // The record it ends on closed, the reader may not see it: the cursor is refused as one never handed.
    act("close-task", { id: first.items.at(-1)!.id });
    expect(said(open(reader, { kind: "task", limit: 5, after: cursor }))).toBe(malformed);
    expect(said(windowAskOf(store, { cursorKey: KEY, cursorScope: "app-ledger" }).connect(reader).page({ kind: "task", limit: 5, after: cursor }))).toBe(malformed);
    expect(() => windowAskOf(store, { cursorKey: "short", cursorScope: "app-ledger" })).toThrow(TypeError);
    expect(() => windowAskOf(store, { cursorKey: KEY })).toThrow(TypeError);
  });

  it("refuses a cursor sealed for another app's store under the same host key, in the words a malformed one is refused in", () => {
    const one = ledger(makePort());
    const two = ledger(makePort());
    const door = (store: PortStore<AnySchema>, scope: string) => windowAskOf(store, { cursorKey: KEY, cursorScope: scope }).connect(reader);
    const cursor = opened(door(one.store, "app-one").open({ kind: "task", limit: 5 })).cursor!;
    const malformed = said(door(two.store, "app-two").open({ kind: "task", limit: 5, after: "AAAA" }));
    // Two apps alike, record for record: only the store it was sealed for takes it.
    expect(said(door(two.store, "app-two").open({ kind: "task", limit: 5, after: cursor }))).toBe(malformed);
    expect(said(door(two.store, "app-two").page({ kind: "task", limit: 5, after: cursor }))).toBe(malformed);
    expect(said(door(one.store, "app-two").page({ kind: "task", limit: 5, after: cursor }))).toBe(malformed);
    expect(said(door(one.store, "app-one").page({ kind: "task", limit: 5, after: cursor }))).toContain('"ok":true');
  });

  it("hands every cursor at the same length, sealed afresh each time, wherever its page ends", () => {
    const port = makePort();
    ledger(port);
    const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, budget: 10 });
    const bounded: Principal = { ...reader, boundBy: keeper } as Principal;
    const socket = windowAskOf(store, { cursorKey: KEY, cursorScope: "app-ledger", limits: { windowOpensPerSecond: 10_000 } }).connect(bounded);
    const lengths = new Set<number>();
    const twice = [opened(socket.open({ kind: "task", limit: 3 })).cursor, opened(socket.open({ kind: "task", limit: 3 })).cursor];
    expect(twice[0]).not.toBe(twice[1]);
    for (const limit of [1, 3, 200]) {
      const answer = socket.page({ kind: "task", limit });
      if (!answer.ok || !answer.cursor) throw new Error("no cursor");
      lengths.add(answer.cursor.length);
    }
    expect(lengths.size).toBe(1);
  });

  it("says each answer and change as of what its socket was told, unmoved by changes it was not told", () => {
    const { store, act } = ledger(makePort());
    const socket = windowAskOf(store).connect(reader);
    const told: WindowTold[] = [];
    socket.onUpdate((one) => told.push(one));
    const before = opened(socket.open({ kind: "task", limit: 200 }));
    act("add-secret", { label: "Unseen" });
    act("relabel", { id: "task-0101", label: "Closed still" });
    const after = socket.page({ kind: "task", limit: 200 });
    if (!after.ok) throw new Error(after.words);
    expect([before.asOf, after.asOf, after.count.asOf, told.length]).toEqual([0, 0, 0, 0]);
    act("relabel", { id: "task-0100", label: "Open, renamed" });
    expect(told.map((one) => [one.asOf, one.count.asOf])).toEqual([[1, 1]]);
    expect(opened(socket.open({ kind: "secret", limit: 5 })).asOf).toBe(1);
  });

  /** Slots a reader sees while they are open and not yet ended; one closed slot, whose end is `hiddenUntil`, it never sees. */
  const slotted = (hiddenUntil: string) => {
    const slot = defineNode("slot", { fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]), until: z.string() }), plural: "Slots" });
    const slotSchema = createSchema([slot, ...installation.kinds]);
    const addSlot = defineMutation("add-slot", { title: "Add a slot", creates: ["slot"], input: z.object({ id: z.string(), status: z.enum(["open", "closed"]), until: z.string() }), apply: (ctx, args) => ctx.addNode({ id: args.id, kind: "slot", label: `Slot ${args.id}`, status: args.status, until: args.until } as never) });
    const slots = defineApp({ name: "slots", schema: slotSchema, mutations: [addSlot, ...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }], sees: [{ roles: ["reader"], kinds: ["slot"], where: { field: "until", after: "now" }, unless: { field: "status", is: ["closed"] } }] }) });
    const clock = { at: Date.parse("2026-12-24T10:00:00.000Z") };
    const store = openPortStore<AnySchema>({ port: makePort(), app: slots as never, now: () => NOW, sightClock: () => clock.at });
    const memory = new Store<AnySchema>({ schema: slots.schema, mutations: slots.mutations as never, policy: slots.policy, now: () => NOW });
    const make = (args: Record<string, unknown>) => store.commitOps(memory.apply({ name: "add-slot", args }, { author: SYSTEM }).ops as Operation[]);
    for (let n = 0; n < 6; n++) make({ id: `slot-${n}`, status: "open", until: "2027-06-01T00:00:00.000Z" });
    make({ id: "slot-hidden", status: "closed", until: hiddenUntil });
    return { store, clock, make };
  };

  it("reads an open window again on the sight clock alike in two apps a seat is shown alike, whenever the host follows the clock", () => {
    const reads = (hiddenUntil: string) => {
      const { store, clock, make } = slotted(hiddenUntil);
      for (let n = 0; n < 20; n++) make({ id: `slot-closed-${n}`, status: "closed", until: hiddenUntil });
      const told: WindowTold[] = [];
      const socket = windowAskOf(store).connect(reader);
      socket.onUpdate((one) => told.push(one));
      opened(socket.open({ kind: "slot", limit: 20 }));
      const trace: number[] = [];
      const start = clock.at;
      for (let minute = 0; minute <= 240; minute += 10) {
        clock.at = start + minute * 60_000;
        for (let twice = 0; twice < 2; twice++) {
          const before = store.rows.read;
          portWindows(store).followClock();
          trace.push(store.rows.read - before);
        }
      }
      return { trace, told: told.length };
    };
    const soon = reads("2026-12-24T11:00:00.000Z");
    const late = reads("2026-12-24T13:00:00.000Z");
    expect(soon.trace).toEqual(late.trace);
    expect([soon.told, late.told]).toEqual([0, 0]);
  });

  it("hands every cursor at one length and one a page can hand back, however long the ids of the records it ends past", () => {
    const item = defineNode("item", { fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]) }), plural: "Items" });
    const addItem = defineMutation("add-item", { title: "Add an item", creates: ["item"], input: z.object({ id: z.string(), status: z.enum(["open", "closed"]) }), apply: (ctx, args) => ctx.addNode({ id: args.id, kind: "item", label: "Item", status: args.status } as never) });
    const items = defineApp({ name: "items", schema: createSchema([item, ...installation.kinds]), mutations: [addItem, ...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }], sees: [{ roles: ["keeper"], kinds: ["item"] }, { roles: ["reader"], kinds: ["item"], where: { field: "status", is: ["open"] } }] }) });
    const walk = (long: number) => {
      const store = openPortStore<AnySchema>({ port: makePort(), app: items as never, now: () => NOW, budget: 3 });
      const memory = new Store<AnySchema>({ schema: items.schema, mutations: items.mutations as never, policy: items.policy, now: () => NOW });
      const shown: string[] = [];
      for (let n = 0; n < 60; n++) {
        const open = n % 6 === 0;
        const id = `item-${String(n).padStart(3, "0")}-${"x".repeat(open && n % 12 === 0 ? long : open ? 0 : long)}`;
        if (open) shown.push(id);
        store.commitOps(memory.apply({ name: "add-item", args: { id, status: open ? "open" : "closed" } }, { author: SYSTEM }).ops as Operation[]);
      }
      const bounded: Principal = { ...reader, boundBy: keeper } as Principal;
      const lengths = new Set<number>();
      for (const seat of [reader, bounded]) {
        const socket = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000 } }).connect(seat);
        const read: string[] = [];
        let after: string | undefined;
        for (let pages = 0; pages < 500; pages++) {
          const answer = socket.page({ kind: "item", limit: 1, ...(after ? { after } : {}) });
          if (!answer.ok) throw new Error(answer.words);
          read.push(...answer.items.map((node) => node.id));
          if (!answer.cursor) break;
          lengths.add(answer.cursor.length);
          after = answer.cursor;
        }
        expect(read).toEqual(shown);
      }
      return lengths;
    };
    const short = walk(0);
    expect(short.size).toBe(1);
    for (const long of [700, 3_000, 70_000]) expect([...walk(long)], `ids ${long} long`).toEqual([...short]);
  }, 60_000);

  it("pages on past a record whose long id holds the last code point there is, or begins with it, and opens a held kind's window from a long id's cursor on every socket", () => {
    const item = defineNode("item", { fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]) }), plural: "Items" });
    const addItem = defineMutation("add-item", { title: "Add an item", creates: ["item"], input: z.object({ id: z.string(), status: z.enum(["open", "closed"]) }), apply: (ctx, args) => ctx.addNode({ id: args.id, kind: "item", label: "Item", status: args.status } as never) });
    const loose = defineNode("loose", { fields: z.object({ label: z.string().min(1) }), plural: "Loose" });
    const addLoose = defineMutation("add-loose", { title: "Add a loose one", creates: ["loose"], input: z.object({ id: z.string() }), apply: (ctx, args) => ctx.addNode({ id: args.id, kind: "loose", label: "Loose" } as never) });
    const items = defineApp({ name: "items", schema: createSchema([item, loose, ...installation.kinds]), mutations: [addItem, addLoose, ...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }], sees: [{ roles: ["reader"], kinds: ["item"], where: { field: "status", is: ["open"] } }] }) });
    const store = openPortStore<AnySchema>({ port: makePort(), app: items as never, now: () => NOW });
    const memory = new Store<AnySchema>({ schema: items.schema, mutations: items.mutations as never, policy: items.policy, now: () => NOW });
    const ids = [...Array.from({ length: 40 }, (_, n) => `${"a".repeat(590 + n)}\u{10FFFF}${"b".repeat(100)}`), "\u{10FFFF}".repeat(200), "z-second", "z-third"];
    for (const id of ids) store.commitOps(memory.apply({ name: "add-item", args: { id, status: "open" } }, { author: SYSTEM }).ops as Operation[]);
    const walk = (connect: () => WindowSocket) => {
      const read: string[] = [];
      let after: string | undefined;
      for (let pages = 0; pages < 100; pages++) {
        const answer = connect().page({ kind: "item", limit: 1, ...(after ? { after } : {}) });
        if (!answer.ok) throw new Error(answer.words);
        read.push(...answer.items.map((node) => node.id));
        if (!answer.cursor) break;
        after = answer.cursor;
      }
      return read;
    };
    const door = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000 } });
    expect(walk(() => door.connect(reader))).toEqual(ids);
    // A kind no sight names, shown the keeper whole by its host: the same cursor opens its window on one socket and another.
    const longs = [1, 2, 3].map((n) => `${"l".repeat(900)}-${n}`);
    for (const id of longs) store.commitOps(memory.apply({ name: "add-loose", args: { id } }, { author: SYSTEM }).ops as Operation[]);
    const held = (): WindowSocket => door.connect(keeper, { heldKinds: ["loose"] });
    const first = held().page({ kind: "loose", limit: 1 });
    if (!first.ok || !first.cursor) throw new Error("no cursor");
    expect(opened(held().open({ kind: "loose", limit: 1, after: first.cursor })).items[0]!.id).toBe(longs[1]);
    expect(opened(held().open({ kind: "loose", limit: 1, after: first.cursor })).items[0]!.id).toBe(longs[1]);
  });

  it("reads a window again on every instant of the sight clock it is opened at, alike in two apps a seat is shown alike", () => {
    const reads = (hiddenUntil: string) => {
      const { store, clock } = slotted(hiddenUntil);
      const door = windowAskOf(store, { limits: { windowOpensPerSecond: 100_000, windowsPerSocket: 100_000 } });
      const told: WindowTold[] = [];
      const first = door.connect(reader);
      first.onUpdate((one) => told.push(one));
      opened(first.open({ kind: "slot", limit: 20 }));
      const trace: number[] = [];
      const start = clock.at;
      for (let minute = 0; minute <= 240; minute += 5) {
        clock.at = start + minute * 60_000;
        // Opened twice at an instant: once read again for it, then taken as it is.
        for (let twice = 0; twice < 2; twice++) {
          const before = store.rows.read;
          const socket = door.connect(reader);
          const answer = opened(socket.open({ kind: "slot", limit: 20 }));
          socket.end();
          // The store's own window, opened at the instant too.
          const window = portWindows(store).openWindow(reader, { kind: "slot", limit: 20 });
          portWindows(store).closeWindow(window.id);
          trace.push(store.rows.read - before, answer.items.length);
        }
      }
      return { trace, told: told.length };
    };
    const soon = reads("2026-12-24T11:00:00.000Z");
    const late = reads("2026-12-24T13:00:00.000Z");
    expect(soon.trace).toEqual(late.trace);
    expect([soon.told, late.told]).toEqual([0, 0]);
    // Read again at each new instant, and not at the same one.
    const pairs = soon.trace.length / 4;
    for (let at = 1; at < pairs; at++) {
      expect(soon.trace[at * 4]!, `instant ${at}`).toBeGreaterThan(0);
      expect(soon.trace[at * 4 + 2]!, `instant ${at}, again`).toBe(0);
    }
  });
});
