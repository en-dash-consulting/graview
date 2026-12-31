import { DatabaseSync } from "node:sqlite";
import { createSchema, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type Operation, type Principal } from "@graview/core";
import { memoryPort, openPortStore, sqlitePort, type PortStore, type StoragePort } from "@graview/core/storage";
import type { AppLimitsTier } from "@graview/core/limits";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BUSY_CODE, openWindowed, portLiveProtocol, WindowCache, WindowedRefusal, type LiveSocketLike, type PortLiveProtocol, type PortPeer, type WindowedRemote, type WindowHandle } from "../../src/index.js";
import { SEAT_LOST_CODE } from "../../src/live/sockets.js";

/*
 * A WINDOWED PAGE HOLDS ONLY WHAT ITS SEAT SEES, AND MAKES EACH ACT ONCE
 * (Graview HQ feature:f-page-opens-on-windows, piece 7). `openWindowed` is
 * the page's half of an app opened a piece at a time: a socket that says
 * `windows: 1`, and a `WindowCache` that holds each window open and each
 * record once. Played against `portLiveProtocol` over the memory port and
 * the SQLite port, through a host that carries every message down a socket
 * as a real one would, can sleep and wake, and can lose an answer. Three
 * seats: a keeper who sees every task and secret, a reader who sees open
 * tasks only, and the visitor every signed-out reader shares.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]) }), plural: "Tasks" });
const secret = defineNode("secret", { fields: z.object({ label: z.string().min(1) }), plural: "Secrets" });
const schema = createSchema([task, secret]);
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
const app = defineApp({ name: "ledger", schema, mutations: [addTasks, addTask, addSecret, relabel, closeTask] as never, policy: policy as never });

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

function ledger(port: StoragePort): PortStore<AnySchema> {
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
  const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW });
  const act = (name: string, args: Record<string, unknown>) => store.commitOps(memory.apply({ name, args }, { author: SYSTEM }).ops as Operation[]);
  act("add-tasks", { count: TASKS, from: 0 });
  act("add-secret", { id: "secret-vault", label: "Vault code" });
  act("add-secret", { id: "secret-payroll", label: "Payroll" });
  return store;
}

/**
 * A HOST, AS A DURABLE OBJECT OR `graview preview` WOULD BE ONE: each
 * socket a peer that keeps its state, messages carried each way in order
 * and a turn later, a seat read from the host's key on every message. It
 * can sleep and wake (a protocol made again, told `wake`), and lose the
 * answer to an act on its way back.
 */
