import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { DEFAULT_LIMITS } from "../../src/limits.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";
import type { RecordWindowUpdate } from "../../src/storage/port-windows.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { windowAskOf, type RecordWindowOpened, type RecordWindowTold, type WindowSocket } from "../../src/storage/window-ask.js";
import type { StoragePort } from "../../src/storage/port.js";
import { portWindows } from "../../src/storage/windows.js";

/*
 * A RECORD WINDOW ANSWERS ONLY WHAT ITS SEAT SEES (Graview HQ
 * feature:f-page-opens-on-windows, piece 2). A page opens a record and its
 * links, at most so many of each relation, through the one door
 * (`windowAskOf`), over `PortStore.openRecordWindow`. A record the seat may
 * not see is answered exactly as one that does not exist; its links are
 * counted as the seat sees their far ends; a record or link that leaves the
 * seat's sight while the window is open leaves it; and record windows are
 * held to the app's limits. Through the memory port and the SQLite port.
 */

const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]), note: z.string().optional() }),
  edges: { after: { to: ["task"], cardinality: "many" }, about: { to: ["secret"], cardinality: "many" } },
  plural: "Tasks",
});
const secret = defineNode("secret", { fields: z.object({ label: z.string().min(1) }), plural: "Secrets" });
const orphan = defineNode("orphan", { fields: z.object({ label: z.string().min(1) }), edges: { of: { to: ["task"], cardinality: "many" } }, plural: "Orphans" });
/** A pin cannot do without the task it pins: one pinning a task the seat may not see is withheld from it whole. */
const pin = defineNode("pin", { fields: z.object({ label: z.string().min(1), of: z.string() }), plural: "Pins" });
const schema = createSchema([task, secret, orphan, pin]);

