import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { planMigration, type MigrationPlan, type StoredGraph } from "../../src/document/index.js";
import type { Primitive } from "../../src/graph/primitives.js";
import type { AnyGraphNode, GraphEdge } from "../../src/graph/types.js";
import type { Operation } from "../../src/ops/types.js";
import { createSchema } from "../../src/schema/schema.js";
import { decodeRecord, parsed } from "../../src/storage/kept.js";
import { compareKeys, decodeKey, encodeKey, EVERY_KEY, type Key } from "../../src/storage/key.js";
import { layout } from "../../src/storage/layouts.js";
import { memoryPort } from "../../src/storage/memory.js";
import { abandonPortMigration, beginPortMigration, MIGRATION_KEY, migrationProgressSeenBy, MigrationUnderway, portMigrationOf, stagedMigrationPages, stepPortMigration, type MigrationPreview } from "../../src/storage/migration.js";
import { openPortStore } from "../../src/storage/port-store.js";
import type { StoragePort, Write } from "../../src/storage/port.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { migrationWorld, type MigrationWorld } from "../support/migration-worlds.js";
import { rng } from "../support/unseen-worlds.js";

/*
 * A MIGRATION PLANNED IN PAGES OVER A PORT IS THE ONE PLANNED WHOLE (Cloud
 * PS-9, Graview HQ feature:f-port-migrations, the planning half). A world's
 * records are kept in a port; a migration job plans its change a few
 * entries a step, its pages staged and what it keeps kept in the port. Read
 * in order, the staged primitives are `planMigration`'s over the same
 * records whole — the records in kind order and, within a kind, by rank,
 * those set aside among them; the links by the record they are made from —
 * and the preview says every other answer of that plan. However small its
 * steps, whatever its clock, a step that throws after its batch and is
 * taken again, a step taken twice from the same port, and the port opened
 * again between steps change none of it.
 */

const WORLDS = 300;
const SQLITE_WORLDS = 12;

/** The world written into a port as one op, as an import writes one. */
function seeded(world: MigrationWorld, port: StoragePort): void {
  const store = openPortStore({ app: { schema: createSchema([]) }, port });
  const primitives: Primitive[] = [...world.graph.nodes.map((node) => ({ op: "add-node", node: node as unknown as AnyGraphNode }) as Primitive), ...world.graph.edges.map((edge) => ({ op: "add-edge", edge }) as Primitive)];
  const op: Operation = { id: "seed", seq: 0, batch: "seed", author: { kind: "system" }, intent: "The world", mutation: null, primitives, reads: [], writes: [], at: "2026-12-01T00:00:00.000Z" } as Operation;
  store.commitOps([op]);
}

/** The port's records and links as one graph, in the order a migration reads them: kind by kind in key order, by rank within a kind; each link from its `from` end, in key order. */
function keptGraph(port: StoragePort): StoredGraph {
  const records = [...port.scan({ ...layout.records.all(), limit: Number.MAX_SAFE_INTEGER })].map(([, value]) => decodeRecord(value));
  const order = (one: (typeof records)[number]) => encodeKey([one.node.kind, one.rank, one.node.id]);
  const nodes = records.sort((a, b) => compareKeys(order(a), order(b))).map((one) => one.node as unknown as Record<string, unknown>);
  const edges = [...port.scan({ ...layout.E.all(), limit: Number.MAX_SAFE_INTEGER })].filter(([key]) => decodeKey(key)[3] === "out").map(([, value]) => parsed<GraphEdge>(value));
  return { nodes, edges };
}

