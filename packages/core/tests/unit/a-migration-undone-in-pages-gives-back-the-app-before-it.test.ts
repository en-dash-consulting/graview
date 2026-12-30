import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { GraviewDocument } from "../../src/document/schema.js";
import type { AnyGraphNode, GraphSnapshot } from "../../src/graph/types.js";
import type { Operation } from "../../src/ops/types.js";
import { UndoBlockedError } from "../../src/ops/undo.js";
import type { Principal } from "../../src/permissions/types.js";
import { decodeRecord, SHAPE_KEY, text } from "../../src/storage/kept.js";
import { encodeKey, encodeNumber } from "../../src/storage/key.js";
import { layout } from "../../src/storage/layouts.js";
import { logStartOf } from "../../src/storage/log-start.js";
import { memoryPort } from "../../src/storage/memory.js";
import { abandonPortMigration, applyPortMigration, beginPortMigration, lastPortMigration, MIGRATION_KEY, migrationProgressSeenBy, MigrationReplansSpent, MigrationUnderway, portMigrationOf, stepPortMigration, undoPortMigration, type MigrationProgress } from "../../src/storage/migration.js";
import { PortNotReady } from "../../src/storage/not-ready.js";
import { openPortStore, PortStore } from "../../src/storage/port-store.js";
import { HEAD_KEY, keptHead, type StoragePort } from "../../src/storage/port.js";
import { portShapeOf } from "../../src/storage/port-shape.js";
import { migrationWorld, type MigrationWorld } from "../support/migration-worlds.js";
import { ACKNOWLEDGED, compiled, copied, differsFromFresh, entries, inMemory, inSqlite, keptCanonical, keptGraph, logOf, seeded, stepWith, type App, type Hazards, type Kept } from "../support/port-migrations.js";
import { canonical, fold } from "../support/unseen-worlds.js";
import { trimLog } from "../../src/storage/trim.js";

/*
 * A MIGRATION UNDONE IN PAGES GIVES BACK THE APP BEFORE IT (Cloud PS-9,
 * Graview HQ feature:f-port-migrations, PR 5). A world's records are kept
 * in a port under the declaration before; its change is applied in pages
 * and flipped; then it is taken back as a job (`undoPortMigration`), a few
 * entries a step, with a step that throws after its batch, one that throws
 * before it, one taken twice and the port opened again between steps. The
 * port it leaves is byte-equal to one built fresh under the app before from
 * its own log (the change and its undo replayed under that app, every index
 * written under the shape before from the first op), and its graph is the
 * graph before the change. Or it is refused before it writes anything live.
 */

const WORLDS = 200;
const SQLITE_WORLDS = 12;
const OWNER: Principal = { kind: "human", id: "ann", roles: ["owner"] };
const MEMBER: Principal = { kind: "human", id: "bo", roles: ["member"] };

const talkOf = (world: MigrationWorld) => (world.options.talk !== undefined ? { talk: world.options.talk } : {});

/** The change planned, acknowledged and applied to its flip, its rows swept, with no hazard. */
function migrated(world: MigrationWorld, port: StoragePort, apps: { readonly before: App; readonly after: App }, version = 7): void {
  beginPortMigration(port, { version, before: world.before, after: world.after, ...(world.options.fills ? { fills: world.options.fills } : {}), ...talkOf(world), author: "person:ann", now: () => ACKNOWLEDGED });
  while (portMigrationOf(port)!.phase !== "planned") stepPortMigration(port, { now: () => ACKNOWLEDGED });
  applyPortMigration(port, { head: keptHead(port), beforeApp: apps.before, afterApp: apps.after, now: () => ACKNOWLEDGED });
  while (portMigrationOf(port)) stepPortMigration(port, { afterApp: apps.after, now: () => ACKNOWLEDGED });
}

/** Every read and write a store over the port is asked for, under the app the undo changes from, is not ready. */
function holdsEverything(port: StoragePort, migratedApp: App, world: MigrationWorld): void {
  const store = openPortStore({ app: migratedApp as never, port, ...talkOf(world) });
  const kind = (migratedApp.schema.kinds as readonly string[])[0]!;
  for (const ask of [() => store.listPage(OWNER, { kind, limit: 5 }), () => store.node("anything"), () => store.logPage({ reason: "catch-up", from: 0, limit: 5 } as never), () => store.commit([{ act: { name: "anything", args: {} }, author: OWNER }])]) expect(ask).toThrow(PortNotReady);
}

