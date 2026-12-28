import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { GraviewApp } from "../../src/app.js";
import { compileDocumentWithoutCheck } from "../../src/document/compile.js";
import { planMigration, type StoredGraph } from "../../src/document/index.js";
import type { GraviewDocument } from "../../src/document/schema.js";
import type { Primitive } from "../../src/graph/primitives.js";
import type { AnyGraphNode, GraphEdge, GraphSnapshot } from "../../src/graph/types.js";
import type { Operation } from "../../src/ops/types.js";
import type { Principal } from "../../src/permissions/types.js";
import { decodeRecord, parsed, SHAPE_KEY, text } from "../../src/storage/kept.js";
import { compareKeys, decodeKey, encodeKey, EVERY_KEY, prefixRange } from "../../src/storage/key.js";
import { layout, LAYOUT_PREFIXES } from "../../src/storage/layouts.js";
import { memoryPort } from "../../src/storage/memory.js";
import { abandonPortMigration, applyPortMigration, beginPortMigration, MIGRATION_KEY, migrationProgressSeenBy, MigrationReplansSpent, lastPortMigration, portMigrationOf, stepPortMigration, type MigrationProgress, type PortMigrationHooks } from "../../src/storage/migration.js";
import { PortNotReady } from "../../src/storage/not-ready.js";
import { openPortStore, PortStore } from "../../src/storage/port-store.js";
import { keptHead, type StoragePort, type Write } from "../../src/storage/port.js";
import { comparePortShapes, portShapeOf } from "../../src/storage/port-shape.js";
import type { TalkSwitch } from "../../src/rooms/talk-shape.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { migrationWorld, type MigrationWorld } from "../support/migration-worlds.js";
import { canonical, fold } from "../support/unseen-worlds.js";

/*
 * A MIGRATION APPLIED IN PAGES OVER A PORT IS THE ONE PLANNED WHOLE (Cloud
 * PS-9, Graview HQ feature:f-port-migrations, the applying half). A world's
 * records are kept in a port under the declaration before; its change is
 * planned as a preview, acknowledged, planned again with writes held, and
 * applied a few entries a step, each staged page committed as ops of one
 * batch, then flipped to the declaration after. The ops it commits are the
 * whole plan's primitives in order, and folded they give the graph the
 * whole plan's one op gives. While it applies, every read and every write
 * of a store over the port is not ready, and no batch lands in part. A step
 * that throws after its batch, a step that throws before it, a step taken
 * twice and the port opened again between steps leave the same bytes as a
 * run with none of them.
 */

/** Worlds whose declarations both compile (a world's change may leave a relation to a kind it renamed, which the planner reads and no app is compiled from): taken by seed until there are this many. */
const WORLDS = 200;
const SQLITE_WORLDS = 12;
const OWNER: Principal = { kind: "human", id: "ann", roles: ["owner"] };
const MEMBER: Principal = { kind: "human", id: "bo", roles: ["member"] };
const ACKNOWLEDGED = Date.parse("2026-12-28T10:00:00.000Z");

type App = Pick<GraviewApp, "schema" | "policy">;

function compiled(document: GraviewDocument): App | undefined {
  const out = compileDocumentWithoutCheck(document);
  return out.ok ? out.app : undefined;
}

/** The world written into a port under the declaration before, as one op, as an import writes one. */
function seeded(world: MigrationWorld, port: StoragePort, beforeApp: App): void {
  const store = openPortStore({ app: beforeApp as never, port, ...(world.options.talk !== undefined ? { talk: world.options.talk } : {}) });
  const primitives: Primitive[] = [...world.graph.nodes.map((node) => ({ op: "add-node", node: node as unknown as AnyGraphNode }) as Primitive), ...world.graph.edges.map((edge) => ({ op: "add-edge", edge }) as Primitive)];
  store.commitOps([{ id: "seed", seq: 0, batch: "seed", author: { kind: "system" }, intent: "The world", mutation: null, primitives, reads: [], writes: [], at: "2026-12-01T00:00:00.000Z" } as Operation]);
}

/** The port's records and links as one graph, in the order a migration reads them. */
function keptGraph(port: StoragePort): StoredGraph {
  const records = [...port.scan({ ...layout.records.all(), limit: Number.MAX_SAFE_INTEGER })].map(([, value]) => decodeRecord(value));
  const order = (one: (typeof records)[number]) => encodeKey([one.node.kind, one.rank, one.node.id]);
  const nodes = records.sort((a, b) => compareKeys(order(a), order(b))).map((one) => one.node as unknown as Record<string, unknown>);
  const edges = [...port.scan({ ...layout.E.all(), limit: Number.MAX_SAFE_INTEGER })].filter(([key]) => decodeKey(key)[3] === "out").map(([, value]) => parsed<GraphEdge>(value));
  return { nodes, edges };
}

const logOf = (port: StoragePort, from = 0): Operation[] => [...port.scan({ ...layout.log.between(from, keptHead(port)), limit: Number.MAX_SAFE_INTEGER })].map(([, value]) => parsed<Operation>(value));