/** Every entry a port keeps, in key order: what two ports are compared by. */
const entries = (port: StoragePort) => [...port.scan({ ...EVERY_KEY, limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => [Buffer.from(key).toString("hex"), Buffer.from(value).toString("hex")]);

function copied(port: StoragePort): StoragePort {
  const copy = memoryPort();
  copy.batch([...port.scan({ ...EVERY_KEY, limit: Number.MAX_SAFE_INTEGER })].map(([put, value]) => ({ put, value })));
  return copy;
}

/** Where a port is kept between openings: in memory (opened again as a copy of what it holds), or in a SQLite file. */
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
  const dir = mkdtempSync(join(tmpdir(), "graview-migration-"));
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

/** A port whose next batch is applied, and then throws as a host's lost reply would. */
function throwingAfterBatch(port: StoragePort): StoragePort {
  return {
    get: (keys) => port.get(keys),
    scan: (range) => port.scan(range),
    formats: () => port.formats(),
    batch(writes: readonly Write[], expect) {
      port.batch(writes, expect);
      throw new Error("The host lost the reply.");
    },
  };
}

/** The job run to its preview over a kept port, with every hazard mixed in; the staged primitives in order, and the preview. */
function planInSteps(world: MigrationWorld, kept: Kept, seed: number): { readonly primitives: Primitive[]; readonly preview: MigrationPreview; readonly steps: number } {
  const r = rng(seed);
  let clock = 0;
  const now = () => (clock += Math.floor(r() * 400));
  beginPortMigration(kept.port, { version: 7, before: world.before, after: world.after, ...(world.options.fills ? { fills: world.options.fills } : {}), ...(world.options.talk !== undefined ? { talk: world.options.talk } : {}), author: "person:ann", now });
  let steps = 0;
  for (;;) {
    const job = portMigrationOf(kept.port)!;
    if (job.phase === "planned") break;
    if (++steps > 100_000) throw new Error("The job never finished planning.");
    const budget = { limit: r() < 0.15 ? 1000 : 1 + Math.floor(r() * 7), wallMs: 1 + Math.floor(r() * 1500), now };
    const hazard = r();
    if (hazard < 0.08) {
      // A step that throws after its batch: taken again, it goes on from where the batch left it.
      expect(() => stepPortMigration(throwingAfterBatch(kept.port), budget)).toThrow("lost the reply");
    } else if (hazard < 0.16) {
      // The same step taken twice from the same port writes the same entries.
      const twin = copied(kept.port);
      const tick = 1 + Math.floor(r() * 400);
      const clockFrom = (at: number) => () => (at += tick);
      stepPortMigration(twin, { ...budget, now: clockFrom(clock) });
      stepPortMigration(kept.port, { ...budget, now: clockFrom(clock) });
      expect(entries(kept.port)).toEqual(entries(twin));
    } else if (hazard < 0.22) {
      kept.reopen();
      stepPortMigration(kept.port, budget);
    } else stepPortMigration(kept.port, budget);
  }
  const primitives: Primitive[] = [];
  let after: Key | undefined;
  for (;;) {
    const pages = stagedMigrationPages(kept.port, "migration:v7", { ...(after ? { after } : {}), limit: 3 });
    if (pages.length === 0) break;
    for (const page of pages) primitives.push(...page.primitives);
    after = pages.at(-1)!.key;
  }
  return { primitives, preview: portMigrationOf(kept.port)!.preview!, steps };
}

const planOf = (preview: MigrationPreview): Omit<MigrationPlan, "primitives"> => ({ words: preview.words, counts: preview.counts, missingRequired: preview.missingRequired, files: preview.files, shared: preview.shared });

function holdsWhole(world: MigrationWorld, kept: Kept, seed: number): { readonly primitives: number; readonly steps: number } {
  seeded(world, kept.port);
  const whole = planMigration(world.before, world.after, keptGraph(kept.port), world.options);
  const before = entries(kept.port);
  const paged = planInSteps(world, kept, seed);
  expect(paged.primitives, `world ${seed}: the staged primitives`).toEqual(whole.primitives);
  const { primitives: _, ...rest } = whole;
  expect(planOf(paged.preview), `world ${seed}: the preview`).toEqual(rest);
  expect(paged.preview.estimate.primitives).toBe(whole.primitives.length);
  // Planning wrote nothing live: abandoned, the port is as it was.
  expect(abandonPortMigration(kept.port)).toBe(true);
  expect(entries(kept.port), `world ${seed}: abandoned`).toEqual(before);
  return { primitives: whole.primitives.length, steps: paged.steps };
}

describe("a migration planned in pages over a port is the one planned whole", () => {
  // A word coerced to a date is read as a moment in the zone it runs in (`Date.parse`): both plans are made in UTC.
  const zone = process.env["TZ"];
  beforeAll(() => {
    process.env["TZ"] = "UTC";
  });
  afterAll(() => {
    if (zone === undefined) delete process.env["TZ"];
    else process.env["TZ"] = zone;
  });

  it(`in the memory port, the staged primitives and the preview are planMigration's over the whole graph (${WORLDS} worlds)`, { timeout: 300_000 }, () => {
    let primitives = 0;
    let steps = 0;
    for (let seed = 1; seed <= WORLDS; seed++) {
      const held = holdsWhole(migrationWorld(seed), inMemory(), seed);
      primitives += held.primitives;
      steps += held.steps;
    }
    // The worlds change something, in many steps: a plan of nothing in one step would hold this trivially.
    expect(primitives).toBeGreaterThan(WORLDS * 10);
    expect(steps).toBeGreaterThan(WORLDS * 10);
  });

  it(`in a SQLite port opened again from its file between steps, the same (${SQLITE_WORLDS} worlds)`, { timeout: 120_000 }, () => {
    for (let seed = 1; seed <= SQLITE_WORLDS; seed++) {
      const kept = inSqlite();
      try {
        holdsWhole(migrationWorld(seed * 31), kept, seed * 31);
      } finally {
        kept.close();
      }
    }
  });

  it("a migration is begun once: again for its version, it is the one running; for another, refused until it is abandoned", () => {
    const world = migrationWorld(3);
    const port = memoryPort();
    seeded(world, port);
    const job = beginPortMigration(port, { version: 4, before: world.before, after: world.after });
    expect(job).toMatchObject({ id: "migration:v4", version: 4, phase: "planning", stage: "records", done: 0 });
    stepPortMigration(port, { limit: 2 });
    expect(beginPortMigration(port, { version: 4, before: world.before, after: world.after }).id).toBe("migration:v4");
    // The same declaration with its keys in another order is the same change.
    const reordered = Object.fromEntries(Object.entries(world.after).reverse()) as typeof world.after;
    expect(beginPortMigration(port, { version: 4, before: world.before, after: reordered }).id).toBe("migration:v4");
    expect(() => beginPortMigration(port, { version: 5, before: world.before, after: world.after })).toThrow(MigrationUnderway);
    expect(abandonPortMigration(port)).toBe(true);
    expect(port.get([MIGRATION_KEY])[0]).toBeUndefined();
    expect(abandonPortMigration(port)).toBe(false);
    expect(beginPortMigration(port, { version: 5, before: world.before, after: world.after }).id).toBe("migration:v5");
    expect(() => beginPortMigration(port, { version: 5, before: world.before, after: world.before })).toThrow(MigrationUnderway);
    expect(() => beginPortMigration(port, { version: 0, before: world.before, after: world.after })).toThrow(RangeError);
  });

  it("a planned job reads and writes nothing more, and its preview estimates how long writes would be held", () => {
    const world = migrationWorld(9);
    const port = memoryPort();
    seeded(world, port);
    beginPortMigration(port, { version: 2, before: world.before, after: world.after });
    let clock = 0;
    let progress = stepPortMigration(port, { now: () => (clock += 5) });
    while (progress.phase !== "planned") progress = stepPortMigration(port, { now: () => (clock += 5) });
    const planned = entries(port);
    expect(stepPortMigration(port)).toMatchObject({ phase: "planned", read: 0 });
    expect(entries(port)).toEqual(planned);
    const { estimate } = progress.preview!;
    expect(estimate.records).toBe(world.graph.nodes.length);
    expect(estimate.planningMs).toBeGreaterThan(0);
    expect(estimate.heldMs).toBeGreaterThanOrEqual(estimate.planningMs);
  });

  it("how far a migration is goes to the app's owners alone: anybody else, a visitor or a member on a link included, is told only that the app is changing", () => {
    const progress = { phase: "planning" as const, done: 40, of: 120 };
    expect(migrationProgressSeenBy(progress, { kind: "human", id: "ann", roles: ["owner"] })).toEqual({ phase: "planning", words: "Planning the change: 40 of 120 records read.", done: 40, of: 120 });
    for (const seat of [{ kind: "human", id: "bo", roles: ["member"] }, { kind: "human", roles: ["owner"], shared: true }, { kind: "human", id: "cy", roles: ["owner"], linkVisitor: true }, { kind: "visitor", roles: ["owner"] }, { kind: "agent", roles: [], onBehalfOf: { kind: "human", id: "dee", roles: ["owner"], linkVisitor: true } }, { kind: "system" }] as const) expect(migrationProgressSeenBy(progress, seat)).toEqual({ phase: "planning", words: "The app is changing." });
  });

  it("a step stays within its budget, and its marker stays small, where one record links to thousands and thousands share one value", () => {
    const before = { format: "graview-document", formatVersion: 2, name: "Wide", kinds: { team: { fields: { name: { type: "string" } } }, ticket: { fields: { code: { type: "string", unique: { within: "team" } }, tag: { type: "string" } }, edges: { team: { to: ["team"], cardinality: "many" } } } } } as unknown as MigrationWorld["before"];
    const after = structuredClone(before) as unknown as { kinds: Record<string, { fields: Record<string, Record<string, unknown>> }> };
    after.kinds["ticket"]!.fields["tag"] = { type: "string", unique: true };
    const nodes = [...Array.from({ length: 1500 }, (_, i) => ({ id: `team:${i}`, kind: "team", name: `T${i}` })), ...Array.from({ length: 1500 }, (_, i) => ({ id: `ticket:${i}`, kind: "ticket", code: "A-1", tag: "same" }))];
    const edges = Array.from({ length: 1500 }, (_, i) => ({ kind: "team", from: "ticket:0", to: `team:${i}` }));
    const world: MigrationWorld = { before, after: after as unknown as MigrationWorld["after"], graph: { nodes, edges }, options: {} };
    const port = memoryPort();
    seeded(world, port);
    beginPortMigration(port, { version: 1, before: world.before, after: world.after });
    let most = 0;
    let marker = 0;
    for (let progress = stepPortMigration(port, { limit: 50 }); progress.phase !== "planned"; progress = stepPortMigration(port, { limit: 50 })) {
      most = Math.max(most, progress.read);
      marker = Math.max(marker, port.get([MIGRATION_KEY])[0]!.length);
    }
    expect(most).toBeLessThan(400);
    expect(marker).toBeLessThan(4000);
    const whole = planMigration(world.before, world.after, keptGraph(port), world.options);
    const { primitives: _, ...rest } = whole;
    expect(planOf(portMigrationOf(port)!.preview!)).toEqual(rest);
    expect(whole.shared.length).toBeGreaterThan(0);
  }, 60_000);
});
