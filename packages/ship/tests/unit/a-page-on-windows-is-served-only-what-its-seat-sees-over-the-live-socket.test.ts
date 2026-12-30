import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { createSchema, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type Operation, type Principal } from "@graview/core";
import { memoryPort, openPortStore, sqlitePort, type PortStore, type StoragePort } from "@graview/core/storage";
import { describe, expect, it } from "vitest";
import { portLiveProtocol, WINDOWS_WIRE, type PortLiveProtocolOptions, type PortPeer, type WindowedServerMessage, type WindowSaid } from "../../src/index.js";
import { portWindows } from "@graview/core/storage/windows";

/*
 * A PAGE ON WINDOWS IS SERVED ONLY WHAT ITS SEAT SEES, OVER THE LIVE SOCKET
 * (Graview HQ feature:f-page-opens-on-windows, piece 6). `portLiveProtocol`
 * carries the windows of an app served through its port down the live
 * socket: a page says `windows: 1`, opens lists and records under its own
 * ids, asks questions, acts, and is told what changed in each window,
 * before its own act's ack. Three seats sit on one ledger: a keeper who
 * sees every task and every secret, a reader who sees open tasks only, and
 * the visitor every signed-out reader shares. Through the memory port and
 * the SQLite port alike, played as a host would: raw messages in, raw
 * messages out.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]) }), plural: "Tasks" });
const secret = defineNode("secret", { fields: z.object({ label: z.string().min(1) }), plural: "Secrets" });
/** A kind no sight names: a seat sees it only where its host shows it whole. */
const draft = defineNode("draft", { fields: z.object({ label: z.string().min(1) }), plural: "Drafts" });
const schema = createSchema([task, secret, draft]);
const addTasks = defineMutation("add-tasks", {
  title: "Add tasks",
  creates: ["task"],
  input: z.object({ count: z.number().int(), from: z.number().int() }),
  apply(ctx, args) {
    for (let at = args.from; at < args.from + args.count; at++) ctx.addNode({ id: `task-${String(at).padStart(4, "0")}`, kind: "task", label: `Task ${at}`, status: at % 2 === 0 ? "open" : "closed" } as never);
  },
});
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label, status: "open" } as never);
  },
});
const addSecret = defineMutation("add-secret", {
  title: "Add a secret",
  creates: ["secret"],
  input: z.object({ id: z.string().optional(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id ?? ctx.freshId(args.label, "secret"), kind: "secret", label: args.label } as never);
  },
});
const relabel = defineMutation("relabel", {
  title: "Relabel",
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
const closeTask = defineMutation("close-task", {
  title: "Close",
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: "closed" } as never);
  },
});
const policy = {
  roles: ["keeper", "reader"],
  grants: [
    { roles: ["keeper"], mutations: "*" },
    { roles: ["reader"], mutations: ["relabel"] },
  ],
  sees: [
    { roles: ["keeper"], kinds: ["task", "secret"] },
    { roles: ["reader"], kinds: ["task"], where: { field: "status", is: ["open"] } },
  ],
};
const addDraft = defineMutation("add-draft", {
  title: "Add a draft",
  creates: ["draft"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "draft"), kind: "draft", label: args.label } as never);
  },
});
const app = defineApp({ name: "ledger", schema, mutations: [addTasks, addTask, addSecret, relabel, closeTask, addDraft] as never, policy: policy as never });

const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const visitor: Principal = { kind: "human", id: "anonymous", name: "Visitor", roles: ["reader"], shared: true };
const SYSTEM: Principal = { kind: "system" };
const NOW = "2026-12-30T10:00:00.000Z";
const TASKS = 60;
const KEY = "a cursor key a host keeps and never sends, long enough";

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

/** The ledger: `TASKS` tasks, every other one closed, and two secrets, kept through a port. */
function ledger(port: StoragePort): PortStore<AnySchema> {
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
  const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW });
  const act = (name: string, args: Record<string, unknown>) => store.commitOps(memory.apply({ name, args }, { author: SYSTEM }).ops as Operation[]);
  act("add-tasks", { count: TASKS, from: 0 });
  act("add-secret", { id: "secret-vault", label: "Vault code" });
  act("add-secret", { id: "secret-payroll", label: "Payroll" });
  return store;
}