class Host {
  protocol: PortLiveProtocol<AnySchema>;
  readonly seats = new Map<string, Principal>();
  readonly peers = new Set<PortPeer & { closedWith?: number }>();
  /** Every message sent down any socket, as it was sent. */
  readonly sent: { readonly to: string; readonly message: Record<string, unknown> }[] = [];
  /** Every message a page sent up its socket, as it was sent. */
  readonly received: Record<string, unknown>[] = [];
  /** Loses the next ack on its way back, and drops the socket it was for. */
  loseNextAck = false;
  /** What the protocol is told a host's hook threw: thrown into the test unless a test says otherwise. */
  protocolError: (error: unknown) => void = (error) => {
    throw error;
  };
  constructor(
    readonly store: PortStore<AnySchema>,
    readonly limits: AppLimitsTier = {},
  ) {
    this.protocol = this.make();
  }
  private make(): PortLiveProtocol<AnySchema> {
    return portLiveProtocol({ store: this.store, seatOf: (key) => this.seats.get(key), cursorKey: KEY, cursorScope: "ledger", limits: this.limits, now: () => Date.now(), onError: (error) => this.protocolError(error) });
  }
  /** The host sleeps: nothing of the protocol is kept but each socket's own state, and it wakes. */
  sleepAndWake(): void {
    this.protocol.close();
    this.protocol = this.make();
    this.protocol.wake(this.peers);
  }
  /** A socket factory for a page whose seat the host knows as `key`. */
  socketFor(key: string): (url: string) => LiveSocketLike {
    return () => {
      let open = true;
      let receiving = Promise.resolve();
      const socket: LiveSocketLike = {
        readyState: 0,
        onopen: null,
        onmessage: null,
        onclose: null,
        onerror: null,
        send: (text) => {
          if (!open) return;
          this.received.push(JSON.parse(text));
          receiving = receiving.then(() => new Promise<void>((done) => setTimeout(() => void this.protocol.receive(peer, text).then(() => done(), () => done()), 0)));
        },
        close: (code = 1000) => drop(code),
      };
      const drop = (code: number) => {
        if (!open) return;
        open = false;
        this.peers.delete(peer);
        this.protocol.gone(peer);
        setTimeout(() => socket.onclose?.({ code, reason: "" }), 0);
      };
      const peer: PortPeer & { closedWith?: number } = {
        ...this.protocol.open(key, "page"),
        send: (text) => {
          if (!open) return;
          const message = JSON.parse(text) as Record<string, unknown>;
          this.sent.push({ to: key, message });
          if (message["t"] === "ack" && this.loseNextAck) {
            this.loseNextAck = false;
            drop(1006);
            return;
          }
          setTimeout(() => open && socket.onmessage?.({ data: text }), 0);
        },
        close: (code) => {
          peer.closedWith = code;
          drop(code ?? 1000);
        },
      };
      this.peers.add(peer);
      setTimeout(() => {
        (socket as { readyState: number }).readyState = 1;
        socket.onopen?.({});
      }, 0);
      return socket;
    };
  }
  /** A page seated as `seat`, known to the host as `key`. */
  page(key: string, seat: Principal, options: { readonly idleMs?: number; readonly idleWindows?: number } = {}): WindowedRemote {
    this.seats.set(key, seat);
    return openWindowed({ url: "http://ledger.test", socket: this.socketFor(key), backoff: () => 5, idleMs: options.idleMs ?? 0, idleWindows: options.idleWindows ?? 16, onError: (sentence) => { throw new Error(sentence); } });
  }
}

/** Runs the clock on until `ready` holds, a little at a time. */
async function until(ready: () => boolean, most = 20_000): Promise<void> {
  for (let spent = 0; spent <= most; spent += 10) {
    if (ready()) return;
    await vi.advanceTimersByTimeAsync(10);
  }
  throw new Error("It never settled.");
}
const answered = (handle: WindowHandle) => () => !handle.state().loading && !handle.state().loadingMore;
const online = (page: WindowedRemote) => () => page.status() === "online";
/** A promise's answer, the clock run on until it settles. */
async function settled<T>(promise: Promise<T>): Promise<{ readonly value?: T; readonly error?: unknown }> {
  let out: { value?: T; error?: unknown } | undefined;
  promise.then((value) => (out = { value }), (error: unknown) => (out = { error }));
  await until(() => out !== undefined);
  return out!;
}
const labels = (handle: WindowHandle) => handle.state().items.map((node) => (node as { label?: string }).label);

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] }));
afterEach(() => vi.useRealTimers());

