import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { Store, type AnySchema, type GraviewApp, type Operation, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { encodeNumber, formatKey, memoryPort, openPortStore, sqlitePort, type Cursor, type PortStore, type StoragePort } from "@graview/core/storage";
import { portWindows, type PortWindow, type WindowUpdate } from "@graview/core/storage/windows";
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
  records = RECORDS,
  clock = () => Date.parse(NOW),
}: {
  readonly records?: number;
  /** The sight clock both stores judge by. */
  readonly clock?: () => number;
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
  const log = largeAppLog({ records, ops: records + 100 }) as Operation[];
  for (const extra of ops(log)) {
    const seq = log.length;
    log.push({ id: `bent${seq}`, seq, batch: `batch:bent:${seq}`, mutation: null, reads: [], writes: [], primitives: [], at: "2026-06-01T00:00:00.000Z", intent: "bent", author: SYSTEM, ...extra } as Operation);
  }
  const options = (first: number) => {
    let n = first;
    return { now: () => NOW, sightClock: clock, ids: () => `op${++n}`, invariantOptions: { today: TODAY } };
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

/** A project the reader is shown: one published. */
const publishedIn = (log: readonly Operation[]): string => {
  const projects = new Map<string, Record<string, unknown>>();
  for (const op of log)
    for (const one of op.primitives as readonly Record<string, any>[]) {
      if (one["op"] === "add-node" && one["node"].kind === "project") projects.set(one["node"].id, { ...one["node"] });
      if (one["op"] === "patch-node" && projects.has(one["id"])) Object.assign(projects.get(one["id"])!, one["after"]);
    }
  return [...projects.values()].find((project) => project["published"] === true)!["id"] as string;
};

/** The sights of a role on a kind, each said again with `said` over it. */
function sightsSay(doc: ReturnType<typeof largeAppDocument>, role: string, kind: string, said: Record<string, unknown>): void {
  for (const sight of (doc as unknown as { policy: { sees: Record<string, unknown>[] } }).policy.sees) if ((sight["kinds"] as string[]).includes(kind) && (sight["roles"] as string[]).includes(role)) Object.assign(sight, said);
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
    // A field the seat wrote itself is said back though it names what the seat may not see, through the port as in memory.
    expect(differs(stores, account as Principal, "task"), "the bound seat, task").toBeUndefined();
    const mine = throughThePort(stores.port, account as Principal, "task").items as Record<string, unknown>[];
    expect(mine.find((node) => node["id"] === "t_bound")).toHaveProperty("notes", unpublished);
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
    // A sight that only keeps records back leads with no index: the kind, each record judged.
    const stores = bent({ document: (doc) => sightsSay(doc, "reader", "project", { where: undefined, unless: { field: "published", is: [false] } }) });
    expect(stores.port.listPage(SEATS["reader"]!, { kind: "project", limit: 5 }).led).toBe("K, judged");
    stores.port.budget = 1;
    const reached = throughThePort(stores.port, SEATS["reader"]!, "project", 5);
    expect(compare(reached.items, stores.memory.seenBy(SEATS["reader"]!).graph.nodesOfKind("project" as never))).toBeUndefined();
    expect(reached.count.exact).toBe(false);
  });

  it("tells a window whose seat was unbound under it that its records left, and nothing of a record it no longer sees", () => {
    const stores = bent({ ops: () => [patch("m_5", { $seat: "acct-x" }, SYSTEM)] });
    const seat = { kind: "human", id: "acct-x", roles: ["staff"] } as Principal;
    const told: WindowUpdate[] = [];
    portWindows(stores.port).onWindow((update) => told.push(update));
    const window = portWindows(stores.port).openWindow(seat, { kind: "task", limit: 20 });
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

/** An op adding a record, by the admin. */
const adding = (node: Record<string, unknown>, ...links: readonly { kind: string; from: string; to: string }[]): Partial<Operation> => ({
  author: ADMIN as never,
  primitives: [{ op: "add-node", node } as never, ...links.map((edge) => ({ op: "add-edge", edge }) as never)],
  writes: [node["id"] as string],
});
const linking = (kind: string, from: string, to: string): Partial<Operation> => ({ author: SYSTEM as never, primitives: [{ op: "add-edge", edge: { kind, from, to } } as never], writes: [from, to] });
const unlinking = (kind: string, from: string, to: string): Partial<Operation> => ({ author: SYSTEM as never, primitives: [{ op: "remove-edge", edge: { kind, from, to } } as never], writes: [from, to] });
/** The tasks of the large app's log, in the order it made them. */
const tasksIn = (log: readonly Operation[]): string[] => log.flatMap((op) => (op.primitives as readonly Record<string, any>[]).filter((one) => one["op"] === "add-node" && one["node"].kind === "task").map((one) => one["node"].id as string));

/** What an act came to in a store: "ok", or the refusal's name and words. */
function cameTo(run: () => unknown): string {
  try {
    const done = run() as { ok?: boolean; error?: Error } | undefined;
    if (done && done.ok === false) return `${done.error!.name}: ${done.error!.message}`;
    return "ok";
  } catch (error) {
    return `${(error as Error).name}: ${(error as Error).message}`;
  }
}

describe("the port store acts on a record its seat sees by follows or reachedFrom, as the memory store does", () => {
  const actsOnFar = (doc: ReturnType<typeof largeAppDocument>) => {
    const said = doc as unknown as { kinds: Record<string, { edges?: Record<string, unknown> }>; acts: Record<string, unknown>; policy: { grants: Record<string, unknown>[] } };
    said.kinds["comment"]!.edges = { ...said.kinds["comment"]!.edges, replyTo: { to: ["comment"], cardinality: "one", description: "what it answers", inverse: "replies" } };
    said.acts["rename-project"] = { title: "Rename a project", on: "project", writes: ["title"] };
    said.acts["edit-comment"] = { title: "Edit a comment", on: "comment", writes: ["body"] };
    said.acts["reply-to"] = { title: "Reply to", on: "comment", connects: "replyTo" };
    said.policy.grants.push({ roles: ["guest", "staff"], mutations: ["rename-project", "edit-comment", "reply-to"] });
  };
  const both = (stores: Bent, name: string, args: Record<string, unknown>, seat: Principal) => [cameTo(() => stores.memory.apply({ name, args: args as never }, { author: seat })), cameTo(() => stores.port.apply({ name, args }, { author: seat }))];

  it("lets a guest rename a project it sees only because a pass it holds opens it, and refuses one no pass of its opens as it refuses an id nobody holds", () => {
    const stores = bent({ document: actsOnFar });
    const guest = SEATS["guest"]!;
    const seen = stores.memory.seenBy(guest).graph.nodesOfKind("project" as never) as unknown as { id: string }[];
    const unseen = (stores.memory.graph.nodesOfKind("project" as never) as unknown as { id: string }[]).find((one) => !seen.some((it) => it.id === one.id))!;
    expect(seen.length).toBeGreaterThan(0);
    expect(both(stores, "rename-project", { id: seen[0]!.id, title: "Renamed by the guest" }, guest)).toEqual(["ok", "ok"]);
    const [memory, port] = both(stores, "rename-project", { id: unseen.id, title: "Not the guest's" }, guest);
    expect(port).toBe(memory);
    expect(port).not.toBe("ok");
    expect(port.replaceAll(unseen.id, "ID")).toBe(both(stores, "rename-project", { id: "p_nobody", title: "Nobody's" }, guest)[1]!.replaceAll("p_nobody", "ID"));
  });

  it("lets staff edit a comment, and reply from one comment to another, it sees only because each follows a task it is assigned", () => {
    const stores = bent({ document: actsOnFar });
    const staff = SEATS["staffA"]!;
    const seen = stores.memory.seenBy(staff).graph.nodesOfKind("comment" as never) as unknown as { id: string }[];
    expect(seen.length).toBeGreaterThan(1);
    expect(both(stores, "edit-comment", { id: seen[0]!.id, body: "Said again" }, staff)).toEqual(["ok", "ok"]);
    expect(both(stores, "reply-to", { id: seen[0]!.id, to: seen[1]!.id }, staff)).toEqual(["ok", "ok"]);
    const unseen = (stores.memory.graph.nodesOfKind("comment" as never) as unknown as { id: string }[]).find((one) => !seen.some((it) => it.id === one.id))!;
    const [memory, port] = both(stores, "edit-comment", { id: unseen.id, body: "Not staff's" }, staff);
    expect(port).toBe(memory);
    expect(port).not.toBe("ok");
    const [memoryReply, portReply] = both(stores, "reply-to", { id: seen[0]!.id, to: unseen.id }, staff);
    expect(portReply).toBe(memoryReply);
    expect(portReply).not.toBe("ok");
    expect(port.replaceAll(unseen.id, "ID")).toBe(both(stores, "edit-comment", { id: "c_nobody", body: "Nobody's" }, staff)[1]!.replaceAll("c_nobody", "ID"));
    expect(portReply.replaceAll(unseen.id, "ID")).toBe(both(stores, "reply-to", { id: seen[0]!.id, to: "c_nobody" }, staff)[1]!.replaceAll("c_nobody", "ID"));
  });
});

describe("the port store keeps only what can name a record, and reads a seat's links from its cursor", () => {
  it("writes the record's own rows and its words for an act that renames a task, and four more where it moves the task between the values of a field a `where` sight leads with", () => {
    const stores = bent({ port: sqlitePort({ database: new DatabaseSync(":memory:") }) });
    const task = (stores.memory.graph.nodesOfKind("task" as never)[3] as unknown as { id: string }).id;
    const rows = (act: { name: string; args: Record<string, unknown> }) => {
      const before = stores.port.rows.written;
      expect(stores.port.apply(act, { author: SEATS["admin"]! }).ok).toBe(true);
      return stores.port.rows.written - before;
    };
    // The record, the log entry, the head, the kind's last change and the app's totals: a state and a title in words name no record, so neither is kept as one that may.
    // A task's state is a field the reader's `where` leads with: its entry moves from one value to the other, and both values' counts change.
    // Since the port keeps a words index (T, #1212), a change to a field a find reads also takes the record's old words out and puts its new ones in: three rows for a state, fifteen for a title of four words.
    // Since the port keeps the log's moments (H, Graview HQ feature:f-port-log-page-for-a-seat), an op also keeps its seq by its id and the record as it stood before it, and each string shaped as an id that a version of the record says in its fields, what a trim takes out with the op, and the record's count since its last copy: four rows more for a title, six for a state.
    // Where the moments and the fingerprint's order are whole is read from what the trim takes out (feature:f-port-small-writes-keep-fewer-history-rows): no mark of either is moved.
    expect(rows({ name: "set-status", args: { id: task, status: "done" } })).toBe(18);
    expect(rows({ name: "set-status", args: { id: task, status: "todo" } })).toBe(18);
    expect(rows({ name: "rename-task", args: { id: task, title: "Mend the quiet lantern" } })).toBe(24);
  });

  it("reads no more of what a count leaves out than the count's budget, and never counts a record withheld", () => {
    const stores = bent({ ops: () => Array.from({ length: 9 }, (_, n) => patch(`m_${(n + 3).toString(36)}`, { name: "p_0" })) });
    const seat = SEATS["staffA"]!;
    const served = stores.memory.seenBy(seat).graph.nodesOfKind("member" as never).length;
    const read = (budget: number) => {
      (stores.port as unknown as { budget: number }).budget = budget;
      const before = stores.port.rows.read;
      const count = stores.port.countSeen(seat, "member");
      return { count, rows: stores.port.rows.read - before };
    };
    const whole = read(100_000);
    expect(whole.count).toEqual({ count: served, exact: true, asOf: stores.port.head });
    const cut = read(5);
    expect(cut.count.exact).toBe(false);
    expect(cut.count.count).toBeLessThanOrEqual(served);
    expect(whole.rows - cut.rows).toBeGreaterThanOrEqual(4);
  });

  it("reads a staff seat's page in proportion to the page, not to every link its record holds", () => {
    let tasks: string[] = [];
    const stores = bent({
      records: 1_000,
      ops: (log) => {
        tasks = tasksIn(log);
        return tasks.map((task) => linking("assignees", task, "m_0"));
      },
    });
    const seat = SEATS["staffA"]!;
    const before = stores.port.rows.read;
    const page = stores.port.listPage(seat, { kind: "task", limit: 5 });
    const rows = stores.port.rows.read - before;
    expect(page.items.length).toBe(5);
    expect(tasks.length).toBeGreaterThan(600);
    expect(rows).toBeLessThan(300);
    expect(differs(stores, seat, "task")).toBeUndefined();
  }, 60_000);

  it("pages a seat's links past a budget, and reaches every record it is shown", () => {
    const stores = bent({ ops: (log) => tasksIn(log).filter((_, i) => i % 3 === 0).map((task) => linking("assignees", task, "m_0")) });
    (stores.port as unknown as { budget: number }).budget = 10;
    for (const name of ["staffA", "agentA"]) {
      const read = throughThePort(stores.port, SEATS[name]!, "task", 4);
      const whole = stores.memory.seenBy(SEATS[name]!).graph.nodesOfKind("task" as never);
      expect(compare(read.items, whole), name).toBeUndefined();
      expect(read.count.count).toBeLessThanOrEqual(whole.length);
    }
  });

  it("serves and counts a seat as the memory store does where a record's id is one no kept string can name", () => {
    let unseenTask = "";
    const stores = bent({
      ops: (log) => {
        unseenTask = tasksIn(log)[1]!;
        return [
          // An id that is one of a required choice's options (a team's region), and one with a space: neither is kept as a string that names a record.
          adding({ id: "north", kind: "project", title: "North", status: "planned", published: false }),
          adding({ id: "a project", kind: "project", title: "With a space", status: "planned", published: false }),
          patch("m_5", { name: "a project" }),
          adding({ id: "t_spaced", kind: "task", title: "a project", status: "doing" }, { kind: "assignees", from: "t_spaced", to: "m_0" }),
          // A task's id held by a member's name: the staff seat sees some tasks and not others.
          patch("m_6", { name: unseenTask }),
        ];
      },
    });
    for (const name of ["admin", "staffA", "staffB", "agentA", "guest", "reader"]) for (const kind of ["team", "member", "task", "project"]) expect(differs(stores, SEATS[name]!, kind), `${name}, ${kind}`).toBeUndefined();
  });

  it("keeps a person's links in the order of their far ends as those records are set aside, change kind, are linked twice or to themselves, and are taken out", () => {
    let tasks: string[] = [];
    const stores = bent({
      ops: (log) => {
        tasks = tasksIn(log);
        const [a, b, c, d, e, f] = tasks.slice(10, 16) as [string, string, string, string, string, string];
        return [
          ...[a, b, c, d, e, f].map((task) => linking("assignees", task, "m_0")),
          // Set aside, and one brought back.
          patch(a, { $archived: true }),
          patch(b, { $archived: true }),
          patch(b, { $archived: "\u0000graview:unset" }),
          // Changes kind, and changes back.
          { author: SYSTEM as never, primitives: [{ op: "patch-node", id: c, before: { kind: "task" }, after: { kind: "comment", body: "Was a task" } } as never], writes: [c] },
          { author: SYSTEM as never, primitives: [{ op: "patch-node", id: d, before: { kind: "task" }, after: { kind: "comment", body: "Was a task" } } as never], writes: [d] },
          { author: SYSTEM as never, primitives: [{ op: "patch-node", id: d, before: { kind: "comment" }, after: { kind: "task" } } as never], writes: [d] },
          // Linked by two relations and both ways, then one of them taken back.
          linking("watches", "m_0", e),
          linking("assignees", e, "m_0"),
          unlinking("assignees", f, "m_0"),
          linking("watches", "m_0", f),
          // Linked to itself; a person that stops being one and becomes one again.
          linking("buddy", "m_0", "m_0"),
          { author: SYSTEM as never, primitives: [{ op: "patch-node", id: "m_1", before: { kind: "member" }, after: { kind: "tag" } } as never], writes: ["m_1"] },
          { author: SYSTEM as never, primitives: [{ op: "patch-node", id: "m_1", before: { kind: "tag" }, after: { kind: "member" } } as never], writes: ["m_1"] },
          // Taken out.
          { author: ADMIN as never, primitives: [{ op: "remove-node", node: { id: tasks[20], kind: "task" } } as never], writes: [tasks[20]!] },
        ];
      },
    });
    for (const name of ["staffA", "staffB", "agentA", "guest"]) for (const kind of ["task", "comment", "member", "tag", "pass"]) expect(differs(stores, SEATS[name]!, kind), `${name}, ${kind}`).toBeUndefined();
    // And after an act that links one more.
    const unseen = (stores.memory.seenBy(SEATS["admin"]!).graph.nodesOfKind("task" as never) as unknown as { id: string }[]).map((node) => node.id).find((id) => !(stores.memory.seenBy(SEATS["staffA"]!).graph.nodesOfKind("task" as never) as unknown as { id: string }[]).some((node) => node.id === id))!;
    for (const store of [stores.memory, stores.port] as const) {
      const done = store === stores.memory ? (stores.memory.apply({ name: "assign", args: { id: unseen, to: "m_0" } } as never, { author: SEATS["admin"]! }), true) : stores.port.apply({ name: "assign", args: { id: unseen, to: "m_0" } }, { author: SEATS["admin"]! }).ok;
      expect(done).toBe(true);
    }
    for (const name of ["staffA", "agentA"]) expect(differs(stores, SEATS[name]!, "task"), name).toBeUndefined();
  });

  it("reads a seat whose own record is not a person's from every link, as the memory store does", () => {
    const seat = { kind: "human", id: "g_0", roles: ["staff"] } as Principal;
    const stores = bent();
    expect(stores.port.listPage(seat, { kind: "task", limit: 5 }).led).toBe("C and E");
    expect(differs(stores, seat, "task")).toBeUndefined();
  });

  it("refuses a port whose links were kept by an earlier version", () => {
    const port = memoryPort();
    const stores = bent({ port });
    expect(stores.port.head).toBeGreaterThan(0);
    port.batch([{ put: formatKey("E"), value: encodeNumber(1) }]);
    expect(() => openPortStore({ port, app: stores.app })).toThrow(/earlier version/);
  });
  it("counts a person taken out with a link to itself, and added again, as the memory store does", () => {
    const stores = bent({
      document: (doc) => {
        const sees = (doc as { policy: { sees: Record<string, unknown>[] } }).policy.sees;
        const kept = sees.filter((sight) => !((sight["kinds"] as string[]).includes("member") && (sight["roles"] as string[]).includes("staff")));
        sees.splice(0, sees.length, ...kept, { roles: ["staff"], kinds: ["member"], own: true });
      },
      ops: () => [
        linking("buddy", "m_0", "m_0"),
        linking("buddy", "m_0", "m_3"),
        { author: ADMIN as never, primitives: [{ op: "remove-node", node: { id: "m_0", kind: "member" } } as never], writes: ["m_0"] },
        adding({ id: "m_0", kind: "member", name: "Back again" }),
        linking("buddy", "m_0", "m_4"),
        linking("buddy", "m_5", "m_0"),
      ],
    });
    expect(differs(stores, SEATS["staffA"]!, "member")).toBeUndefined();
  });

  it("tells a window led by the seat's own record when that record is set aside or brought back", () => {
    const stores = bent();
    const seat = SEATS["staffA"]!;
    const told: WindowUpdate[] = [];
    portWindows(stores.port).onWindow((update) => told.push(update));
    const window = portWindows(stores.port).openWindow(seat, { kind: "task", limit: 50 });
    const step = (archived: unknown) => {
      const op = { id: `a${stores.port.head}`, seq: stores.port.head, batch: `batch:a${stores.port.head}`, author: SYSTEM, intent: "set aside", mutation: null, primitives: [{ op: "patch-node", id: "m_0", before: {}, after: { $archived: archived } }], reads: [], writes: ["m_0"], at: "2026-06-02T00:00:00.000Z" } as unknown as Operation;
      stores.port.commitOps([op]);
      const fresh = stores.port.listPage(seat, { kind: "task", limit: 50 });
      expect(window.page.count).toEqual(fresh.count);
      expect(window.page.items.map((node) => node.id)).toEqual(fresh.items.map((node) => node.id));
    };
    step(true);
    expect(told.length).toBeGreaterThan(0);
    step("\u0000graview:unset");
  });

  it("refuses a port written under a declaration whose choices differ", () => {
    const port = memoryPort();
    bent({ port });
    const doc = largeAppDocument();
    (doc.kinds.task.fields as Record<string, unknown>)["status"] = { type: "string", required: true };
    const compiled = compileDocument(doc);
    if (!compiled.ok) throw new Error("does not compile");
    expect(() => openPortStore({ port, app: compiled.app as GraviewApp<AnySchema> })).toThrow(/another declaration|differ/);
  });
  it("tells a window led by a seat's own record of that record's coming, whatever its kind", () => {
    const stores = bent({
      document: (doc) => {
        const sees = (doc as { policy: { sees: Record<string, unknown>[] } }).policy.sees;
        const kept = sees.filter((sight) => !((sight["kinds"] as string[]).includes("tag") && (sight["roles"] as string[]).includes("staff")));
        sees.splice(0, sees.length, ...kept, { roles: ["staff"], kinds: ["tag"], own: true });
      },
    });
    const seat = { kind: "human", id: "g_self", roles: ["staff"] } as Principal;
    const window = portWindows(stores.port).openWindow(seat, { kind: "tag", limit: 10 });
    expect(window.page.items).toEqual([]);
    stores.port.commitOps([{ id: "self", seq: stores.port.head, batch: "batch:self", author: SYSTEM, intent: "add", mutation: null, primitives: [{ op: "add-node", node: { id: "g_self", kind: "tag", name: "self" } }], reads: [], writes: ["g_self"], at: "2026-06-02T00:00:00.000Z" } as unknown as Operation]);
    const fresh = stores.port.listPage(seat, { kind: "tag", limit: 10 });
    expect(fresh.items.map((node) => node.id)).toEqual(["g_self"]);
    expect(window.page.items.map((node) => node.id)).toEqual(["g_self"]);
    expect(window.page.count).toEqual(fresh.count);
  });

  it("opens a port under a declaration that changed only where nothing kept turns on it", () => {
    const port = memoryPort();
    bent({ port });
    const doc = largeAppDocument();
    (doc.kinds.task.fields as Record<string, unknown>)["extra"] = { type: "string" };
    const compiled = compileDocument(doc);
    if (!compiled.ok) throw new Error("does not compile");
    expect(() => openPortStore({ port, app: compiled.app as GraviewApp<AnySchema> })).not.toThrow();
  });
});

describe("the port store leads a `where` sight with F, the field index", () => {
  const reader = SEATS["reader"]!;

  it("reads a `where` seat's page and count in proportion to the page, not the kind, and counts it exactly", () => {
    // One task in thirteen has the estimate the reader may see.
    const stores = bent({ records: 1_000, document: (doc) => sightsSay(doc, "reader", "task", { where: { field: "estimate", is: [13] } }) });
    const before = stores.port.rows.read;
    const page = stores.port.listPage(reader, { kind: "task", limit: 5 });
    const rows = stores.port.rows.read - before;
    expect(page.led).toBe("F");
    expect(page.items.length).toBe(5);
    expect(rows).toBeLessThan(40);
    expect(differs(stores, reader, "task")).toBeUndefined();
  });

  it("tells a text from its other case and marks, a number's text from the number, and a boolean from its text, as `is` does", () => {
    const stores = bent({
      document: (doc) => {
        sightsSay(doc, "reader", "task", { where: { field: "title", is: ["Mend"] } });
        (doc as unknown as { policy: { sees: Record<string, unknown>[] } }).policy.sees.push({ roles: ["reader"], kinds: ["comment"], where: { field: "body", is: ["7"] } }, { roles: ["reader"], kinds: ["member"], where: { field: "name", is: ["Ada Abbot"] } });
      },
      // Each written as an op, past what an act would let through: a value of another type than its field's.
      ops: (log) => {
        const [a, b, c, d] = tasksIn(log) as [string, string, string, string];
        const comments = log.flatMap((op) => (op.primitives as readonly Record<string, any>[]).filter((one) => one["op"] === "add-node" && one["node"].kind === "comment").map((one) => one["node"].id as string));
        return [patch(a, { title: "Mend" }), patch(b, { title: "mend" }), patch(c, { title: "MEND" }), patch(d, { title: "Mënd" }), patch(comments[0]!, { body: "7" }), patch(comments[1]!, { body: 7 }), patch(comments[2]!, { body: true }), patch("m_4", { name: "Ada Abbot" }), patch("m_5", { name: "ada abbot" }), patch("p_1", { published: 1 }), patch("p_2", { published: "true" })];
      },
    });
    expect(stores.port.listPage(reader, { kind: "task", limit: 5 }).led).toBe("F");
    expect((stores.memory.seenBy(reader).graph.nodesOfKind("task" as never) as unknown[]).length).toBe(1);
    expect((stores.memory.seenBy(reader).graph.nodesOfKind("comment" as never) as unknown[]).length).toBe(1);
    expect((stores.memory.seenBy(reader).graph.nodesOfKind("member" as never) as unknown[]).length).toBe(1);
    for (const kind of ["task", "project", "comment", "member"]) expect(differs(stores, reader, kind), kind).toBeUndefined();
  });

  it("never counts a record a `where` shows that the seat is withheld, nor one whose value moved out, and tells its window", () => {
    let unpublished = "";
    let tasks: string[] = [];
    const stores = bent({
      ops: (log) => {
        unpublished = unpublishedIn(log);
        tasks = tasksIn(log);
        // A task the reader's `where` shows whose title names a project it may not see: withheld whole.
        return [patch(tasks[0]!, { title: unpublished, status: "todo" }), patch(tasks[1]!, { status: "doing" })];
      },
    });
    expect(differs(stores, reader, "task")).toBeUndefined();
    const told: WindowUpdate[] = [];
    portWindows(stores.port).onWindow((update) => told.push(update));
    const window = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 10 });
    const leaving = window.page.items[0]!.id;
    expect(stores.port.apply({ name: "set-status", args: { id: leaving, status: "done" } }, { author: SEATS["admin"]! }).ok).toBe(true);
    expect(stores.memory.apply({ name: "set-status", args: { id: leaving, status: "done" } } as never, { author: SEATS["admin"]! }).ops.length).toBeGreaterThan(0);
    expect(told.flatMap((update) => update.left)).toContain(leaving);
    expect(window.page.count.count).toBe((stores.memory.seenBy(reader).graph.nodesOfKind("task" as never) as unknown[]).length);
    expect(differs(stores, reader, "task")).toBeUndefined();
  });

  it("judges each record a `where` with more to it shows, counts it by reading under the budget, and says at least n where the budget cuts it", () => {
    const stores = bent({
      document: (doc) => {
        sightsSay(doc, "reader", "task", { where: { field: "status", is: ["todo", "doing"] }, unless: { field: "estimate", is: [1, 2, 3] } });
        // A second sight on another field: what both show, once.
        (doc as unknown as { policy: { sees: Record<string, unknown>[] } }).policy.sees.push({ roles: ["reader"], kinds: ["task"], where: { field: "estimate", is: [2] } });
      },
    });
    const first = stores.port.listPage(reader, { kind: "task", limit: 5 });
    expect(first.led).toBe("F");
    expect(differs(stores, reader, "task")).toBeUndefined();
    stores.port.budget = 10;
    const cut = stores.port.countSeen(reader, "task");
    expect(cut.exact).toBe(false);
    expect(cut.count).toBeLessThanOrEqual((stores.memory.seenBy(reader).graph.nodesOfKind("task" as never) as unknown[]).length);
  });

  it("keeps a `where` seat's window as a fresh read serves it after another kind's record changes, where some id is one no kept string can name", () => {
    let published = "";
    const stores = bent({
      ops: (log) => {
        const projects = new Map<string, Record<string, unknown>>();
        for (const op of log)
          for (const one of op.primitives as readonly Record<string, any>[]) {
            if (one["op"] === "add-node" && one["node"].kind === "project") projects.set(one["node"].id, { ...one["node"] });
            if (one["op"] === "patch-node" && projects.has(one["id"])) Object.assign(projects.get(one["id"])!, one["after"]);
          }
        published = [...projects.values()].find((project) => project["published"] === true)!["id"] as string;
        return [patch(tasksIn(log)[0]!, { title: published, status: "todo" }), adding({ id: "a project", kind: "project", title: "With a space", status: "planned", published: false })];
      },
    });
    const window = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 500 });
    const unpublish = patch(published, { published: false });
    const seq = stores.port.head;
    const op = { id: `u${seq}`, seq, batch: `batch:u${seq}`, mutation: null, reads: [], at: "2026-06-02T00:00:00.000Z", intent: "unpublish", ...unpublish } as unknown as Operation;
    stores.port.commitOps([op]);
    const fresh = stores.port.listPage(reader, { kind: "task", limit: 500 });
    expect(window.page.count).toEqual(fresh.count);
    expect(window.page.items.map((node) => node.id)).toEqual(fresh.items.map((node) => node.id));
  });

  it("serves a window's record again when a record an optional field of it names leaves the seat's sight, and comes back", () => {
    let published = "";
    let task = "";
    const stores = bent({
      ops: (log) => {
        published = publishedIn(log);
        task = tasksIn(log)[0]!;
        return [patch(task, { notes: published, status: "todo" })];
      },
    });
    const window = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 20 });
    expect(window.page.items.find((node) => node.id === task)?.["notes" as never]).toBe(published);
    for (const now of [false, true]) {
      const seq = stores.port.head;
      stores.port.commitOps([{ id: `u${seq}`, seq, batch: `batch:u${seq}`, mutation: null, reads: [], at: "2026-06-02T00:00:00.000Z", intent: "flip", ...patch(published, { published: now }) } as unknown as Operation]);
      expect(window.page.items, `published: ${now}`).toEqual(stores.port.listPage(reader, { kind: "task", limit: 20 }).items);
    }
  });

  it("serves a window's record again when a field it gained in place names a record that then leaves sight, or one the seat reaches through records of another kind that change", () => {
    let team = "";
    const passes: { id: string; opens: string; holder: string }[] = [];
    const stores = bent({
      document: (doc) => void ((doc as { kinds: Record<string, { fields: Record<string, unknown> }> }).kinds["team"]!.fields["ref"] = { type: "string" }),
      ops: (log) => {
        for (const op of log)
          for (const one of op.primitives as readonly Record<string, any>[]) {
            if (one["op"] === "add-node" && one["node"].kind === "team" && !team) team = one["node"].id;
            if (one["op"] === "add-edge" && one["edge"].kind === "opens") passes.push({ id: one["edge"].from, opens: one["edge"].to, holder: "" });
            if (one["op"] === "add-edge" && one["edge"].kind === "holder") passes.find((pass) => pass.id === one["edge"].from)!.holder = one["edge"].to;
          }
        return [];
      },
    });
    const commit = (primitives: readonly unknown[], writes: readonly string[]) => {
      const seq = stores.port.head;
      stores.port.commitOps([{ id: `x${seq}`, seq, batch: `batch:x${seq}`, mutation: null, reads: [], at: "2026-06-02T00:00:00.000Z", intent: "x", author: ADMIN, primitives, writes } as unknown as Operation]);
    };
    const same = (window: { page: { items: readonly { id: string }[] } }, seat: Principal) => expect(window.page.items.find((node) => node.id === team)).toEqual(stores.port.listPage(seat, { kind: "team", limit: 500 }).items.find((node) => node.id === team));
    // The reader: the field is written after the window opened, then the project it names is no longer published.
    const published = publishedIn(stores.log);
    const read = portWindows(stores.port).openWindow(reader, { kind: "team", limit: 500 });
    commit([{ op: "patch-node", id: team, before: {}, after: { ref: published } }], [team]);
    expect(read.page.items.find((node) => node.id === team)?.["ref" as never]).toBe(published);
    commit([{ op: "patch-node", id: published, before: {}, after: { published: false } }], [published]);
    same(read, reader);
    // The guest, who reaches a project through the passes it holds: the passes are set aside, and the project is not written.
    const guest = SEATS["guest"]!;
    const held = passes.filter((pass) => pass.holder === guest.id);
    commit([{ op: "patch-node", id: team, before: {}, after: { ref: held[0]!.opens } }], [team]);
    const guests = portWindows(stores.port).openWindow(guest, { kind: "team", limit: 500 });
    expect(guests.page.items.find((node) => node.id === team)?.["ref" as never]).toBe(held[0]!.opens);
    commit(held.map((pass) => ({ op: "patch-node", id: pass.id, before: {}, after: { $archived: true } })), held.map((pass) => pass.id));
    same(guests, guest);
  });

  it("keeps a window's count from saying more than the seat is served when its page spent the budget and a recount did not", () => {
    let published = "";
    const stores = bent({
      ops: (log) => {
        published = publishedIn(log);
        // A task past the page whose title names a project the reader is shown, until it is not.
        return [patch(tasksIn(log).at(-1)!, { title: published, status: "todo" })];
      },
    });
    stores.port.budget = 1;
    const window = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 1 });
    // A task added past the page: its count alone moves, and is counted again with the budget the page did not spend.
    expect(stores.port.apply({ name: "add-task", args: { title: "Past the page", status: "todo" } }, { author: SEATS["admin"]! }).ok).toBe(true);
    const seq = stores.port.head;
    stores.port.commitOps([{ id: `u${seq}`, seq, batch: `batch:u${seq}`, mutation: null, reads: [], at: "2026-06-02T00:00:00.000Z", intent: "unpublish", ...patch(published, { published: false }) } as unknown as Operation]);
    stores.port.budget = 100_000;
    expect(window.page.count.count).toBeLessThanOrEqual(stores.port.countSeen(reader, "task").count);
  });

  it("leads with no index a `where` F does not keep, and says so", () => {
    const stores = bent({ document: (doc) => sightsSay(doc, "reader", "task", { where: { field: "notes", empty: false } }) });
    expect(stores.port.listPage(reader, { kind: "task", limit: 5 }).led).toBe("K, judged");
    expect(differs(stores, reader, "task")).toBeUndefined();
    stores.port.budget = 5;
    const page = stores.port.listPage(reader, { kind: "task", limit: 50 });
    expect(page.count.exact).toBe(false);
    expect(page.partly).toBe(true);
  });

  it("refuses a port written before F was kept for the fields its `where` sights lead with", () => {
    const port = memoryPort();
    const doc = largeAppDocument();
    (doc as unknown as { policy: { sees: Record<string, unknown>[] } }).policy.sees = (doc as unknown as { policy: { sees: Record<string, unknown>[] } }).policy.sees.filter((sight) => sight["where"] === undefined);
    const compiled = compileDocument(doc);
    if (!compiled.ok) throw new Error("does not compile");
    const kept = openPortStore({ port, app: compiled.app as GraviewApp<AnySchema> });
    kept.commitOps(largeAppLog({ records: 200, ops: 220 }) as Operation[]);
    expect(() => openPortStore({ port, app: bent({ records: 50 }).app })).toThrow(/differ/);
  });
});