/** Every entry a port keeps, in key order: what two ports are compared by. */
const entries = (port: StoragePort) => [...port.scan({ ...EVERY_KEY, limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => [Buffer.from(key).toString("hex"), Buffer.from(value).toString("hex")]);

function copied(port: StoragePort): StoragePort {
  const copy = memoryPort();
  copy.batch([...port.scan({ ...EVERY_KEY, limit: Number.MAX_SAFE_INTEGER })].map(([put, value]) => ({ put, value })));
  return copy;
}

interface Kept {
  port: StoragePort;
  reopen(): void;
  close(): void;
}

function inMemory(): Kept {
  const kept: Kept = { port: memoryPort(), reopen: () => (kept.port = copied(kept.port)), close: () => undefined };
  return kept;
}

function inSqlite(): Kept {
  const dir = mkdtempSync(join(tmpdir(), "graview-migration-apply-"));
  const file = join(dir, "port.db");
  let database = new DatabaseSync(file);
  const kept: Kept = {
    port: sqlitePort({ database }),
    reopen() {
      database.close();
      database = new DatabaseSync(file);
      kept.port = sqlitePort({ database });
    },
    close() {
      database.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
  return kept;
}

/** A port whose next batch is applied and then throws, as a host's lost reply would; or, `before`, throws and applies nothing. */
function throwingBatch(port: StoragePort, when: "after" | "before"): StoragePort {
  return {
    get: (keys) => port.get(keys),
    scan: (range) => port.scan(range),
    formats: () => port.formats(),
    batch(writes: readonly Write[], expect) {
      if (when === "before") throw new Error("The host failed the batch.");
      port.batch(writes, expect);
      throw new Error("The host lost the reply.");
    },
  };
}

/** How much a step may read, from how many steps the job has taken: the same in a run with hazards as in one without. */
function budgetOf(port: StoragePort): { readonly limit: number; readonly wallMs: number; readonly now: () => number } {
  const taken = (parsed<{ taken?: number }>(port.get([MIGRATION_KEY])[0]!).taken ?? 0) + 1;
  return { limit: taken % 9 === 0 ? 1000 : 1 + ((taken * 5) % 7), wallMs: 1e9, now: () => ACKNOWLEDGED };
}

const NOT_READY = (store: PortStore, kind: string): (() => unknown)[] => [
  ...READS(store, kind),
  () => store.apply({ name: "anything", args: {} }, { author: OWNER }),
  () => store.commit([{ act: { name: "anything", args: {} }, author: OWNER }]),
  () => store.applyAll([{ name: "anything", args: {} }], { author: OWNER }),
  () => store.undo("seed", { author: OWNER }),
  () => store.commitOps([{ id: "late", seq: store.head, batch: "late", author: { kind: "system" }, intent: "Late", mutation: null, primitives: [], reads: [], writes: [], at: "2026-12-02T00:00:00.000Z" } as Operation]),
  () => store.propose([{ name: "anything", args: {} }], { author: OWNER }),
  () => store.voteSuggestion("anything", true as never, { author: OWNER }),
];

const READS = (store: PortStore, kind: string): (() => unknown)[] => [
  () => store.listPage(OWNER, { kind, limit: 5 }),
  () => store.countSeen(OWNER, kind),
  () => store.node("anything"),
  () => store.openWindow(OWNER, { kind, limit: 5 }),
  () => store.catchUp(OWNER, { kind, limit: 5 }, { from: 0, held: [] }),
  () => store.scanKind(kind, { reason: "list", limit: 5 } as never),
  () => store.countKind(kind, { reason: "list" } as never),
  () => store.edgesOf("anything", { reason: "list", limit: 5, direction: "out" } as never),
  () => store.logPage({ reason: "catch-up", from: 0, limit: 5 } as never),
];

/** Every read and write a store over the port is asked for is not ready. */
function holdsEverything(port: StoragePort, beforeApp: App, world: MigrationWorld): void {
  const store = openPortStore({ app: beforeApp as never, port, ...(world.options.talk !== undefined ? { talk: world.options.talk } : {}) });
  const kind = (beforeApp.schema.kinds as readonly string[])[0]!;
  for (const ask of NOT_READY(store, kind)) expect(ask).toThrow(PortNotReady);
}

interface Hazards {
  readonly on: boolean;
  /** Checked between steps while the change applies: every read and write held. */
  readonly holds?: (port: StoragePort) => void;
}

/** One step with a hazard chosen by the step's number, or none. */
function stepWith(kept: Kept, hooks: Partial<PortMigrationHooks>, hazards: Hazards, n: number): MigrationProgress | undefined {
  const budget = { ...budgetOf(kept.port), ...hooks };
  if (!hazards.on) return stepPortMigration(kept.port, budget);
  switch (n % 4) {
    case 0: {
      // Throws after its batch: taken again, it goes on from where its batch left the job.
      expect(() => stepPortMigration(throwingBatch(kept.port, "after"), budget)).toThrow("lost the reply");
      return undefined;
    }
    case 1: {
      // Throws before its batch: nothing of it is kept.
      const was = entries(kept.port);
      expect(() => stepPortMigration(throwingBatch(kept.port, "before"), budget)).toThrow("failed the batch");
      expect(entries(kept.port)).toEqual(was);
      return stepPortMigration(kept.port, budget);
    }
    case 2: {
      // Taken twice from the same port, it writes the same bytes.
      const twin = copied(kept.port);
      stepPortMigration(twin, { ...budgetOf(twin), ...hooks });
      const progress = stepPortMigration(kept.port, budget);
      expect(entries(kept.port)).toEqual(entries(twin));
      return progress;
    }
    default:
      kept.reopen();
      return stepPortMigration(kept.port, { ...budgetOf(kept.port), ...hooks });
  }
}

/** The change planned as a preview, acknowledged and applied to its end; the steps it took. */
function migrate(world: MigrationWorld, kept: Kept, apps: { readonly before: App; readonly after: App }, hazards: Hazards, hooks: Partial<PortMigrationHooks> = {}): number {
  beginPortMigration(kept.port, { version: 7, before: world.before, after: world.after, ...(world.options.fills ? { fills: world.options.fills } : {}), ...(world.options.talk !== undefined ? { talk: world.options.talk } : {}), author: "person:ann", now: () => ACKNOWLEDGED });
  let n = 0;
  while (portMigrationOf(kept.port)!.phase !== "planned") {
    if (++n > 100_000) throw new Error("The job never finished planning.");
    stepWith(kept, {}, hazards, n);
  }
  const acknowledge = { beforeApp: apps.before, afterApp: apps.after, now: () => ACKNOWLEDGED };
  const talk = world.options.talk !== undefined ? { talk: world.options.talk } : {};
  const sameShape = new PortStore({ app: apps.before as never, port: kept.port, ...talk }).shape.said === new PortStore({ app: apps.after as never, port: kept.port, ...talk }).shape.said;
  if (sameShape) shapesKept++;
  applyPortMigration(kept.port, { head: keptHead(kept.port), ...acknowledge });
  // Acknowledged twice, it is the same job: nothing more is held or counted.
  const acknowledged = entries(kept.port);
  applyPortMigration(kept.port, { head: keptHead(kept.port), ...acknowledge });
  expect(entries(kept.port)).toEqual(acknowledged);
  for (;;) {
    const job = portMigrationOf(kept.port);
    if (!job) break;
    if (++n > 200_000) throw new Error("The job never finished applying.");
    if (job.phase === "applying" || job.phase === "indexing") hazards.holds?.(kept.port);
    if (job.phase === "planning") {
      // Planned again with writes held: reads are open, writes are not.
      const store = openPortStore({ app: apps.before as never, port: kept.port, ...(world.options.talk !== undefined ? { talk: world.options.talk } : {}) });
      expect(() => store.commit([{ act: { name: "anything", args: {} }, author: OWNER }])).toThrow(PortNotReady);
    }
    expect(job.phase).not.toBe("planned");
    stepWith(kept, { afterApp: apps.after, ...hooks }, hazards, n);
  }
  return n;
}

/*
 * THE EQUIVALENCE (design, section 4, item 4): after the flip, every key
 * range of `LAYOUT_PREFIXES` is byte-equal to a port built fresh under the
 * app after the change. Fresh is built from the migrated port's own log,
 * every op of it committed into an empty port under `afterApp`, so every
 * index is written under the shape after from the first op, and its graph
 * is the folded graph by construction; built from the log, each record
 * keeps the rank, seq, writers and maker its ops gave it, so nothing of a
 * record needs leaving out. Two keys are left out, both `meta`, both there
 * by design and in the migrated port alone: `["meta", "migrated"]`, what
 * the flip wrote, and `["meta", "migration-replans"]`, when the change was
 * planned again with writes held. Nothing else is: not the log, not the
 * head, not the shape, not a count.
 */
const BY_DESIGN = new Set([encodeKey(["meta", "migrated"]), encodeKey(["meta", "migration-replans"])].map((key) => Buffer.from(key).toString("hex")));

/** A port built fresh under `app` from every op `port`'s log holds. */
function freshFromLog(port: StoragePort, app: App, talk: TalkSwitch | undefined): StoragePort {
  const fresh = memoryPort();
  openPortStore({ app: app as never, port: fresh, ...(talk !== undefined ? { talk } : {}) }).commitOps(logOf(port));
  return fresh;
}

/** Every key range of the layouts, as two ports keep them, but what differs by design; and the first key where they differ, by its layout. */
function differsFromFresh(port: StoragePort, app: App, talk: TalkSwitch | undefined): string | undefined {
  const fresh = freshFromLog(port, app, talk);
  for (const prefix of LAYOUT_PREFIXES) {
    const range = prefixRange([prefix]);
    const of = (one: StoragePort) => [...one.scan({ ...range, limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => [Buffer.from(key).toString("hex"), Buffer.from(value).toString("hex")] as const).filter(([key]) => !BY_DESIGN.has(key));
    const a = of(port);
    const b = of(fresh);
    for (let at = 0; at < Math.max(a.length, b.length); at++) {
      if (a[at]?.[0] === b[at]?.[0] && a[at]?.[1] === b[at]?.[1]) continue;
      const said = (entry: readonly [string, string] | undefined) => (entry === undefined ? "nothing" : `${JSON.stringify(decodeKey(Buffer.from(entry[0], "hex")), (_, v: unknown) => (v instanceof Uint8Array ? Buffer.from(v).toString("hex") : v))} = ${entry[1].slice(0, 80)}`);
      return `${String(prefix)}: migrated ${said(a[at])}, fresh ${said(b[at])}`;
    }
  }
  // And nothing outside the layouts.
  const inLayouts = (key: string): boolean => {
    const bytes = Buffer.from(key, "hex");
    return LAYOUT_PREFIXES.some((prefix) => {
      const range = prefixRange([prefix]);
      return compareKeys(bytes, range.from) >= 0 && compareKeys(bytes, range.to) < 0;
    });
  };
  const outside = (one: StoragePort) => entries(one).filter(([key]) => !BY_DESIGN.has(key!) && !inLayouts(key!));
  const a = outside(port);
  const b = outside(fresh);
  return JSON.stringify(a) === JSON.stringify(b) ? undefined : `outside the layouts: migrated ${JSON.stringify(a)}, fresh ${JSON.stringify(b)}`;
}

/** How many worlds changed each part of the shape, so each is held for some. */
const shapeChanges = new Map<string, number>();

/** The whole plan's primitives as one op over the seeded graph, folded as a client folds it; and the same for the ops the port committed. */
function folded(schema: App["schema"], from: GraphSnapshot, ops: readonly Operation[]): string | Error {
  try {
    return canonical(fold(schema, ops, from));
  } catch (error) {
    return error as Error;
  }
}

/** The graph a port keeps, in an order of its own: what two ports holding the same records and links read alike. */
const keptCanonical = (port: StoragePort): string => {
  const graph = keptGraph(port);
  return canonical({ nodes: graph.nodes as never, edges: graph.edges } as GraphSnapshot);
};

/** How many worlds' changes keep the shape the indexes are kept by, and so apply with nothing set aside. */
let shapesKept = 0;

/** How many worlds the whole plan's op folded as a client folds it (a graph that judges each write refuses some worlds' records), so the claim is held for some. */
let clientFolded = 0;

function appliesWhole(world: MigrationWorld, seed: number, keptOf: () => Kept): boolean {
  const before = compiled(world.before);
  const after = compiled(world.after);
  if (!before || !after) return false;
  const apps = { before, after };
  const clean = keptOf();
  const hazarded = keptOf();
  try {
    seeded(world, clean.port, before);
    seeded(world, hazarded.port, before);
    const seedHead = keptHead(clean.port);
    const graph = keptGraph(clean.port);
    const whole = planMigration(world.before, world.after, graph, world.options);
    migrate(world, clean, apps, { on: false });
    migrate(world, hazarded, apps, { on: true, holds: (port) => holdsEverything(port, before, world) });

    // A retry, a step taken twice, a step that failed and a port opened again between steps leave the same bytes.
    expect(entries(hazarded.port), `world ${seed}: hazards`).toEqual(entries(clean.port));

    // The ops are the whole plan's primitives, in order, as one batch; the last one says the plan's words.
    const ops = logOf(clean.port, seedHead);
    expect(ops.flatMap((op) => op.primitives), `world ${seed}: the ops' primitives`).toEqual(whole.primitives);
    if (whole.primitives.length > 0) {
      expect(ops.map((op) => op.id)).toEqual(ops.map((_, n) => `migration:v7:${n}`));
      expect(new Set(ops.map((op) => op.batch))).toEqual(new Set(["migration:v7"]));
      expect(ops.at(-1)!.intent).toBe(whole.words.join(" ") || "Change the app to version 7");
    } else expect(ops).toEqual([]);

    // Folded, the ops give the graph the whole plan's one op gives: through the port, and as a client folds them.
    const wholePort = memoryPort();
    seeded(world, wholePort, before);
    const wholeStore = new PortStore({ app: after as never, port: wholePort, ...(world.options.talk !== undefined ? { talk: world.options.talk } : {}) });
    // Kept under the shape after, as one op over the whole graph would be.
    wholePort.batch([{ put: SHAPE_KEY, value: new TextEncoder().encode(wholeStore.shape.said) }]);
    wholeStore.commitOps(whole.primitives.length > 0 ? [{ ...ops[0]!, id: "whole", primitives: whole.primitives }] : []);
    expect(keptCanonical(clean.port), `world ${seed}: folded through the port`).toBe(keptCanonical(wholePort));
    const start = { nodes: graph.nodes, edges: graph.edges } as unknown as GraphSnapshot;
    const wholeFolded = folded(after.schema, start, whole.primitives.length > 0 ? [{ ...ops[0]!, primitives: whole.primitives }] : []);
    if (typeof wholeFolded === "string") clientFolded++;
    if (typeof wholeFolded === "string") expect(folded(after.schema, start, ops), `world ${seed}: folded as a client folds`).toBe(wholeFolded);

    // Every key range is byte-equal to a port built fresh under the app after, the shape's every part built again.
    for (const change of comparePortShapes(before, after).changes) shapeChanges.set(change, (shapeChanges.get(change) ?? 0) + 1);
    expect(differsFromFresh(clean.port, after, world.options.talk), `world ${seed}: a port built fresh under the app after`).toBeUndefined();

    // Flipped: the shape after, no marker, no job left; the port opens under the app after.
    expect(text(clean.port.get([SHAPE_KEY])[0]!)).toBe(new PortStore({ app: after as never, port: clean.port, ...(world.options.talk !== undefined ? { talk: world.options.talk } : {}) }).shape.said);
    expect(clean.port.get([MIGRATION_KEY])[0]).toBeUndefined();
    expect([...clean.port.scan({ ...layout.job.all(), limit: 1 })]).toEqual([]);
    expect(() => openPortStore({ app: after as never, port: clean.port, ...(world.options.talk !== undefined ? { talk: world.options.talk } : {}) })).not.toThrow();
    return true;
  } finally {
    clean.close();
    hazarded.close();
  }
}

/** A small app whose change drops a required field: what a record added between the preview and its acknowledgment changes the counts of, and a shape of its own on each side. */
const TASKS_BEFORE = { format: "graview-document", formatVersion: 2, name: "Tasks", kinds: { task: { fields: { title: { type: "string" }, size: { type: "number", required: true } } } } } as unknown as GraviewDocument;
const TASKS_AFTER = { format: "graview-document", formatVersion: 2, name: "Tasks", kinds: { task: { fields: { title: { type: "string" } } } } } as unknown as GraviewDocument;
const TASKS: MigrationWorld = { before: TASKS_BEFORE, after: TASKS_AFTER, graph: { nodes: Array.from({ length: 12 }, (_, i) => ({ id: `task:${i}`, kind: "task", title: `T${i}`, size: i })), edges: [] }, options: {} };

const TASKS_APP = (): App => compiled(TASKS_BEFORE)!;

function tasks(): { readonly port: StoragePort; readonly before: App; readonly after: App; readonly store: PortStore } {
  const before = compiled(TASKS_BEFORE)!;
  const after = compiled(TASKS_AFTER)!;
  const port = memoryPort();
  seeded(TASKS, port, before);
  return { port, before, after, store: openPortStore({ app: before as never, port }) };
}

const addTask = (store: PortStore, id: string): void => store.commitOps([{ id: `add-${id}`, seq: keptHead(store.port), batch: `add-${id}`, author: { kind: "system" }, intent: "Add", mutation: null, primitives: [{ op: "add-node", node: { id, kind: "task", title: id, size: 3 } as unknown as AnyGraphNode }], reads: [], writes: [], at: "2026-12-02T00:00:00.000Z" } as Operation]);

function planned(port: StoragePort, version = 2): MigrationProgress {
  beginPortMigration(port, { version, before: TASKS_BEFORE, after: TASKS_AFTER });
  let progress = stepPortMigration(port, { limit: 4 });
  while (progress.phase !== "planned") progress = stepPortMigration(port, { limit: 4 });
  return progress;
}

function stepTo(port: StoragePort, phase: string, hooks: Partial<PortMigrationHooks>): MigrationProgress {
  for (let n = 0; n < 10_000; n++) {
    const progress = stepPortMigration(port, { limit: 3, ...hooks });
    if (progress.phase === phase || progress.swept) return progress;
  }
  throw new Error(`The job never reached ${phase}.`);
}

describe("a migration applied in pages over a port is the one planned whole", () => {
  // A word coerced to a date is read as a moment in the zone it runs in (`Date.parse`): the plans are made in UTC.
  const zone = process.env["TZ"];
  beforeAll(() => {
    process.env["TZ"] = "UTC";
  });
  afterAll(() => {
    if (zone === undefined) delete process.env["TZ"];
    else process.env["TZ"] = zone;
  });

  it(`in the memory port, the ops are the whole plan's and fold to its graph, every read and write is held while it applies, and every hazard leaves the same bytes (${WORLDS} worlds)`, { timeout: 600_000 }, () => {
    let ran = 0;
    for (let seed = 1; ran < WORLDS; seed++) {
      expect(seed, "most worlds compile").toBeLessThan(WORLDS * 3);
      if (appliesWhole(migrationWorld(seed), seed, inMemory)) ran++;
    }
    expect(clientFolded).toBeGreaterThan(WORLDS / 10);
    expect(shapesKept).toBeGreaterThan(WORLDS / 10);
    // Each part of the shape a change can alter is altered in some worlds.
    for (const change of ["kinds", "people kinds", "required fields", "choices", "fields the field index keeps"]) expect(shapeChanges.get(change) ?? 0, change).toBeGreaterThan(change === "kinds" ? 0 : WORLDS / 20);
  });

  it(`in a SQLite port opened again from its file between steps, the same (${SQLITE_WORLDS} worlds)`, { timeout: 300_000 }, () => {
    let ran = 0;
    for (let seed = 1; ran < SQLITE_WORLDS; seed++) {
      expect(seed, "most worlds compile").toBeLessThan(SQLITE_WORLDS * 3);
      if (appliesWhole(migrationWorld(seed * 31), seed * 31, inSqlite)) ran++;
    }
  });

  it("a change planned again that counts otherwise than its preview stops before applying, opens writes again and says its new preview", () => {
    const { port, after, store } = tasks();
    const preview = planned(port).preview!;
    expect(preview.counts.cleared).toBe(12);
    // Written between the preview and its acknowledgment: a value more to clear.
    addTask(store, "task:new");
    const job = applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after });
    expect(job).toMatchObject({ phase: "planning", held: true });
    expect(() => addTask(store, "task:held")).toThrow(PortNotReady);
    expect(store.listPage(OWNER, { kind: "task", limit: 50 }).items.length).toBe(13);
    const stopped = stepTo(port, "planned", { afterApp: after });
    expect(stopped).toMatchObject({ phase: "planned", held: false, stopped: true });
    expect(stopped.preview!.counts.cleared).toBe(13);
    expect(text(port.get([SHAPE_KEY])[0]!)).toBe(portShapeOf(compiled(TASKS_BEFORE)!));
    // Writes are open again, and nothing of the change was written.
    expect(logOf(port).map((op) => op.id)).toEqual(["seed", "add-task:new"]);
    addTask(store, "task:after");
    expect(store.head).toBe(3);
  });

  it("a change is planned again with writes held at most three times an hour: after that it is refused until a preview is planned again or the hour passes", () => {
    const { port, after, store } = tasks();
    planned(port);
    let clock = ACKNOWLEDGED;
    for (let n = 0; n < 3; n++) {
      addTask(store, `task:between-${n}`);
      applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, now: () => (clock += 60_000) });
      expect(stepTo(port, "planned", { afterApp: after }).stopped).toBe(true);
    }
    expect(() => applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, now: () => clock + 60_000 })).toThrow(MigrationReplansSpent);
    // A host's tier says its own number.
    expect(applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, limits: { migrationReplans: 4 }, now: () => clock + 60_000 }).held).toBe(true);
    abandonPortMigration(port);
    planned(port, 3);
    expect(() => applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, now: () => clock + 120_000 })).toThrow(MigrationReplansSpent);
    expect(applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, now: () => clock + 3_600_000 }).held).toBe(true);
  });

  it("the flip's own meta lands in the batch with the new shape, or neither does", () => {
    const { port, after } = tasks();
    planned(port);
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after });
    const versionKey = encodeKey(["meta", "host", "version"]);
    const flipMeta = () => [{ put: versionKey, value: new TextEncoder().encode("v2") }];
    let progress = stepTo(port, "indexing", { afterApp: after, flipMeta });
    while (parsed<{ stage: string }>(port.get([MIGRATION_KEY])[0]!).stage !== "flip") progress = stepPortMigration(port, { afterApp: after, flipMeta });
    const shapeBefore = text(port.get([SHAPE_KEY])[0]!);
    const was = entries(port);
    // The host's batch fails: neither its meta nor the shape is kept.
    expect(() => stepPortMigration(throwingBatch(port, "before"), { afterApp: after, flipMeta })).toThrow("failed the batch");
    // A meta write that is no write refuses the whole batch.
    expect(() => stepPortMigration(port, { afterApp: after, flipMeta: () => [{ put: versionKey, value: "v2" as never }] })).toThrow();
    expect(entries(port)).toEqual(was);
    expect(port.get([versionKey])[0]).toBeUndefined();
    expect(text(port.get([SHAPE_KEY])[0]!)).toBe(shapeBefore);
    progress = stepPortMigration(port, { afterApp: after, flipMeta });
    expect(progress).toMatchObject({ phase: "flipped", held: false, finished: { id: "migration:v2", version: 2, from: 1, to: keptHead(port), batch: "migration:v2" } });
    expect(text(port.get([versionKey])[0]!)).toBe("v2");
    expect(text(port.get([SHAPE_KEY])[0]!)).toBe(portShapeOf(after));
  });

  it("a migration is abandoned while it plans, planned again with writes held included, and refused once it applies", () => {
    const { port, after, store } = tasks();
    planned(port);
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after });
    stepPortMigration(port, { limit: 2 });
    // Abandoned while planned again under the hold: writes open again.
    expect(abandonPortMigration(port)).toBe(true);
    expect(port.get([MIGRATION_KEY])[0]).toBeUndefined();
    expect([...port.scan({ ...layout.job.all(), limit: 1 })]).toEqual([]);
    addTask(store, "task:open");
    planned(port, 3);
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after });
    for (const phase of ["applying", "indexing", "flipped"] as const) {
      stepTo(port, phase, { afterApp: after });
      expect(portMigrationOf(port)?.phase ?? "flipped").toBe(phase);
      if (portMigrationOf(port)) expect(() => abandonPortMigration(port), phase).toThrow(/cannot be abandoned/);
    }
  });

  it("each op holds at most perOp primitives, each page passes through the host's rewrite and its judge of misfits, and a page the judge refuses writes nothing", () => {
    const { port, after } = tasks();
    const whole = planMigration(TASKS_BEFORE, TASKS_AFTER, keptGraph(port), {});
    planned(port);
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after });
    stepTo(port, "applying", { afterApp: after });
    const seen: number[] = [];
    let refuse = true;
    const hooks: Partial<PortMigrationHooks> = {
      afterApp: after,
      limits: { perOp: { primitives: 2 } },
      rewritePrimitives: (primitives, app) => {
        expect(app).toBe(after);
        seen.push(primitives.length);
        return primitives;
      },
      judgeMisfits: () => {
        if (refuse) throw new Error("A misfit.");
      },
    };
    const was = entries(port);
    expect(() => stepPortMigration(port, { limit: 5, ...hooks })).toThrow("A misfit.");
    expect(entries(port)).toEqual(was);
    refuse = false;
    while (portMigrationOf(port)) stepPortMigration(port, { limit: 5, ...hooks });
    const ops = logOf(port, 1);
    expect(ops.every((op) => op.primitives.length <= 2)).toBe(true);
    expect(ops.flatMap((op) => op.primitives)).toEqual(whole.primitives);
    expect(seen.reduce((a, b) => a + b, 0)).toBe(whole.primitives.length + seen[0]!);
  });

  it("a step that applies is handed the app after the change, the same one each time, and a store opened under it before the flip is refused", () => {
    const { port, before, after } = tasks();
    planned(port);
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after });
    stepTo(port, "applying", { afterApp: after });
    expect(() => stepPortMigration(port)).toThrow(/afterApp/);
    expect(() => stepPortMigration(port, { afterApp: before })).toThrow(/same app/);
    expect(() => openPortStore({ app: after as never, port })).toThrow(/changing/);
    expect(() => openPortStore({ app: before as never, port })).not.toThrow();
  });

  it("a change that leaves the shape alone and renames a field opens under the declaration before alone until its flip, and never after it", () => {
    // Renaming a field nothing requires keeps the shape.
    const before = { format: "graview-document", formatVersion: 2, name: "Notes", kinds: { note: { fields: { title: { type: "string" }, body: { type: "string" } } } } } as unknown as GraviewDocument;
    const renamed = { format: "graview-document", formatVersion: 2, name: "Notes", kinds: { note: { fields: { title: { type: "string" }, text: { type: "string", renamedFrom: "body" } } } } } as unknown as GraviewDocument;
    const notes = memoryPort();
    seeded({ before, after: renamed, graph: { nodes: [{ id: "note:1", kind: "note", title: "A", body: "b" }], edges: [] }, options: {} }, notes, compiled(before)!);
    beginPortMigration(notes, { version: 2, before, after: renamed });
    while (portMigrationOf(notes)!.phase !== "planned") stepPortMigration(notes);
    applyPortMigration(notes, { head: keptHead(notes), beforeApp: compiled(before)!, afterApp: compiled(renamed)! });
    // The shape is the same, and what it names is not: until the flip, the port opens under the declaration before alone; after it, never under that one.
    expect(() => openPortStore({ app: compiled(renamed)! as never, port: notes })).toThrow(/changing/);
    while (portMigrationOf(notes)) stepPortMigration(notes, { afterApp: compiled(renamed)! });
    expect(() => openPortStore({ app: compiled(before)! as never, port: notes })).toThrow(/was changed/);
    expect(lastPortMigration(notes)).toMatchObject({ id: "migration:v2", batch: "migration:v2", to: keptHead(notes) });
    expect(decodeRecord(notes.get([layout.records.entry("note:1")])[0]!).node).toMatchObject({ title: "A", text: "b" });
  });

  it("a store opened before the flip reads and writes nothing after it", () => {
    const { port, after, store } = tasks();
    planned(port);
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after });
    while (portMigrationOf(port)) stepPortMigration(port, { afterApp: after });
    expect(() => addTask(store, "task:stale")).toThrow(/changed to another declaration/);
    for (const read of READS(store, "task")) expect(read).toThrow(/changed to another declaration/);
    const fresh = openPortStore({ app: after as never, port });
    expect(fresh.countSeen(OWNER, "task").count).toBe(12);
  });

  it("how far the change is goes to the app's owners alone: anybody else, in its progress or in a refusal while it applies, is told no numbers", () => {
    const { port, before, after } = tasks();
    planned(port);
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after });
    const progress = stepTo(port, "applying", { afterApp: after });
    stepPortMigration(port, { limit: 2, afterApp: after });
    const store = openPortStore({ app: before as never, port });
    const owner = (() => {
      try {
        store.listPage(OWNER, { kind: "task", limit: 5 });
      } catch (error) {
        return error as PortNotReady;
      }
    })()!;
    expect(owner).toBeInstanceOf(PortNotReady);
    expect(owner.done).toBeGreaterThan(0);
    expect(owner.of).toBe(progress.preview!.estimate.primitives);
    for (const seat of [MEMBER, { kind: "visitor", roles: ["owner"] }, { kind: "human", id: "cy", roles: ["owner"], linkVisitor: true }, undefined] as const) {
      let refused: PortNotReady | undefined;
      try {
        if (seat === undefined) store.node("task:1");
        else store.listPage(seat as Principal, { kind: "task", limit: 5 });
      } catch (error) {
        refused = error as PortNotReady;
      }
      expect(refused).toBeInstanceOf(PortNotReady);
      expect(refused!.done).toBeUndefined();
      expect(refused!.of).toBeUndefined();
      expect(refused!.message).not.toMatch(/\d+ of|\d+ done/);
    }
    const now = portMigrationOf(port)!;
    expect(migrationProgressSeenBy({ ...now, phase: now.phase, done: now.applied ?? 0, of: now.preview!.estimate.primitives }, OWNER).words).toMatch(/^Applying the change: \d+ of \d+ changes written\.$/);
    for (const phase of ["applying", "indexing", "flipped"] as const) expect(migrationProgressSeenBy({ phase, done: 3, of: 9 }, MEMBER)).toEqual({ phase, words: "The app is changing." });
  });
});

