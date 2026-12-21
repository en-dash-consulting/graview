import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { Store, type AnySchema, type GraviewApp, type Operation, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { memoryPort, openPortStore, sqlitePort, type Cursor, type PortStore, type StoragePort, type WindowUpdate } from "@graview/core/storage";
import { largeAppDocument, largeAppLog } from "../scripts/lib/large-app.mjs";
import { compare, NOW, seats, TODAY } from "./large-apps/oracle.js";

/*
 * THE TRACER BULLET AT THE EDGES OF SIGHT (Graview HQ
 * feature:f-tracer-bullet-one-kind-at-a-million): the large app bent the
 * ways a seat's sight turns on something the plain app never reaches —
 * one sight that names its own and a relation, a person set aside, a seat
 * bound to a person, a field naming a record the seat may not see, a seat
 * bounded by another's sight, a working set too small for a page, a record
 * that changes kind, a link added twice, a read cut by its budget, and a
 * window whose seat is unbound under it — each answered through the port as
 * the memory store answers it.
 */
const RECORDS = 400;
const SEATS = seats();

const ADMIN = { kind: "human", id: "seat-admin" } as const;
const SYSTEM = { kind: "system" } as const;

interface Bent {
  readonly memory: Store<AnySchema>;
  readonly port: PortStore<AnySchema>;
  readonly app: GraviewApp<AnySchema>;
  readonly log: readonly Operation[];
}

/** The large app, its document and log bent, folded into memory and committed through a port. */
function bent({
  document,
  ops = () => [],
  port = memoryPort(),
  workingSetBytes,
}: {
  readonly document?: (doc: ReturnType<typeof largeAppDocument>) => void;
  readonly ops?: (log: readonly Operation[]) => readonly Partial<Operation>[];
  readonly port?: StoragePort;
  readonly workingSetBytes?: number;
} = {}): Bent {
  const doc = largeAppDocument();
  document?.(doc);
  const compiled = compileDocument(doc);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app as GraviewApp<AnySchema>;
  const log = largeAppLog({ records: RECORDS, ops: RECORDS + 100 }) as Operation[];
  for (const extra of ops(log)) {
    const seq = log.length;
    log.push({ id: `bent${seq}`, seq, batch: `batch:bent:${seq}`, mutation: null, reads: [], writes: [], primitives: [], at: "2026-06-01T00:00:00.000Z", intent: "bent", author: SYSTEM, ...extra } as Operation);
  }
  const options = (first: number) => {
    let n = first;
    return { now: () => NOW, sightClock: () => Date.parse(NOW), ids: () => `op${++n}`, invariantOptions: { today: TODAY } };
  };
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), ...options(1e6), log: structuredClone(log) });
  const kept = openPortStore<AnySchema>({ port, app, ...options(1e6), ...(workingSetBytes ? { workingSetBytes } : {}) });
  for (let at = 0; at < log.length; at += 500) kept.commitOps(log.slice(at, at + 500));
  return { memory, port: kept, app, log };
}

/** Every record of a kind a seat is served through the port, page after page, and the first page's count. */
function throughThePort(port: PortStore<AnySchema>, seat: Principal, kind: string, limit = 25) {
  const items: unknown[] = [];
  let after: Cursor | undefined;
  let first: ReturnType<PortStore<AnySchema>["listPage"]> | undefined;
  let pages = 0;
  do {
    const page = port.listPage(seat, { kind, limit, ...(after ? { after } : {}) });
    first ??= page;
    items.push(...page.items);
    after = page.cursor;
  } while (after && ++pages < 1_000);
  return { items, count: first!.count, led: first!.led };
}

/** Where a seat's records of a kind through the port part from the memory store's, said; undefined when they agree. */
function differs(stores: Bent, seat: Principal, kind: string, { count = true } = {}): string | undefined {
  const whole = stores.memory.seenBy(seat).graph.nodesOfKind(kind as never) as unknown as readonly unknown[];
  const read = throughThePort(stores.port, seat, kind);
  const said = compare(read.items, whole);
  if (said) return `${kind} (${read.led}): ${said}`;
  if (count && (read.count.count !== whole.length || !read.count.exact)) return `${kind} (${read.led}): counted ${JSON.stringify(read.count)}, the memory store serves ${whole.length}`;
  return undefined;
}

