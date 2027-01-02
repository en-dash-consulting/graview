import { DatabaseSync } from "node:sqlite";
import { createSchema, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type Operation, type Principal } from "@graview/core";
import { memoryPort, openPortStore, sqlitePort, type PortStore, type StoragePort } from "@graview/core/storage";
import { describe, expect, it } from "vitest";
import { portLiveProtocol, WINDOWS_WIRE, type PortLiveProtocolOptions, type PortPeer, type WindowedServerMessage, type WindowSaid } from "../../src/index.js";

/*
 * A LIST WINDOW NARROWED BY A FIELD AND PUT IN ORDER, OVER THE LIVE SOCKET
 * (Graview HQ feature:f-page-opens-on-windows): a page opens a list with
 * `where` and `order` as `useKind` asks them, pages it on with `more`, asks
 * its count narrowed alike, and is told on commit what moved into, out of
 * and within it. Built on the ledger of the live-socket test
 * (a-page-on-windows-is-served-only-what-its-seat-sees-over-the-live-socket).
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

describe.each(PORTS)("a list window narrowed and put in order over the live socket, through %s", (_, makePort) => {
  it("opens a narrowed and ordered list, pages it on, counts it narrowed, and tells it what a commit moved within it", async () => {
    const store = ledger(makePort());
    const protocol = protocolOver(store);
    const socket = page(keeper);
    await say(protocol, socket, hello);
    const ask = { window: "list", kind: "task", limit: 5, where: { status: "open" }, order: "-label" };
    const first = windows(await say(protocol, socket, { t: "open", wid: "open", window: ask }))[0]!;
    const open = Array.from({ length: TASKS / 2 }, (_, n) => `Task ${n * 2}`).sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
    expect(first.entered.map((node) => (node as { label?: string }).label)).toEqual(open.slice(0, 5));
    expect(first.count).toMatchObject({ count: TASKS / 2, exact: true });
    expect(first.order).toEqual(first.entered.map((node) => node.id));
    const second = windows(await say(protocol, socket, { t: "more", wid: "open", after: first.cursor }))[0]!;
    expect(second.entered.map((node) => (node as { label?: string }).label)).toEqual(open.slice(5, 10));
    // A part of another ask is refused: a part is a page of the same list.
    const other = await say(protocol, socket, { t: "open", wid: "open", part: 2, window: { ...ask, order: "label" } });
    expect(other[0]).toMatchObject({ t: "closed", reason: "invalid" });
    const [count] = await say(protocol, socket, { t: "ask", cid: "n", q: { q: "count", kind: "task", where: { status: "closed" } } });
    expect(count).toMatchObject({ t: "answer", q: "count", ok: true, count: { count: TASKS / 2, exact: true } });
    const [refused] = await say(protocol, socket, { t: "ask", cid: "n", q: { q: "count", kind: "task", where: { nope: "closed" } } });
    expect(refused).toMatchObject({ t: "answer", ok: false, reason: "invalid", sentence: expect.stringMatching(/no field or relation "nope"/) });

    // A task relabelled to sort first moves within the window; the page is told its order.
    const watch = page(keeper);
    await say(protocol, watch, hello);
    const held = windows(await say(protocol, watch, { t: "open", wid: "w", window: { ...ask, limit: 200 } }))[0]!;
    const last = held.order!.at(-1)!;
    const told = windows(await say(protocol, watch, { t: "call", cid: "c", calls: [{ name: "relabel", args: { id: last, label: "Zzz first" } }] }));
    expect(told[0]!.order![0]).toBe(last);
    expect(told[0]!.changed.map((node) => node.id)).toEqual([last]);
    // Closed, it leaves.
    const closed = windows(await say(protocol, watch, { t: "call", cid: "d", calls: [{ name: "close-task", args: { id: last } }] }));
    expect(closed[0]!.left).toEqual([last]);
    expect(closed[0]!.count).toMatchObject({ count: TASKS / 2 - 1 });
  });

  it("answers a page question narrowed and ordered, and a reader's ask of a kind it sees none of as one of a kind that does not exist", async () => {
    const protocol = protocolOver(ledger(makePort()));
    const socket = page(reader);
    await say(protocol, socket, hello);
    const [answer] = await say(protocol, socket, { t: "ask", cid: "p", q: { q: "page", window: { window: "list", kind: "task", limit: 3, where: { status: ["open", "closed"] }, order: "-label" } } });
    expect(answer).toMatchObject({ t: "answer", q: "page", ok: true, count: { count: TASKS / 2, exact: true } });
    expect((answer as { items: { status: string }[] }).items.every((node) => node.status === "open")).toBe(true);
    const hidden = await say(protocol, socket, { t: "open", wid: "x", window: { window: "list", kind: "secret", limit: 10, where: { label: "Vault code" }, order: "label" } });
    const absent = await say(protocol, socket, { t: "open", wid: "x", window: { window: "list", kind: "nothing-like-it", limit: 10, where: { label: "Vault code" }, order: "label" } });
    expect(hidden.map(shape)).toEqual(absent.map(shape));
  });
});
