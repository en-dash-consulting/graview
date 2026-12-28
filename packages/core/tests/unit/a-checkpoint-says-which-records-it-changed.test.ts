import { describe, expect, it } from "vitest";
import { z } from "zod";
import { bindSchema, checkpointChanges, createSchema, defineNode, Store, type Epoch, type GraphSnapshot } from "../../src/index.js";

/*
 * A CHECKPOINT SAYS WHICH RECORDS IT CHANGED (Graview HQ
 * feature:f-core-checkpoint-says-what-changed). Ship's `compact()` named
 * the records a new checkpoint holds otherwise than the one before it, so a
 * host that keeps a checkpoint as a row a record writes only those; a host
 * compacting with core alone had to rewrite every row or diff the snapshots
 * itself. Core says it now — `store.changedBy(checkpoint)` before the
 * archive moves, and `store.compact(checkpoint).changed` after — and it is
 * what a full diff of the two snapshots says. Links count by record: a link
 * made, taken out or changed rewrites the row of each record at its ends.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), edges: { refs: { to: ["note"] } }, plural: "Notes" });
const schema = createSchema([note]);
const add = bindSchema(schema).defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "n"), kind: "note", label: args.label } as never);
  },
});

/** The diff a host would work out itself: every record whose row differs, every record a changed link stands on, every record gone. */
function fullDiff(before: GraphSnapshot | undefined, after: GraphSnapshot) {
  const json = (value: unknown) => JSON.stringify(value, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
  const was = new Map((before?.nodes ?? []).map((node) => [node.id, json(node)]));
  const now = new Map(after.nodes.map((node) => [node.id, json(node)]));
  const upserted = new Set([...now].filter(([id, row]) => was.get(id) !== row).map(([id]) => id));
  const links = (snapshot: GraphSnapshot | undefined) => new Set((snapshot?.edges ?? []).map((edge) => json(edge)));
  const linkedBefore = links(before);
  const linkedAfter = links(after);
  for (const edge of [...(before?.edges ?? []), ...after.edges]) {
    const key = json(edge);
    if (linkedBefore.has(key) !== linkedAfter.has(key)) for (const end of [edge.from, edge.to]) if (now.has(end)) upserted.add(end);
  }
  return { upserted: [...upserted].sort(), removed: [...was.keys()].filter((id) => !now.has(id)).sort() };
}

const sorted = (changed: { upserted: readonly string[]; removed: readonly string[] }) => ({ upserted: [...changed.upserted].sort(), removed: [...changed.removed].sort() });
const rowsOf = (epoch: Epoch | undefined) => new Map((epoch?.base.nodes ?? []).map((node) => [node.id, node]));

function lived() {
  let tick = 0;
  const store = new Store({ schema, mutations: [add], snapshot: { nodes: [], edges: [] }, now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, tick++)).toISOString() });
  const ids = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"].map((label) => store.apply({ name: "add-note", args: { label } }).ops[0]!.writes[0]!);
  return { store, ids };
}

describe("a checkpoint says which records it changed", () => {
  it("names every record of a first checkpoint, as a full diff from nothing does", () => {
    const { store, ids } = lived();
    const made = store.checkpoint({ keepOps: 0, keepDays: 0 })!;
    expect(store.changedBy(made)).toEqual({ upserted: ids, removed: [] });
    expect(sorted(store.changedBy(made))).toEqual(fullDiff(undefined, made.base));
    expect(store.compact(made).changed).toEqual({ upserted: ids, removed: [] });
  });

  it("names what a full diff of the snapshots names: edits, archived and brought back, removed, made, and each end of a link made or taken out", () => {
    const { store, ids } = lived();
    store.apply({ name: "connect-note-refs", args: { id: ids[4], to: ids[5] } });
    store.compact(store.checkpoint({ keepOps: 0, keepDays: 0 })!);
    const before = store.log.horizonEpoch()!;
    const rows = rowsOf(before);

    store.apply({ name: "edit-note", args: { id: ids[0], label: "One, renamed" } });
    store.apply({ name: "remove-note", args: { id: ids[1] } });
    store.apply({ name: "connect-note-refs", args: { id: ids[2], to: ids[3] } });
    store.apply({ name: "disconnect-note-refs", args: { id: ids[4], to: ids[5] } });
    store.apply({ name: "archive-note", args: { id: ids[6] } });
    const made = store.apply({ name: "add-note", args: { label: "Nine" } }).ops[0]!.writes[0]!;
    // Made and removed between the two: no row ever held it.
    const passing = store.apply({ name: "add-note", args: { label: "Passing" } }).ops[0]!.writes[0]!;
    store.apply({ name: "remove-note", args: { id: passing } });
    // After the new horizon: not the new checkpoint's.
    store.apply({ name: "edit-note", args: { id: ids[7], label: "Eight, later" } });

    const checkpoint = store.checkpoint({ keepOps: 1, keepDays: 0 })!;
    const asked = store.changedBy(checkpoint);
    expect(sorted(asked)).toEqual(fullDiff(before.base, checkpoint.base));
    expect(sorted(asked)).toEqual({ upserted: [ids[0], ids[2], ids[3], ids[4], ids[5], ids[6], made].sort(), removed: [ids[1]] });
    // Links are said by the records they stand on, never by an id of their own.
    for (const id of asked.upserted) expect(checkpoint.base.nodes.some((node) => node.id === id)).toBe(true);
    // And in the order the checkpoint holds them.
    const order = checkpoint.base.nodes.map((node) => node.id);
    expect(asked.upserted).toEqual(order.filter((id) => asked.upserted.includes(id)));

    // What compact says is what was asked before it, and the old rows with it written are the new checkpoint.
    expect(store.compact(checkpoint).changed).toEqual(asked);
    for (const id of asked.removed) rows.delete(id);
    const now = rowsOf(store.log.horizonEpoch());
    for (const id of asked.upserted) rows.set(id, now.get(id)!);
    expect(rows).toEqual(now);
  });

  it("brings back an archived record as a changed row", () => {
    const { store, ids } = lived();
    store.apply({ name: "archive-note", args: { id: ids[0] } });
    store.compact(store.checkpoint({ keepOps: 0, keepDays: 0 })!);
    const before = store.log.horizonEpoch()!;
    store.apply({ name: "unarchive-note", args: { id: ids[0] } });
    const checkpoint = store.checkpoint({ keepOps: 0, keepDays: 0 })!;
    expect(store.changedBy(checkpoint)).toEqual({ upserted: [ids[0]], removed: [] });
    expect(sorted(store.changedBy(checkpoint))).toEqual(fullDiff(before.base, checkpoint.base));
  });

  it("names nothing for a checkpoint with nothing new, even one read back from storage", () => {
    const { store } = lived();
    store.compact(store.checkpoint({ keepOps: 0, keepDays: 0 })!);
    const horizon = store.log.horizonEpoch()!;
    // Nothing old enough to archive: no checkpoint, and the horizon is what it was.
    expect(store.checkpoint({ keepOps: 0, keepDays: 0 })).toBeUndefined();
    expect(store.changedBy(horizon)).toEqual({ upserted: [], removed: [] });
    // The same graph as rows read back, none of them the object the store holds: still nothing.
    const readBack = JSON.parse(JSON.stringify(horizon.base)) as GraphSnapshot;
    expect(checkpointChanges(readBack, horizon.base)).toEqual({ upserted: [], removed: [] });
    expect(checkpointChanges(horizon.base, readBack)).toEqual({ upserted: [], removed: [] });
  });
});
