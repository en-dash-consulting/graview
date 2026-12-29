import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MIGRATION_PARTS, migrationPlanner, planMigration, type MigrationEnds, type MigrationPart, type MigrationPlan, type MigrationStep, type StoredGraph } from "../../src/document/index.js";
import type { Primitive } from "../../src/graph/primitives.js";
import type { AnyGraphNode, GraphEdge } from "../../src/graph/types.js";
import { sharedValues, sharedValueTally } from "../../src/unique.js";
import { migrationWorld, type MigrationWorld } from "../support/migration-worlds.js";
import { rng } from "../support/unseen-worlds.js";

/*
 * A MIGRATION PLANNED RECORD BY RECORD IS THE ONE PLANNED WHOLE (Cloud
 * PS-9). `planMigration` is a planner handed the whole graph; a host that
 * keeps its records in a storage port hands the same planner its records a
 * page at a time, then its links, and asks the facts of a link's ends by
 * id. Whatever the pages' sizes, the primitives — part by part, in the
 * order they were handed — and every other answer of the plan are the
 * ones `planMigration` gives. The order a host hands them in is its own:
 * the records in a kind and rank order and the links by the record they
 * come from give the same plan as `planMigration` handed that order, and
 * the same counts, files let go and shared values as any other order.
 */

const WORLDS = 300;

/** The world's records cut into pieces of random size, the ends asked only of their kind and room. */
function planInPieces(world: MigrationWorld, graph: StoredGraph, seed: number): MigrationPlan {
  const r = rng(seed);
  const facts = new Map(graph.nodes.map((node) => [String(node["id"]), { kind: node["kind"], ...(node["room"] !== undefined ? { room: node["room"] } : {}) }]));
  const ends: MigrationEnds = (id) => facts.get(id);
  const planner = migrationPlanner(world.before, world.after, world.options);
  const parts = new Map<MigrationPart, Primitive[]>(MIGRATION_PARTS.map((part) => [part, []]));
  const pieces = <T>(all: readonly T[]): T[][] => {
    const out: T[][] = [];
    for (let at = 0; at < all.length; ) {
      const size = 1 + Math.floor(r() * 7);
      out.push(all.slice(at, at + size));
      at += size;
    }
    return out;
  };
  const take = (step: MigrationStep) => {
    for (const part of MIGRATION_PARTS) parts.get(part)!.push(...(step[part] ?? []));
  };
  // Each record a copy, as a page read from storage is: nothing the planner keeps is the caller's object.
  for (const page of pieces(graph.nodes)) for (const node of page) take(planner.node(structuredClone(node), ends));
  for (const page of pieces(graph.edges)) for (const edge of page) take(planner.edge({ ...edge }, ends));
  return { primitives: MIGRATION_PARTS.flatMap((part) => parts.get(part)!), ...planner.finish() };
}

/** The records in kind order and, within a kind, in the order they were made; the links by the record they come from, in the order they were made. */
function inKindOrder(graph: StoredGraph): StoredGraph {
  const rank = new Map(graph.nodes.map((node, at) => [node, at]));
  const nodes = [...graph.nodes].sort((a, b) => (String(a["kind"]) < String(b["kind"]) ? -1 : String(a["kind"]) > String(b["kind"]) ? 1 : rank.get(a)! - rank.get(b)!));
  const edgeRank = new Map(graph.edges.map((edge, at) => [edge, at]));
  const edges = [...graph.edges].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : edgeRank.get(a)! - edgeRank.get(b)!));
  return { nodes, edges };
}

const key = (primitive: Primitive) => JSON.stringify(primitive);

/** A sentence that names the files let go, with their names in one order. */
const namesAnyOrder = (sentence: string) => sentence.replace(/^(\d+ files? no record would hold any more \()([^)]*)(\))/, (_, head: string, names: string, tail: string) => `${head}${names.split(", ").sort().join(", ")}${tail}`);

/** Each world's whole plan as 0.4.9 made it, before the planner: a hash of every field, in order. Worlds 60, 158, 165 and 271 retype a value into a date, which reads the same in every zone since 0.4.11 (a number alone, or a word `Date.parse` happens to take, is no date): theirs are the plans made since. */
const AT_0_4_9: Record<string, string> = JSON.parse(readFileSync(new URL("../fixtures/migration-plans-at-0-4-9.json", import.meta.url), "utf8"));
/** Every value said, -0, NaN, the infinities and a key left undefined included, which JSON alone would say as 0, null or nothing. */
const said = (plan: unknown) => JSON.stringify(plan, (_, value) => (typeof value === "number" && (Object.is(value, -0) || !Number.isFinite(value)) ? `number:${Object.is(value, -0) ? "-0" : value}` : value === undefined ? "undefined" : value));
const hashOf = (plan: MigrationPlan) => createHash("sha256").update(said(plan)).digest("hex").slice(0, 16);