/** The change taken back as a job, to its end: asked twice, it is the same job; while it plans its writes are held and its reads open, and while it applies every read and write is held. */
function undone(world: MigrationWorld, kept: Kept, apps: { readonly before: App; readonly after: App }, hazards: Hazards): MigrationProgress | undefined {
  const ask = { batch: "migration:v7", author: "person:ann", beforeApp: apps.before, afterApp: apps.after, ...talkOf(world), now: () => ACKNOWLEDGED };
  undoPortMigration(kept.port, ask);
  const asked = entries(kept.port);
  expect(undoPortMigration(kept.port, ask)).toMatchObject({ direction: "undo", undoes: "migration:v7", held: true });
  expect(entries(kept.port)).toEqual(asked);
  let last: MigrationProgress | undefined;
  for (let n = 0; ; n++) {
    const job = portMigrationOf(kept.port);
    if (!job) return last;
    if (n > 200_000) throw new Error("The undo never finished.");
    if (job.phase === "applying" || job.phase === "indexing") hazards.holds?.(kept.port);
    if (job.phase === "planning") {
      const store = openPortStore({ app: apps.after as never, port: kept.port, ...talkOf(world) });
      expect(() => store.commit([{ act: { name: "anything", args: {} }, author: OWNER }])).toThrow(PortNotReady);
    }
    last = stepWith(kept, { afterApp: apps.before }, hazards, n) ?? last;
  }
}

/** Folded as a client folds them, from the graph before: the change under the app after it, and then, where it says, its undo under the app before. */
function folded(schema: App["schema"], from: GraphSnapshot, ops: readonly Operation[], then?: { readonly schema: App["schema"]; readonly ops: readonly Operation[] }): string | Error {
  try {
    const graph = fold(schema, ops, from);
    return canonical(then ? fold(then.schema, then.ops, graph) : graph);
  } catch (error) {
    return error as Error;
  }
}

let clientFolded = 0;
/** How many worlds' changes take records out, take links out and make links again, which their undo puts back and takes out. */
const taken = new Map<string, number>();

function undoesWhole(world: MigrationWorld, seed: number, keptOf: () => Kept): boolean {
  const before = compiled(world.before);
  const after = compiled(world.after);
  if (!before || !after) return false;
  const apps = { before, after };
  const clean = keptOf();
  const hazarded = keptOf();
  try {
    seeded(world, clean.port, before);
    const graphBefore = keptCanonical(clean.port);
    const seedHead = keptHead(clean.port);
    const start = keptGraph(clean.port);
    migrated(world, clean.port, apps);
    const changeHead = keptHead(clean.port);
    const change = logOf(clean.port, seedHead);
    for (const kind of ["remove-node", "remove-edge", "add-edge"]) if (change.some((op) => op.primitives.some((primitive) => primitive.op === kind))) taken.set(kind, (taken.get(kind) ?? 0) + 1);
    // The same world, migrated twice over: one undone cleanly, one with every hazard.
    seeded(world, hazarded.port, before);
    migrated(world, hazarded.port, apps);
    expect(entries(hazarded.port)).toEqual(entries(clean.port));
    // A change that wrote no record is refused, writing nothing: a change back takes it back.
    if (change.length === 0) {
      const was = entries(clean.port);
      expect(() => undoPortMigration(clean.port, { batch: "migration:v7", beforeApp: before, afterApp: after, ...talkOf(world) }), `world ${seed}`).toThrow(/wrote no record/);
      expect(entries(clean.port)).toEqual(was);
      return true;
    }
    undone(world, clean, apps, { on: false });
    undone(world, hazarded, apps, { on: true, holds: (port) => holdsEverything(port, after, world) });
    expect(entries(hazarded.port), `world ${seed}: hazards`).toEqual(entries(clean.port));

    // One undo op for each op of the change, each under `undoes` it, in one batch.
    const undo = logOf(clean.port, changeHead);
    expect(undo.map((op) => op.undoes).sort(), `world ${seed}: the undo's ops`).toEqual(change.map((op) => op.id).sort());
    expect(undo.map((op) => op.id)).toEqual(undo.map((_, n) => `migration:v7:undo:${n}`));
    expect(new Set(undo.map((op) => op.batch))).toEqual(new Set(change.length > 0 ? ["migration:v7:undo"] : []));

    // The graph before the change, through the port and as a client folds the change and its undo.
    expect(keptCanonical(clean.port), `world ${seed}: the graph before the change`).toBe(graphBefore);
    // What the change took out comes back in the order it was listed in: among themselves, each kind's records in the order they were.
    const putBack = new Set(change.flatMap((op) => op.primitives.flatMap((primitive) => (primitive.op === "remove-node" ? [primitive.node.id] : []))));
    const listed = (graph: { readonly nodes: readonly Record<string, unknown>[] }) => graph.nodes.filter((node) => putBack.has(node["id"] as string)).map((node) => `${String(node["kind"])} ${String(node["id"])}`);
    expect(listed(keptGraph(clean.port)), `world ${seed}: the order put back`).toEqual(listed(start));
    // As a client folds the change under the app after it and then its undo under the app before: the graph before, in every world whose change a client takes and whose records no two of which are bound to one account (a client puts one such back unbound).
    const from = { nodes: start.nodes, edges: start.edges } as unknown as GraphSnapshot;
    const seats = start.nodes.flatMap((node) => (typeof node["$seat"] === "string" ? [node["$seat"]] : []));
    if (new Set(seats).size === seats.length && typeof folded(after.schema, from, change) === "string") {
      clientFolded++;
      expect(folded(after.schema, from, change, { schema: before.schema, ops: undo }), `world ${seed}: folded as a client folds`).toBe(canonical(from));
    }

    // Every key range byte-equal to a port built fresh under the app before from the same log.
    expect(differsFromFresh(clean.port, before, world.options.talk), `world ${seed}: a port built fresh under the app before`).toBeUndefined();

    // Flipped back: the shape before, no marker, no job; it opens under the app before, and not under the one after where they name otherwise.
    expect(text(clean.port.get([SHAPE_KEY])[0]!)).toBe(new PortStore({ app: before as never, port: clean.port, ...talkOf(world) }).shape.said);
    expect(clean.port.get([MIGRATION_KEY])[0]).toBeUndefined();
    expect([...clean.port.scan({ ...layout.job.all(), limit: 1 })]).toEqual([]);
    expect(lastPortMigration(clean.port)).toMatchObject({ id: "migration:v7:undo", batch: "migration:v7:undo", undoes: "migration:v7", from: changeHead, to: keptHead(clean.port) });
    expect(() => openPortStore({ app: before as never, port: clean.port, ...talkOf(world) })).not.toThrow();
    const prints = (app: App) => new PortStore({ app: app as never, port: clean.port, ...talkOf(world) }).print;
    if (prints(before) !== prints(after)) expect(() => openPortStore({ app: after as never, port: clean.port, ...talkOf(world) })).toThrow(/was changed/);
    return true;
  } finally {
    clean.close();
    hazarded.close();
  }
}

