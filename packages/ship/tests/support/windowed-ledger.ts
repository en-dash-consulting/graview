import { createSchema, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type Operation, type Principal } from "@graview/core";
import { memoryPort, openPortStore, sqlitePort, type PortStore, type StoragePort } from "@graview/core/storage";
import type { AppLimitsTier } from "@graview/core/limits";
import { vi } from "vitest";
import { openWindowed, portLiveProtocol, type LiveSocketLike, type PortLiveProtocol, type PortPeer, type WindowedRemote, type WindowHandle } from "../../src/runtime.js";

/*
 * A LEDGER SERVED THROUGH ITS STORAGE PORT, ON WINDOWS, AND A HOST THAT
 * CARRIES IT DOWN SOCKETS (Graview HQ feature:f-page-opens-on-windows):
 * what the windowed page's tests and its reads' tests play against. Three
 * seats: a keeper who sees every task and secret, a reader who sees open
 * tasks only, and the visitor every signed-out reader shares.
 */

/* Reached at run time, not imported: a test drawn under jsdom cannot bundle a `node:` builtin. */
const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");

export const task = defineNode("task", { fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]) }), plural: "Tasks" });
export const secret = defineNode("secret", { fields: z.object({ label: z.string().min(1) }), plural: "Secrets" });
export const schema = createSchema([task, secret]);
export const addTasks = defineMutation("add-tasks", {
  title: "Add tasks",
  creates: ["task"],
  input: z.object({ count: z.number().int(), from: z.number().int() }),
  apply(ctx, args) {
    for (let at = args.from; at < args.from + args.count; at++) ctx.addNode({ id: `task-${String(at).padStart(4, "0")}`, kind: "task", label: `Task ${at}`, status: at % 2 === 0 ? "open" : "closed" } as never);
  },
});
export const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label, status: "open" } as never);
  },
});
export const addSecret = defineMutation("add-secret", {
  title: "Add a secret",
  creates: ["secret"],
  input: z.object({ id: z.string().optional(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id ?? ctx.freshId(args.label, "secret"), kind: "secret", label: args.label } as never);
  },
});
export const relabel = defineMutation("relabel", {
  title: "Relabel",
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
export const closeTask = defineMutation("close-task", {
  title: "Close",
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: "closed" } as never);
  },
});
export const policy = {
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
export const app = defineApp({ name: "ledger", schema, mutations: [addTasks, addTask, addSecret, relabel, closeTask] as never, policy: policy as never });

export const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
export const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
export const visitor: Principal = { kind: "human", id: "anonymous", name: "Visitor", roles: ["reader"], shared: true };
export const SYSTEM: Principal = { kind: "system" };
export const NOW = "2026-12-30T10:00:00.000Z";
export const TASKS = 60;
export const KEY = "a cursor key a host keeps and never sends, long enough";

export const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

export function ledger(port: StoragePort): PortStore<AnySchema> {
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
export class Host {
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
export async function until(ready: () => boolean, most = 20_000): Promise<void> {
  for (let spent = 0; spent <= most; spent += 10) {
    if (ready()) return;
    await vi.advanceTimersByTimeAsync(10);
  }
  throw new Error("It never settled.");
}
export const answered = (handle: WindowHandle) => () => !handle.state().loading && !handle.state().loadingMore;
export const online = (page: WindowedRemote) => () => page.status() === "online";
/** A promise's answer, the clock run on until it settles. */
export async function settled<T>(promise: Promise<T>): Promise<{ readonly value?: T; readonly error?: unknown }> {
  let out: { value?: T; error?: unknown } | undefined;
  promise.then((value) => (out = { value }), (error: unknown) => (out = { error }));
  await until(() => out !== undefined);
  return out!;
}
