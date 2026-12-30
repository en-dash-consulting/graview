import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { Store, type AnySchema, type GraviewApp, type Operation, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { encodeKey, encodeNumber, formatKey, layout, memoryPort, openPortStore, prefixRange, sqlitePort, StorageHeadMovedError, type Cursor, type KeyRange, type PortStore, type StoragePort } from "@graview/core/storage";
import { rebuildFarEnds } from "@graview/core/storage/rebuild";
import { largeAppDocument, largeAppLog, randomFrom } from "../scripts/lib/large-app.mjs";
import { compare, NOW, seats, TODAY } from "./large-apps/oracle.js";

/*
 * THE ORDER RECORDS AND LINKS ARRIVE IN IS NOT WHAT A SEAT SEES. An import
 * or a sync may say a link before the record at either end of it. A port
 * folded from any such order keeps every index a seat's sight is read from
 * as a port folded in the order the app made them keeps it, byte for byte,
 * and serves each seat what the memory store folded from the same log does.
 */
const SEATS = seats();
const SYSTEM = { kind: "system" } as const;
const ADMIN = { kind: "human", id: "seat-admin" } as const;
const KINDS = ["member", "task", "project", "comment", "pass", "team", "tag"];
const RECORDS = 160;

type Port = "memory" | "sqlite";
const portOf = (which: Port): StoragePort => (which === "memory" ? memoryPort() : sqlitePort({ database: new DatabaseSync(":memory:") }));

const compiledApp = (doc: unknown = largeAppDocument()): GraviewApp<AnySchema> => {
  const compiled = compileDocument(doc as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
};
const APP = compiledApp();

const options = () => {
  let n = 1e6;
  return { now: () => NOW, sightClock: () => Date.parse(NOW), ids: () => `op${++n}`, invariantOptions: { today: TODAY } };
};

/** Ops renumbered from 0, each in a batch of its own. */
const numbered = (ops: readonly Partial<Operation>[]): Operation[] =>
  ops.map((op, seq) => ({ mutation: null, reads: [], writes: [], at: "2026-06-01T00:00:00.000Z", intent: "arrived", author: SYSTEM, ...op, id: `arrived${seq}`, seq, batch: `batch:arrived:${seq}` }) as Operation);

/**
 * The large app's log, its records and links said in another order: each
 * record's add in an op of its own by whoever made it, each link in one of
 * its own, the two merged at random so a link comes before the record at
 * either end of it as often as after. Records keep their order among
 * themselves and links theirs, so each takes the rank it takes in the order
 * the app made them; the edits after follow as they were.
 */
function arrivals(seed: number, records = RECORDS): { canonical: Operation[]; shuffled: Operation[] } {
  const log = largeAppLog({ records, ops: records + 60 }) as Operation[];
  const making = log.slice(0, records);
  const after = log.slice(records).map(({ id: _id, seq: _seq, batch: _batch, ...op }) => op);
  const nodes: Partial<Operation>[] = [];
  const edges: Partial<Operation>[] = [];
  for (const op of making)
    for (const primitive of op.primitives as readonly Record<string, unknown>[]) {
      if (primitive["op"] === "add-node") nodes.push({ author: op.author, primitives: [primitive as never], writes: [(primitive["node"] as { id: string }).id] });
      else edges.push({ author: op.author, primitives: [primitive as never], writes: [] });
    }
  const canonical = numbered([...nodes, ...edges, ...after]);
  const random = randomFrom(seed);
  const merged: Partial<Operation>[] = [];
  let n = 0;
  let e = 0;
  // A seed leans toward links first or records first, so both orders are walked.
  const linksFirst = random();
  while (n < nodes.length || e < edges.length) {
    if (e < edges.length && (n === nodes.length || random() < linksFirst)) merged.push(edges[e++]!);
    else merged.push(nodes[n++]!);
  }
  return { canonical, shuffled: numbered([...merged, ...after]) };
}

/** A log committed through a port in groups of a size the seed picks, so some arrivals meet in one group and some across groups. */
function committed(log: readonly Operation[], port: StoragePort, seed: number, app = APP): PortStore<AnySchema> {
  const store = openPortStore<AnySchema>({ port, app, ...options() });
  const random = randomFrom(seed ^ 0x9e37);
  for (let at = 0; at < log.length; ) {
    const size = 1 + Math.floor(random() * 12);
    store.commitOps(log.slice(at, at + size));
    at += size;
  }
  return store;
}

const memoryOf = (log: readonly Operation[], app = APP) => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), ...options(), log: structuredClone(log) as Operation[] });