/** A small app whose change drops a required field and so writes every record. */
const TASKS_BEFORE = { format: "graview-document", formatVersion: 2, name: "Tasks", kinds: { task: { fields: { title: { type: "string" }, size: { type: "number", required: true } } } } } as unknown as GraviewDocument;
const TASKS_AFTER = { format: "graview-document", formatVersion: 2, name: "Tasks", kinds: { task: { fields: { title: { type: "string" } } } } } as unknown as GraviewDocument;
const TASKS: MigrationWorld = { before: TASKS_BEFORE, after: TASKS_AFTER, graph: { nodes: Array.from({ length: 12 }, (_, i) => ({ id: `task:${i}`, kind: "task", title: `T${i}`, size: i })), edges: [] }, options: {} };

const op = (port: StoragePort, id: string, primitives: Operation["primitives"]): Operation => ({ id, seq: keptHead(port), batch: id, author: { kind: "system" }, intent: id, mutation: null, primitives, reads: [], writes: [], at: "2026-12-29T00:00:00.000Z" }) as Operation;

/** The tasks app, migrated: the port, the two apps, and a store open under the app after. */
function tasksMigrated(): { readonly port: StoragePort; readonly before: App; readonly after: App; readonly store: PortStore } {
  const before = compiled(TASKS_BEFORE)!;
  const after = compiled(TASKS_AFTER)!;
  const port = memoryPort();
  seeded(TASKS, port, before);
  migrated(TASKS, port, { before, after }, 2);
  return { port, before, after, store: openPortStore({ app: after as never, port }) };
}

const UNDO = (before: App, after: App) => ({ batch: "migration:v2", author: "person:ann", beforeApp: before, afterApp: after, now: () => ACKNOWLEDGED });

/** Steps until the job is gone, the last progress said. */
function stepToEnd(port: StoragePort, before: App, limit = 3): MigrationProgress {
  let last: MigrationProgress | undefined;
  for (let n = 0; portMigrationOf(port) && n < 10_000; n++) last = stepPortMigration(port, { limit, afterApp: before });
  expect(portMigrationOf(port)).toBeUndefined();
  return last!;
}