/** A socket as a host holds one: its state, and everything it was sent. */
interface Page extends PortPeer {
  readonly said: WindowedServerMessage[];
  closedWith?: number;
}
function page(seat: Principal | string, via = "page"): Page {
  const said: WindowedServerMessage[] = [];
  const peer: Page = {
    seat,
    via,
    said,
    send: (text) => void said.push(JSON.parse(text) as WindowedServerMessage),
    close: (code) => void (peer.closedWith = code),
  };
  return peer;
}

/** Sends one message, and answers what it was sent for it. */
async function say(protocol: ReturnType<typeof portLiveProtocol>, peer: Page, message: unknown): Promise<WindowedServerMessage[]> {
  const from = peer.said.length;
  await protocol.receive(peer, JSON.stringify(message));
  return peer.said.slice(from);
}
const hello = { t: "hello", windows: WINDOWS_WIRE };
const tasks = (limit = 10) => ({ window: "list", kind: "task", limit });

/** A window message alone, without what only says which socket it went down. */
const shape = (message: WindowedServerMessage | undefined) => {
  if (!message) return message;
  const { wid: _wid, ...rest } = message as WindowSaid;
  return JSON.stringify(rest).replace(/"c\.[A-Za-z0-9_-]+"/g, '"<cursor>"');
};
const windows = (messages: readonly WindowedServerMessage[]): WindowSaid[] => messages.filter((one): one is WindowSaid => one.t === "window");

function protocolOver(store: PortStore<AnySchema>, options: Partial<PortLiveProtocolOptions<AnySchema>> = {}) {
  return portLiveProtocol({ store, cursorKey: KEY, cursorScope: "ledger", onError: (error) => { throw error; }, ...options });
}