describe("the port store counts a `via` seat, and a seat with two records of its own, from kept counts", () => {
  const served = (stores: Bent, seat: Principal, kind: string) => (stores.memory.seenBy(seat).graph.nodesOfKind(kind as never) as unknown[]).length;

  it("counts a seat whose one sight of a kind is `via` a relation exactly, however small the budget", () => {
    const stores = bent({
      document: (doc) => {
        const sees = (doc as unknown as { policy: { sees: Record<string, unknown>[] } }).policy.sees;
        sees.splice(0, sees.length, ...sees.filter((sight) => !((sight["kinds"] as string[]).includes("task") && sight["own"] === true)));
      },
      // Linked by the relation both ways and by another, set aside, and taken back: each record once, and only while the relation joins it.
      ops: (log) => {
        const [a, b, c, d, e, f] = tasksIn(log).slice(30) as [string, string, string, string, string, string];
        return [
          linking("assignees", a, "m_0"),
          linking("assignees", "m_0", a),
          linking("watches", b, "m_0"),
          linking("assignees", c, "m_0"),
          patch(c, { $archived: true }),
          linking("assignees", d, "m_0"),
          unlinking("assignees", d, "m_0"),
          // Changes kind and back, and is taken out.
          linking("assignees", e, "m_0"),
          { author: SYSTEM as never, primitives: [{ op: "patch-node", id: e, before: { kind: "task" }, after: { kind: "comment", body: "Was a task" } } as never], writes: [e] },
          { author: SYSTEM as never, primitives: [{ op: "patch-node", id: e, before: { kind: "comment" }, after: { kind: "task" } } as never], writes: [e] },
          linking("assignees", f, "m_0"),
          { author: ADMIN as never, primitives: [{ op: "remove-node", node: { id: f, kind: "task" } } as never], writes: [f] },
        ];
      },
    });
    for (const name of ["staffA", "staffB", "agentA", "guest"]) expect(differs(stores, SEATS[name]!, name === "guest" ? "pass" : "task"), name).toBeUndefined();
    stores.port.budget = 3;
    for (const [name, kind] of [["staffA", "task"], ["guest", "pass"]] as const) expect(stores.port.countSeen(SEATS[name]!, kind), name).toEqual({ count: served(stores, SEATS[name]!, kind), exact: true, asOf: stores.port.head });
  });

  it("counts a seat with two records of its own exactly where one of them reaches the kind, and says at least n under the budget where both do", () => {
    const seat = SEATS["staffA"]!;
    // Staff seat A's id is a member's, and a second member is bound to it.
    const second = adding({ id: "m_second", kind: "member", name: "Second Self", $seat: "m_0" });
    const one = bent({ ops: () => [second] });
    expect(differs(one, seat, "task")).toBeUndefined();
    one.port.budget = 3;
    expect(one.port.countSeen(seat, "task")).toEqual({ count: served(one, seat, "task"), exact: true, asOf: one.port.head });
    // A task joined to the second record too: what the two reach may overlap, and no kept count says by how much.
    const both = bent({ ops: (log) => [second, linking("assignees", tasksIn(log).at(-1)!, "m_second")] });
    expect(differs(both, seat, "task")).toBeUndefined();
    both.port.budget = 3;
    const cut = both.port.countSeen(seat, "task");
    expect(cut.exact).toBe(false);
    expect(cut.count).toBeLessThanOrEqual(served(both, seat, "task"));
  });
});

