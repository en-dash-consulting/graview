import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { expect } from "vitest";
import type { GraviewApp } from "../../src/app.js";
import { compileDocumentWithoutCheck } from "../../src/document/compile.js";
import type { StoredGraph } from "../../src/document/index.js";
import type { GraviewDocument } from "../../src/document/schema.js";
import type { Primitive } from "../../src/graph/primitives.js";
import type { AnyGraphNode, GraphEdge, GraphSnapshot } from "../../src/graph/types.js";
import type { Operation } from "../../src/ops/types.js";
import { decodeRecord, parsed } from "../../src/storage/kept.js";
import { compareKeys, decodeKey, encodeKey, EVERY_KEY, prefixRange } from "../../src/storage/key.js";
import { layout, LAYOUT_PREFIXES } from "../../src/storage/layouts.js";
import { memoryPort } from "../../src/storage/memory.js";
import { MIGRATION_KEY, stepPortMigration, type MigrationProgress, type PortMigrationHooks } from "../../src/storage/migration.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { keptHead, type StoragePort, type Write } from "../../src/storage/port.js";
import type { TalkSwitch } from "../../src/rooms/talk-shape.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import type { MigrationWorld } from "./migration-worlds.js";
import { canonical } from "./unseen-worlds.js";

/*
 * WHAT THE TESTS OF A CHANGE TO AN APP OVER A PORT SHARE (Cloud PS-9,
 * Graview HQ feature:f-port-migrations): a world kept in a port, the port
 * copied and opened again, a host's batch that fails, a step taken with a
 * hazard, and a port compared with one built fresh from its own log.
 */

export const ACKNOWLEDGED = Date.parse("2026-12-28T10:00:00.000Z");

export type App = Pick<GraviewApp, "schema" | "policy">;

export function compiled(document: GraviewDocument): App | undefined {
  const out = compileDocumentWithoutCheck(document);
  return out.ok ? out.app : undefined;
}

/** The world written into a port under the declaration before, as one op, as an import writes one. */
export function seeded(world: MigrationWorld, port: StoragePort, beforeApp: App): void {
  const store = openPortStore({ app: beforeApp as never, port, ...(world.options.talk !== undefined ? { talk: world.options.talk } : {}) });
  const primitives: Primitive[] = [...world.graph.nodes.map((node) => ({ op: "add-node", node: node as unknown as AnyGraphNode }) as Primitive), ...world.graph.edges.map((edge) => ({ op: "add-edge", edge }) as Primitive)];
  store.commitOps([{ id: "seed", seq: 0, batch: "seed", author: { kind: "system" }, intent: "The world", mutation: null, primitives, reads: [], writes: [], at: "2026-12-01T00:00:00.000Z" } as Operation]);
}

/** The port's records and links as one graph, in the order a migration reads them. */
export function keptGraph(port: StoragePort): StoredGraph {
  const records = [...port.scan({ ...layout.records.all(), limit: Number.MAX_SAFE_INTEGER })].map(([, value]) => decodeRecord(value));
  const order = (one: (typeof records)[number]) => encodeKey([one.node.kind, one.rank, one.node.id]);
  const nodes = records.sort((a, b) => compareKeys(order(a), order(b))).map((one) => one.node as unknown as Record<string, unknown>);
  const edges = [...port.scan({ ...layout.E.all(), limit: Number.MAX_SAFE_INTEGER })].filter(([key]) => decodeKey(key)[3] === "out").map(([, value]) => parsed<GraphEdge>(value));
  return { nodes, edges };
}

export const logOf = (port: StoragePort, from = 0): Operation[] => [...port.scan({ ...layout.log.between(from, keptHead(port)), limit: Number.MAX_SAFE_INTEGER })].map(([, value]) => parsed<Operation>(value));

/** Every entry a port keeps, in key order: what two ports are compared by. */
/** Each as its key and its value in hex, one string an entry: compared a string at a time, as cheap as a port's history makes them many. */
export const entries = (port: StoragePort): string[] => [...port.scan({ ...EVERY_KEY, limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => `${hex(key)} ${hex(value)}`);
const hex = (bytes: Uint8Array): string => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("hex");

export function copied(port: StoragePort): StoragePort {
  const copy = memoryPort();
  copy.batch([...port.scan({ ...EVERY_KEY, limit: Number.MAX_SAFE_INTEGER })].map(([put, value]) => ({ put, value })));
  return copy;
}

export interface Kept {
  port: StoragePort;
  reopen(): void;
  close(): void;
}

export function inMemory(): Kept {
  const kept: Kept = { port: memoryPort(), reopen: () => (kept.port = copied(kept.port)), close: () => undefined };
  return kept;
}

export function inSqlite(): Kept {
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
export function throwingBatch(port: StoragePort, when: "after" | "before"): StoragePort {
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
export function budgetOf(port: StoragePort): { readonly limit: number; readonly wallMs: number; readonly now: () => number } {
  const taken = (parsed<{ taken?: number }>(port.get([MIGRATION_KEY])[0]!).taken ?? 0) + 1;
  return { limit: taken % 9 === 0 ? 1000 : 1 + ((taken * 5) % 7), wallMs: 1e9, now: () => ACKNOWLEDGED };
}

export interface Hazards {
  readonly on: boolean;
  /** Checked between steps while the change applies: every read and write held. */
  readonly holds?: (port: StoragePort) => void;
}

/** One step with a hazard chosen by the step's number, or none. */
export function stepWith(kept: Kept, hooks: Partial<PortMigrationHooks>, hazards: Hazards, n: number): MigrationProgress | undefined {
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
export const BY_DESIGN = new Set([encodeKey(["meta", "migrated"]), encodeKey(["meta", "migration-replans"])].map((key) => Buffer.from(key).toString("hex")));

/** A port built fresh under `app` from every op `port`'s log holds. */
export function freshFromLog(port: StoragePort, app: App, talk: TalkSwitch | undefined): StoragePort {
  const fresh = memoryPort();
  openPortStore({ app: app as never, port: fresh, ...(talk !== undefined ? { talk } : {}) }).commitOps(logOf(port));
  return fresh;
}

/** Every key range of the layouts, as two ports keep them, but what differs by design; and the first key where they differ, by its layout. */
export function differsFromFresh(port: StoragePort, app: App, talk: TalkSwitch | undefined): string | undefined {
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
  const outside = (one: StoragePort) => entries(one).filter((entry) => {
    const key = entry.slice(0, entry.indexOf(" "));
    return !BY_DESIGN.has(key) && !inLayouts(key);
  });
  const a = outside(port);
  const b = outside(fresh);
  return JSON.stringify(a) === JSON.stringify(b) ? undefined : `outside the layouts: migrated ${JSON.stringify(a)}, fresh ${JSON.stringify(b)}`;
}

/** The graph a port keeps, in an order of its own: what two ports holding the same records and links read alike. */
export const keptCanonical = (port: StoragePort): string => {
  const graph = keptGraph(port);
  return canonical({ nodes: graph.nodes as never, edges: graph.edges } as GraphSnapshot);
};
