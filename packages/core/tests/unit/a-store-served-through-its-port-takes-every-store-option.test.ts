import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type Operation, type Principal, type StoreOptions } from "../../src/index.js";
import { memoryPort } from "../../src/storage/memory.js";
import { MODULES_KEY } from "../../src/storage/kept.js";
import { openPortStore, type PortStore, type PortStoreOptions } from "../../src/storage/port-store.js";
import type { WindowUpdate } from "../../src/storage/port-windows.js";
import { passedStoreOptions, STORE_OPTION_ROUTES } from "../../src/storage/port-store-options.js";
import "../../src/publishing.js";
import { portWindows } from "../../src/storage/windows.js";
import { keptAuthorsApartKey } from "../../src/seen.js";
import { sha256Hex } from "../../src/sha256.js";

/*
 * A STORE SERVED THROUGH ITS PORT TAKES EVERY STORE OPTION (Graview HQ
 * feature:f-port-store-options). An act on the port runs on a store the size
 * of its working set; every option a host hands the memory store reaches
 * that store too, named once in `STORE_OPTION_ROUTES`: passed, the port's
 * own, judged by the port against the whole app, or refused when it is handed. The map is typed over every key of
 * `StoreOptions`, so a field added to the store and named nowhere fails the
 * build; and each option the port passes is handed here, and found on the
 * store an act runs on.
 */

const installation = declareInstallation({ roles: ["keeper", "member", "reader"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const van = defineNode("van", { fields: z.object({ label: z.string().min(1) }), plural: "Vans" });
const schema = createSchema([task, van, ...installation.kinds]);
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
const addVan = defineMutation("add-van", {
  title: "Add a van",
  creates: ["van"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "van"), kind: "van", label: args.label } as never);
  },
});
const policy = installation.withPolicy({ grants: [{ roles: ["member"], mutations: ["add-task", "add-van"] }, { roles: ["keeper"], mutations: "*" }] });
const modules = { ...installation.modules, fleet: { kinds: ["van"], mutations: ["add-van"] } };
const app = defineApp({ name: "household", schema, mutations: [addTask, addVan, ...installation.mutations] as never, policy, modules });

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const rea: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const NOW = "2026-12-24T10:00:00.000Z";

const open = (options: Omit<PortStoreOptions<AnySchema>, "port" | "app"> = {}, port = memoryPort()): PortStore<AnySchema> =>
  openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, ...options });

/** The store an act on the port runs on, as it is opened over an empty working set. */
const actStore = (port: PortStore<AnySchema>): Record<string, unknown> =>
  (port as unknown as { storeOver(set: unknown, head: number, ids: undefined, bound: Record<string, string>): Store<AnySchema> }).storeOver({ snapshot: { nodes: [], edges: [] }, creators: {} }, 0, undefined, {}) as unknown as Record<string, unknown>;

type Passed = { [K in keyof StoreOptions<AnySchema>]-?: (typeof STORE_OPTION_ROUTES)[K] extends "passed" ? K : never }[keyof StoreOptions<AnySchema>];

const fn = <T>(made: T): T => made;
const seatMarks = fn((me: string) => `mark-${me}`);
const mayAttach = fn(() => true);
const seatNow = fn((seat: Principal) => seat);
const refusesLinkTo = fn(() => undefined);
const batchIds = fn((kind: "batch" | "undo") => `${kind}:host`);
const now = fn(() => NOW);
const sightClock = fn(() => Date.parse(NOW));
const ids = fn(() => "op:host");
const invariantOptions = { today: "2026-12-24" };
const principal: Principal = { kind: "human", id: "user:host-reader", roles: [] };
const intelligence = [{ name: "helper", kind: "llm" as const, may: ["add-task"] }];

/**
 * EACH OPTION THE PORT PASSES, the value handed and what it is on the store
 * an act runs on. Typed over every passed key: one the map passes and this
 * table leaves out fails the build here too.
 */