describe("the port store's windows, judged once for every window that holds the same, each kept as a fresh read serves it", () => {
  const reader = SEATS["reader"]!;
  /** A window's page and count as a fresh read of its seat and ask serves them. */
  const fresh = (port: PortStore<AnySchema>, window: { readonly seat: Principal; readonly ask: { readonly kind: string; readonly limit: number }; readonly page: { readonly items: readonly unknown[]; readonly count: unknown } }) => {
    const page = port.listPage(window.seat, window.ask);
    expect(window.page.items).toEqual(page.items);
    expect({ ...(window.page.count as object), asOf: 0 }).toEqual({ ...page.count, asOf: 0 });
  };
  const committing = (stores: Bent) => (primitives: readonly unknown[], writes: readonly string[]) => {
    const seq = stores.port.head;
    stores.port.commitOps([{ id: `w${seq}`, seq, batch: `batch:w${seq}`, mutation: null, reads: [], at: "2026-06-02T00:00:00.000Z", intent: "w", author: SYSTEM, primitives, writes } as unknown as Operation]);
  };

  it("keeps a seat's windows of one ask, opened at different heads, as a fresh read serves each, tells each under its own id, and tells a closed one nothing", () => {
    const stores = bent();
    const told: WindowUpdate[] = [];
    portWindows(stores.port).onWindow((update) => told.push(update));
    const first = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 20 });
    const twin = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 20 });
    const staff = portWindows(stores.port).openWindow(SEATS["staffB"]!, { kind: "task", limit: 20 });
    const drawn = first.page.items.map((node) => node.id);
    // Out of the reader's sight, then a title written in place: the first moves the page, the second is served again where it is.
    expect(stores.port.apply({ name: "set-status", args: { id: drawn[0]!, status: "done" } }, { author: SEATS["admin"]! }).ok).toBe(true);
    const later = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 20 });
    expect(stores.port.apply({ name: "rename-task", args: { id: drawn[1]!, title: "Written in place" } }, { author: SEATS["admin"]! }).ok).toBe(true);
    for (const window of [first, twin, later, staff]) fresh(stores.port, window);
    expect(told.filter((update) => update.left.includes(drawn[0]!)).map((update) => update.window).sort()).toEqual([first.id, twin.id].sort());
    expect(told.filter((update) => update.changed.some((node) => node.id === drawn[1]!)).map((update) => update.window).sort()).toEqual([first.id, twin.id, later.id].sort());
    portWindows(stores.port).closeWindow(first.id);
    told.length = 0;
    expect(stores.port.apply({ name: "set-status", args: { id: drawn[1]!, status: "done" } }, { author: SEATS["admin"]! }).ok).toBe(true);
    expect(told.map((update) => update.window).sort()).toEqual([twin.id, later.id].sort());
    for (const window of [twin, later, staff]) fresh(stores.port, window);
  });

  it("keeps every window as a fresh read serves it, and tells each in the order of the commits, when a listener commits while windows are told", () => {
    const stores = bent();
    const first = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 20 });
    const twin = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 20 });
    const id = first.page.items[0]!.id;
    const heard: { window: string; title: unknown }[] = [];
    let again = true;
    portWindows(stores.port).onWindow((update) => {
      for (const node of update.changed) if (node.id === id) heard.push({ window: update.window, title: node["title" as never] });
      if (again) {
        again = false;
        expect(stores.port.apply({ name: "rename-task", args: { id, title: "Two" } }, { author: SEATS["admin"]! }).ok).toBe(true);
      }
    });
    expect(stores.port.apply({ name: "rename-task", args: { id, title: "One" } }, { author: SEATS["admin"]! }).ok).toBe(true);
    for (const window of [first, twin]) fresh(stores.port, window);
    for (const window of [first, twin]) expect(heard.filter((one) => one.window === window.id).map((one) => one.title)).toEqual(["One", "Two"]);
  });

  it("matches a commit a listener made even when another listener throws, and tells a window a listener closed nothing more", () => {
    const stores = bent();
    const first = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 20 });
    const twin = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 20 });
    const [x, y] = first.page.items.map((node) => node.id) as [string, string];
    const heard: string[] = [];
    let commits = true;
    let throws = true;
    portWindows(stores.port).onWindow((update) => {
      heard.push(update.window);
      if (commits) {
        commits = false;
        expect(stores.port.apply({ name: "rename-task", args: { id: x, title: "Two" } }, { author: SEATS["admin"]! }).ok).toBe(true);
      }
    });
    portWindows(stores.port).onWindow(() => {
      if (throws) {
        throws = false;
        throw new Error("a listener that fails");
      }
    });
    expect(() => stores.port.apply({ name: "rename-task", args: { id: x, title: "One" } }, { author: SEATS["admin"]! })).toThrow(/fails/);
    // The commit the first listener made is matched all the same, with no later commit.
    for (const window of [first, twin]) fresh(stores.port, window);
    expect(first.page.items.find((node) => node.id === x)?.["title" as never]).toBe("Two");
    heard.length = 0;
    portWindows(stores.port).onWindow((update) => {
      if (update.window === first.id) portWindows(stores.port).closeWindow(twin.id);
    });
    expect(stores.port.apply({ name: "rename-task", args: { id: y, title: "Three" } }, { author: SEATS["admin"]! }).ok).toBe(true);
    expect(heard).toEqual([first.id]);
  });

  it("serves who made a record as the person its seat is bound to now, in a window open while the seat is bound, rebound and let go", () => {
    const stores = bent();
    const maker = { kind: "human", id: "acct-y", roles: ["admin"] } as Principal;
    const made = stores.port.apply({ name: "add-task", args: { title: "Made before a binding", status: "todo" } }, { author: maker });
    expect(made.ok).toBe(true);
    const admin = portWindows(stores.port).openWindow(SEATS["admin"]!, { kind: "task", limit: 1_000 });
    const bound = portWindows(stores.port).openWindow(maker, { kind: "task", limit: 1_000 });
    const commit = committing(stores);
    commit([{ op: "patch-node", id: "m_5", before: {}, after: { $seat: "acct-y" } }], ["m_5"]);
    for (const window of [admin, bound]) fresh(stores.port, window);
    commit(
      [
        { op: "patch-node", id: "m_5", before: { $seat: "acct-y" }, after: { $seat: "\u0000graview:unset" } },
        { op: "patch-node", id: "m_6", before: {}, after: { $seat: "acct-y" } },
      ],
      ["m_5", "m_6"],
    );
    for (const window of [admin, bound]) fresh(stores.port, window);
    commit([{ op: "patch-node", id: "m_6", before: { $seat: "acct-y" }, after: { $seat: "\u0000graview:unset" } }], ["m_6"]);
    for (const window of [admin, bound]) fresh(stores.port, window);
  });

  it("keeps a staff seat's window as a fresh read serves it when its seat is rebound from one person to another", () => {
    const stores = bent({ ops: () => [patch("m_5", { $seat: "acct-x" }, SYSTEM)] });
    const seat = { kind: "human", id: "acct-x", roles: ["staff"] } as Principal;
    const window = portWindows(stores.port).openWindow(seat, { kind: "task", limit: 50 });
    expect(window.page.items.length).toBeGreaterThan(0);
    committing(stores)(
      [
        { op: "patch-node", id: "m_5", before: { $seat: "acct-x" }, after: { $seat: "\u0000graview:unset" } },
        { op: "patch-node", id: "m_6", before: {}, after: { $seat: "acct-x" } },
      ],
      ["m_5", "m_6"],
    );
    fresh(stores.port, window);
    expect(compare(window.page.items, stores.port.listPage(seat, { kind: "task", limit: 50 }).items)).toBeUndefined();
  });

  it("follows the sight clock: a window whose seat sees by a time is read again once the clock moved, on the next commit or when the host asks", () => {
    let at = Date.parse("2026-01-01T00:00:00.000Z");
    const stores = bent({ clock: () => at, document: (doc) => sightsSay(doc, "reader", "task", { where: { field: "due", after: "today" } }) });
    const window = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 500 });
    const dues = window.page.items.map((node) => String(node["due" as never])).sort();
    expect(dues.length).toBeGreaterThan(10);
    // Past the middle of what it shows: about half of it is no longer after today. A commit that writes nothing the window holds reads it again.
    at = Date.parse(`${dues[Math.floor(dues.length / 2)]}T12:00:00.000Z`);
    const unrelated = publishedIn(stores.log);
    committing(stores)([{ op: "patch-node", id: unrelated, before: {}, after: { notes: "A word" } }], [unrelated]);
    fresh(stores.port, window);
    expect(window.page.items.length).toBeLessThan(dues.length);
    // With no commit, the host asks.
    at += 30 * 86_400_000;
    const shown = window.page.items.length;
    portWindows(stores.port).followClock();
    expect(window.page.items.length).toBeLessThan(shown);
    fresh(stores.port, window);
  });
});