/*
 * EACH CHANGE TO THE SHAPE BY NAME, over an app with a people kind, a
 * `where` sight, a unique field and links to the people: the port after the
 * flip is byte-equal to one built fresh under the app after, in the memory
 * port and a SQLite one; and from the acknowledgment to the flip, nobody
 * reads a half-built index. Before the flip every read a restricted seat
 * and an owner make is refused or equal to the port before the change;
 * after it, equal to the port built fresh; and a unique value is judged
 * alike.
 */
type Doc = { kinds: Record<string, { people?: boolean; fields: Record<string, Spec>; edges?: Record<string, Spec> }>; policy?: unknown; acts?: unknown };
type Spec = Record<string, unknown>;

function office(edit: (doc: Doc) => void = () => undefined): GraviewDocument {
  const doc: Doc = {
    kinds: {
      task: { fields: { title: { type: "string" }, code: { type: "string" }, state: { type: "enum", options: ["open", "done"] }, size: { type: "number" } }, edges: { project: { to: ["project"], cardinality: "one" }, owner: { to: ["person"], cardinality: "many" } } },
      project: { fields: { name: { type: "string" }, lead: { type: "string" } } },
      person: { people: true, fields: { name: { type: "string" } }, edges: { watches: { to: ["task", "project"], cardinality: "many" } } },
    },
    policy: {
      grants: [{ roles: "*", mutations: "*" }],
      sees: [
        { roles: ["owner"], kinds: ["task", "project", "person"] },
        { roles: ["member"], kinds: ["task"], where: { field: "state", is: ["open"] } },
        { roles: ["member"], kinds: ["project", "person"] },
      ],
    },
    acts: { "add-task": { title: "Add a task", creates: "task" } },
  };
  edit(doc);
  return { format: "graview-document", formatVersion: 2, name: "Office", roles: ["owner", "member"], ...doc } as unknown as GraviewDocument;
}