describe.each(PORTS)("a windowed page, through %s", (_, makePort) => {
  it("holds each seat's own tasks and no record of a kind it does not see, and lets go of a task the keeper closes out of the reader's sight", async () => {
    const host = new Host(ledger(makePort()));
    const kay = host.page("kay", keeper);
    const rea = host.page("rea", reader);
    const guest = host.page("guest", visitor);
    const openTasks: Record<string, WindowHandle> = {};
    for (const [name, page] of [["kay", kay], ["rea", rea], ["guest", guest]] as const) {
      openTasks[name] = page.open({ window: "list", kind: "task", limit: 10 });
      await until(answered(openTasks[name]!));
    }
    expect(openTasks["kay"]!.state().count).toMatchObject({ count: TASKS, exact: true });
    for (const name of ["rea", "guest"]) {
      expect(openTasks[name]!.state().count).toMatchObject({ count: TASKS / 2, exact: true });
      expect(openTasks[name]!.state().items.every((node) => (node as { status?: string }).status === "open")).toBe(true);
    }
    // A kind the reader does not see, and a record of it asked by id, hold nothing.
    const secrets = rea.open({ window: "list", kind: "secret", limit: 10 });
    const vault = rea.open({ window: "record", id: "secret-vault", neighbors: 4 });
    await until(() => answered(secrets)() && answered(vault)());
    expect(secrets.state()).toMatchObject({ items: [], count: { count: 0, exact: true } });
    expect(vault.state()).toMatchObject({ items: [], missing: true });
    expect(rea.cache.ids().some((id) => id.startsWith("secret-"))).toBe(false);
    const keeperSecrets = kay.open({ window: "list", kind: "secret", limit: 10 });
    await until(answered(keeperSecrets));
    expect(keeperSecrets.state().items.map((node) => node.id).sort()).toEqual(["secret-payroll", "secret-vault"]);

    // The keeper closes the reader's first open task: it leaves the reader's and the visitor's window and cache, and each is told.
    const first = openTasks["rea"]!.state().items[0]!.id;
    const purged: string[] = [];
    rea.cache.subscribe((change) => purged.push(...change.purged));
    expect((await settled(kay.send([{ name: "close-task", args: { id: first } }]))).value).toMatchObject({ batch: expect.stringMatching(/^served:named:/) });
    await until(() => !rea.cache.has(first) && !guest.cache.has(first));
    expect(openTasks["rea"]!.state().items.map((node) => node.id)).not.toContain(first);
    expect(openTasks["guest"]!.state().items.map((node) => node.id)).not.toContain(first);
    expect(purged).toContain(first);
    expect(rea.record(first)).toBeUndefined();
    // The keeper still holds it, closed.
    await until(() => (kay.record(first) as { status?: string } | undefined)?.status === "closed");
    for (const page of [kay, rea, guest]) page.close();
  });

  it("pages a list on with more, and lets go of every record once nothing reads the window", async () => {
    const host = new Host(ledger(makePort()));
    const rea = host.page("rea", reader, { idleMs: 0, idleWindows: 0 });
    const list = rea.open({ window: "list", kind: "task", limit: 10 });
    await until(answered(list));
    expect(list.state().cursor).toBeTypeOf("string");
    expect(list.more()).toBe(true);
    // Asked once: a second press while it is on its way asks nothing.
    expect(list.more()).toBe(false);
    await until(answered(list));
    expect(list.state().items).toHaveLength(20);
    expect(new Set(list.state().items.map((node) => node.id)).size).toBe(20);
    // A second reader of the same ask shares the window.
    const again = rea.open({ window: "list", kind: "task", limit: 10 });
    expect(again.wid).toBe(list.wid);
    expect(again.state()).toBe(list.state());
    again.release();
    expect(rea.cache.size().records).toBe(20);
    list.release();
    expect(rea.cache.size()).toMatchObject({ records: 0, windows: 0 });
    rea.close();
  });

  it("lets go of everything when the seat changes, and opens each window afresh as the seat it is now", async () => {
    const host = new Host(ledger(makePort()));
    const page = host.page("tab", keeper);
    const resets: string[] = [];
    // What the page holds the moment it is told, and what each window shows then.
    const atReset: { ids: string[]; secrets: number }[] = [];
    page.onReset((sentence) => {
      resets.push(sentence);
      atReset.push({ ids: page.cache.ids(), secrets: secrets.state().items.length });
    });
    const secrets = page.open({ window: "list", kind: "secret", limit: 10 });
    const tasks = page.open({ window: "list", kind: "task", limit: 200 });
    await until(() => answered(secrets)() && answered(tasks)());
    expect(secrets.state().items).toHaveLength(2);
    expect(tasks.state().items).toHaveLength(TASKS);
    // The keeper's role is taken away: the host says seats may have changed.
    host.seats.set("tab", reader);
    host.protocol.rebound(host.peers);
    await until(() => resets.length > 0);
    // Nothing the keeper was served is held for the reader, even before the windows answer again.
    expect(atReset).toEqual([{ ids: [], secrets: 0 }]);
    await until(() => answered(secrets)() && answered(tasks)());
    expect(secrets.state()).toMatchObject({ items: [], count: { count: 0 } });
    expect(tasks.state().items).toHaveLength(TASKS / 2);
    expect(page.cache.ids().some((id) => id.startsWith("secret-"))).toBe(false);
    page.close();
  });

  it("lets go of everything when the host no longer knows the socket's seat, and opens afresh on a new socket", async () => {
    const host = new Host(ledger(makePort()));
    const page = host.page("tab", keeper);
    const secrets = page.open({ window: "list", kind: "secret", limit: 10 });
    await until(answered(secrets));
    expect(secrets.state().items).toHaveLength(2);
    host.seats.delete("tab");
    host.protocol.rebound(host.peers);
    await until(() => page.cache.ids().length === 0);
    expect([...host.sent].reverse().find((one) => one.message["t"] === "error")?.message).toMatchObject({ reopen: true });
    // Signed in again as the reader: the new socket's windows are the reader's.
    host.seats.set("tab", reader);
    await until(() => answered(secrets)() && page.status() === "online");
    expect(secrets.state()).toMatchObject({ items: [], count: { count: 0 } });
    expect(SEAT_LOST_CODE).toBe(4000);
    page.close();
  });

  it("lets go of everything when it is welcomed back as another seat on a new socket, as a new sign-in would", async () => {
    const host = new Host(ledger(makePort()));
    const page = host.page("tab", keeper);
    const atReset: string[][] = [];
    page.onReset(() => atReset.push(page.cache.ids()));
    const secrets = page.open({ window: "list", kind: "secret", limit: 10 });
    await until(answered(secrets));
    expect(secrets.state().items).toHaveLength(2);
    // Signed in again as someone else while the socket was down: the new socket's seat is the reader's.
    host.seats.set("tab", reader);
    for (const peer of [...host.peers]) peer.close?.(1006);
    await until(() => atReset.length > 0);
    expect(atReset).toEqual([[]]);
    await until(() => answered(secrets)() && page.status() === "online");
    expect(secrets.state()).toMatchObject({ items: [], count: { count: 0 } });
    expect(page.cache.ids().some((id) => id.startsWith("secret-"))).toBe(false);
    page.close();
  });

  it("makes no change a page sent before it heard its seat changed, and takes changes again once it is welcomed as the seat it is now", async () => {
    const store = ledger(makePort());
    const host = new Host(store);
    host.seats.set("tab", keeper);
    const peer = { ...host.protocol.open("tab", "page"), said: [] as Record<string, unknown>[], send(text: string) { this.said.push(JSON.parse(text)); } };
    await host.protocol.receive(peer, JSON.stringify({ t: "hello", windows: 1 }));
    await host.protocol.receive(peer, JSON.stringify({ t: "open", wid: "a", window: { window: "list", kind: "task", limit: 5 } }));
    host.seats.set("tab", reader);
    const head = store.head;
    // Two changes sent as the keeper, before the page hears the reset.
    await host.protocol.receive(peer, JSON.stringify({ t: "call", cid: "a", batch: "batch:tab:1", calls: [{ name: "relabel", args: { id: "task-0000", label: "First" } }] }));
    await host.protocol.receive(peer, JSON.stringify({ t: "call", cid: "b", batch: "batch:tab:2", calls: [{ name: "relabel", args: { id: "task-0000", label: "Second" } }] }));
    expect(peer.said.slice(2).map((one) => [one["t"], one["cid"], one["reason"]])).toEqual([
      ["reset", undefined, undefined],
      ["refused", "a", "unavailable"],
      ["refused", "b", "unavailable"],
    ]);
    expect(store.head).toBe(head);
    // Said hello again, as the reader: its changes are made.
    await host.protocol.receive(peer, JSON.stringify({ t: "hello", windows: 1 }));
    await host.protocol.receive(peer, JSON.stringify({ t: "call", cid: "c", batch: "batch:tab:3", calls: [{ name: "relabel", args: { id: "task-0000", label: "As the reader" } }] }));
    expect(peer.said.at(-1)).toMatchObject({ t: "ack", cid: "c" });
    // And a page told of the reset says hello again by itself, and acts as the reader after it.
    const page = host.page("tab2", keeper);
    const list = page.open({ window: "list", kind: "task", limit: 5 });
    await until(answered(list));
    host.seats.set("tab2", reader);
    host.protocol.rebound(host.peers);
    await until(() => answered(list)() && page.status() === "online" && list.state().count?.count === TASKS / 2);
    expect((await settled(page.send([{ name: "relabel", args: { id: "task-0002", label: "Reader's word" } }]))).value).toMatchObject({ batch: expect.any(String) });
    page.close();
  });

  it("makes no change sent before a reset after the host wakes, even where the page opened a window as the new seat before it heard", async () => {
    const store = ledger(makePort());
    const host = new Host(store);
    host.seats.set("tab", keeper);
    const peer = { ...host.protocol.open("tab", "page"), said: [] as Record<string, unknown>[], send(text: string) { this.said.push(JSON.parse(text)); } };
    await host.protocol.receive(peer, JSON.stringify({ t: "hello", windows: 1 }));
    await host.protocol.receive(peer, JSON.stringify({ t: "open", wid: "a", window: { window: "list", kind: "task", limit: 5 } }));
    host.seats.set("tab", reader);
    const head = store.head;
    await host.protocol.receive(peer, JSON.stringify({ t: "open", wid: "b", window: { window: "list", kind: "task", limit: 5 } }));
    await host.protocol.receive(peer, JSON.stringify({ t: "open", wid: "c", window: { window: "list", kind: "task", limit: 5 } }));
    // The host sleeps with the socket's state kept, and a change the page sent before it heard the reset arrives.
    host.protocol.close();
    host.protocol = portLiveProtocol({ store, seatOf: (key) => host.seats.get(key), cursorKey: KEY, cursorScope: "ledger", now: () => Date.now() });
    host.protocol.wake([peer]);
    await host.protocol.receive(peer, JSON.stringify({ t: "call", cid: "late", batch: "batch:tab:9", calls: [{ name: "relabel", args: { id: "task-0000", label: "Late" } }] }));
    expect(peer.said.at(-1)).toMatchObject({ t: "refused", cid: "late", reason: "unavailable" });
    expect(store.head).toBe(head);
  });

  it("opens its socket again when the hello it says after a reset is not welcomed, and acts as the seat it is now", async () => {
    const host = new Host(ledger(makePort()));
    host.protocolError = () => {};
    host.seats.set("tab", keeper);
    const page = openWindowed({ url: "http://ledger.test", socket: host.socketFor("tab"), backoff: () => 5, idleMs: 0, onError: () => {} });
    const list = page.open({ window: "list", kind: "task", limit: 10 });
    await until(answered(list));
    host.seats.set("tab", reader);
    // The host cannot tell who the socket is once, as the page says hello again.
    const get = host.seats.get.bind(host.seats);
    let failed = 0;
    host.seats.get = (key) => {
      if (failed === 0 && host.sent.some((one) => one.message["t"] === "reset")) {
        failed++;
        throw new Error("The sign-in is being refreshed.");
      }
      return get(key);
    };
    host.protocol.rebound(host.peers);
    await until(() => failed === 1);
    await until(() => page.status() === "online" && answered(list)() && list.state().count?.count === TASKS / 2);
    expect((await settled(page.send([{ name: "relabel", args: { id: "task-0002", label: "After the refresh" } }]))).value).toMatchObject({ batch: expect.any(String) });
    page.close();
  });

  it("asks a list opened from a place that is lost again from its start, once", async () => {
    const opened: unknown[] = [];
    const cache = new WindowCache({ open: (_wid, window) => void opened.push(window), more: () => {}, close: () => {} }, { idleMs: 0 });
    const handle = cache.open({ window: "list", kind: "task", limit: 5, after: "somewhere" });
    cache.heard({ t: "window", wid: handle.wid, part: 0, lost: true, asOf: 1, entered: [], changed: [], left: [] } as never);
    expect(opened).toEqual([
      { window: "list", kind: "task", limit: 5, after: "somewhere" },
      { window: "list", kind: "task", limit: 5 },
    ]);
  });

  it("holds a next page asked across a wake as the part it is, and answers questions asked across one", async () => {
    const host = new Host(ledger(makePort()), { asksPerSecond: 1 });
    const rea = host.page("rea", reader);
    const list = rea.open({ window: "list", kind: "task", limit: 10 });
    await until(answered(list));
    host.sleepAndWake();
    expect(list.more()).toBe(true);
    const counts = [rea.ask({ q: "count", kind: "task" }), rea.ask({ q: "count", kind: "task" }), rea.ask({ q: "count", kind: "secret" })];
    const answers = await Promise.all(counts.map((one) => settled(one)));
    await until(answered(list));
    expect(list.state().closed).toBeUndefined();
    expect(list.state().items).toHaveLength(20);
    expect(answers.map((one) => (one.value as { count: { count: number } } | undefined)?.count.count)).toEqual([TASKS / 2, TASKS / 2, 0]);
    rea.close();
  });

  it("opens every window again when the host wakes knowing none, catching up on what changed while it slept", async () => {
    const store = ledger(makePort());
    const host = new Host(store);
    const rea = host.page("rea", reader);
    const list = rea.open({ window: "list", kind: "task", limit: 10 });
    await until(answered(list));
    expect(list.more()).toBe(true);
    await until(answered(list));
    const record = rea.open({ window: "record", id: list.state().items[0]!.id, neighbors: 4 });
    await until(answered(record));
    const [one, two] = list.state().items.map((node) => node.id);
    const twelfth = list.state().items[11]!.id;
    host.protocol.close();
    // While it slept: one task relabeled, one closed out of the reader's sight, one in the second page relabeled.
    store.applyAll([{ name: "relabel", args: { id: one!, label: "Renamed while asleep" } }], { author: keeper });
    store.applyAll([{ name: "close-task", args: { id: two! } }], { author: keeper });
    store.applyAll([{ name: "relabel", args: { id: twelfth, label: "Also renamed" } }], { author: keeper });
    const before = host.sent.length;
    host.sleepAndWake();
    await until(() => answered(list)() && answered(record)() && host.sent.slice(before).some((sent) => sent.message["t"] === "resubscribe"));
    await until(() => !rea.cache.has(two!));
    expect(rea.record(one!)).toMatchObject({ label: "Renamed while asleep" });
    expect(rea.record(twelfth)).toMatchObject({ label: "Also renamed" });
    expect(record.state().record).toMatchObject({ id: one, label: "Renamed while asleep" });
    expect(list.state().items.map((node) => node.id)).not.toContain(two);
    // Caught up from what it held, not sent whole: the first page's answer after the wake names only what changed.
    const caught = host.sent.slice(before).filter((sent) => sent.message["t"] === "window" && sent.message["wid"] === list.wid && sent.message["part"] === 0);
    expect(caught.length).toBeGreaterThan(0);
    expect((caught[0]!.message["changed"] as { id: string }[]).map((node) => node.id)).toContain(one);
    expect((caught[0]!.message["entered"] as unknown[]).length).toBeLessThan(10);
    rea.close();
  });

  it("paces its reopens to the welcome's opens a second, so the server never closes one or the socket", async () => {
    const host = new Host(ledger(makePort()), { windowOpensPerSecond: 2 });
    const rea = host.page("rea", reader);
    await until(online(rea));
    expect(rea.limits()).toMatchObject({ windowOpensPerSecond: 2 });
    const handles = [
      rea.open({ window: "list", kind: "task", limit: 5 }),
      rea.open({ window: "list", kind: "task", limit: 6 }),
      rea.open({ window: "list", kind: "task", limit: 7 }),
      rea.open({ window: "list", kind: "secret", limit: 5 }),
      rea.open({ window: "record", id: "task-0000", neighbors: 2 }),
      rea.open({ window: "record", id: "task-0002", neighbors: 2 }),
    ];
    await until(() => handles.every((handle) => answered(handle)()));
    const before = host.sent.length;
    host.sleepAndWake();
    await until(() => host.sent.slice(before).some((sent) => sent.message["t"] === "resubscribe"));
    await until(() => handles.every((handle) => answered(handle)()));
    expect(handles.map((handle) => handle.state().closed)).toEqual(handles.map(() => undefined));
    expect(host.sent.filter((sent) => sent.message["t"] === "closed")).toEqual([]);
    expect([...host.peers].map((peer) => peer.closedWith)).toEqual([undefined]);
    expect(handles[0]!.state().items).toHaveLength(5);
    expect(BUSY_CODE).toBe(1013);
    rea.close();
  });

  it("keeps what a window held while the app's limits refuse it again, and holds it once they let it in", async () => {
    const host = new Host(ledger(makePort()), { windowOpensPerSecond: 1 });
    const rea = host.page("rea", reader);
    const handles = [rea.open({ window: "list", kind: "task", limit: 5 }), rea.open({ window: "list", kind: "task", limit: 6 }), rea.open({ window: "list", kind: "task", limit: 7 })];
    await until(() => handles.every((handle) => answered(handle)()));
    const held = handles.map((handle) => handle.state().items.map((node) => node.id));
    // Asked past the rate by a page that does not wait: the server refuses each over it, and the page asks again after the wait it names.
    host.sleepAndWake();
    for (const handle of handles) host.protocol.receive([...host.peers][0]!, JSON.stringify({ t: "open", wid: handle.wid, window: handle.state().asked, held: { from: handle.state().asOf, ids: handle.state().items.map((node) => node.id) } }));
    await until(() => host.sent.some((sent) => sent.message["t"] === "closed" && sent.message["reason"] === "limit"));
    // Refused, it still holds what it drew.
    expect(handles.map((handle) => handle.state().items.map((node) => node.id))).toEqual(held);
    await until(() => handles.every((handle) => answered(handle)()), 30_000);
    expect(handles.map((handle) => handle.state().closed)).toEqual([undefined, undefined, undefined]);
    expect(handles.map((handle) => handle.state().items.map((node) => node.id))).toEqual(held);
    expect([...host.peers].map((peer) => peer.closedWith)).toEqual([undefined]);
    rea.close();
  });

  it("makes an act sent again after its answer was lost once, and answers it as it was made", async () => {
    const store = ledger(makePort());
    const host = new Host(store);
    const kay = host.page("kay", keeper);
    const list = kay.open({ window: "list", kind: "task", limit: 200 });
    await until(answered(list));
    host.loseNextAck = true;
    const sent = await settled(kay.send([{ name: "add-task", args: { label: "Only once" } }]));
    expect(sent.error).toBeUndefined();
    expect(sent.value!.made).toHaveLength(1);
    // The batch the page named, made its own.
    expect(sent.value!.batch).toMatch(/^served:named:[0-9a-f]{32}$/);
    // Asked twice, made once.
    const calls = host.sent.filter((one) => one.message["t"] === "ack");
    expect(calls).toHaveLength(2);
    await until(() => list.state().items.some((node) => (node as { label?: string }).label === "Only once"));
    expect(labels(list).filter((label) => label === "Only once")).toHaveLength(1);
    expect(store.countSeen(keeper, "task").count).toBe(TASKS + 1);
    kay.close();
  });

  it("keeps a page's batch names its seat's own, and refuses one named as no page names a batch", async () => {
    const store = ledger(makePort());
    const host = new Host(store);
    const kay = host.page("kay", keeper);
    const acked = await settled(kay.send([{ name: "relabel", args: { id: "task-0000", label: "Kay's" } }]));
    const batch = acked.value!.batch!;
    const name = host.received.find((one) => one["t"] === "call")!["batch"] as string;
    expect(name).toMatch(/^batch:[0-9a-z]+:\d+$/);
    host.seats.set("rea", reader);
    const peer = { ...host.protocol.open("rea", "page"), said: [] as Record<string, unknown>[], send(text: string) { this.said.push(JSON.parse(text)); } };
    await host.protocol.receive(peer, JSON.stringify({ t: "hello", windows: 1 }));
    // The batch the keeper's change landed in, and one named as no page names a batch: refused, and nothing made.
    await host.protocol.receive(peer, JSON.stringify({ t: "call", cid: "x", batch, calls: [{ name: "relabel", args: { id: "task-0000", label: "Not mine" } }] }));
    await host.protocol.receive(peer, JSON.stringify({ t: "call", cid: "y", batch: "migration:v2", calls: [{ name: "relabel", args: { id: "task-0000", label: "Not mine" } }] }));
    expect(peer.said.slice(1)).toEqual([
      { t: "refused", cid: "x", reason: "invalid", sentence: expect.stringMatching(/batch:<tag>:<n>/) },
      { t: "refused", cid: "y", reason: "invalid", sentence: expect.stringMatching(/batch:<tag>:<n>/) },
    ]);
    expect(store.recordOf("task-0000")?.node).toMatchObject({ label: "Kay's" });
    // The name the keeper's page gave is the reader's to give too: its own batch, answered as any other, and the keeper's left as it was.
    await host.protocol.receive(peer, JSON.stringify({ t: "call", cid: "z", batch: name, calls: [{ name: "relabel", args: { id: "task-0002", label: "Rea's" } }] }));
    expect(peer.said.at(-1)).toMatchObject({ t: "ack", cid: "z", batch: expect.stringMatching(/^served:named:/) });
    expect(peer.said.at(-1)!["batch"]).not.toBe(batch);
    expect(store.recordOf("task-0002")?.node).toMatchObject({ label: "Rea's" });
    expect(store.namedBatch(name, keeper)?.ops.map((op) => op.batch)).toEqual([batch]);
    // And the port refuses a batch its seat made already.
    const again = store.applyAll([{ name: "relabel", args: { id: "task-0000", label: "Twice" } }], { author: keeper, batch: name });
    expect(again.ok).toBe(false);
    kay.close();
  });

  it("refuses what is sent while the server cannot be reached, and says so", async () => {
    const host = new Host(ledger(makePort()));
    const kay = host.page("kay", keeper);
    await until(online(kay));
    let sent: Promise<unknown> | undefined;
    kay.onStatus((status) => {
      if (status !== "offline") return;
      sent = kay.send([{ name: "add-task", args: { label: "Offline" } }]);
      sent.catch(() => undefined);
    });
    for (const peer of [...host.peers]) peer.close?.(1006);
    await until(() => sent !== undefined);
    const said = await settled(sent!);
    expect(said.error).toBeInstanceOf(WindowedRefusal);
    expect((said.error as WindowedRefusal).reason).toBe("unavailable");
    await until(online(kay));
    expect(host.sent.filter((one) => one.message["t"] === "ack")).toEqual([]);
    kay.close();
  });
});