/** Every entry but the ones by design: the hour's count of plans with writes held. */
const live = (port: StoragePort) => entries(port).filter((entry) => entry.slice(0, entry.indexOf(" ")) !== Buffer.from(encodeKey(["meta", "migration-replans"])).toString("hex"));

describe("a migration undone in pages over a port gives back the app before it", () => {
  const zone = process.env["TZ"];
  beforeAll(() => {
    process.env["TZ"] = "UTC";
  });
  afterAll(() => {
    if (zone === undefined) delete process.env["TZ"];
    else process.env["TZ"] = zone;
  });

  it(`in the memory port, the undo is byte-equal to the change and its undo replayed under the app before, its graph is the one before, and every hazard leaves the same bytes (${WORLDS} worlds)`, { timeout: 600_000 }, () => {
    let ran = 0;
    for (let seed = 1; ran < WORLDS; seed++) {
      expect(seed, "most worlds compile").toBeLessThan(WORLDS * 3);
      if (undoesWhole(migrationWorld(seed), seed, inMemory)) ran++;
    }
    // A client takes fewer of these random worlds whole than the port does (most bind two records to one account): the claim is held for those it takes.
    expect(clientFolded).toBeGreaterThan(0);
    for (const kind of ["remove-node", "remove-edge", "add-edge"]) expect(taken.get(kind) ?? 0, kind).toBeGreaterThan(WORLDS / 20);
  });

  it(`in a SQLite port opened again from its file between steps, the same (${SQLITE_WORLDS} worlds)`, { timeout: 300_000 }, () => {
    let ran = 0;
    for (let seed = 1; ran < SQLITE_WORLDS; seed++) {
      expect(seed, "most worlds compile").toBeLessThan(SQLITE_WORLDS * 3);
      if (undoesWhole(migrationWorld(seed * 31), seed * 31, inSqlite)) ran++;
    }
  });

  it("a record the change wrote that changed since refuses the undo before it writes anything live, says how many, and offers a change back", () => {
    const { port, before, after, store } = tasksMigrated();
    store.commitOps([op(port, "retitle", [{ op: "patch-node", id: "task:3", before: { title: "T3" }, after: { title: "Three" } }])]);
    const was = live(port);
    const head = keptHead(port);
    expect(undoPortMigration(port, UNDO(before, after))).toMatchObject({ phase: "planning", held: true, direction: "undo" });
    // Planning holds writes and leaves reads open.
    expect(() => store.commitOps([op(port, "late", [])])).toThrow(PortNotReady);
    expect(store.countSeen(OWNER, "task").count).toBe(12);
    const said = stepToEnd(port, before);
    expect(said).toMatchObject({ phase: "abandoned", direction: "undo", swept: true });
    expect(said.refused).toBe("This change (migration:v2) cannot be taken back: 1 record has changed since it was made, and taking it back now would leave the app neither as it was before the change nor as it is. Nothing was changed. Make a new change back to the declaration before instead.");
    expect(migrationProgressSeenBy(said, OWNER).words).toBe(said.refused);
    expect(migrationProgressSeenBy(said, MEMBER).words).toBe("The app is changing.");
    // Nothing live was written, and writes are open again.
    expect(keptHead(port)).toBe(head);
    expect(live(port)).toEqual(was);
    store.commitOps([op(port, "after", [])]);
    expect(keptHead(port)).toBe(head + 1);
  });

  it("a record the change left there that was taken out since, or one it took out that was made again, refuses the undo, each counted", () => {
    const { port, before, after, store } = tasksMigrated();
    const node = openPortStore({ app: after as never, port }).node("task:5")!;
    store.commitOps([op(port, "gone", [{ op: "remove-node", node }])]);
    store.commitOps([op(port, "new", [{ op: "add-node", node: { id: "task:new", kind: "task", title: "N" } as unknown as AnyGraphNode }])]);
    undoPortMigration(port, UNDO(before, after));
    expect(stepToEnd(port, before).refused).toMatch(/^This change \(migration:v2\) cannot be taken back: 2 records have changed since it was made/);

    // Two rekinded and one put back: a change that takes a kind out, then a record of the kind made again.
    const notesBefore = { format: "graview-document", formatVersion: 2, name: "Notes", kinds: { note: { fields: { title: { type: "string" } } }, tag: { fields: { name: { type: "string" } } } } } as unknown as GraviewDocument;
    const notesAfter = { format: "graview-document", formatVersion: 2, name: "Notes", kinds: { note: { fields: { title: { type: "string" } } } } } as unknown as GraviewDocument;
    const world: MigrationWorld = { before: notesBefore, after: notesAfter, graph: { nodes: [{ id: "note:1", kind: "note", title: "A" }, { id: "tag:1", kind: "tag", name: "x" }, { id: "tag:2", kind: "tag", name: "y" }], edges: [] }, options: {} };
    const apps = { before: compiled(notesBefore)!, after: compiled(notesAfter)! };
    const notes = memoryPort();
    seeded(world, notes, apps.before);
    migrated(world, notes, apps, 2);
    openPortStore({ app: apps.after as never, port: notes }).commitOps([op(notes, "again", [{ op: "add-node", node: { id: "tag:1", kind: "note", title: "Made again" } as unknown as AnyGraphNode }])]);
    undoPortMigration(notes, { ...UNDO(apps.before, apps.after) });
    expect(stepToEnd(notes, apps.before).refused).toMatch(/1 record has changed since it was made/);
  });

  it("a record the change never wrote, of a kind or with a value only the declaration after has, or one made and taken out again since, refuses the undo", () => {
    const tagged = { format: "graview-document", formatVersion: 2, name: "Tasks", kinds: { task: { fields: { title: { type: "string" } } }, tag: { fields: { name: { type: "string" } } } } } as unknown as GraviewDocument;
    const before = compiled(TASKS_BEFORE)!;
    const after = compiled(tagged)!;
    const make = () => {
      const port = memoryPort();
      seeded(TASKS, port, before);
      migrated({ ...TASKS, after: tagged }, port, { before, after }, 2);
      return { port, store: openPortStore({ app: after as never, port }) };
    };
    const one = make();
    one.store.commitOps([op(one.port, "tag", [{ op: "add-node", node: { id: "tag:1", kind: "tag", name: "x" } as unknown as AnyGraphNode }])]);
    undoPortMigration(one.port, UNDO(before, after));
    expect(stepToEnd(one.port, before).refused).toMatch(/1 record has changed since it was made/);
    const two = make();
    two.store.commitOps([op(two.port, "tag", [{ op: "add-node", node: { id: "tag:1", kind: "tag", name: "x" } as unknown as AnyGraphNode }])]);
    two.store.commitOps([op(two.port, "untag", [{ op: "remove-node", node: openPortStore({ app: after as never, port: two.port }).node("tag:1")! }])]);
    undoPortMigration(two.port, UNDO(before, after));
    expect(stepToEnd(two.port, before).refused).toMatch(/1 record has changed since it was made/);
  });

  it("any change made since refuses the undo, one that writes no record (a vote, a module turned on) and one that names records it touched among them", () => {
    const empty = tasksMigrated();
    empty.store.commitOps([op(empty.port, "nothing", [])]);
    undoPortMigration(empty.port, UNDO(empty.before, empty.after));
    expect(stepToEnd(empty.port, empty.before).refused).toBe("This change (migration:v2) cannot be taken back: 1 change has been made to the app since it was made, and taking it back now would leave the app neither as it was before the change nor as it is. Nothing was changed. Make a new change back to the declaration before instead.");
    const touched = tasksMigrated();
    touched.store.commitOps([{ ...op(touched.port, "touch", []), writes: ["task:1", "task:2"] }]);
    undoPortMigration(touched.port, UNDO(touched.before, touched.after));
    expect(stepToEnd(touched.port, touched.before).refused).toMatch(/: 2 records have changed since it was made/);
  });

  it("a write that read the head before the undo began and lands after its planning refuses it before anything is taken back", () => {
    const { port, before, after } = tasksMigrated();
    const head = keptHead(port);
    undoPortMigration(port, UNDO(before, after));
    for (let n = 0; portMigrationOf(port)?.phase === "planning" && n < 1000; n++) stepPortMigration(port, { limit: 3 });
    expect(portMigrationOf(port)?.phase).toBe("applying");
    // Past its hold, as a second writer would be: its op lands, its batch held only to the head it read (its other rows left out: the undo reads the log and the head).
    port.batch([{ put: layout.log.entry(head), value: new TextEncoder().encode(JSON.stringify(op(port, "late", []))) }, { put: HEAD_KEY, value: encodeNumber(head + 1) }], { head });
    const said = stepToEnd(port, before);
    expect(said.refused).toMatch(/: 1 change has been made to the app since it was made/);
    expect(logOf(port).at(-1)!.id).toBe("late");
    expect(text(port.get([SHAPE_KEY])[0]!)).toBe(portShapeOf(after));
  });

  it("a change that wrote no record is not taken back on its own, and asking writes nothing", () => {
    // A choice made required with every record holding it: the shape changes and no record is written.
    const loose = { format: "graview-document", formatVersion: 2, name: "Tasks", kinds: { task: { fields: { title: { type: "string" }, state: { type: "enum", options: ["open", "done"] } } } } } as unknown as GraviewDocument;
    const strict = { format: "graview-document", formatVersion: 2, name: "Tasks", kinds: { task: { fields: { title: { type: "string" }, state: { type: "enum", options: ["open", "done"], required: true, default: "open" } } } } } as unknown as GraviewDocument;
    const world: MigrationWorld = { before: loose, after: strict, graph: { nodes: [{ id: "task:1", kind: "task", title: "A", state: "open" }, { id: "open", kind: "task", title: "B", state: "done" }], edges: [] }, options: {} };
    const apps = { before: compiled(loose)!, after: compiled(strict)! };
    const port = memoryPort();
    seeded(world, port, apps.before);
    migrated(world, port, apps, 2);
    expect(lastPortMigration(port)).toMatchObject({ from: 1, to: 1 });
    const was = entries(port);
    expect(() => undoPortMigration(port, UNDO(apps.before, apps.after))).toThrow("The change migration:v2 wrote no record, so there is nothing of it to take back: make a new change back to the declaration before instead.");
    expect(entries(port)).toEqual(was);
  });

  it("a renamed kind's records come back written by whoever wrote them before the change, not by whoever asked for it", () => {
    const tagsBefore = { format: "graview-document", formatVersion: 2, name: "Tags", kinds: { tag: { fields: { name: { type: "string" } } } } } as unknown as GraviewDocument;
    const tagsAfter = { format: "graview-document", formatVersion: 2, name: "Tags", kinds: { label: { renamedFrom: "tag", fields: { name: { type: "string" } } } } } as unknown as GraviewDocument;
    const world: MigrationWorld = { before: tagsBefore, after: tagsAfter, graph: { nodes: [{ id: "tag:1", kind: "tag", name: "x" }], edges: [] }, options: {} };
    const apps = { before: compiled(tagsBefore)!, after: compiled(tagsAfter)! };
    const port = memoryPort();
    seeded(world, port, apps.before);
    openPortStore({ app: apps.before as never, port }).commitOps([{ ...op(port, "bo", [{ op: "patch-node", id: "tag:1", before: { name: "x" }, after: { name: "y" } }]), author: { kind: "human", id: "person:bo" } } as Operation]);
    const writer = () => decodeRecord(port.get([layout.records.entry("tag:1")])[0]!).wrote?.["name"]?.e.at(-1)?.[1];
    expect(writer()).toBe("person:bo");
    migrated({ ...world, graph: keptGraph(port) }, port, apps, 2);
    expect(decodeRecord(port.get([layout.records.entry("tag:1")])[0]!).node.kind).toBe("label");
    undoPortMigration(port, UNDO(apps.before, apps.after));
    stepToEnd(port, apps.before);
    expect(decodeRecord(port.get([layout.records.entry("tag:1")])[0]!).node.kind).toBe("tag");
    expect(writer()).toBe("person:bo");
  });

  it("what the change took out comes back listed in the order it was", () => {
    const notesBefore = { format: "graview-document", formatVersion: 2, name: "Notes", kinds: { note: { fields: { title: { type: "string" } } }, tag: { fields: { name: { type: "string" } }, edges: { on: { to: ["note"], cardinality: "many" } } } } } as unknown as GraviewDocument;
    const notesAfter = { format: "graview-document", formatVersion: 2, name: "Notes", kinds: { note: { fields: { title: { type: "string" } } } } } as unknown as GraviewDocument;
    const world: MigrationWorld = { before: notesBefore, after: notesAfter, graph: { nodes: [{ id: "note:1", kind: "note", title: "A" }, ...[1, 2, 3, 4, 5].map((n) => ({ id: `tag:${n}`, kind: "tag", name: `t${n}` }))], edges: [1, 2, 3, 4, 5].map((n) => ({ kind: "on", from: `tag:${n}`, to: "note:1" })) }, options: {} };
    const apps = { before: compiled(notesBefore)!, after: compiled(notesAfter)! };
    for (const perOp of [1, 2, 100]) {
      const port = memoryPort();
      seeded(world, port, apps.before);
      const listOf = () => openPortStore({ app: apps.before as never, port }).listPage(OWNER, { kind: "tag", limit: 10 }).items.map((one) => (one as { id: string }).id);
      const linksOf = () => openPortStore({ app: apps.before as never, port }).edgesOf("note:1", { reason: "list", limit: 10, direction: "in" } as never).items;
      const was = { list: listOf(), links: JSON.stringify(linksOf()) };
      beginPortMigration(port, { version: 2, before: notesBefore, after: notesAfter, now: () => ACKNOWLEDGED });
      while (portMigrationOf(port)!.phase !== "planned") stepPortMigration(port);
      applyPortMigration(port, { head: keptHead(port), beforeApp: apps.before, afterApp: apps.after, now: () => ACKNOWLEDGED });
      while (portMigrationOf(port)) stepPortMigration(port, { afterApp: apps.after, limits: { perOp: { primitives: perOp } } });
      undoPortMigration(port, UNDO(apps.before, apps.after));
      stepToEnd(port, apps.before, 2);
      expect(listOf(), `${perOp} a page`).toEqual(was.list);
      expect(listOf()).toEqual(["tag:1", "tag:2", "tag:3", "tag:4", "tag:5"]);
      expect(JSON.stringify(linksOf()), `${perOp} a page`).toBe(was.links);
    }
  });

  it("a change whose ops are behind the log's horizon is refused when asked, in the horizon's words, and writes nothing", () => {
    const { port, before, after } = tasksMigrated();
    const store = openPortStore({ app: after as never, port, undoHorizon: { keepOps: 0, keepDays: 0 } });
    for (let n = 0; n < 3; n++) store.commitOps([op(port, `filler-${n}`, [])]);
    const trimmed = trimLog(store, { below: keptHead(port), archived: keptHead(port) });
    expect(trimmed.horizon).toBeGreaterThan(lastPortMigration(port)!.from);
    const was = entries(port);
    let refusal: unknown;
    try {
      undoPortMigration(port, UNDO(before, after));
    } catch (error) {
      refusal = error;
    }
    expect(refusal).toBeInstanceOf(UndoBlockedError);
    expect((refusal as Error).message).toBe(`Cannot undo batch migration:v2: it is not after the undo horizon at op ${trimmed.horizon} (${logStartOf(port).at}). What was done before the horizon is archived, and undo does not reach behind it.`);
    expect(entries(port)).toEqual(was);
  });

  it("asked twice it is one job, asked once it is done it is refused, and asked of another change or with other apps it is refused, each writing nothing", () => {
    const { port, before, after } = tasksMigrated();
    const was = entries(port);
    expect(() => undoPortMigration(port, { ...UNDO(before, after), batch: "migration:v1" })).toThrow(/not the last change/);
    expect(() => undoPortMigration(port, UNDO(after, after))).toThrow(/not the ones the change migration:v2 was made between/);
    expect(() => undoPortMigration(port, UNDO(before, before))).toThrow(/not the ones the change migration:v2 was made between/);
    // Handed an app before that names what the one before named and keeps another shape (its size not required): refused too.
    const loose = compiled({ ...TASKS_BEFORE, kinds: { task: { fields: { title: { type: "string" }, size: { type: "number" } } } } } as unknown as GraviewDocument)!;
    expect(() => undoPortMigration(port, UNDO(loose, after))).toThrow(/not the ones the change migration:v2 was made between/);
    expect(entries(port)).toEqual(was);
    const job = undoPortMigration(port, UNDO(before, after));
    expect(undoPortMigration(port, UNDO(before, after))).toEqual(job);
    // Another change while it runs is refused, and so is a plain undo of the change at an act's size.
    expect(() => beginPortMigration(port, { version: 3, before: TASKS_AFTER, after: TASKS_BEFORE })).toThrow(MigrationUnderway);
    stepToEnd(port, before);
    expect(keptHead(port)).toBeGreaterThan(lastPortMigration(port)!.from);
    const done = entries(port);
    expect(() => undoPortMigration(port, UNDO(before, after))).toThrow(/already taken back\. To make it again, begin it again as a new change, at version 3 or later/);
    expect(() => undoPortMigration(port, { ...UNDO(after, before), batch: "migration:v2:undo" })).toThrow(/not the last change/);
    expect(entries(port)).toEqual(done);
    const store = openPortStore({ app: before as never, port });
    for (const batch of ["migration:v2", "migration:v2:undo"]) {
      const result = store.undo(batch, { author: OWNER });
      expect(result.ok).toBe(false);
      expect(!result.ok && result.error.message).toBe(`Cannot undo batch ${batch} here: a change to the app's declaration is taken back as a job of its own (\`undoPortMigration\`).`);
    }
    expect(entries(port)).toEqual(done);
    // Given back: the records before, and the port opens under the app before alone.
    expect(store.listPage(OWNER, { kind: "task", limit: 50 }).items.map((one) => (one as { size?: number }).size)).toEqual(Array.from({ length: 12 }, (_, i) => i));
    expect(() => openPortStore({ app: after as never, port })).toThrow(/was changed/);
    // The version the change made is never made again, so its ops' ids are never the log's twice.
    expect(() => beginPortMigration(port, { version: 2, before: TASKS_BEFORE, after: TASKS_AFTER })).toThrow(/version 2 already: a change makes a version past it, 3 or later/);
    expect(beginPortMigration(port, { version: 3, before: TASKS_BEFORE, after: TASKS_AFTER }).phase).toBe("planning");
  });

  it("an undo is counted among the plans made with writes held in an hour, and abandoned while it plans it writes nothing live", () => {
    const { port, before, after, store } = tasksMigrated();
    expect(() => undoPortMigration(port, { ...UNDO(before, after), limits: { migrationReplans: 1 } })).toThrow(MigrationReplansSpent);
    const was = live(port);
    undoPortMigration(port, UNDO(before, after));
    stepPortMigration(port, { limit: 1 });
    expect(portMigrationOf(port)).toMatchObject({ phase: "planning", held: true });
    expect(abandonPortMigration(port)).toBe(true);
    expect(live(port)).toEqual(was);
    store.commitOps([op(port, "open", [])]);
  });

  it("from the undo's start to its flip the port opens under the app after the change alone; after the flip, under the app before alone, and a store opened before it reads and writes nothing", () => {
    const { port, before, after, store } = tasksMigrated();
    undoPortMigration(port, UNDO(before, after));
    expect(() => openPortStore({ app: before as never, port })).toThrow(/changing/);
    for (let n = 0; portMigrationOf(port)?.phase === "planning" && n < 1000; n++) stepPortMigration(port, { limit: 3 });
    expect(portMigrationOf(port)).toMatchObject({ phase: "applying", stage: "pages" });
    // While it applies, every read is not ready, and the owner is told how far.
    let refusal: PortNotReady | undefined;
    try {
      store.listPage(OWNER, { kind: "task", limit: 5 });
    } catch (error) {
      refusal = error as PortNotReady;
    }
    expect(refusal).toBeInstanceOf(PortNotReady);
    expect(refusal!.done).toBe(0);
    expect(refusal!.of).toBe(12);
    const now = portMigrationOf(port)!;
    expect(migrationProgressSeenBy({ ...now, done: now.applied ?? 0, of: 12 }, OWNER).words).toBe("Taking the change back: 0 of 12 changes written.");
    expect(migrationProgressSeenBy({ ...now, done: 0, of: 12 }, MEMBER).words).toBe("The app is changing.");
    expect(() => stepPortMigration(port, { afterApp: after })).toThrow(/the one the undo gives back/);
    expect(() => stepPortMigration(port)).toThrow(/afterApp/);
    expect(() => openPortStore({ app: before as never, port })).toThrow(/changing/);
    expect(() => openPortStore({ app: after as never, port })).not.toThrow();
    stepToEnd(port, before);
    expect(text(port.get([SHAPE_KEY])[0]!)).toBe(portShapeOf(before));
    expect(() => store.listPage(OWNER, { kind: "task", limit: 5 })).toThrow(/changed to another declaration/);
    expect(() => openPortStore({ app: after as never, port })).toThrow(/was changed/);
    expect(openPortStore({ app: before as never, port }).countSeen(OWNER, "task").count).toBe(12);
  });

  it("an undo taken twice from the same port, or whose batch failed or whose reply was lost, leaves the same bytes as one taken once", () => {
    const a = tasksMigrated();
    const b = tasksMigrated();
    undoPortMigration(a.port, UNDO(a.before, a.after));
    undoPortMigration(b.port, UNDO(b.before, b.after));
    for (let n = 0; portMigrationOf(a.port); n++) {
      const twin = copied(b.port);
      stepPortMigration(twin, { limit: 2, afterApp: b.before, now: () => ACKNOWLEDGED });
      stepPortMigration(b.port, { limit: 2, afterApp: b.before, now: () => ACKNOWLEDGED });
      expect(entries(b.port)).toEqual(entries(twin));
      stepPortMigration(a.port, { limit: 2, afterApp: a.before, now: () => ACKNOWLEDGED });
      expect(entries(a.port)).toEqual(entries(b.port));
      expect(n).toBeLessThan(1000);
    }
    expect(portMigrationOf(b.port)).toBeUndefined();
  });
});