const OFFICE_GRAPH: StoredGraph = (() => {
  const nodes: Record<string, unknown>[] = [];
  const edges: GraphEdge[] = [];
  for (let i = 0; i < 4; i++) nodes.push({ id: `project:${i}`, kind: "project", name: `P${i}`, lead: i % 2 === 0 ? "person:0" : "open" });
  for (let i = 0; i < 3; i++) nodes.push({ id: `person:${i}`, kind: "person", name: `N${i}`, ...(i < 2 ? { $seat: `account:${i}` } : {}) });
  for (let i = 0; i < 30; i++) {
    nodes.push({ id: `task:${i}`, kind: "task", title: `T${i}`, ...(i % 7 === 3 ? {} : { code: ["Acme", "acme", "Zeta", `c${i}`][i % 4] }), state: i % 3 === 0 ? "done" : "open", size: i % 5, ...(i % 9 === 4 ? { $archived: true } : {}) });
    edges.push({ kind: "project", from: `task:${i}`, to: `project:${i % 4}` });
    if (i % 2 === 0) edges.push({ kind: "owner", from: `task:${i}`, to: `person:${i % 3}` });
    if (i % 5 === 0) edges.push({ kind: "watches", from: `person:${i % 3}`, to: `task:${i}` });
  }
  edges.push({ kind: "watches", from: "person:1", to: "project:2" });
  // A record whose id is one of the choices a field may be held to.
  nodes.push({ id: "open", kind: "project", name: "Open" }, { id: "held", kind: "project", name: "Held" });
  return { nodes, edges };
})();