describe("a migration planned record by record is the one planned whole", () => {
  // A word coerced to a date is read as a moment in the zone it runs in (`Date.parse`), so the plans pinned from 0.4.9 are the ones made in UTC.
  const zone = process.env["TZ"];
  beforeAll(() => {
    process.env["TZ"] = "UTC";
  });
  afterAll(() => {
    if (zone === undefined) delete process.env["TZ"];
    else process.env["TZ"] = zone;
  });

  it(`planMigration makes the plan it made before it was a planner (${WORLDS} worlds)`, () => {
    for (let seed = 1; seed <= WORLDS; seed++) {
      const world = migrationWorld(seed);
      expect(hashOf(planMigration(world.before, world.after, world.graph, world.options)), `world ${seed}`).toBe(AT_0_4_9[String(seed)]);
    }
  });

  it(`in pieces of any size, the primitives and every answer of the plan are the whole plan's (${WORLDS} worlds)`, () => {
    let planned = 0;
    for (let seed = 1; seed <= WORLDS; seed++) {
      const world = migrationWorld(seed);
      const whole = planMigration(world.before, world.after, world.graph, world.options);
      expect(planInPieces(world, world.graph, seed * 7919), `world ${seed}`).toEqual(whole);
      planned += whole.primitives.length;
    }
    // The worlds change something: a plan of nothing would hold this trivially.
    expect(planned).toBeGreaterThan(WORLDS * 10);
  });

  it("handed in kind and rank order, it is the plan of that order, and keeps the counts, files and shared values of any order", () => {
    for (let seed = 1; seed <= WORLDS; seed++) {
      const world = migrationWorld(seed);
      const whole = planMigration(world.before, world.after, world.graph, world.options);
      const ordered = inKindOrder(world.graph);
      const paged = planInPieces(world, ordered, seed * 104729);
      expect(paged, `world ${seed}`).toEqual(planMigration(world.before, world.after, ordered, world.options));
      expect(paged.counts, `world ${seed}`).toEqual(whole.counts);
      expect(paged.missingRequired, `world ${seed}`).toBe(whole.missingRequired);
      expect(paged.shared, `world ${seed}`).toEqual(whole.shared);
      expect(new Set(paged.files.map((file) => file.href)), `world ${seed}`).toEqual(new Set(whole.files.map((file) => file.href)));
      // The sentences come in the order their first record came, and the files let go are named in that order too: the same sentences, the same names.
      expect(paged.words.map(namesAnyOrder).sort(), `world ${seed}`).toEqual(whole.words.map(namesAnyOrder).sort());
      expect(paged.primitives.map(key).sort(), `world ${seed}`).toEqual(whole.primitives.map(key).sort());
    }
  });

  it("shared values tallied a piece at a time, in any order, are the groups `sharedValues` finds over the whole", () => {
    let groups = 0;
    for (let seed = 1; seed <= WORLDS; seed++) {
      const world = migrationWorld(seed);
      const r = rng(seed * 31);
      const definitionOf = (kind: string) => ({ unique: Object.fromEntries(Object.entries(world.before.kinds[kind]?.fields ?? {}).flatMap(([field, spec]) => (spec.unique !== undefined ? [[field, spec.unique]] : []))) });
      const kinds = Object.keys(world.before.kinds);
      const nodes = world.graph.nodes as readonly AnyGraphNode[];
      const whole = sharedValues(definitionOf, kinds, nodes, world.graph.edges);
      const shuffled = <T>(all: readonly T[]): T[] => {
        const out = [...all];
        for (let i = out.length - 1; i > 0; i--) {
          const j = Math.floor(r() * (i + 1));
          [out[i], out[j]] = [out[j]!, out[i]!];
        }
        return out;
      };
      const tally = sharedValueTally(definitionOf, kinds);
      // Records and links interleaved: a record's scopes may come before or after it.
      const items: ({ node: AnyGraphNode } | { edge: GraphEdge })[] = shuffled([...nodes.map((node) => ({ node })), ...world.graph.edges.map((edge) => ({ edge }))]);
      for (const item of items) if ("node" in item) tally.node(item.node);
      else tally.edge(item.edge);
      expect(tally.finish(), `world ${seed}`).toEqual(whole);
      groups += whole.length;
    }
    expect(groups).toBeGreaterThan(WORLDS / 3);
  });

  it("keeps apart groups whose kind, field, value or scope would run into one another", () => {
    const kinds = ["k", "k\u0000f\u0000s:v"];
    const definitionOf = (kind: string) => (kind === "k" ? { unique: { f: { asWritten: true } } } : { unique: { g: { asWritten: true } } });
    const nodes = [
      { id: "a", kind: "k", f: "v\u0000g\u0000s:w" },
      { id: "c", kind: "k", f: "v\u0000g\u0000s:w" },
      { id: "b", kind: "k\u0000f\u0000s:v", g: "w" },
    ] as unknown as AnyGraphNode[];
    for (const order of [nodes, [...nodes].reverse()]) expect(sharedValues(definitionOf, kinds, order, [])).toEqual([{ kind: "k", field: "f", asWritten: true, ids: ["a", "c"] }]);
  });

  it("reads a record's links by its id and relation whole, never one run into the other", () => {
    const definitionOf = () => ({ unique: { f: { within: "r" }, g: { within: "x\u0000r" } } });
    const nodes = [
      { id: "a\u0000x", kind: "k", f: "v" },
      { id: "b", kind: "k", f: "v" },
      { id: "a", kind: "k", g: "w" },
      { id: "c", kind: "k", g: "w" },
    ] as unknown as AnyGraphNode[];
    const edges = [
      { from: "a", to: "s", kind: "x\u0000r" },
      { from: "b", to: "s", kind: "r" },
    ];
    // "a\u0000x" links nothing through "r", and "c" nothing through "x\u0000r": no two records share a scope.
    expect(sharedValues(definitionOf, ["k"], nodes, edges)).toEqual([]);
  });

  it("takes every record before any link, and nothing once finished", () => {
    const world = migrationWorld(3);
    const ends: MigrationEnds = () => undefined;
    const planner = migrationPlanner(world.before, world.after, world.options);
    planner.edge({ kind: "rel", from: "a", to: "b" }, ends);
    expect(() => planner.node({ id: "k0:1", kind: "k0" }, ends)).toThrow(/every record before any link/);
    planner.finish();
    expect(() => planner.edge({ kind: "rel", from: "a", to: "b" }, ends)).toThrow(/once finished/);
    expect(() => planner.finish()).toThrow(/once finished/);
  });
});