const REACHES: { readonly [K in Passed]-?: { readonly given: NonNullable<StoreOptions<AnySchema>[K]>; readonly on: (store: Record<string, unknown>) => unknown; readonly is?: unknown } } = {
  ids: { given: ids, on: (store) => store.nextId },
  batchIds: { given: batchIds, on: (store) => store.mintBatch },
  now: { given: now, on: (store) => store.now },
  sightClock: { given: sightClock, on: (store) => store.wall },
  validate: { given: false, on: (store) => store.validate },
  invariantOptions: { given: invariantOptions, on: (store) => store.invariantOptions },
  fanOut: { given: 7, on: (store) => store.fanOut },
  timeZone: { given: "Europe/Paris", on: (store) => store.timeZone },
  appTimeZone: { given: "Asia/Tokyo", on: (store) => store.appTimeZone },
  publishing: { given: { mode: "on-publish", working: ["member", "keeper"] }, on: (store) => store.publishing },
  tidying: { given: { autoAcceptAt: 3 }, on: (store) => store.tidying },
  workflows: { given: { keep: { title: "Keep the list", when: [], steps: [] } }, on: (store) => store.workflows },
  seatNow: { given: seatNow, on: (store) => store.seatNow },
  votes: { given: { advisory: "visitors" }, on: (store) => store.votes },
  authorsApartKey: { given: "host-key", on: (store) => keptAuthorsApartKey(store), is: sha256Hex("graview:someone\u0000host-key") },
  knownSeats: { given: ["user:acct_known1"], on: (store) => store.knownSeats },
  modules: { given: modules, on: (store) => store.declaredModules },
  enabledModules: { given: ["people"], on: (store) => store.startingModules },
  chat: { given: false, on: (store) => store.chat },
  readOnly: { given: true, on: (store) => store.readOnly },
  talk: { given: { visitors: "limited" }, on: (store) => store.talk, is: { visitors: "limited" } },
  mayAttach: { given: mayAttach, on: (store) => store.mayAttach },
  seatMarks: { given: seatMarks, on: (store) => store.seatMarks },
  refusesLinkTo: { given: refusesLinkTo, on: (store) => store.refusesLinkTo },
  intelligence: { given: intelligence, on: (store) => store.intelligence },
  principal: { given: principal, on: (store) => store.by },
  pastEvery: { given: 9, on: (store) => store.pastEvery },
};

describe("every store option", () => {
  it("is named once as passed, the port's own, judged by the port, or refused", () => {
    const routes = Object.entries(STORE_OPTION_ROUTES);
    expect(routes.every(([, route]) => ["passed", "the port's", "judged by the port", "refused"].includes(route))).toBe(true);
    // Every option the port passes is one this file hands and finds.
    expect(routes.filter(([, route]) => route === "passed").map(([key]) => key).sort()).toEqual(Object.keys(REACHES).sort());
  });

  it("the port's own are never taken from the host", () => {
    const passed = passedStoreOptions({ schema: {} as AnySchema, log: [], snapshot: { nodes: [], edges: [] }, epochs: [], horizon: 4, policy: { grants: [] } } as never);
    expect(passed).toEqual({});
  });
});

describe("each option the port passes", () => {
  it.each(Object.keys(REACHES) as Passed[])("%s reaches the store an act runs on", (key) => {
    const { given, on, is } = REACHES[key];
    const store = actStore(open({ [key]: given } as never));
    if (is === undefined) expect(on(store)).toBe(given);
    else expect(on(store)).toEqual(is);
  });
});

describe("each option the port judges or refuses", () => {
  it("takes limits, and holds no store an act runs on to them, which is only the act's working set", () => {
    const port = open({ limits: { records: 10 } });
    expect(port.limitsUsage().limits.records).toBe(10);
    expect(passedStoreOptions({ limits: { records: 10 } })).toEqual({});
  });

  it("refuses a host's links judged by a server, which a port's store is", () => {
    expect(() => open({ hostLinksJudgedByServer: true })).toThrow(/served to others/);
  });
});