const SHAPE_CASES: readonly { readonly name: string; readonly before?: (doc: Doc) => void; readonly after: (doc: Doc) => void; readonly changes: readonly string[]; readonly keeps?: readonly (readonly string[])[] }[] = [
  { name: "a field made unique", after: (doc) => void (doc.kinds["task"]!.fields["code"]!["unique"] = true), changes: ["fields the field index keeps"] },
  { name: "a field made unique within a relation", after: (doc) => void (doc.kinds["task"]!.fields["code"]!["unique"] = { within: "project" }), changes: ["fields the field index keeps"] },
  { name: "a choice made required", after: (doc) => void Object.assign(doc.kinds["task"]!.fields["state"]!, { required: true, default: "open" }), changes: ["required fields"] },
  { name: "a field required whose strings name records", after: (doc) => void Object.assign(doc.kinds["project"]!.fields["lead"]!, { required: true, default: "nobody" }), changes: ["required fields"], keeps: [["meta", "names", "project"], ["meta", "names#", "project"], ["meta", "val", "person:0"]] },
  { name: "a required field's choices changed", before: (doc) => void Object.assign(doc.kinds["task"]!.fields["state"]!, { required: true, default: "open" }), after: (doc) => void Object.assign(doc.kinds["task"]!.fields["state"]!, { required: true, default: "open", options: ["open", "done", "held"] }), changes: ["choices"], keeps: [["meta", "unkept", "held"]] },
  { name: "a people kind added", after: (doc) => void (doc.kinds["project"]!.people = true), changes: ["people kinds"] },
  { name: "a people kind removed", after: (doc) => void (doc.kinds["person"]!.people = false), changes: ["people kinds"] },
  {
    name: "a kind dropped",
    before: (doc) => void (doc.kinds["project"]!.fields["name"]!["unique"] = true),
    after: (doc) => {
      delete doc.kinds["project"];
      delete doc.kinds["task"]!.edges!["project"];
      doc.kinds["person"]!.edges!["watches"]!["to"] = ["task"];
      (doc.policy as { sees: { kinds: string[] }[] }).sees.forEach((sight) => (sight.kinds = sight.kinds.filter((kind) => kind !== "project")));
    },
    changes: ["kinds", "fields the field index keeps"],
  },
  { name: "a field F keeps renamed", before: (doc) => void (doc.kinds["task"]!.fields["code"]!["unique"] = true), after: (doc) => { doc.kinds["task"]!.fields["ref"] = { ...doc.kinds["task"]!.fields["code"], unique: true, renamedFrom: "code" }; delete doc.kinds["task"]!.fields["code"]; }, changes: ["fields the field index keeps"] },
  {
    name: "a field a sight leads with renamed",
    after: (doc) => {
      doc.kinds["task"]!.fields["status"] = { ...doc.kinds["task"]!.fields["state"], renamedFrom: "state" };
      delete doc.kinds["task"]!.fields["state"];
      (doc.policy as { sees: { where?: { field: string } }[] }).sees[1]!.where!.field = "status";
    },
    changes: ["fields the field index keeps"],
  },
];