/** The indexes a seat's sight is read from, and the links: every key and value, as hex. */
const INDEXES: readonly KeyRange[] = ["K", "Ka", "C", "C#", "Ca", "E", "E#", "Ek", "Ek#", "Ekr#", "El", "EP", "F", "F#", "Fa"].map((prefix) => prefixRange([prefix]));
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString("hex");
function indexed(port: StoragePort, ranges: readonly KeyRange[] = INDEXES): string[] {
  return ranges.flatMap((range) => [...port.scan({ ...range, limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => `${hex(key)}=${hex(value)}`));
}
const FAR: readonly KeyRange[] = [layout.E.allFar(), layout.E.farCounts(), layout.E.farRelationCounts()];

/** Every record of a kind a seat is served through the port, page after page, and the first page's count. */
function throughThePort(port: PortStore<AnySchema>, seat: Principal, kind: string, limit = 9) {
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
  return { items, count: first!.count };
}

/** A record without who last touched it and when: a link stamps the records at its ends that stand when it comes, so those two follow the order of arrival, as the log says them. */
const untouched = (nodes: readonly unknown[]) => nodes.map((node) => Object.fromEntries(Object.entries(node as Record<string, unknown>).filter(([key]) => key !== "updatedAt" && key !== "updatedBy")));

/** Where any seat's records of any kind through the port part from the memory store's, said; empty when all agree. With `touches: false`, who last touched each record and when are not compared. */
function seatsDiffer(memory: Store<AnySchema>, port: PortStore<AnySchema>, { touches = true } = {}): string[] {
  const found: string[] = [];
  for (const [name, seat] of Object.entries(SEATS))
    for (const kind of KINDS) {
      const whole = memory.seenBy(seat).graph.nodesOfKind(kind as never) as unknown as readonly unknown[];
      const read = throughThePort(port, seat, kind);
      const said = touches ? compare(read.items, whole) : compare(untouched(read.items), untouched(whole));
      if (said) found.push(`${name}, ${kind}: ${said}`);
      else if (read.count.exact && read.count.count !== whole.length) found.push(`${name}, ${kind}: counted ${read.count.count}, the memory store serves ${whole.length}`);
      const counted = port.countSeen(seat, kind);
      if (counted.exact && counted.count !== whole.length) found.push(`${name}, ${kind}: countSeen ${counted.count}, the memory store serves ${whole.length}`);
    }
  return found;
}

/** A small app of people and tasks, linked both ways, seen `own` and `via`. */
const SMALL = {
  format: "graview-document",
  formatVersion: 2,
  name: "Arrivals",
  kinds: {
    person: { fields: { name: { type: "string" } }, edges: { knows: { to: ["person"], cardinality: "many" }, mentors: { to: ["task"], cardinality: "many" } }, people: true },
    task: { fields: { name: { type: "string" }, code: { type: "string", unique: { within: "for" } } }, edges: { for: { to: ["person"], cardinality: "many" } } },
  },
  roles: ["staff"],
  policy: {
    grants: [],
    sees: [
      { roles: ["staff"], kinds: ["person"] },
      { roles: ["staff"], kinds: ["task"], own: true },
      { roles: ["staff"], kinds: ["task"], via: "for" },
    ],
  },
};

describe("a port serves each seat alike whatever order its records and links arrive in", () => {
  for (const which of ["memory", "sqlite"] as const) {
    it(`keeps a record's far ends as where it came first, byte for byte, when a link to it came before it (${which} port)`, () => {
      const app = compiledApp(SMALL);
      const person = (id: string) => ({ author: { kind: "human", id, roles: ["staff"] } as never, primitives: [{ op: "add-node", node: { id, kind: "person", name: id } } as never], writes: [id] });
      const task = (id: string, by = "p1") => ({ author: { kind: "human", id: by, roles: ["staff"] } as never, primitives: [{ op: "add-node", node: { id, kind: "task", name: id } } as never], writes: [id] });
      const link = (kind: string, from: string, to: string) => ({ primitives: [{ op: "add-edge", edge: { kind, from, to } } as never] });
      const set = [person("p1"), person("p2"), task("t1"), task("t2", "p2"), person("p3")];
      const links = [link("for", "t1", "p1"), link("for", "t2", "p1"), link("knows", "p1", "p2"), link("knows", "p2", "p2"), link("mentors", "p1", "t2"), link("knows", "p3", "p1"), link("for", "t2", "p3")];
      const canonical = numbered([...set, ...links]);
      // Every link before every record, both ends missing; then each record after the links to it, one end at a time.
      const orders = [
        numbered([...links, ...set]),
        numbered([links[0]!, set[0]!, links[1]!, links[2]!, set[1]!, links[3]!, set[2]!, links[4]!, set[3]!, links[5]!, links[6]!, set[4]!]),
        numbered([set[2]!, set[3]!, ...links, set[0]!, set[1]!, set[4]!]),
      ];
      const order = (ops: Operation[]) => {
        // The records in the order canonical adds them, so each takes the same rank; the links likewise.
        const nodes = ops.filter((op) => (op.primitives[0] as { op: string }).op === "add-node");
        const sorted = [...nodes].sort((a, b) => canonical.findIndex((one) => one.writes[0] === a.writes[0]) - canonical.findIndex((one) => one.writes[0] === b.writes[0]));
        let at = 0;
        return numbered(ops.map((op) => ((op.primitives[0] as { op: string }).op === "add-node" ? sorted[at++]! : op)));
      };
      const fresh = portOf(which);
      committed(canonical, fresh, 1, app);
      const expected = indexed(fresh);
      expect(indexed(fresh, FAR).length).toBeGreaterThan(0);
      for (const [n, ops] of orders.entries()) {
        for (const groups of [1, 2, 3]) {
          const port = portOf(which);
          committed(order(ops), port, groups, app);
          expect(indexed(port, FAR), `order ${n}, groups ${groups}`).toEqual(indexed(fresh, FAR));
          expect(indexed(port), `order ${n}, groups ${groups}`).toEqual(expected);
        }
        // All of it in one group.
        const port = portOf(which);
        openPortStore<AnySchema>({ port, app, ...options() }).commitOps(order(ops));
        expect(indexed(port), `order ${n}, one group`).toEqual(expected);
        // And every seat served as memory serves it.
        const store = openPortStore<AnySchema>({ port, app, ...options() });
        // The memory store refuses a link before its records; it is folded from the order the records came first in, the same app.
        const memory = memoryOf(canonical, app);
        for (const id of ["p1", "p2", "p3"]) {
          const seat = { kind: "human", id, roles: ["staff"] } as Principal;
          expect(compare(untouched(throughThePort(store, seat, "task").items), untouched(memory.seenBy(seat).graph.nodesOfKind("task" as never))), `${id}, order ${n}`).toBeUndefined();
        }
      }
    });

    it(`keeps a record's far ends alike when it is taken out, added again, set aside or given another kind after a link came before it (${which} port)`, () => {
      const app = compiledApp(SMALL);
      const node = (id: string, kind: string, extra: Record<string, unknown> = {}) => ({ primitives: [{ op: "add-node", node: { id, kind, name: id, ...extra } } as never], writes: [id] });
      const link = (kind: string, from: string, to: string) => ({ primitives: [{ op: "add-edge", edge: { kind, from, to } } as never] });
      const patch = (id: string, after: Record<string, unknown>) => ({ primitives: [{ op: "patch-node", id, before: {}, after } as never], writes: [id] });
      const remove = (id: string, kind: string) => ({ primitives: [{ op: "remove-node", node: { id, kind } } as never], writes: [id] });
      const tail = [patch("t1", { $archived: true }), patch("t2", { kind: "person" }), remove("p2", "person"), node("p2", "person"), link("knows", "p2", "p1"), patch("t1", { $archived: false }), patch("t2", { kind: "task" })];
      const links = [link("for", "t1", "p1"), link("knows", "p2", "p1"), link("for", "t2", "p2")];
      const records = [node("p1", "person"), node("p2", "person"), node("t1", "task"), node("t2", "task")];
      const fresh = portOf(which);
      committed(numbered([...records, ...links, ...tail]), fresh, 5, app);
      const port = portOf(which);
      committed(numbered([...links, ...records, ...tail]), port, 5, app);
      expect(indexed(port)).toEqual(indexed(fresh));
    });

    it(`keeps a link said again, and a field held unique within it, as where the record came first, when the record arrives in a later group than the link (${which} port)`, () => {
      const app = compiledApp(SMALL);
      const node = (id: string, kind: string) => ({ primitives: [{ op: "add-node", node: { id, kind, name: id, ...(kind === "task" ? { code: "A" } : {}) } } as never], writes: [id] });
      const link = (kind: string, from: string, to: string) => ({ primitives: [{ op: "add-edge", edge: { kind, from, to } } as never] });
      const fresh = portOf(which);
      const first = openPortStore<AnySchema>({ port: fresh, app, ...options() });
      const canonical = numbered([node("p1", "person"), node("t1", "task"), link("for", "t1", "p1"), link("for", "t1", "p1")]);
      first.commitOps(canonical.slice(0, 3));
      first.commitOps(canonical.slice(3));
      const port = portOf(which);
      const later = openPortStore<AnySchema>({ port, app, ...options() });
      const arrived = numbered([link("for", "t1", "p1"), node("p1", "person"), node("t1", "task"), link("for", "t1", "p1")]);
      later.commitOps(arrived.slice(0, 1));
      // The records and the same link again, in one group.
      later.commitOps(arrived.slice(1));
      expect(indexed(port, [prefixRange(["F"])]).length).toBeGreaterThan(1);
      expect(indexed(port)).toEqual(indexed(fresh));
      expect(later.edgesOf("t1", { reason: "test", limit: 10, direction: "out" }).items.length).toBe(1);
    });

    it(`keeps every index alike and serves each seat as memory does, for random arrival orders of a seeded app (${which} port)`, () => {
      const seeds = which === "memory" ? [1, 2, 3, 4, 5, 6] : [7, 8, 9];
      const { canonical } = arrivals(0);
      const fresh = portOf(which);
      const freshStore = committed(canonical, fresh, 0);
      const expected = indexed(fresh);
      expect(seatsDiffer(memoryOf(canonical), freshStore)).toEqual([]);
      for (const seed of seeds) {
        const { shuffled } = arrivals(seed);
        const port = portOf(which);
        const store = committed(shuffled, port, seed);
        expect(indexed(port, FAR), `seed ${seed}`).toEqual(indexed(fresh, FAR));
        expect(indexed(port), `seed ${seed}`).toEqual(expected);
        expect(seatsDiffer(memoryOf(canonical), store, { touches: false }), `seed ${seed}`).toEqual([]);
      }
    });

    it(`builds a port's far ends again in steps, serving each seat as memory does before, between and after (${which} port)`, () => {
      const { canonical, shuffled } = arrivals(11);
      const later = numbered([...canonical, { author: ADMIN as never, primitives: [{ op: "add-edge", edge: { kind: "assignees", from: "t_0", to: "m_0" } } as never] }]).slice(-1)[0]!;
      const fresh = portOf(which);
      committed(canonical, fresh, 0);
      openPortStore<AnySchema>({ port: fresh, app: APP, ...options() }).commitOps([{ ...later, seq: canonical.length, id: `later${canonical.length}` }]);
      // A port kept in E's format 4, its far ends not all there: here, none of them.
      const port = portOf(which);
      committed(shuffled, port, 3);
      port.batch([...FAR.map((range) => ({ deleteRange: range })), { put: formatKey("E"), value: encodeNumber(4) }]);
      const memory = memoryOf(canonical);
      expect(seatsDiffer(memory, openPortStore<AnySchema>({ port, app: APP, ...options() }), { touches: false })).toEqual([]);
      let steps = 0;
      let rebuilt = rebuildFarEnds({ port, app: APP, ...options() }, { limit: 17 });
      steps++;
      // Another writer between two steps: kept by the writes that changed it.
      const between = openPortStore<AnySchema>({ port, app: APP, ...options() });
      between.commitOps([{ ...later, seq: shuffled.length, id: `later${shuffled.length}` }]);
      const after = memoryOf([...canonical, { ...later, seq: canonical.length, id: `later${canonical.length}` }]);
      expect(seatsDiffer(after, between, { touches: false })).toEqual([]);
      while (!rebuilt.done) {
        rebuilt = rebuildFarEnds({ port, app: APP, ...options() }, { limit: 17 });
        if (++steps > 1_000) throw new Error("never done");
      }
      expect(steps).toBeGreaterThan(2);
      expect(port.formats()["E"]).toBe(5);
      expect(indexed(port)).toEqual(indexed(fresh));
      expect(seatsDiffer(after, openPortStore<AnySchema>({ port, app: APP, ...options() }), { touches: false })).toEqual([]);
      expect(rebuildFarEnds({ port, app: APP, ...options() }).records).toBe(0);
    });
  }

  for (const which of ["memory", "sqlite"] as const)
    for (const steps of ["one step", "every step"] as const)
      it(`builds far ends again in steps beside a writer in another process, ${steps} of them between its read and its commit, ending as a port built in order (${which} port)`, () => {
        const { canonical, shuffled } = arrivals(13);
        // A link no record had: m_1's far ends and counts move with it.
        const link = { author: ADMIN as never, primitives: [{ op: "add-edge", edge: { kind: "assignees", from: "t_0", to: "m_1" } } as never] };
        const fresh = portOf(which);
        committed(numbered([...canonical, link]), fresh, 0);
        const port = portOf(which);
        committed(shuffled, port, 3);
        port.batch([...FAR.map((range) => ({ deleteRange: range })), { put: formatKey("E"), value: encodeNumber(4) }]);
        // Where the steps of E's build into format 5 stopped (`FORMAT_PATHS.E[4]`).
        const stoppedAt = encodeKey(["meta", "rebuilt", "E", 5]);
        const past = (key: Uint8Array | undefined) => key !== undefined && Buffer.compare(Buffer.from(key), Buffer.from(layout.records.entry("m_1"))) > 0;
        // The writer reads at the head, then the steps commit in another process, then the writer's batch, held to the head it read, commits.
        let stepped = 0;
        const racing: StoragePort = {
          get: (keys) => port.get(keys),
          scan: (range) => port.scan(range),
          formats: () => port.formats(),
          batch: (writes, expect) => {
            if (stepped === 0)
              for (let done = false; !done && (steps === "every step" || !past(port.get([stoppedAt])[0])); stepped++) done = rebuildFarEnds({ port, app: APP, ...options() }, { limit: 17 }).done;
            port.batch(writes, expect);
          },
        };
        openPortStore<AnySchema>({ port: racing, app: APP, ...options() }).commitOps([{ ...numbered([...shuffled, link]).at(-1)! }]);
        expect(stepped).toBeGreaterThan(1);
        // What the steps built before the writer committed is built again after it.
        expect(port.formats()["E"]).toBe(4);
        const memory = memoryOf(numbered([...canonical, link]));
        expect(seatsDiffer(memory, openPortStore<AnySchema>({ port, app: APP, ...options() }), { touches: false })).toEqual([]);
        for (let n = 0; !rebuildFarEnds({ port, app: APP, ...options() }, { limit: 17 }).done; n++) if (n > 1_000) throw new Error("never done");
        expect(port.formats()["E"]).toBe(5);
        expect(indexed(port, FAR)).toEqual(indexed(fresh, FAR));
        expect(indexed(port)).toEqual(indexed(fresh));
        expect(seatsDiffer(memory, openPortStore<AnySchema>({ port, app: APP, ...options() }), { touches: false })).toEqual([]);
      });

  it("builds again what a record keeps by its far ends after it was given another kind and back, its links gone between", () => {
    const app = compiledApp(SMALL);
    const node = (id: string, kind: string) => ({ primitives: [{ op: "add-node", node: { id, kind, name: id } } as never], writes: [id] });
    const link = (kind: string, from: string, to: string) => ({ primitives: [{ op: "add-edge", edge: { kind, from, to } } as never] });
    const unlink = (kind: string, from: string, to: string) => ({ primitives: [{ op: "remove-edge", edge: { kind, from, to } } as never] });
    const patch = (id: string, after: Record<string, unknown>) => ({ primitives: [{ op: "patch-node", id, before: {}, after } as never], writes: [id] });
    const log = numbered([node("p1", "person"), node("t1", "task"), link("for", "t1", "p1"), unlink("for", "t1", "p1"), patch("p1", { kind: "task" }), link("for", "t1", "p1"), patch("p1", { kind: "person" })]);
    const fresh = memoryPort();
    openPortStore<AnySchema>({ port: fresh, app, ...options() }).commitOps(log);
    // A port kept in E's format 4 whose far ends are not there, written on after.
    const port = memoryPort();
    openPortStore<AnySchema>({ port, app, ...options() }).commitOps(log.slice(0, 3));
    port.batch([...FAR.map((range) => ({ deleteRange: range })), { put: formatKey("E"), value: encodeNumber(4) }]);
    openPortStore<AnySchema>({ port, app, ...options() }).commitOps(log.slice(3, 5));
    while (!rebuildFarEnds({ port, app, ...options() }).done);
    openPortStore<AnySchema>({ port, app, ...options() }).commitOps(log.slice(5));
    expect(indexed(port, FAR)).toEqual(indexed(fresh, FAR));
    const seat = { kind: "human", id: "p1", roles: ["staff"] } as Principal;
    expect(openPortStore<AnySchema>({ port, app, ...options() }).countSeen(seat, "task").count).toBe(1);
  });

  it("keeps a record taken out of a port in E's format 4 and added again, as a person or as a task made a person, as a port built in order keeps it", () => {
    const app = compiledApp(SMALL);
    const node = (id: string, kind: string) => ({ primitives: [{ op: "add-node", node: { id, kind, name: id } } as never], writes: [id] });
    const link = (kind: string, from: string, to: string) => ({ primitives: [{ op: "add-edge", edge: { kind, from, to } } as never] });
    const remove = (id: string, kind: string) => ({ primitives: [{ op: "remove-node", node: { id, kind } } as never], writes: [id] });
    const patch = (id: string, after: Record<string, unknown>) => ({ primitives: [{ op: "patch-node", id, before: {}, after } as never], writes: [id] });
    const seat = { kind: "human", id: "p1", roles: ["staff"] } as Principal;
    const again = [[node("p1", "person"), link("for", "t1", "p1")], [node("p1", "task"), link("for", "t1", "p1"), patch("p1", { kind: "person" })]];
    for (const [n, back] of again.entries()) {
      const log = numbered([node("p1", "person"), node("t1", "task"), link("for", "t1", "p1"), remove("p1", "person"), ...back]);
      const fresh = memoryPort();
      openPortStore<AnySchema>({ port: fresh, app, ...options() }).commitOps(log);
      const port = memoryPort();
      openPortStore<AnySchema>({ port, app, ...options() }).commitOps(log.slice(0, 3));
      port.batch([...FAR.map((range) => ({ deleteRange: range })), { put: formatKey("E"), value: encodeNumber(4) }]);
      openPortStore<AnySchema>({ port, app, ...options() }).commitOps(log.slice(3, 4));
      while (!rebuildFarEnds({ port, app, ...options() }).done);
      openPortStore<AnySchema>({ port, app, ...options() }).commitOps(log.slice(4));
      expect(indexed(port, FAR), `back ${n}`).toEqual(indexed(fresh, FAR));
      expect(openPortStore<AnySchema>({ port, app, ...options() }).countSeen(seat, "task").count, `back ${n}`).toBe(1);
    }
  });

  it("builds far ends again in steps beside writers in another process that add records no link reaches", () => {
    const app = compiledApp(SMALL);
    const node = (id: string, kind: string) => ({ primitives: [{ op: "add-node", node: { id, kind, name: id } } as never], writes: [id] });
    const link = (kind: string, from: string, to: string) => ({ primitives: [{ op: "add-edge", edge: { kind, from, to } } as never] });
    const first = [node("p1", "person"), ...Array.from({ length: 20 }, (_, n) => node(`t${String(n).padStart(2, "0")}`, "task")), link("for", "t00", "p1")];
    const port = memoryPort();
    openPortStore<AnySchema>({ port, app, ...options() }).commitOps(numbered(first));
    port.batch([...FAR.map((range) => ({ deleteRange: range })), { put: formatKey("E"), value: encodeNumber(4) }]);
    let steps = 0;
    let done = false;
    const racing: StoragePort = { get: (keys) => port.get(keys), scan: (range) => port.scan(range), formats: () => port.formats(), batch: (writes, expect) => {
      done = rebuildFarEnds({ port, app, ...options() }, { limit: 5 }).done;
      steps++;
      port.batch(writes, expect);
    } };
    for (let n = 0; n < 30 && !done; n++) openPortStore<AnySchema>({ port: racing, app, ...options() }).commitOps([numbered([...first, ...Array.from({ length: n + 1 }, (_, at) => node(`u${at}`, "task"))]).at(-1)!]);
    expect(done).toBe(true);
    expect(steps).toBeLessThan(30);
    expect(port.formats()["E"]).toBe(5);
  });

  it("refuses to build far ends again on a port whose E lacks more than them, and a step whose head moved", () => {
    const { canonical } = arrivals(0, 60);
    const old = memoryPort();
    committed(canonical, old, 0);
    old.batch([{ put: formatKey("E"), value: encodeNumber(3) }]);
    expect(() => rebuildFarEnds({ port: old, app: APP, ...options() })).toThrow(/build the port again from the app's log/);
    const inner = memoryPort();
    committed(canonical, inner, 0);
    inner.batch([{ put: formatKey("E"), value: encodeNumber(4) }]);
    // Another writer commits while the step reads: the step's batch finds the head moved.
    let once = true;
    const moving: StoragePort = {
      get: (keys) => inner.get(keys),
      scan: (range) => inner.scan(range),
      formats: () => inner.formats(),
      batch: (writes, expect) => {
        if (once && expect !== undefined) {
          once = false;
          openPortStore<AnySchema>({ port: inner, app: APP, ...options() }).commitOps([{ ...numbered([...canonical, { primitives: [{ op: "add-node", node: { id: "g_zz", kind: "tag", name: "late" } } as never], writes: ["g_zz"] }]).at(-1)! }]);
        }
        inner.batch(writes, expect);
      },
    };
    expect(() => rebuildFarEnds({ port: moving, app: APP, ...options() })).toThrow(StorageHeadMovedError);
    expect(inner.formats()["E"]).toBe(4);
    expect([...inner.scan({ ...layout.E.allFar(), limit: 1 })].length).toBe(1);
  });
});