describe.each(PORTS)("a page on windows over the live socket, through %s", (_, makePort) => {
  it("welcomes a page that holds windows with its limits and no state, and tells a page that holds the whole app it cannot open here", async () => {
    const protocol = protocolOver(ledger(makePort()));
    const windowed = page(keeper);
    const [welcome] = await say(protocol, windowed, hello);
    expect(welcome).toMatchObject({ t: "welcome", windows: 1, wire: "graview.ship", limits: { windowsPerSocket: 48, windowPage: 200, recordNeighbors: 24 } });
    expect(welcome).not.toHaveProperty("state");
    expect(welcome).not.toHaveProperty("seq");
    expect(windowed.windows).toBe(1);

    const whole = page(keeper);
    const [refused] = await say(protocol, whole, { t: "hello" });
    expect(refused).toMatchObject({ t: "error" });
    expect((refused as { sentence: string }).sentence).toMatch(/served on windows/);
    // Not welcomed: a window it asks for is refused until it says hello on windows.
    expect(await say(protocol, whole, { t: "open", wid: "a", window: tasks() })).toEqual([{ t: "error", sentence: expect.stringMatching(/hello on windows/) }]);
    expect(await say(protocol, whole, { t: "call", cid: "c1", calls: [{ name: "add-task", args: { label: "Sneaky" } }] })).toEqual([{ t: "refused", cid: "c1", reason: "invalid", sentence: expect.stringMatching(/hello on windows/) }]);
  });

  it("serves each of three seats its own tasks, counted as it sees them, and answers a hidden kind exactly as an undeclared one", async () => {
    const protocol = protocolOver(ledger(makePort()));
    const seen: Record<string, WindowSaid> = {};
    for (const [name, seat] of [["keeper", keeper], ["reader", reader], ["visitor", visitor]] as const) {
      const socket = page(seat);
      await say(protocol, socket, hello);
      const [window] = windows(await say(protocol, socket, { t: "open", wid: "tasks", window: tasks(200) }));
      seen[name] = window!;
    }
    expect(seen["keeper"]!.count).toMatchObject({ count: TASKS, exact: true });
    expect(seen["keeper"]!.entered).toHaveLength(TASKS);
    for (const name of ["reader", "visitor"]) {
      expect(seen[name]!.count).toMatchObject({ count: TASKS / 2, exact: true });
      expect(seen[name]!.entered.every((node) => (node as { status?: string }).status === "open")).toBe(true);
      expect(seen[name]!.order).toEqual(seen[name]!.entered.map((node) => node.id));
    }

    const socket = page(reader);
    await say(protocol, socket, hello);
    const hidden = await say(protocol, socket, { t: "open", wid: "x", window: { window: "list", kind: "secret", limit: 10 } });
    const absent = await say(protocol, socket, { t: "open", wid: "x", window: { window: "list", kind: "nothing-like-it", limit: 10 } });
    expect(hidden.map(shape)).toEqual(absent.map(shape));
    expect(windows(hidden)[0]!.count).toMatchObject({ count: 0, exact: true });
    // And asked as a count, the same.
    const counts = [await say(protocol, socket, { t: "ask", cid: "q", q: { q: "count", kind: "secret" } }), await say(protocol, socket, { t: "ask", cid: "q", q: { q: "count", kind: "nothing-like-it" } })];
    expect(JSON.stringify(counts[0]).replace(/"asOf":\d+/g, "")).toBe(JSON.stringify(counts[1]).replace(/"asOf":\d+/g, ""));
  });

  it("answers a record window on a record the seat may not see exactly as one on a record that does not exist", async () => {
    const protocol = protocolOver(ledger(makePort()));
    const socket = page(reader);
    await say(protocol, socket, hello);
    const open = windows(await say(protocol, socket, { t: "open", wid: "r", window: { window: "record", id: "task-0000", neighbors: 5 } }))[0]!;
    expect(open.entered.map((node) => node.id)).toEqual(["task-0000"]);
    expect(open.left).toEqual([]);
    const closedTask = await say(protocol, socket, { t: "open", wid: "r", window: { window: "record", id: "task-0001", neighbors: 5 } });
    const aSecret = await say(protocol, socket, { t: "open", wid: "r", window: { window: "record", id: "secret-vault", neighbors: 5 } });
    const none = await say(protocol, socket, { t: "open", wid: "r", window: { window: "record", id: "task-9999", neighbors: 5 } });
    const asked = (messages: readonly WindowedServerMessage[], id: string) => shape(messages[0])!.replaceAll(JSON.stringify(id), '"<id>"');
    expect(asked(closedTask, "task-0001")).toBe(asked(none, "task-9999"));
    expect(asked(aSecret, "secret-vault")).toBe(asked(none, "task-9999"));
    expect(windows(none)[0]).toMatchObject({ entered: [], left: ["task-9999"], count: { count: 0 } });
  });

  it("pages a list on with more, and refuses a cursor it never handed, or one handed to another seat, as the same malformed ask", async () => {
    const protocol = protocolOver(ledger(makePort()));
    const socket = page(reader);
    await say(protocol, socket, hello);
    const first = windows(await say(protocol, socket, { t: "open", wid: "tasks", window: tasks(10) }))[0]!;
    expect(first.part).toBe(0);
    expect(first.cursor).toBeTypeOf("string");
    const second = windows(await say(protocol, socket, { t: "more", wid: "tasks", after: first.cursor }))[0]!;
    expect(second.part).toBe(1);
    expect(second.entered.map((node) => node.id)).toEqual(["task-0020", "task-0022", "task-0024", "task-0026", "task-0028", "task-0030", "task-0032", "task-0034", "task-0036", "task-0038"]);

    const keeperSocket = page(keeper);
    await say(protocol, keeperSocket, hello);
    const keepers = windows(await say(protocol, keeperSocket, { t: "open", wid: "tasks", window: tasks(10) }))[0]!;
    const forged = await say(protocol, socket, { t: "more", wid: "tasks", after: "c.AAAAAAAAAAAAAAAAAAAAAAAAAAAA" });
    const another = await say(protocol, socket, { t: "more", wid: "tasks", after: keepers.cursor });
    expect(forged).toEqual([{ t: "closed", wid: "tasks", part: 2, reason: "invalid", sentence: expect.any(String) }]);
    expect(another).toEqual(forged);
    // A more on a window the page never opened is not one either.
    expect(await say(protocol, socket, { t: "more", wid: "elsewhere", after: first.cursor })).toEqual([{ t: "closed", wid: "elsewhere", reason: "invalid", sentence: expect.any(String) }]);
  });

  it("tells every open window what another seat's act did, and the acting page its window before its ack", async () => {
    const store = ledger(makePort());
    const protocol = protocolOver(store);
    const keeperSocket = page(keeper);
    const readerSocket = page(reader);
    const visitorSocket = page(visitor);
    for (const one of [keeperSocket, readerSocket, visitorSocket]) {
      await say(protocol, one, hello);
      await say(protocol, one, { t: "open", wid: "tasks", window: tasks(200) });
    }
    const readerFrom = readerSocket.said.length;
    const visitorFrom = visitorSocket.said.length;
    // The keeper closes an open task: it leaves the reader's and the visitor's list, and changes on the keeper's.
    const answered = await say(protocol, keeperSocket, { t: "call", cid: "c1", calls: [{ name: "close-task", args: { id: "task-0002" } }] });
    expect(answered.map((one) => one.t)).toEqual(["window", "ack"]);
    expect(windows(answered)[0]).toMatchObject({ wid: "tasks", left: [], entered: [], changed: [{ id: "task-0002", status: "closed" }] });
    expect(answered[1]).toMatchObject({ t: "ack", cid: "c1", made: [] });
    for (const [socket, from] of [[readerSocket, readerFrom], [visitorSocket, visitorFrom]] as const) {
      const told = windows(socket.said.slice(from));
      expect(told).toHaveLength(1);
      expect(told[0]).toMatchObject({ wid: "tasks", entered: [], changed: [], left: ["task-0002"], count: { count: TASKS / 2 - 1, exact: true } });
    }
    // A secret the keeper adds tells the reader nothing at all.
    const quiet = readerSocket.said.length;
    expect((await say(protocol, keeperSocket, { t: "call", cid: "c2", calls: [{ name: "add-secret", args: { label: "New" } }] })).at(-1)).toMatchObject({ t: "ack", made: [expect.stringMatching(/^secret/)] });
    expect(readerSocket.said.length).toBe(quiet);
    // A task the keeper adds enters every list, and the ack names it.
    const made = await say(protocol, keeperSocket, { t: "call", cid: "c3", calls: [{ name: "add-task", args: { label: "Fresh" } }] });
    const ack = made.at(-1) as { t: string; made: string[]; batch?: string };
    expect(ack.t).toBe("ack");
    expect(ack.made).toHaveLength(1);
    expect(windows(readerSocket.said.slice(quiet))[0]!.entered.map((node) => node.id)).toEqual(ack.made);
    // And taken back, it leaves them again.
    const before = readerSocket.said.length;
    expect((await say(protocol, keeperSocket, { t: "undo", cid: "u1", batches: [ack.batch] })).at(-1)).toMatchObject({ t: "ack", cid: "u1" });
    expect(windows(readerSocket.said.slice(before))[0]!.left).toEqual(ack.made);
  });

  it("refuses an act the seat may not run in the policy's sentence, and one on a record changed since its offer as a conflict", async () => {
    const protocol = protocolOver(ledger(makePort()));
    const readerSocket = page(reader);
    const keeperSocket = page(keeper);
    await say(protocol, readerSocket, hello);
    await say(protocol, keeperSocket, hello);
    const [refused] = await say(protocol, readerSocket, { t: "call", cid: "c1", calls: [{ name: "add-task", args: { label: "Mine" } }] });
    expect(refused).toMatchObject({ t: "refused", cid: "c1", reason: "forbidden" });
    // A record the reader may not see is refused as one that is not there.
    const [hidden] = await say(protocol, readerSocket, { t: "call", cid: "c2", calls: [{ name: "relabel", args: { id: "task-0001", label: "Peek" } }] });
    const [absent] = await say(protocol, readerSocket, { t: "call", cid: "c2", calls: [{ name: "relabel", args: { id: "task-9999", label: "Peek" } }] });
    expect(JSON.stringify(hidden).replaceAll("task-0001", "<id>")).toBe(JSON.stringify(absent).replaceAll("task-9999", "<id>"));

    const [may] = await say(protocol, readerSocket, { t: "ask", cid: "m", q: { q: "may", asks: [{ act: "relabel", record: "task-0000" }] } });
    expect(may).toMatchObject({ t: "answer", cid: "m", q: "may", ok: true });
    const since = (may as { since: string }).since;
    await say(protocol, keeperSocket, { t: "call", cid: "k", calls: [{ name: "relabel", args: { id: "task-0000", label: "Moved" } }] });
    const [conflict] = await say(protocol, readerSocket, { t: "call", cid: "c3", since, calls: [{ name: "relabel", args: { id: "task-0000", label: "Mine" } }] });
    expect(conflict).toMatchObject({ t: "conflict", cid: "c3", ids: ["task-0000"] });
    // A since this socket's seat was never handed is not read as one.
    const [keepersMay] = await say(protocol, keeperSocket, { t: "ask", cid: "m", q: { q: "may", asks: [{ act: "relabel", record: "task-0000" }] } });
    expect((await say(protocol, readerSocket, { t: "call", cid: "c4", since: (keepersMay as { since: string }).since, calls: [{ name: "relabel", args: { id: "task-0000", label: "Mine" } }] }))[0]).toMatchObject({ t: "refused", cid: "c4", reason: "invalid" });
    // The same act on the answer it was offered on lands.
    const [fresh] = await say(protocol, readerSocket, { t: "ask", cid: "m2", q: { q: "may", asks: [{ act: "relabel", record: "task-0000" }] } });
    expect((await say(protocol, readerSocket, { t: "call", cid: "c5", since: (fresh as { since: string }).since, calls: [{ name: "relabel", args: { id: "task-0000", label: "Mine" } }] })).at(-1)).toMatchObject({ t: "ack", cid: "c5" });
  });

  it("previews a gesture and finds words only as the seat is served them", async () => {
    // A second passes between asks: each is answered on its own, never as the rate.
    let at = 0;
    const protocol = protocolOver(ledger(makePort()), { now: () => (at += 2_000) });
    const socket = page(reader);
    await say(protocol, socket, hello);
    const [preview] = await say(protocol, socket, { t: "preview", cid: "p", calls: [{ name: "relabel", args: { id: "task-0000", label: "Renamed" } }] });
    expect(preview).toMatchObject({ t: "answer", cid: "p", q: "preview", ok: true });
    expect(JSON.stringify(preview)).not.toContain("secret");
    const [found] = await say(protocol, socket, { t: "ask", cid: "f", q: { q: "find", words: "Vault" } });
    const [nothing] = await say(protocol, socket, { t: "ask", cid: "f", q: { q: "find", words: "Zzyzx" } });
    expect(JSON.stringify(found).replaceAll("Vault", "<w>").replaceAll("vault", "<w>")).toBe(JSON.stringify(nothing).replaceAll("Zzyzx", "<w>").replaceAll("zzyzx", "<w>"));
    const [history] = await say(protocol, socket, { t: "ask", cid: "h", q: { q: "history", limit: 5 } });
    expect(history, JSON.stringify(history)).toMatchObject({ t: "answer", cid: "h", q: "history", ok: true });
    expect(JSON.stringify(history)).not.toContain("Vault code");
  });

  it("closes every window and resets the page when its seat changes mid-connection, and tells the old windows nothing more", async () => {
    const store = ledger(makePort());
    const seats = new Map<string, Principal>([["s1", keeper]]);
    const protocol = protocolOver(store, { seatOf: (key) => seats.get(key) });
    const socket = page("s1");
    const other = page(keeper);
    await say(protocol, socket, hello);
    await say(protocol, other, hello);
    const opened = windows(await say(protocol, socket, { t: "open", wid: "tasks", window: tasks(200) }))[0]!;
    expect(opened.count.count).toBe(TASKS);
    // Signed in again as the reader: the change it would be told is not sent, and nothing is said as it lands; the page is reset at its next word.
    seats.set("s1", reader);
    const from = socket.said.length;
    await say(protocol, other, { t: "call", cid: "c", calls: [{ name: "relabel", args: { id: "task-0001", label: "Closed and renamed" } }] });
    expect(socket.said.slice(from)).toEqual([]);
    expect(await say(protocol, socket, { t: "close", wid: "nothing" })).toEqual([{ t: "reset", sentence: expect.any(String) }]);
    // Opened afresh, it is answered as the reader.
    const again = windows(await say(protocol, socket, { t: "open", wid: "tasks", window: tasks(200) }))[0]!;
    expect(again.count.count).toBe(TASKS / 2);
    expect(again.entered.some((node) => node.id === "task-0001")).toBe(false);

    // A change seen on its next message instead: reset, and the message not answered for the old seat.
    seats.set("s1", keeper);
    expect(await say(protocol, socket, { t: "ask", cid: "q", q: { q: "count", kind: "secret" } })).toEqual([{ t: "reset", sentence: expect.any(String) }, { t: "answer", cid: "q", ok: false, reason: "refused", sentence: expect.any(String) }]);
    // A seat the host no longer knows closes the socket.
    seats.delete("s1");
    await say(protocol, socket, { t: "ask", cid: "q", q: { q: "count", kind: "task" } });
    expect(socket.said.at(-1)).toMatchObject({ t: "error", reopen: true });
    expect(socket.closedWith).toBe(4000);
  });

  it("keeps nobody's place on the server: a protocol made again says resubscribe, and a page that opens its windows again is sent what changed meanwhile", async () => {
    const store = ledger(makePort());
    const first = protocolOver(store);
    const socket = page(reader);
    await say(first, socket, hello);
    const opened = windows(await say(first, socket, { t: "open", wid: "tasks", window: tasks(10) }))[0]!;
    const moreOpened = windows(await say(first, socket, { t: "more", wid: "tasks", after: opened.cursor }))[0]!;
    // The host sleeps: the protocol, its door and every window are gone. What the socket kept is its state.
    first.close();
    const kept = JSON.parse(JSON.stringify({ seat: socket.seat, via: socket.via, windows: socket.windows }));
    expect(kept).toEqual({ seat: reader, via: "page", windows: 1 });
    // Meanwhile, the keeper closes a task the reader drew and relabels one.
    const keeperAct = (name: string, args: Record<string, unknown>) => {
      const done = store.applyAll([{ name, args }], { author: keeper });
      if (!done.ok) throw done.error;
    };
    keeperAct("close-task", { id: "task-0004" });
    keeperAct("relabel", { id: "task-0006", label: "Relabeled while asleep" });

    const woken = protocolOver(store);
    const back: Page = Object.assign(page(kept.seat), { windows: kept.windows });
    woken.wake([back]);
    expect(back.said).toEqual([{ t: "resubscribe" }]);
    // A message before it reopens is not taken for a socket that holds windows here.
    expect(await say(woken, back, { t: "more", wid: "tasks", after: moreOpened.cursor })).toEqual([{ t: "closed", wid: "tasks", reason: "invalid", sentence: expect.any(String) }]);
    // It opens each part again as it held it.
    const caught = windows(await say(woken, back, { t: "open", wid: "tasks", window: tasks(10), held: { from: opened.asOf, ids: opened.order } }))[0]!;
    expect(caught.left).toEqual(["task-0004"]);
    expect(caught.entered.map((node) => node.id)).toEqual(["task-0020"]);
    expect(caught.changed.find((node) => node.id === "task-0006")).toMatchObject({ label: "Relabeled while asleep" });
    const part = windows(await say(woken, back, { t: "open", wid: "tasks", part: 1, window: { ...tasks(10), after: opened.cursor }, held: { from: moreOpened.asOf, ids: moreOpened.order } }))[0]!;
    expect(part.part).toBe(1);
    expect(part.entered).toEqual([]);
    // And it is told from here on, as before.
    const from = back.said.length;
    keeperAct("relabel", { id: "task-0008", label: "Told after waking" });
    expect(windows(back.said.slice(from))[0]).toMatchObject({ wid: "tasks", part: 0, changed: [{ id: "task-0008", label: "Told after waking" }] });

    // A socket the woken protocol meets first by its own message is told too, once.
    const other = Object.assign(page(reader), { windows: 1 as const });
    const said = await say(woken, other, { t: "ask", cid: "q", q: { q: "count", kind: "task" } });
    expect(said.map((one) => one.t)).toEqual(["resubscribe", "answer"]);
    expect((await say(woken, other, { t: "ask", cid: "q", q: { q: "count", kind: "task" } })).map((one) => one.t)).toEqual(["answer"]);
  });

  it("holds a socket to the app's limits on windows and asks, and closes one that keeps asking past them", async () => {
    let at = 1_000_000;
    const protocol = protocolOver(ledger(makePort()), { limits: { windowsPerSocket: 3, windowOpensPerSecond: 5 }, now: () => at });
    const socket = page(reader);
    await say(protocol, socket, hello);
    const kinds = ["task", "task", "task"];
    for (const [n, kind] of kinds.entries()) expect((await say(protocol, socket, { t: "open", wid: `w${n}`, window: { window: "list", kind, limit: 5 + n } }))[0]).toMatchObject({ t: "window" });
    expect((await say(protocol, socket, { t: "open", wid: "w3", window: tasks(9) }))[0]).toMatchObject({ t: "closed", wid: "w3", reason: "limit" });
    // Closing one makes room.
    await say(protocol, socket, { t: "close", wid: "w0" });
    at += 1_000;
    expect((await say(protocol, socket, { t: "open", wid: "w3", window: tasks(9) }))[0]).toMatchObject({ t: "window", wid: "w3" });
    // Opens a second: the sixth in one second is refused.
    at += 1_000;
    const answers: string[] = [];
    for (let n = 0; n < 6; n++) answers.push((await say(protocol, socket, { t: "ask", cid: `q${n}`, q: { q: "count", kind: "task" } }))[0]!.t === "answer" && (socket.said.at(-1) as { ok: boolean }).ok ? "ok" : "refused");
    expect(answers).toEqual(["ok", "ok", "ok", "ok", "ok", "refused"]);
    // Asking past them on and on closes the socket.
    for (let n = 0; n < 80 && socket.closedWith === undefined; n++) await say(protocol, socket, { t: "ask", cid: "q", q: { q: "count", kind: "task" } });
    expect(socket.closedWith).toBe(1013);
  });

  it("opens one part of a list again without letting go of the others, and refuses a part of another list", async () => {
    const store = ledger(makePort());
    const protocol = protocolOver(store);
    const socket = page(reader);
    const keeperSocket = page(keeper);
    await say(protocol, socket, hello);
    await say(protocol, keeperSocket, hello);
    const first = windows(await say(protocol, socket, { t: "open", wid: "tasks", window: tasks(10) }))[0]!;
    const second = windows(await say(protocol, socket, { t: "more", wid: "tasks", after: first.cursor }))[0]!;
    // Part 0 opened again, alone: part 1 is still told.
    await say(protocol, socket, { t: "open", wid: "tasks", part: 0, window: tasks(10), held: { from: first.asOf, ids: first.order } });
    const from = socket.said.length;
    await say(protocol, keeperSocket, { t: "call", cid: "k", calls: [{ name: "relabel", args: { id: second.order![0], label: "Told on part one" } }] });
    expect(windows(socket.said.slice(from))[0]).toMatchObject({ wid: "tasks", part: 1, changed: [{ id: second.order![0], label: "Told on part one" }] });
    expect((await say(protocol, socket, { t: "open", wid: "tasks", part: 2, window: { window: "list", kind: "secret", limit: 10 } }))[0]).toMatchObject({ t: "closed", reason: "invalid" });
    // Closed whole, nothing of it is held open on the store.
    const open = portWindows(store).openWindows;
    await say(protocol, socket, { t: "close", wid: "tasks" });
    expect(portWindows(store).openWindows).toBeLessThan(open);
  });

  it("knows a socket by the host's id for it, so a host that hands a fresh peer for each message keeps one connection", async () => {
    const store = ledger(makePort());
    const protocol = protocolOver(store);
    const kept = { seat: reader, via: "page", socket: "socket-1" } as { seat: Principal; via: string; socket: string; windows?: 1; seatKey?: string };
    const said: WindowedServerMessage[] = [];
    // A Durable Object's way: each message, a peer made again from the attachment, whose writes it keeps.
    const fresh = (): Page => Object.assign(page(kept.seat), kept, { said, send: (text: string) => void said.push(JSON.parse(text)) });
    const turn = async (message: unknown) => {
      const peer = fresh();
      await protocol.receive(peer, JSON.stringify(message));
      Object.assign(kept, { windows: peer.windows, seatKey: peer.seatKey });
    };
    await turn(hello);
    await turn({ t: "open", wid: "tasks", window: tasks(10) });
    const open = portWindows(store).openWindows;
    for (let n = 0; n < 20; n++) await turn({ t: "ask", cid: `q${n}`, q: { q: "count", kind: "task" } });
    expect(said.filter((one) => one.t === "resubscribe")).toEqual([]);
    expect(portWindows(store).openWindows).toBe(open);
    // A change reaches the socket through the latest peer.
    const keeperSocket = page(keeper);
    await say(protocol, keeperSocket, hello);
    await say(protocol, keeperSocket, { t: "call", cid: "k", calls: [{ name: "relabel", args: { id: "task-0000", label: "Seen by the fresh peer" } }] });
    expect(windows(said).at(-1)).toMatchObject({ changed: [{ id: "task-0000", label: "Seen by the fresh peer" }] });
    protocol.gone(fresh());
    expect(portWindows(store).openWindows).toBeLessThan(open);
  });

  it("resets a page whose seat changed while the host slept before it opens its windows again", async () => {
    const store = ledger(makePort());
    const seats = new Map<string, Principal>([["s1", keeper]]);
    const first = protocolOver(store, { seatOf: (key) => seats.get(key) });
    const socket = page("s1");
    await say(first, socket, hello);
    await say(first, socket, { t: "open", wid: "tasks", window: tasks(10) });
    first.close();
    seats.set("s1", reader);
    const woken = protocolOver(store, { seatOf: (key) => seats.get(key) });
    const back: Page = Object.assign(page("s1"), { windows: socket.windows, seatKey: socket.seatKey });
    woken.wake([back]);
    expect(back.said.map((one) => one.t)).toEqual(["reset", "resubscribe"]);
  });

  it("closes what a socket held when a hello again is turned away", async () => {
    const store = ledger(makePort());
    const protocol = protocolOver(store);
    const socket = page(reader);
    await say(protocol, socket, hello);
    await say(protocol, socket, { t: "open", wid: "tasks", window: tasks(10) });
    const open = portWindows(store).openWindows;
    expect((await say(protocol, socket, { t: "hello", windows: 2 }))[0]).toMatchObject({ t: "error" });
    expect(portWindows(store).openWindows).toBeLessThan(open);
  });

  it("names a record the host shows the seat whole in the ack of the act that made it", async () => {
    const protocol = protocolOver(ledger(makePort()), { heldKindsOf: (seat) => (seat.id === keeper.id ? ["draft"] : []) });
    const socket = page(keeper);
    await say(protocol, socket, hello);
    const answered = await say(protocol, socket, { t: "call", cid: "d", calls: [{ name: "add-draft", args: { label: "A draft" } }] });
    expect(answered.at(-1), JSON.stringify(answered)).toMatchObject({ t: "ack", made: [expect.stringMatching(/^draft/)] });
  });

  it("asks a page reopening more windows than a second's opens to wait, and never closes it for that", async () => {
    let at = 0;
    const store = ledger(makePort());
    const first = protocolOver(store, { now: () => at });
    const socket = page(reader);
    await say(first, socket, hello);
    const held: WindowSaid[] = [];
    for (let n = 0; n < 48; n++) {
      if (n % 20 === 0) at += 1_000;
      held.push(windows(await say(first, socket, { t: "open", wid: `w${n}`, window: { window: "record", id: `task-${String(n * 2).padStart(4, "0")}`, neighbors: 1 } }))[0]!);
    }
    first.close();
    const woken = protocolOver(store, { now: () => at });
    const back: Page = Object.assign(page(reader), { windows: socket.windows });
    woken.wake([back]);
    at += 1_000;
    const refused: WindowedServerMessage[] = [];
    for (let round = 0; round < 4; round++) {
      for (const [n, window] of held.entries()) {
        const said = await say(woken, back, { t: "open", wid: `w${n}`, window: { window: "record", id: `task-${String(n * 2).padStart(4, "0")}`, neighbors: 1 }, held: { from: window.asOf, ids: window.entered.map((node) => node.id) } });
        if (said[0]?.t === "closed") refused.push(said[0]);
      }
    }
    expect(refused.length).toBeGreaterThan(0);
    expect(refused.every((one) => (one as { retryAfter?: number }).retryAfter === 1_000)).toBe(true);
    expect(back.closedWith).toBeUndefined();
  });

  it("reads only the fields of an ask the door names, and refuses a malformed message without answering anything of the app", async () => {
    const protocol = protocolOver(ledger(makePort()));
    const socket = page(reader);
    await say(protocol, socket, hello);
    // An ask naming a seat is answered as the socket's own seat.
    const [window] = windows(await say(protocol, socket, { t: "open", wid: "tasks", window: { ...tasks(200), seat: keeper, as: keeper }, seat: keeper }));
    expect(window!.count.count).toBe(TASKS / 2);
    expect((await say(protocol, socket, { t: "open", wid: "x".repeat(65), window: tasks() }))[0]).toMatchObject({ t: "error" });
    expect((await say(protocol, socket, { t: "open", wid: "a", window: { window: "lanes" } }))[0]).toMatchObject({ t: "closed", reason: "invalid" });
    expect((await say(protocol, socket, { t: "call", cid: "c", calls: "everything" }))[0]).toMatchObject({ t: "refused", reason: "invalid" });
    expect((await say(protocol, socket, { t: "undo", cid: "u", batches: [] }))[0]).toMatchObject({ t: "refused", reason: "invalid" });
    await protocol.receive(socket, "not json");
    expect(socket.said.at(-1)).toMatchObject({ t: "error" });
  });
});

describe("what the protocol reads of the store", () => {
  it("reaches no count of every record and no word of when a kind last moved but through the door", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const source = readFileSync(resolve(here, "../../src/live/port-protocol.ts"), "utf8");
    for (const raw of ["countKind", "movedSince", "listPage", "openWindow(", "openRecordWindow", "countSeen"]) expect(source.includes(raw), raw).toBe(false);
  });
});