describe("the port store's windows of different asks, each placed from what a commit wrote or taken from a longer one, kept as a fresh read serves it", () => {
  const reader = SEATS["reader"]!;
  const admin = SEATS["admin"]!;
  /** A small generator that says the same numbers every run. */
  const numbers = (seed: number) => () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31;
    return seed / 2 ** 31;
  };
  /** Where a window parts from a fresh read of its seat and ask: its records, its count and where it ends; undefined when they agree. */
  const parts = (port: PortStore<AnySchema>, window: { readonly id: string; readonly seat: Principal; readonly ask: { readonly kind: string; readonly limit: number; readonly after?: Cursor }; readonly page: ReturnType<PortStore<AnySchema>["listPage"]> }): string | undefined => {
    const page = port.listPage(window.seat, window.ask);
    const said = compare(window.page.items, page.items);
    if (said) return `${window.id} (${window.seat.id}, ${window.ask.limit}${window.ask.after ? ", after a cursor" : ""}): ${said}`;
    if (window.page.count.count !== page.count.count || window.page.count.exact !== page.count.exact) return `${window.id}: counted ${JSON.stringify(window.page.count)}, a fresh read ${JSON.stringify(page.count)}`;
    if (window.page.cursor?.after !== page.cursor?.after) return `${window.id}: ends after ${window.page.cursor?.after}, a fresh read after ${page.cursor?.after}`;
    if (Boolean(window.page.partly) !== Boolean(page.partly)) return `${window.id}: partly ${window.page.partly}, a fresh read ${page.partly}`;
    if (Boolean(window.page.moved) !== Boolean(page.moved)) return `${window.id}: moved ${window.page.moved}, a fresh read ${page.moved}`;
    return undefined;
  };
  const committing = (stores: Bent) => (primitives: readonly unknown[], writes: readonly string[]) => {
    const seq = stores.port.head;
    stores.port.commitOps([{ id: `d${seq}`, seq, batch: `batch:d${seq}`, mutation: null, reads: [], at: "2026-06-02T00:00:00.000Z", intent: "d", author: SYSTEM, primitives, writes } as unknown as Operation]);
  };

  it("keeps windows of many page sizes, cursors and seats as a fresh read serves each, as tasks move within, into and out of the reader's `where`, are set aside, taken out, added again, made and renamed", () => {
    const stores = bent();
    const port = stores.port;
    const commit = committing(stores);
    const random = numbers(7);
    const seats = [reader, admin, SEATS["staffB"]!, SEATS["agentA"]!, SEATS["guest"]!, reader, admin];
    const windows: PortWindow[] = [];
    const told: WindowUpdate[] = [];
    portWindows(port).onWindow((update) => told.push(update));
    for (let i = 0; i < 70; i++) {
      const seat = seats[i % seats.length]!;
      const limit = [0, 1, 2, 3, 5, 8, 13, 21, 34, 4, 7, 11][i % 12]! + Math.floor(i / 12);
      const after = i % 5 === 4 ? port.listPage(seat, { kind: "task", limit: 1 + (i % 7) }).cursor : undefined;
      windows.push(portWindows(port).openWindow(seat, { kind: "task", limit, ...(after ? { after } : {}) }));
    }
    // The tasks the windows begin with, whatever their state: so most commits land inside a page, at its edges, or just past them.
    const early = port.listPage(admin, { kind: "task", limit: 90 }).items.map((node) => node.id);
    const set: Record<string, unknown>[] = [];
    let made = 0;
    for (let step = 0; step < 160; step++) {
      const id = early[Math.floor(random() * early.length)]!;
      const node = port.node(id);
      const choice = random();
      if (!node) {
        // Taken out before: added again, at a new rank.
        const was = set.find((one) => one["id"] === id);
        if (was) commit([{ op: "add-node", node: was }], [id]);
      } else if (choice < 0.45) {
        const status = ["todo", "doing", "done"][Math.floor(random() * 3)]!;
        expect(port.apply({ name: "set-status", args: { id, status } }, { author: admin }).ok).toBe(true);
      } else if (choice < 0.55) expect(port.apply({ name: "rename-task", args: { id, title: `Renamed ${step}` } }, { author: admin }).ok).toBe(true);
      else if (choice < 0.65) commit([{ op: "patch-node", id, before: {}, after: { $archived: !node["$archived" as never] } }], [id]);
      else if (choice < 0.72) {
        set.push({ ...node });
        commit([{ op: "remove-node", id, node }], [id]);
      } else if (choice < 0.8) {
        // Taken out and added again in one commit: the same record at a new rank.
        commit(
          [
            { op: "remove-node", id, node },
            { op: "add-node", node },
          ],
          [id],
        );
      } else if (choice < 0.88) expect(port.apply({ name: "add-task", args: { title: `Made ${made++}`, status: random() < 0.5 ? "todo" : "doing" } }, { author: admin }).ok).toBe(true);
      else {
        // Two tasks in one commit, one moving each way.
        const other = early[Math.floor(random() * early.length)]!;
        const [a, b] = [port.node(id), port.node(other)];
        if (a && b && id !== other)
          commit(
            [
              { op: "patch-node", id, before: { status: a["status" as never] }, after: { status: a["status" as never] === "done" ? "todo" : "done" } },
              { op: "patch-node", id: other, before: { status: b["status" as never] }, after: { status: b["status" as never] === "doing" ? "todo" : "doing" } },
            ],
            [id, other],
          );
      }
      for (const window of windows) expect(parts(port, window), `after step ${step}`).toBeUndefined();
    }
    expect(told.length).toBeGreaterThan(100);
    // A fresh read of every window after every one of 160 commits: a minute, for a loaded runner.
  }, 60_000);

  it("reads no window again for a sight clock that moves every instant where its seat's sights read no clock, and one whose seat's do at each instant, as a fresh read serves it", () => {
    let at = Date.parse("2026-01-01T00:00:00.000Z");
    const guest = SEATS["guest"]!;
    // One sight in the app reads the clock: the guest sees the projects due after today. The reader's tasks turn on no clock.
    const stores = bent({ records: 1_000, clock: () => at, document: (doc) => (doc as unknown as { policy: { sees: Record<string, unknown>[] } }).policy.sees.push({ roles: ["guest"], kinds: ["project"], where: { field: "due", after: "today" } }) });
    const port = stores.port;
    const readers = Array.from({ length: 12 }, (_, i) => portWindows(port).openWindow(reader, { kind: "task", limit: 5 + i * 4 }));
    const dues = (port.listPage(admin, { kind: "project", limit: 1_000 }).items.map((node) => Date.parse(String(node["due" as never]))) as number[]).filter((due) => due > at).sort((a, b) => a - b);
    expect(dues.length).toBeGreaterThan(5);
    const drawn = readers[0]!.page.items.map((node) => node.id);
    // A commit an instant later, each time: what the windows hold is matched, none is read again.
    for (const [step, id] of drawn.slice(0, 4).entries()) {
      at += 1;
      const before = port.rows.read;
      committing(stores)([{ op: "patch-node", id, before: {}, after: { title: `At an instant ${step}` } }], [id]);
      expect(port.rows.read - before, `step ${step}`).toBeLessThan(30);
    }
    // The host's timer, an instant later: the reader's sights read no clock, so nothing to read.
    at += 1;
    let before = port.rows.read;
    portWindows(port).followClock();
    expect(port.rows.read - before).toBe(0);
    // The guest's sight reads the clock: its windows are read again at each instant, whenever any record it holds or not would flip.
    const guests = Array.from({ length: 4 }, (_, i) => portWindows(port).openWindow(guest, { kind: "project", limit: 3 + i * 5 }));
    at += 1;
    before = port.rows.read;
    portWindows(port).followClock();
    expect(port.rows.read - before).toBeGreaterThan(0);
    before = port.rows.read;
    portWindows(port).followClock();
    expect(port.rows.read - before).toBe(0);
    for (const window of [...readers, ...guests]) expect(compare(window.page.items, port.listPage(window.seat, window.ask).items)).toBeUndefined();
    // Past the first project due: the guest's windows are read again, and say what the guest sees now, count and all.
    at = dues[0]! + 1;
    before = port.rows.read;
    portWindows(port).followClock();
    expect(port.rows.read - before).toBeGreaterThan(0);
    for (const window of [...readers, ...guests]) {
      const page = port.listPage(window.seat, window.ask);
      expect(compare(window.page.items, page.items)).toBeUndefined();
      expect(window.page.count).toEqual({ ...page.count, asOf: window.page.count.asOf });
    }
    // Back in time: read again, whatever it holds.
    at = Date.parse("2025-06-01T00:00:00.000Z");
    portWindows(port).followClock();
    for (const window of guests) expect(compare(window.page.items, port.listPage(window.seat, window.ask).items)).toBeUndefined();
  });

  it("moves a task between values the reader sees, out of them and back without reading any window's page again: windows of twenty page sizes cost a few rows, not a page each", () => {
    const stores = bent({ records: 2_000 });
    const port = stores.port;
    const windows = Array.from({ length: 20 }, (_, i) => portWindows(port).openWindow(reader, { kind: "task", limit: 10 + i * 3 }));
    const drawn = windows[0]!.page.items.map((node) => node.id);
    const acted = (id: string, status: string): number => {
      const before = port.rows.read;
      expect(port.apply({ name: "set-status", args: { id, status } }, { author: admin }).ok).toBe(true);
      return port.rows.read - before;
    };
    // The same act's rows with no window open, to tell the act's own reads from the windows'.
    const alone = bent({ records: 2_000 });
    const aloneDrawn = alone.port.listPage(reader, { kind: "task", limit: 10 }).items.map((node) => node.id);
    const aloneRows = (id: string, status: string): number => {
      const before = alone.port.rows.read;
      expect(alone.port.apply({ name: "set-status", args: { id, status } }, { author: admin }).ok).toBe(true);
      return alone.port.rows.read - before;
    };
    const within = port.node(drawn[2]!)!["status" as never] === "todo" ? "doing" : "todo";
    const moves: [string, string][] = [
      [drawn[2]!, within],
      [drawn[3]!, "done"],
      [drawn[3]!, "todo"],
    ];
    for (const [id, status] of moves) {
      const rows = acted(id, status);
      const own = aloneRows(aloneDrawn[moves.findIndex((one) => one[0] === id)]!, status);
      // A page read again for each window would read at least each window's page; placed, they read what a few windows' counts and one page's end hold.
      expect(rows - own, `${id} to ${status}`).toBeLessThan(40);
      for (const window of windows) {
        const page = port.listPage(window.seat, window.ask);
        expect(compare(window.page.items, page.items)).toBeUndefined();
        expect(window.page.count.count).toBe(page.count.count);
      }
    }
  }, 60_000);

  it("says there is nothing past a page's end once the one record there leaves, alone or as the commit moves a record on the page, read from the start or on from a cursor", () => {
    for (const [onThePage, onFrom] of [[false, false], [true, false], [false, true], [true, true]] as const) {
      const stores = bent();
      const commit = committing(stores);
      const every = stores.port.listPage(reader, { kind: "task", limit: 10_000 }).items;
      const after = onFrom ? stores.port.listPage(reader, { kind: "task", limit: 3 }).cursor! : undefined;
      const window = portWindows(stores.port).openWindow(reader, { kind: "task", limit: every.length - (onFrom ? 4 : 1), ...(after ? { after } : {}) });
      expect(window.page.cursor).toBeDefined();
      const last = every.at(-1)!;
      const first = every[onFrom ? 3 : 0]!;
      commit(
        [
          { op: "patch-node", id: last.id, before: {}, after: { status: "done" } },
          ...(onThePage ? [{ op: "patch-node", id: first.id, before: {}, after: { status: first["status" as never] === "todo" ? "doing" : "todo" } }] : []),
        ],
        onThePage ? [last.id, first.id] : [last.id],
      );
      expect(parts(stores.port, window), `${onThePage ? "with a record on the page moved" : "alone"}${onFrom ? ", on from a cursor" : ""}`).toBeUndefined();
      expect(window.page.cursor).toBeUndefined();
    }
  }, 60_000);

  it("says there is nothing past the end of a page read on from a cursor once the one record there leaves, though a record before the cursor comes in by the same commit", () => {
    // Led by F: the last task the reader sees moves out of its values, and a done task before the cursor moves into them.
    {
      const stores = bent();
      const commit = committing(stores);
      const every = stores.port.listPage(reader, { kind: "task", limit: 10_000 }).items;
      const after = stores.port.listPage(reader, { kind: "task", limit: 5 }).cursor!;
      const window = portWindows(stores.port).openWindow(reader, { kind: "task", limit: every.length - 6, after });
      expect(window.page.cursor).toBeDefined();
      const last = every.at(-1)!;
      const first = new Set(every.slice(0, 5).map((node) => node.id));
      const whole = stores.port.listPage(admin, { kind: "task", limit: 10_000 }).items;
      const before = whole.slice(0, whole.findIndex((node) => node.id === every[4]!.id)).find((node) => node["status" as never] === "done" && !first.has(node.id) && !node["$archived" as never])!;
      expect(before).toBeDefined();
      commit(
        [
          { op: "patch-node", id: last.id, before: {}, after: { status: "done" } },
          { op: "patch-node", id: before.id, before: {}, after: { status: "todo" } },
        ],
        [last.id, before.id],
      );
      expect(parts(stores.port, window), "led by F").toBeUndefined();
    }
    // Led by K: the last task is set aside, and one before the cursor brought back.
    {
      const stores = bent();
      const commit = committing(stores);
      const aside = stores.port.listPage(admin, { kind: "task", limit: 2 }).items[1]!;
      commit([{ op: "patch-node", id: aside.id, before: {}, after: { $archived: true } }], [aside.id]);
      const every = stores.port.listPage(admin, { kind: "task", limit: 10_000 }).items;
      const after = stores.port.listPage(admin, { kind: "task", limit: 5 }).cursor!;
      const window = portWindows(stores.port).openWindow(admin, { kind: "task", limit: every.length - 6, after });
      expect(window.page.cursor).toBeDefined();
      const last = every.at(-1)!;
      commit(
        [
          { op: "patch-node", id: last.id, before: {}, after: { $archived: true } },
          { op: "patch-node", id: aside.id, before: {}, after: { $archived: false } },
        ],
        [last.id, aside.id],
      );
      expect(parts(stores.port, window), "led by K").toBeUndefined();
    }
  });

  it("says a window read on from a cursor moved once its kind changed, whether its record was served in place or placed", () => {
    const stores = bent();
    const commit = committing(stores);
    const fromReader = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 5, after: stores.port.listPage(reader, { kind: "task", limit: 3 }).cursor! });
    const fromAdmin = portWindows(stores.port).openWindow(admin, { kind: "task", limit: 5, after: stores.port.listPage(admin, { kind: "task", limit: 3 }).cursor! });
    const moved = fromReader.page.items[1]!;
    commit([{ op: "patch-node", id: moved.id, before: {}, after: { status: moved["status" as never] === "todo" ? "doing" : "todo" } }], [moved.id]);
    const renamed = fromAdmin.page.items[0]!;
    commit([{ op: "patch-node", id: renamed.id, before: {}, after: { title: "Renamed" } }], [renamed.id]);
    for (const window of [fromReader, fromAdmin]) {
      expect(parts(stores.port, window)).toBeUndefined();
      expect(window.page.moved).toBe(true);
    }
  });

  it("reads a window again when the sight clock goes back to before an instant a commit judged its records at", () => {
    for (const side of ["after", "before"] as const) {
      let at = Date.parse("2026-01-01T00:00:00.000Z");
      const stores = bent({ clock: () => at, document: (doc) => doc.policy!.sees!.push({ roles: ["reader"], kinds: ["project"], where: { field: "due", [side]: "today" } } as never) });
      const commit = committing(stores);
      const window = portWindows(stores.port).openWindow(reader, { kind: "task", limit: 10 });
      const task = window.page.items[0]!;
      const project = stores.port.listPage(admin, { kind: "project", limit: 1_000 }).items.find((one) => one["published" as never] !== true)!;
      commit([{ op: "patch-node", id: project.id, before: {}, after: { due: "2026-03-01" } }], [project.id]);
      // Judged past the project's due, the task's note naming it is served as the seat sees it then.
      at = Date.parse("2026-04-01T00:00:00.000Z");
      commit([{ op: "patch-node", id: task.id, before: {}, after: { notes: project.id } }], [task.id]);
      expect(parts(stores.port, window), `${side}, at April`).toBeUndefined();
      // And back before it, though after the window was first read.
      at = Date.parse("2026-02-01T00:00:00.000Z");
      portWindows(stores.port).followClock();
      expect(parts(stores.port, window), `${side}, back at February`).toBeUndefined();
    }
  });
});