const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), status: z.enum(["open", "closed"]), note: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: `Task ${args.id}`, status: args.status, ...(args.note ? { note: args.note } : {}) } as never);
  },
});
const addSecret = defineMutation("add-secret", {
  title: "Add a secret",
  creates: ["secret"],
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "secret", label: `Secret ${args.id}` } as never);
  },
});
const addOrphan = defineMutation("add-orphan", {
  title: "Add an orphan",
  creates: ["orphan"],
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "orphan", label: `Orphan ${args.id}` } as never);
  },
});
const addPin = defineMutation("add-pin", {
  title: "Pin a task",
  creates: ["pin"],
  input: z.object({ id: z.string(), of: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "pin", label: `Pin ${args.id}`, of: args.of } as never);
  },
});
const link = defineMutation("link", {
  title: "Link",
  input: z.object({ relation: z.string(), from: z.string(), to: z.string() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: args.relation, from: args.from, to: args.to } as never);
  },
});
const unlink = defineMutation("unlink", {
  title: "Unlink",
  input: z.object({ relation: z.string(), from: z.string(), to: z.string() }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: args.relation, from: args.from, to: args.to } as never);
  },
});
const setStatus = defineMutation("set-status", {
  title: "Set status",
  input: z.object({ id: z.string(), status: z.enum(["open", "closed"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: args.status } as never);
  },
});
const relabel = defineMutation("relabel", {
  title: "Relabel",
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
// Plain sights alone, so what the reader sees of a record turns on that record only: a change reaches its window by the ids it watched.
const policy = {
  roles: ["keeper", "reader"],
  grants: [{ roles: ["keeper"], mutations: "*" as const }],
  sees: [
    { roles: ["keeper"], kinds: ["task", "secret", "pin"] },
    { roles: ["reader"], kinds: ["task"], where: { field: "status", is: ["open"] } },
    { roles: ["reader"], kinds: ["pin"] },
  ],
};
const app = defineApp({ name: "ledger", schema, mutations: [addTask, addSecret, addOrphan, addPin, link, unlink, setStatus, relabel] as never, policy: policy as never });

const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const readerNo = (n: number): Principal => ({ kind: "human", id: `user:reader-${n}`, name: `Reader ${n}`, roles: ["reader"] });
const NOW = "2026-12-29T10:00:00.000Z";

/** Open tasks `t-00`… with even numbers, closed ones odd; `t-hub` (open) links after each of `t-00`…`t-29`, and about two secrets. */
function ledger(port: StoragePort, { budget }: { readonly budget?: number } = {}) {
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
  const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, ...(budget !== undefined ? { budget } : {}) });
  // Filled as its host fills it, under the ids it names: the keeper does not see every kind, so it could ask for none of them.
  const act = (name: string, args: Record<string, unknown>, author: Principal = { kind: "system" }) => {
    store.commitOps(memory.apply({ name, args }, { author }).ops as Operation[]);
  };
  for (const id of ["s-1", "s-2"]) act("add-secret", { id });
  act("add-task", { id: "t-hub", status: "open", note: "s-1" });
  for (let at = 0; at < 30; at++) act("add-task", { id: `t-${String(at).padStart(2, "0")}`, status: at % 2 === 0 ? "open" : "closed" });
  for (let at = 0; at < 30; at++) act("link", { relation: "after", from: "t-hub", to: `t-${String(at).padStart(2, "0")}` });
  for (const id of ["s-1", "s-2"]) act("link", { relation: "about", from: "t-hub", to: id });
  // A kind no sight names, linked to the hub: no seat sees it unless its host shows it one.
  act("add-orphan", { id: "o-1" }, { kind: "system" });
  act("link", { relation: "of", from: "o-1", to: "t-hub" }, { kind: "system" });
  return { store, act };
}

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

const ids = (nodes: readonly { readonly id: string }[]) => nodes.map((node) => node.id);
const opened = (answer: ReturnType<WindowSocket["openRecord"]>): RecordWindowOpened => {
  if (!answer.ok) throw new Error(answer.words);
  return answer;
};
/** What a record window says, its links as relation, direction, ids and count. */
const linksSaid = (links: RecordWindowOpened["links"]) => links.map((one) => [one.relation, one.direction, one.ids, one.count.count, one.count.exact]);

describe.each(PORTS)("a record window answers only what its seat sees, through %s", (_, makePort) => {
  it("serves the keeper a record and the first of each relation's links, in link rank, counted whole", () => {
    const { store } = ledger(makePort());
    const window = portWindows(store).openRecordWindow(keeper, { id: "t-hub", neighbors: 3 });
    expect(window.page.record?.id).toBe("t-hub");
    expect(window.page.count).toMatchObject({ count: 1, exact: true });
    expect(window.page.links.map((one) => [one.relation, one.direction, one.ids, one.count.count, one.count.exact])).toEqual([
      ["about", "out", ["s-1", "s-2"], 2, true],
      ["after", "out", ["t-00", "t-01", "t-02"], 30, true],
    ]);
    expect(ids(window.page.neighbors)).toEqual(["s-1", "s-2", "t-00", "t-01", "t-02"]);
    // A link into the record is read from its far end's side too.
    const into = portWindows(store).openRecordWindow(keeper, { id: "t-05", neighbors: 3 });
    expect(linksSaid(into.page.links)).toEqual([["after", "in", ["t-hub"], 1, true]]);
  });

  it("counts the reader only the links whose far end it sees, and serves no field that names a record it may not see", () => {
    const { store } = ledger(makePort());
    const window = portWindows(store).openRecordWindow(reader, { id: "t-hub", neighbors: 3 });
    // The secrets and the closed tasks are neither listed nor counted; the orphan's kind no sight names.
    expect(linksSaid(window.page.links)).toEqual([["after", "out", ["t-00", "t-02", "t-04"], 15, true]]);
    expect(ids(window.page.neighbors)).toEqual(["t-00", "t-02", "t-04"]);
    expect(window.page.record).toBeDefined();
    expect(Object.hasOwn(window.page.record!, "note")).toBe(false);
    expect(portWindows(store).openRecordWindow(keeper, { id: "t-hub", neighbors: 1 }).page.record).toMatchObject({ note: "s-1" });
  });

  it("answers a record the seat may not see exactly as one that does not exist, through the store and through the door", () => {
    const { store } = ledger(makePort());
    const hidden = portWindows(store).openRecordWindow(reader, { id: "t-01", neighbors: 3 }).page;
    const secret = portWindows(store).openRecordWindow(reader, { id: "s-1", neighbors: 3 }).page;
    const absent = portWindows(store).openRecordWindow(reader, { id: "t-nope", neighbors: 3 }).page;
    const without = (page: typeof hidden) => ({ ...page, id: "X" });
    expect(without(hidden)).toEqual(without(absent));
    expect(without(secret)).toEqual(without(absent));
    expect(absent).toEqual({ id: "t-nope", neighbors: [], links: [], count: { count: 0, exact: true, asOf: store.head }, asOf: store.head });
    const door = windowAskOf(store);
    const said = (id: string) => JSON.stringify(door.connect(reader).openRecord({ id, neighbors: 3 })).replaceAll(id, "X");
    expect(said("t-01")).toBe(said("t-nope"));
    expect(said("s-1")).toBe(said("t-nope"));
    expect(JSON.parse(said("t-nope"))).toEqual({ ok: true, window: "w1", id: "X", neighbors: [], links: [], count: { count: 0, exact: true, asOf: 0 }, asOf: 0 });
  });

  it("takes the record and its neighbors out of an open window when the record leaves the seat's sight, and brings them back when it returns", () => {
    const { store, act } = ledger(makePort());
    const told: RecordWindowUpdate[] = [];
    portWindows(store).onRecordWindow((one) => told.push(one));
    const window = portWindows(store).openRecordWindow(reader, { id: "t-hub", neighbors: 2 });
    act("set-status", { id: "t-hub", status: "closed" });
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ window: window.id, entered: [], changed: [], links: [], count: { count: 0, exact: true } });
    expect([...told[0]!.left].sort()).toEqual(["t-00", "t-02", "t-hub"]);
    expect(window.page.record).toBeUndefined();
    expect(window.page.neighbors).toEqual([]);
    act("set-status", { id: "t-hub", status: "open" });
    expect(told).toHaveLength(2);
    expect(ids(told[1]!.entered).sort()).toEqual(["t-00", "t-02", "t-hub"]);
    expect(linksSaid(told[1]!.links)).toEqual([["after", "out", ["t-00", "t-02"], 15, true]]);
  });

  it("takes a neighbor out when it leaves the seat's sight, and counts it out", () => {
    const { store, act } = ledger(makePort());
    const told: RecordWindowUpdate[] = [];
    portWindows(store).onRecordWindow((one) => told.push(one));
    portWindows(store).openRecordWindow(reader, { id: "t-hub", neighbors: 2 });
    act("set-status", { id: "t-00", status: "closed" });
    expect(told).toHaveLength(1);
    expect(told[0]!.left).toEqual(["t-00"]);
    expect(ids(told[0]!.entered)).toEqual(["t-04"]);
    expect(linksSaid(told[0]!.links)).toEqual([["after", "out", ["t-02", "t-04"], 14, true]]);
    // The record itself drew no differently, so it is not sent again.
    expect(ids(told[0]!.changed)).toEqual([]);
  });

  it("tells the reader nothing when a link to a record it may not see comes or goes, or a record it may not see changes; tells the keeper", () => {
    const { store, act } = ledger(makePort());
    const told: RecordWindowUpdate[] = [];
    portWindows(store).onRecordWindow((one) => told.push(one));
    const readers = portWindows(store).openRecordWindow(reader, { id: "t-hub", neighbors: 2 });
    const keepers = portWindows(store).openRecordWindow(keeper, { id: "t-hub", neighbors: 2 });
    act("add-secret", { id: "s-3" });
    act("link", { relation: "about", from: "t-hub", to: "s-3" });
    act("relabel", { id: "s-1", label: "Moved" });
    act("relabel", { id: "t-01", label: "Moved, closed" });
    act("link", { relation: "after", from: "t-hub", to: "t-01" });
    act("unlink", { relation: "about", from: "t-hub", to: "s-2" });
    expect(told.filter((one) => one.window === readers.id)).toEqual([]);
    expect(told.filter((one) => one.window === keepers.id).length).toBeGreaterThan(0);
    // A new link to a record the reader sees enters and is counted.
    act("add-task", { id: "t-new", status: "open" });
    act("link", { relation: "after", from: "t-hub", to: "t-new" });
    const mine = told.filter((one) => one.window === readers.id);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.entered).toEqual([]);
    expect(linksSaid(mine[0]!.links)).toEqual([["after", "out", ["t-00", "t-02"], 16, true]]);
  });

  it("hears a link that writes only the link, made as the system makes it", () => {
    const { store, act } = ledger(makePort());
    act("add-task", { id: "t-system", status: "open" });
    const told: RecordWindowUpdate[] = [];
    portWindows(store).onRecordWindow((one) => told.push(one));
    portWindows(store).openRecordWindow(reader, { id: "t-hub", neighbors: 2 });
    act("link", { relation: "after", from: "t-hub", to: "t-system" }, { kind: "system" });
    expect(told.map((one) => linksSaid(one.links))).toEqual([[["after", "out", ["t-00", "t-02"], 16, true]]]);
  });

  it("serves a record a field names again without the field once the named record leaves the seat's sight", () => {
    const { store, act } = ledger(makePort());
    act("add-task", { id: "t-other", status: "open" });
    act("add-task", { id: "t-pointer", status: "open", note: "t-other" });
    const told: RecordWindowUpdate[] = [];
    portWindows(store).onRecordWindow((one) => told.push(one));
    const window = portWindows(store).openRecordWindow(reader, { id: "t-pointer", neighbors: 2 });
    expect(window.page.record).toMatchObject({ note: "t-other" });
    act("set-status", { id: "t-other", status: "closed" });
    expect(told).toHaveLength(1);
    expect(ids(told[0]!.changed)).toEqual(["t-pointer"]);
    expect(Object.hasOwn(told[0]!.changed[0]!, "note")).toBe(false);
  });

  it("serves a record withheld for the record it names once the seat sees that record", () => {
    const { store, act } = ledger(makePort());
    act("add-pin", { id: "p-1", of: "t-01" });
    const told: RecordWindowUpdate[] = [];
    portWindows(store).onRecordWindow((one) => told.push(one));
    const window = portWindows(store).openRecordWindow(reader, { id: "p-1", neighbors: 2 });
    expect(window.page.record).toBeUndefined();
    act("set-status", { id: "t-01", status: "open" });
    expect(told.map((one) => ids(one.entered))).toEqual([["p-1"]]);
    act("set-status", { id: "t-01", status: "closed" });
    expect(told.map((one) => one.left)).toEqual([[], ["p-1"]]);
  });

  it("matches a record that comes to exist after its window opened", () => {
    const { store, act } = ledger(makePort());
    const told: RecordWindowUpdate[] = [];
    portWindows(store).onRecordWindow((one) => told.push(one));
    portWindows(store).openRecordWindow(reader, { id: "t-later", neighbors: 2 });
    act("add-task", { id: "t-later", status: "closed" });
    expect(told).toEqual([]);
    act("set-status", { id: "t-later", status: "open" });
    expect(told.map((one) => ids(one.entered))).toEqual([["t-later"]]);
  });

  it("never says a relation whose far ends the seat sees none of, however many links it judged, and tells nothing when they grow", () => {
    const { store, act } = ledger(makePort(), { budget: 5 });
    const told: RecordWindowUpdate[] = [];
    portWindows(store).onRecordWindow((one) => told.push(one));
    const readers = portWindows(store).openRecordWindow(reader, { id: "t-hub", neighbors: 2 });
    for (let at = 3; at <= 12; at++) act("add-secret", { id: `s-${at}` });
    for (let at = 3; at <= 12; at++) act("link", { relation: "about", from: "t-hub", to: `s-${at}` });
    expect(told.filter((one) => one.window === readers.id)).toEqual([]);
    expect(readers.page.links.map((one) => one.relation)).toEqual(["after"]);
    // The hidden links of a relation read first leave a later relation's count as it was.
    expect(portWindows(store).openRecordWindow(reader, { id: "t-hub", neighbors: 2 }).page.links).toEqual(readers.page.links);
    // Past the budget a count the seat sees says "at least".
    expect(readers.page.links[0]!.count).toMatchObject({ count: 3, exact: false });
    expect(portWindows(store).openRecordWindow(keeper, { id: "t-hub", neighbors: 2 }).page.links.find((one) => one.relation === "about")!.count).toMatchObject({ count: 5, exact: false });
  });

  it("still tells a record window when a list window's listener throws", () => {
    const { store, act } = ledger(makePort());
    const told: RecordWindowUpdate[] = [];
    portWindows(store).onWindow(() => {
      throw new Error("a list listener's own fault");
    });
    portWindows(store).onRecordWindow((one) => told.push(one));
    portWindows(store).openWindow(keeper, { kind: "task", limit: 50 });
    portWindows(store).openRecordWindow(keeper, { id: "t-hub", neighbors: 2 });
    expect(() => act("relabel", { id: "t-hub", label: "Moved" })).toThrow("a list listener's own fault");
    expect(told).toHaveLength(1);
    expect(told[0]!.changed[0]).toMatchObject({ id: "t-hub", label: "Moved" });
  });

  it("lists a record linked to itself under each way of its relation, and never as its own neighbor", () => {
    const { store, act } = ledger(makePort());
    act("link", { relation: "after", from: "t-02", to: "t-02" });
    const window = portWindows(store).openRecordWindow(reader, { id: "t-02", neighbors: 3 });
    expect(linksSaid(window.page.links)).toEqual([
      ["after", "out", ["t-02"], 1, true],
      ["after", "in", ["t-hub", "t-02"], 2, true],
    ]);
    expect(ids(window.page.neighbors)).toEqual(["t-hub"]);
  });

  it("stops telling a window once it is closed", () => {
    const { store, act } = ledger(makePort());
    const told: RecordWindowUpdate[] = [];
    portWindows(store).onRecordWindow((one) => told.push(one));
    const window = portWindows(store).openRecordWindow(keeper, { id: "t-hub", neighbors: 2 });
    portWindows(store).closeWindow(window.id);
    act("relabel", { id: "t-hub", label: "Moved" });
    expect(told).toEqual([]);
  });
});

