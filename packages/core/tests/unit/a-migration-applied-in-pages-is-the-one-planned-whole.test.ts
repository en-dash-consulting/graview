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
import { compareKeys, decodeKey, encodeKey, EVERY_KEY } from "../../src/storage/key.js";
import { layout } from "../../src/storage/layouts.js";
import { memoryPort } from "../../src/storage/memory.js";
import { abandonPortMigration, applyPortMigration, beginPortMigration, MIGRATION_KEY, migrationProgressSeenBy, MigrationReplansSpent, MigrationShapeNotBuilt, lastPortMigration, portMigrationOf, stepPortMigration, type MigrationProgress, type PortMigrationHooks } from "../../src/storage/migration.js";
import { PortNotReady } from "../../src/storage/not-ready.js";
import { openPortStore, PortStore } from "../../src/storage/port-store.js";
import { keptHead, type StoragePort, type Write } from "../../src/storage/port.js";
import { portShapeOf } from "../../src/storage/port-shape.js";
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
  else {
    // A change to what the indexes are kept by is refused before anything is held, until the indexing phase builds it; the phases are run here past that refusal.
    const planned = entries(kept.port);
    expect(() => applyPortMigration(kept.port, { head: keptHead(kept.port), ...acknowledge })).toThrow(MigrationShapeNotBuilt);
    expect(entries(kept.port)).toEqual(planned);
  }
  applyPortMigration(kept.port, { head: keptHead(kept.port), ...acknowledge, ...(sameShape ? {} : { unindexedShapeChange: true as const }) });
  // Acknowledged twice, it is the same job: nothing more is held or counted.
  const acknowledged = entries(kept.port);
  applyPortMigration(kept.port, { head: keptHead(kept.port), ...acknowledge, unindexedShapeChange: true });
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
    const job = applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true });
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
      applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true, now: () => (clock += 60_000) });
      expect(stepTo(port, "planned", { afterApp: after }).stopped).toBe(true);
    }
    expect(() => applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true, now: () => clock + 60_000 })).toThrow(MigrationReplansSpent);
    // A host's tier says its own number.
    expect(applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true, limits: { migrationReplans: 4 }, now: () => clock + 60_000 }).held).toBe(true);
    abandonPortMigration(port);
    planned(port, 3);
    expect(() => applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true, now: () => clock + 120_000 })).toThrow(MigrationReplansSpent);
    expect(applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true, now: () => clock + 3_600_000 }).held).toBe(true);
  });

  it("the flip's own meta lands in the batch with the new shape, or neither does", () => {
    const { port, after } = tasks();
    planned(port);
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true });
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
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true });
    stepPortMigration(port, { limit: 2 });
    // Abandoned while planned again under the hold: writes open again.
    expect(abandonPortMigration(port)).toBe(true);
    expect(port.get([MIGRATION_KEY])[0]).toBeUndefined();
    expect([...port.scan({ ...layout.job.all(), limit: 1 })]).toEqual([]);
    addTask(store, "task:open");
    planned(port, 3);
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true });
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
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true });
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
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true });
    stepTo(port, "applying", { afterApp: after });
    expect(() => stepPortMigration(port)).toThrow(/afterApp/);
    expect(() => stepPortMigration(port, { afterApp: before })).toThrow(/same app/);
    expect(() => openPortStore({ app: after as never, port })).toThrow(/changing/);
    expect(() => openPortStore({ app: before as never, port })).not.toThrow();
  });

  it("a change to what the indexes are kept by is refused before anything is held, until the indexing phase builds it; one that leaves the shape alone applies", () => {
    const { port, after, store } = tasks();
    planned(port);
    const was = entries(port);
    expect(() => applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after })).toThrow(MigrationShapeNotBuilt);
    expect(entries(port)).toEqual(was);
    addTask(store, "task:open");
    abandonPortMigration(port);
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
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true });
    while (portMigrationOf(port)) stepPortMigration(port, { afterApp: after });
    expect(() => addTask(store, "task:stale")).toThrow(/changed to another declaration/);
    for (const read of READS(store, "task")) expect(read).toThrow(/changed to another declaration/);
    const fresh = openPortStore({ app: after as never, port });
    expect(fresh.countSeen(OWNER, "task").count).toBe(12);
  });

  it("how far the change is goes to the app's owners alone: anybody else, in its progress or in a refusal while it applies, is told no numbers", () => {
    const { port, before, after } = tasks();
    planned(port);
    applyPortMigration(port, { head: keptHead(port), beforeApp: TASKS_APP(), afterApp: after, unindexedShapeChange: true });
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