describe("what a passed option does on the port", () => {
  it("talk: the host's rooms are folded in, and a message posted is listed to a member", () => {
    const port = open({ talk: true });
    const posted = port.apply({ name: "post-message", args: { room: "everyone", body: "Van is booked" } }, { author: sam });
    expect(posted.ok).toBe(true);
    expect(port.listPage(sam, { kind: "message", limit: 10 }).items.map((one) => (one as { body?: string }).body)).toEqual(["Van is booked"]);
  });

  it("chat: false takes the rooms' acts away", () => {
    const port = open({ talk: true, chat: false });
    const posted = port.apply({ name: "post-message", args: { room: "everyone", body: "Van is booked" } }, { author: sam });
    expect(posted.ok).toBe(false);
  });

  it("readOnly: no act is taken, by anybody", () => {
    const port = open({ readOnly: true });
    const added = port.apply({ name: "add-task", args: { label: "Mend the gate" } }, { author: sam });
    expect(added.ok).toBe(false);
    expect(port.head).toBe(0);
  });

  it("intelligence: an agent is held to what it was declared able to do", () => {
    const port = open({ intelligence: [{ name: "helper", kind: "llm", may: ["add-task"] }] });
    const agent: Principal = { kind: "agent", id: "helper", roles: ["member"] };
    expect(port.apply({ name: "add-task", args: { label: "Mend the gate" } }, { author: agent }).ok).toBe(true);
    const refused = port.apply({ name: "add-van", args: { label: "Golf" } }, { author: agent });
    expect(refused.ok).toBe(false);
    expect(!refused.ok && refused.error.message).toMatch(/may not/);
  });

  it("publishing: a working role acts and reads; a reader is refused rather than served the head", () => {
    const port = open({ publishing: { mode: "on-publish", working: ["member", "keeper"] } });
    expect(port.apply({ name: "add-task", args: { label: "Mend the gate" } }, { author: sam }).ok).toBe(true);
    expect(port.listPage(sam, { kind: "task", limit: 10 }).items).toHaveLength(1);
    expect(() => port.listPage(rea, { kind: "task", limit: 10 })).toThrow(/served what was published/);
    expect(() => port.countSeen(rea, "task")).toThrow(/served what was published/);
    expect(() => portWindows(port).openWindow(rea, { kind: "task", limit: 10 })).toThrow(/served what was published/);
    expect(() => port.seesRecord(rea, port.node(port.listPage(sam, { kind: "task", limit: 1 }).items[0]!.id)!)).toThrow(/served what was published/);
    expect(port.apply({ name: "add-task", args: { label: "A reader's task" } }, { author: rea }).ok).toBe(false);
  });

  it("modules: a kind whose module is off is kept from every seat and its acts refused, then served again once the log turns it on", () => {
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, modules, now: () => NOW });
    const port = open({ modules, enabledModules: ["people"] });
    // Made while the module was on, then the log turns it off.
    const made = memory.apply({ name: "add-van", args: { label: "Golf" } }, { author: sam }).ops;
    const off = memory.setEnabledModules(["people"])!;
    port.commitOps([...made, off] as Operation[]);
    expect(port.listPage(sam, { kind: "van", limit: 10 }).items).toEqual([]);
    expect(port.seesRecord(sam, port.node(made[0]!.writes[0]!)!)).toBe(false);
    expect(port.apply({ name: "add-van", args: { label: "Polo" } }, { author: sam }).ok).toBe(false);
    expect(port.apply({ name: "add-task", args: { label: "Mend the gate" } }, { author: sam }).ok).toBe(true);
    // Turned on again by the log: the kind is listed, and its act runs.
    const memoryTask = memory.apply({ name: "add-task", args: { label: "Mend the gate" } }, { author: sam }).ops;
    expect(memoryTask[0]!.seq).toBe(port.head - 1);
    const on = memory.setEnabledModules(undefined)!;
    port.commitOps([on]);
    expect(port.listPage(sam, { kind: "van", limit: 10 }).items.map((one) => one.id)).toEqual([made[0]!.writes[0]]);
    expect(port.apply({ name: "add-van", args: { label: "Polo" } }, { author: sam }).ok).toBe(true);
  });

  it("modules: a kind turned off is kept from a seat's reads as the memory store keeps it, and an open window is told", () => {
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, modules, now: () => NOW });
    const kept = memoryPort();
    const port = open({ modules }, kept);
    const made = [...memory.apply({ name: "add-van", args: { label: "Golf" } }, { author: sam }).ops, ...memory.apply({ name: "add-task", args: { label: "Mend the gate" } }, { author: sam }).ops];
    port.commitOps(made as Operation[]);
    const told: WindowUpdate[] = [];
    portWindows(port).onWindow((update) => told.push(update));
    const window = portWindows(port).openWindow(sam, { kind: "van", limit: 10 });
    expect(window.page.items).toHaveLength(1);
    port.commitOps([memory.setEnabledModules(["people"])!]);
    // The window is told the van left, and counted again.
    expect(told.map((update) => [update.window, update.left, update.count.count])).toEqual([[window.id, [made[0]!.writes[0]], 0]]);
    // A record of a kind still on is served as the memory store serves it, from a seat from whom a kind is kept: who made and touched it is not said.
    expect(port.listPage(sam, { kind: "task", limit: 10 }).items).toEqual(memory.seenBy(sam).graph.nodesOfKind("task" as never));
    // A store opened again on the same port reads the set the log last said in one get.
    const reopened = open({ modules }, kept);
    const before = reopened.rows.read;
    expect(reopened.listPage(sam, { kind: "van", limit: 10 }).items).toEqual([]);
    expect(reopened.rows.read - before).toBeLessThan(5);
  });

  it("modules: a port written before the set was kept under its key reads it from its log", () => {
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, modules, now: () => NOW });
    const kept = memoryPort();
    const made = memory.apply({ name: "add-van", args: { label: "Golf" } }, { author: sam }).ops;
    open({ modules }, kept).commitOps([...made, memory.setEnabledModules(["people"])!] as Operation[]);
    // As an earlier version wrote it: the ops in the log, and no key.
    kept.batch([{ delete: MODULES_KEY }], { head: 2 });
    const reopened = open({ modules }, kept);
    expect(reopened.listPage(sam, { kind: "van", limit: 10 }).items).toEqual([]);
    expect(reopened.apply({ name: "add-van", args: { label: "Polo" } }, { author: sam }).ok).toBe(false);
  });
});