describe.each(PORTS)("a record window through the door, through %s", (_, makePort) => {
  it("holds a window's neighbors to 24 a relation, and fewer where the host says", () => {
    const { store, act } = ledger(makePort());
    for (let at = 0; at < 40; at++) act("add-task", { id: `u-${String(at).padStart(2, "0")}`, status: "open" });
    for (let at = 0; at < 40; at++) act("link", { relation: "after", from: "t-hub", to: `u-${String(at).padStart(2, "0")}` });
    expect(DEFAULT_LIMITS.recordNeighbors).toBe(24);
    const door = windowAskOf(store);
    expect(door.limits.recordNeighbors).toBe(24);
    const wide = opened(door.connect(keeper).openRecord({ id: "t-hub", neighbors: 10_000 }));
    expect(wide.links.find((one) => one.relation === "after")!.ids).toHaveLength(24);
    expect(wide.links.find((one) => one.relation === "after")!.count).toMatchObject({ count: 70, exact: true });
    const lowered = opened(windowAskOf(store, { limits: { recordNeighbors: 4 } }).connect(keeper).openRecord({ id: "t-hub", neighbors: 10 }));
    expect(lowered.links.find((one) => one.relation === "after")!.ids).toHaveLength(4);
  });

  it("refuses an ask that is not a record window's, and reads nothing else it carries", () => {
    const { store } = ledger(makePort());
    const socket = windowAskOf(store).connect(reader);
    for (const asked of [null, "t-hub", {}, { id: "" }, { id: "t-hub" }, { id: "t-hub", neighbors: -1 }, { id: "t-hub", neighbors: Number.NaN }, { id: 7, neighbors: 2 }, { id: "x".repeat(300), neighbors: 2 }]) {
      expect(socket.openRecord(asked)).toMatchObject({ ok: false, reason: "invalid" });
    }
    // A seat named in the ask is not read: the window is the socket's seat's.
    const asked = opened(socket.openRecord({ id: "t-01", neighbors: 2, seat: keeper }));
    expect(asked.record).toBeUndefined();
  });

  it("counts record windows against a socket's windows, a seat's, the app's and its asks a second", () => {
    const { store } = ledger(makePort());
    let at = 1_000_000;
    const door = windowAskOf(store, { now: () => at, limits: { windowsPerSocket: 2, windowsPerSeat: 3, windowsPerApp: 4, windowOpensPerSecond: 3 } });
    const a = door.connect(reader);
    expect(a.open({ kind: "task", limit: 1 }).ok).toBe(true);
    expect(a.openRecord({ id: "t-00", neighbors: 1 }).ok).toBe(true);
    expect(a.openRecord({ id: "t-02", neighbors: 1 })).toMatchObject({ ok: false, reason: "limit", words: expect.stringContaining("2 windows open") });
    at += 5_000;
    const b = door.connect(reader);
    expect(b.openRecord({ id: "t-02", neighbors: 1 }).ok).toBe(true);
    // A seat's different windows across its sockets: a record window asked alike is the same one.
    expect(b.openRecord({ id: "t-00", neighbors: 1 }).ok).toBe(true);
    const c = door.connect(reader);
    expect(c.openRecord({ id: "t-04", neighbors: 1 })).toMatchObject({ ok: false, reason: "limit", words: expect.stringContaining("3 different windows") });
    expect(door.storeWindows).toBe(3);
    expect(door.connect(keeper).openRecord({ id: "t-hub", neighbors: 1 }).ok).toBe(true);
    expect(door.connect(readerNo(1)).openRecord({ id: "t-hub", neighbors: 1 })).toMatchObject({ ok: false, reason: "limit", words: expect.stringContaining("This app may hold 4") });
    // Asks a second: the third in a moment is the last.
    at += 5_000;
    const d = door.connect(readerNo(2));
    d.openRecord({ id: "t-hub", neighbors: 1 });
    d.close("w1");
    d.openRecord({ id: "t-hub", neighbors: 1 });
    d.close("w2");
    d.openRecord({ id: "t-hub", neighbors: 1 });
    d.close("w3");
    expect(d.openRecord({ id: "t-hub", neighbors: 1 })).toMatchObject({ ok: false, reason: "limit", words: expect.stringContaining("a second") });
  });

  it("tells each socket's record window what changed, as of the socket's own count, and closes it with the socket", () => {
    const { store, act } = ledger(makePort());
    const door = windowAskOf(store);
    const socket = door.connect(reader);
    const told: RecordWindowTold[] = [];
    socket.onRecordUpdate((one) => told.push(one));
    const window = opened(socket.openRecord({ id: "t-hub", neighbors: 2 }));
    act("relabel", { id: "t-01", label: "Hidden, moved" });
    act("set-status", { id: "t-hub", status: "closed" });
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ window: window.window, asOf: 1, entered: [], changed: [], links: [], count: { count: 0, exact: true, asOf: 1 } });
    socket.end();
    expect(door.storeWindows).toBe(0);
    expect(portWindows(store).openWindows).toBe(0);
    act("set-status", { id: "t-hub", status: "open" });
    expect(told).toHaveLength(1);
  });

  it("catches a record window up against what the page held, a held id it may not see answered as one that does not exist", () => {
    const { store, act } = ledger(makePort());
    const from = store.head;
    act("set-status", { id: "t-00", status: "closed" });
    const caught = (held: readonly string[]) => windowAskOf(store).connect(reader).catchUpRecord({ id: "t-hub", neighbors: 2 }, { from, held });
    const one = caught(["t-hub", "t-00", "t-01", "s-1"]);
    const other = caught(["t-hub", "t-00", "t-nope", "s-nope"]);
    expect(JSON.stringify(one).replaceAll("t-01", "A").replaceAll("s-1", "B")).toBe(JSON.stringify(other).replaceAll("t-nope", "A").replaceAll("s-nope", "B"));
    expect(one).toMatchObject({ ok: true });
    if (!one.ok) return;
    expect(ids(one.entered)).toEqual(["t-02", "t-04"]);
    expect(ids(one.changed)).toEqual(["t-hub"]);
    expect(one.left).toEqual(["t-00", "t-01", "s-1"]);
    // As many held ids as the window can hold, the record and its neighbors each way of every relation, and no more.
    const most = 1 + 2 * 2 * schema.edgeKinds.length;
    const heldOf = (n: number) => Array.from({ length: n }, (_, at) => `x-${at}`);
    expect(windowAskOf(store).connect(reader).catchUpRecord({ id: "t-hub", neighbors: 2 }, { from, held: heldOf(most) })).toMatchObject({ ok: true });
    expect(windowAskOf(store).connect(reader).catchUpRecord({ id: "t-hub", neighbors: 2 }, { from, held: heldOf(most + 1) })).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("serves a record of a kind its host shows the seat whole, and its links to it, as the seat is served them", () => {
    const { store } = ledger(makePort());
    const plain = opened(windowAskOf(store).connect(keeper).openRecord({ id: "o-1", neighbors: 2 }));
    expect(plain.record).toBeUndefined();
    const held = opened(windowAskOf(store).connect(keeper, { heldKinds: ["orphan"] }).openRecord({ id: "o-1", neighbors: 2 }));
    expect(held.record?.id).toBe("o-1");
    expect(linksSaid(held.links)).toEqual([["of", "out", ["t-hub"], 1, true]]);
    const hub = opened(windowAskOf(store).connect(keeper, { heldKinds: ["orphan"] }).openRecord({ id: "t-hub", neighbors: 2 }));
    expect(linksSaid(hub.links).find(([relation]) => relation === "of")).toEqual(["of", "in", ["o-1"], 1, true]);
    // A kind a sight names is never shown whole for being named by the host.
    const reader2 = opened(windowAskOf(store).connect(reader, { heldKinds: ["secret", "task"] }).openRecord({ id: "s-1", neighbors: 2 }));
    expect(reader2.record).toBeUndefined();
  });
});