const patch = (id: string, after: Record<string, unknown>, author: Principal | typeof SYSTEM = ADMIN as never): Partial<Operation> => ({ author: author as never, primitives: [{ op: "patch-node", id, before: {}, after } as never], writes: [id] });

/** A project the reader is not shown: one not published. */
const unpublishedIn = (log: readonly Operation[]): string => {
  const projects = new Map<string, Record<string, unknown>>();
  for (const op of log)
    for (const one of op.primitives as readonly Record<string, any>[]) {
      if (one["op"] === "add-node" && one["node"].kind === "project") projects.set(one["node"].id, { ...one["node"] });
      if (one["op"] === "patch-node" && projects.has(one["id"])) Object.assign(projects.get(one["id"])!, one["after"]);
    }
  return [...projects.values()].find((project) => project["published"] !== true)!["id"] as string;
};

describe("the port store at the edges of sight", () => {
  it("reads one sight that names both its own and a relation as the relation alone, as the memory store does", () => {
    const stores = bent({
      document: (doc) => {
        const sees = (doc as { policy: { sees: Record<string, unknown>[] } }).policy.sees;
        const kept = sees.filter((sight) => !((sight["kinds"] as string[])[0] === "task" && (sight["roles"] as string[])[0] === "staff"));
        sees.splice(0, sees.length, ...kept, { roles: ["staff"], kinds: ["task"], own: true, via: "assignees" });
      },
    });
    for (const name of ["staffA", "staffB", "agentA"]) expect(differs(stores, SEATS[name]!, "task"), name).toBeUndefined();
  });

  it("joins a seat whose person is set aside to nothing through its links", () => {
    const stores = bent({ ops: () => [patch("m_0", { $archived: true }), patch("m_2", { $archived: true })] });
    expect(differs(stores, SEATS["staffA"]!, "task")).toBeUndefined();
    expect(differs(stores, SEATS["staffA"]!, "comment")).toBeUndefined();
    expect(differs(stores, SEATS["guest"]!, "pass")).toBeUndefined();
  });

  it("serves a person bound to a seat without the seat, says who touched a record as the person, and clears a field naming a record the seat may not see", () => {
    let unpublished = "";
    const account = { kind: "human", id: "acct-bound", roles: ["staff"] } as const;
    const stores = bent({
      ops: (log) => {
        unpublished = unpublishedIn(log);
        return [
          { author: SYSTEM as never, primitives: [{ op: "add-node", node: { id: "m_bound", kind: "member", name: "Bound Person", $seat: "acct-bound" } } as never], writes: ["m_bound"] },
          { author: account as never, primitives: [{ op: "add-node", node: { id: "t_bound", kind: "task", title: "Made by the bound seat", status: "todo", notes: unpublished } } as never, { op: "add-edge", edge: { kind: "assignees", from: "t_bound", to: "m_0" } } as never], writes: ["t_bound"] },
        ];
      },
    });
    expect(unpublished).not.toBe("");
    for (const name of ["admin", "staffA", "staffB", "reader"]) for (const kind of ["member", "task"]) expect(differs(stores, SEATS[name]!, kind), `${name}, ${kind}`).toBeUndefined();
    // The bound seat itself: its own person and what it made.
    expect(differs(stores, account as Principal, "member"), "the bound seat, member").toBeUndefined();
    // But for one difference, on the safe side: the memory store says back a field the seat wrote itself though it names what the seat may not see; the port, which does not keep who wrote each field, clears it.
    const mine = throughThePort(stores.port, account as Principal, "task").items as Record<string, unknown>[];
    const memory = (stores.memory.seenBy(account as Principal).graph.nodesOfKind("task" as never) as unknown as Record<string, unknown>[]).map((node) => (node["id"] === "t_bound" ? Object.fromEntries(Object.entries(node).filter(([field]) => field !== "notes")) : node));
    expect(compare(mine, memory)).toBeUndefined();
    expect(mine.find((node) => node["id"] === "t_bound")).not.toHaveProperty("notes");
  });

  it("withholds a record whose required field names one the seat may not see, and leaves it out of every count", () => {
    const made = { kind: "human", id: "m_0", roles: ["staff"] } as const;
    const stores = bent({
      ops: () => [
        // The whole kind's count: a member staff sees whole.
        patch("m_5", { name: "p_0" }),
        // What staff seat A made, and what its links reach.
        { author: made as never, primitives: [{ op: "add-node", node: { id: "t_named_made", kind: "task", title: "Mine", status: "todo" } } as never], writes: ["t_named_made"] },
        // Named by another seat's hand: the memory store says back only what the seat wrote itself.
        patch("t_named_made", { title: "p_0" }),
        { author: ADMIN as never, primitives: [{ op: "add-node", node: { id: "t_named_linked", kind: "task", title: "p_0", status: "todo" } } as never, { op: "add-edge", edge: { kind: "assignees", from: "t_named_linked", to: "m_0" } } as never], writes: ["t_named_linked"] },
        // A record named before it was there: the name is judged once it is.
        patch("m_6", { name: "p_later" }),
        { author: ADMIN as never, primitives: [{ op: "add-node", node: { id: "p_later", kind: "project", name: "Later", published: false } } as never], writes: ["p_later"] },
        // A record named, then taken out; and one taken out, then named: judged as a record of the kind it was.
        { author: ADMIN as never, primitives: [{ op: "add-node", node: { id: "p_gone", kind: "project", name: "Gone", published: false } } as never], writes: ["p_gone"] },
        patch("m_7", { name: "p_gone" }),
        { author: ADMIN as never, primitives: [{ op: "remove-node", node: { id: "p_gone", kind: "project", name: "Gone", published: false } } as never], writes: ["p_gone"] },
        { author: ADMIN as never, primitives: [{ op: "add-node", node: { id: "p_gone_first", kind: "project", name: "Gone first", published: false } } as never], writes: ["p_gone_first"] },
        { author: ADMIN as never, primitives: [{ op: "remove-node", node: { id: "p_gone_first", kind: "project", name: "Gone first", published: false } } as never], writes: ["p_gone_first"] },
        patch("m_8", { name: "p_gone_first" }),
        // A task staff seat A saw through a link, named, then taken out.
        { author: ADMIN as never, primitives: [{ op: "add-node", node: { id: "t_seen_linked", kind: "task", title: "Seen through a link", status: "todo" } } as never, { op: "add-edge", edge: { kind: "assignees", from: "t_seen_linked", to: "m_0" } } as never], writes: ["t_seen_linked"] },
        patch("m_9", { name: "t_seen_linked" }),
        { author: ADMIN as never, primitives: [{ op: "remove-node", node: { id: "t_seen_linked", kind: "task", title: "Seen through a link", status: "todo" } } as never], writes: ["t_seen_linked"] },
      ],
    });
    expect(stores.memory.graph.getNode("p_0" as never)?.["published" as never]).not.toBe(true);
    for (const name of ["admin", "staffA", "staffB", "agentA", "reader"]) for (const kind of ["member", "task"]) expect(differs(stores, SEATS[name]!, kind), `${name}, ${kind}`).toBeUndefined();
  });

  it("never counts a record withheld from the seat, though the budget cuts the count short", () => {
    const stores = bent({ ops: () => [patch("m_5", { name: "p_0" }), patch("m_6", { name: "p_0" }), patch("m_7", { name: "p_0" })] });
    stores.port.budget = 1;
    const served = stores.memory.seenBy(SEATS["staffA"]!).graph.nodesOfKind("member" as never).length;
    const count = stores.port.countSeen(SEATS["staffA"]!, "member");
    expect(count.exact).toBe(false);
    expect(count.count).toBeLessThanOrEqual(served);
  });

  it("keeps from a seat bounded by another's sight every field either keeps", () => {
    const stores = bent();
    const bounded = { ...SEATS["admin"]!, boundBy: SEATS["staffB"]! } as Principal;
    const agent = { kind: "agent", id: "agent:bounded", roles: ["admin"], onBehalfOf: { ...SEATS["admin"]!, boundBy: SEATS["staffA"]! } } as unknown as Principal;
    for (const kind of ["member", "task", "project"]) expect(differs(stores, bounded, kind), kind).toBeUndefined();
    expect(differs(stores, agent, "member")).toBeUndefined();
  });

  it("answers every page whole from a working set smaller than the page", () => {
    const stores = bent({ workingSetBytes: 20_000 });
    for (const name of ["admin", "staffA", "reader"]) for (const kind of ["task", "project", "comment"]) expect(differs(stores, SEATS[name]!, kind), `${name}, ${kind}`).toBeUndefined();
  });

  it("lists a record whose kind changed under its new kind alone", () => {
    const stores = bent({ ops: () => [{ author: SYSTEM as never, primitives: [{ op: "patch-node", id: "g_0", before: { kind: "tag" }, after: { kind: "team", region: "north" } } as never], writes: ["g_0"] }] });
    expect(differs(stores, SEATS["admin"]!, "tag")).toBeUndefined();
    expect(differs(stores, SEATS["admin"]!, "team")).toBeUndefined();
    expect(stores.port.countKind("tag", { reason: "test" }).count).toBe(stores.memory.graph.nodesOfKind("tag" as never).length);
  });

  it("keeps a link added twice once", () => {
    let task = "";
    const stores = bent({
      port: sqlitePort({ database: new DatabaseSync(":memory:") }),
      ops: (log) => {
        const edge = log.flatMap((op) => op.primitives as readonly Record<string, any>[]).find((one) => one["op"] === "add-edge" && one["edge"].kind === "assignees")!["edge"];
        task = edge.from;
        return [{ author: SYSTEM as never, primitives: [{ op: "add-edge", edge } as never], writes: [edge.from, edge.to] }];
      },
    });
    const links = stores.port.edgesOf(task, { reason: "test", limit: 100, direction: "out" }).items;
    expect(links.length).toBe(stores.memory.graph.outEdges(task as never).length);
    expect(differs(stores, SEATS["staffA"]!, "task")).toBeUndefined();
  });

  it("goes on past a run of records the seat is not shown longer than its budget, and reaches every one it is", () => {
    const stores = bent();
    stores.port.budget = 1;
    const reached = throughThePort(stores.port, SEATS["reader"]!, "project", 5);
    expect(compare(reached.items, stores.memory.seenBy(SEATS["reader"]!).graph.nodesOfKind("project" as never))).toBeUndefined();
    expect(reached.count.exact).toBe(false);
  });

  it("tells a window whose seat was unbound under it that its records left, and nothing of a record it no longer sees", () => {
    const stores = bent({ ops: () => [patch("m_5", { $seat: "acct-x" }, SYSTEM)] });
    const seat = { kind: "human", id: "acct-x", roles: ["staff"] } as Principal;
    const told: WindowUpdate[] = [];
    stores.port.onWindow((update) => told.push(update));
    const window = stores.port.openWindow(seat, { kind: "task", limit: 20 });
    const drawn = window.page.items.map((node) => node.id);
    expect(drawn.length).toBeGreaterThan(0);
    expect(compare(window.page.items, stores.memory.seenBy(seat).graph.nodesOfKind("task" as never).slice(0, 20))).toBeUndefined();
    const unbind = { id: "unbind", seq: stores.port.head, batch: "batch:unbind", author: SYSTEM, intent: "unbind", mutation: null, primitives: [{ op: "patch-node", id: "m_5", before: { $seat: "acct-x" }, after: { $seat: "\u0000graview:unset" } }], reads: [], writes: ["m_5"], at: "2026-06-02T00:00:00.000Z" } as unknown as Operation;
    stores.port.commitOps([unbind]);
    const renamed = stores.port.apply({ name: "rename-task", args: { id: drawn[0]!, title: "Renamed where the seat no longer sees" } }, { author: SEATS["admin"]! });
    expect(renamed.ok).toBe(true);
    const fresh = stores.port.listPage(seat, { kind: "task", limit: 20 });
    // Every record it was told of, entered or changed, is one a fresh read serves it.
    const shown = new Set(fresh.items.map((node) => node.id));
    for (const update of told) for (const node of [...update.entered, ...update.changed]) expect(shown.has(node.id), node.id).toBe(true);
    expect(told.flatMap((update) => update.left)).toEqual(expect.arrayContaining(drawn.filter((id) => !shown.has(id))));
    expect(window.page.items.map((node) => node.id)).toEqual(fresh.items.map((node) => node.id));
  });
});