/** What two ports answer a seat, as one text: each read, or that it was not ready. */
function readsOf(port: StoragePort, app: App, seat: Principal): string {
  const store = openPortStore({ app: app as never, port });
  return JSON.stringify(
    ["task", "project", "person"].map((kind) => {
      try {
        const page = store.listPage(seat, { kind, limit: 50 });
        return [kind, page.items.map((item) => item.id), store.countSeen(seat, kind)];
      } catch (error) {
        if (error instanceof PortNotReady) return [kind, "not ready"];
        throw error;
      }
    }),
  );
}

/** What adding a task with a code answers: refused, and why, or the record it writes. */
function addsCode(port: StoragePort, app: App, field: string, code: string): string {
  const copy = copied(port);
  const store = openPortStore({ app: app as never, port: copy });
  try {
    store.apply({ name: "add-task", args: { title: "New", [field]: code } }, { author: OWNER });
    return "added";
  } catch (error) {
    return (error as Error).message;
  }
}

describe("a change to the shape is built again whole before its flip, and nobody reads it half built", () => {
  const zone = process.env["TZ"];
  beforeAll(() => {
    process.env["TZ"] = "UTC";
  });
  afterAll(() => {
    if (zone === undefined) delete process.env["TZ"];
    else process.env["TZ"] = zone;
  });

  for (const one of SHAPE_CASES)
    for (const [where, keptOf] of [
      ["memory", inMemory],
      ["SQLite", inSqlite],
    ] as const)
      it(`${one.name}: in the ${where} port, every layout is a port built fresh under the app after, and every read before the flip is refused or the one before the change`, () => {
        const before = office(one.before);
        const after = office((doc) => {
          one.before?.(doc);
          one.after(doc);
        });
        const apps = { before: compiled(before)!, after: compiled(after)! };
        expect(apps.before, "the declaration before compiles").toBeDefined();
        expect(apps.after, "the declaration after compiles").toBeDefined();
        expect(comparePortShapes(apps.before, apps.after).changes).toEqual(one.changes);
        const world: MigrationWorld = { before, after, graph: OFFICE_GRAPH, options: {} };
        const kept = keptOf();
        try {
          seeded(world, kept.port, apps.before);
          const original = copied(kept.port);
          const seats = [OWNER, MEMBER];
          const readBefore = seats.map((seat) => readsOf(original, apps.before, seat));
          expect(readBefore.join()).not.toContain("not ready");
          // Between every step, each read is refused or the one the port gave before the change.
          const holds = (port: StoragePort) => seats.forEach((seat, at) => {
            const read = readsOf(port, apps.before, seat);
            if (read !== readBefore[at]) expect(JSON.parse(read).every((kind: unknown[]) => kind[1] === "not ready"), `${one.name}: a read mid-change`).toBe(true);
          });
          migrate(world, kept, apps, { on: true, holds });
          expect(differsFromFresh(kept.port, apps.after, undefined), one.name).toBeUndefined();
          // What the case is for is there to compare: the names a required field's strings make, an id a choice names.
          for (const prefix of one.keeps ?? []) expect([...kept.port.scan({ ...prefixRange(prefix), limit: 1 })].length, prefix.join(" ")).toBe(1);
          const fresh = freshFromLog(kept.port, apps.after, undefined);
          for (const seat of seats) expect(readsOf(kept.port, apps.after, seat), `${one.name}: read after the flip`).toBe(readsOf(fresh, apps.after, seat));
          // A unique value is judged alike: one another task holds, one held as written otherwise, and one nobody holds.
          const field = (apps.after.schema.tryDefinition("task") as { fields: { shape: Record<string, unknown> } }).fields.shape["ref"] ? "ref" : "code";
          for (const code of ["Acme", "ACME", "fresh"]) expect(addsCode(kept.port, apps.after, field, code), `${one.name}: ${code}`).toBe(addsCode(fresh, apps.after, field, code));
        } finally {
          kept.close();
        }
      });

  it("each step of building the shape again reads and writes about a thousand rows in one batch, however many records the app holds", { timeout: 120_000 }, () => {
    const before = office();
    const after = office((doc) => {
      doc.kinds["task"]!.fields["code"]!["unique"] = { within: "project" };
      Object.assign(doc.kinds["task"]!.fields["state"]!, { required: true, default: "open" });
      doc.kinds["project"]!.people = true;
    });
    const apps = { before: compiled(before)!, after: compiled(after)! };
    const nodes: Record<string, unknown>[] = [...OFFICE_GRAPH.nodes];
    const edges: GraphEdge[] = [...OFFICE_GRAPH.edges];
    for (let i = 30; i < 3000; i++) {
      nodes.push({ id: `task:${i}`, kind: "task", title: `T${i}`, code: `c${i % 700}`, state: i % 3 === 0 ? "done" : "open" });
      edges.push({ kind: "project", from: `task:${i}`, to: `project:${i % 4}` });
    }
    const world: MigrationWorld = { before, after, graph: { nodes, edges }, options: {} };
    const port = memoryPort();
    seeded(world, port, apps.before);
    beginPortMigration(port, { version: 2, before, after });
    while (portMigrationOf(port)!.phase !== "planned") stepPortMigration(port);
    applyPortMigration(port, { head: keptHead(port), ...apps, beforeApp: apps.before, afterApp: apps.after });
    while (portMigrationOf(port)!.phase !== "indexing") stepPortMigration(port, { afterApp: apps.after });
    // Each row a step reads, and each it writes or deletes, counted.
    let rows = 0;
    const counted: StoragePort = {
      get: (keys) => ((rows += keys.length), port.get(keys)),
      scan: (range) => [...port.scan(range)].map((entry) => (rows++, entry)),
      formats: () => port.formats(),
      batch(writes, expect) {
        for (const write of writes) rows += "deleteRange" in write ? [...port.scan({ ...write.deleteRange, limit: Number.MAX_SAFE_INTEGER })].length : 1;
        port.batch(writes, expect);
      },
    };
    let steps = 0;
    while (portMigrationOf(port)?.stage === "indexes") {
      rows = 0;
      stepPortMigration(counted, { afterApp: apps.after });
      steps++;
      expect(rows, `step ${steps}`).toBeLessThan(1600);
    }
    expect(steps).toBeGreaterThan(10);
    while (portMigrationOf(port)) stepPortMigration(port, { afterApp: apps.after });
    expect(differsFromFresh(port, apps.after, undefined)).toBeUndefined();
  });
});
