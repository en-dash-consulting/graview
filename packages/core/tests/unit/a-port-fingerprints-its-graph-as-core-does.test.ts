import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, nodeRef, snapshotHash, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { layout } from "../../src/storage/layouts.js";
import { memoryPort } from "../../src/storage/memory.js";
import { formatKey, type StoragePort } from "../../src/storage/port.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { keepsSnapshotOrder, snapshotHashOf, snapshotHashStep, stepSnapshotOrder } from "../../src/storage/snapshot-hash.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";

/*
 * A PORT FINGERPRINTS ITS GRAPH AS CORE DOES (Graview HQ
 * feature:f-port-snapshot-hash). The hash a port answers, a page at a
 * time, is core's `snapshotHash` of the same graph: the same whichever
 * steps built the port and whichever steps read it, and another the moment
 * one record differs. Through the memory port and the SQLite port alike.
 */

const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), tags: z.array(z.string()).optional() }),
  edges: { next: { to: ["task"], cardinality: "many" } },
  plural: "Tasks",
});
const schema = createSchema([task]);
const add = defineMutation("add", {
  title: "Add",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string(), next: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.label, tags: [args.label, "b", "a"] } as never);
    if (args.next) ctx.addEdge({ kind: "next", from: args.id, to: args.next } as never);
  },
});
const relabel = defineMutation("relabel", {
  title: "Relabel",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["task"]), label: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
const remove = defineMutation("remove", {
  title: "Remove",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
const app = { name: "fingerprints", schema, mutations: [add, relabel, remove] } as never;
const author: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: [] };
const NOW = "2026-12-30T10:00:00.000Z";

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

/** Ids whose byte order and JavaScript's order part: "\uE000" sorts after "😀" as JavaScript compares text, before it as UTF-8 does. */
const IDS = ["t-10", "t-2", "T-1", "t-\uE000", "t-😀", "t-é", "t-e"];

/** A log with records, links, a change and a removal, from the memory store. */
function history(): { readonly memory: Store<AnySchema>; readonly ops: readonly Operation[] } {
  const memory = new Store<AnySchema>({ schema: schema as never, mutations: [add, relabel, remove] as never, now: () => NOW });
  const ops: Operation[] = [];
  const act = (name: string, args: Record<string, unknown>) => ops.push(...(memory.apply({ name, args }, { author }).ops as Operation[]));
  IDS.forEach((id, at) => act("add", { id, label: `Task ${at}`, ...(at > 0 ? { next: IDS[at - 1] } : {}) }));
  act("add", { id: "t-loop", label: "Loop", next: "t-loop" });
  act("relabel", { id: "t-2", label: "Renamed" });
  act("remove", { id: "t-e" });
  return { memory, ops };
}

function portOf(make: () => StoragePort, ops: readonly Operation[], group: number): StoragePort {
  const port = make();
  const store = openPortStore<AnySchema>({ port, app, now: () => NOW });
  for (let at = 0; at < ops.length; at += group) store.commitOps(ops.slice(at, at + group));
  return port;
}

describe.each(PORTS)("a fingerprint of %s", (_, make) => {
  it("is core's snapshotHash of the same graph, read a page of any size at a time", () => {
    const { memory, ops } = history();
    const wanted = snapshotHash(memory.graph.snapshot());
    const port = portOf(make, ops, 1);
    for (const entries of [1, 2, 3, 1000]) expect(snapshotHashOf(port, { entries }), `${entries} a step`).toBe(wanted);
  });

  it("is the same for two ports built from one log in groups of different sizes, and another once one record differs", () => {
    const { memory, ops } = history();
    const one = portOf(make, ops, 1);
    const all = portOf(make, ops, ops.length);
    expect(snapshotHashOf(one, { entries: 2 })).toBe(snapshotHashOf(all, { entries: 5 }));
    const changed = make();
    const store = openPortStore<AnySchema>({ port: changed, app, now: () => NOW });
    store.commitOps(ops);
    store.commitOps(memory.apply({ name: "relabel", args: { id: "t-10", label: "Changed" } }, { author }).ops as Operation[]);
    expect(snapshotHashOf(changed)).not.toBe(snapshotHashOf(all));
    expect(snapshotHashOf(changed)).toBe(snapshotHash(memory.graph.snapshot()));
  });

  it("refuses to go on once the app changed since it began", () => {
    const { ops } = history();
    const port = make();
    const store = openPortStore<AnySchema>({ port, app, now: () => NOW });
    store.commitOps(ops.slice(0, -1));
    const step = snapshotHashStep(port, { entries: 1 });
    expect(step.done).toBe(false);
    store.commitOps(ops.slice(-1));
    expect(() => snapshotHashStep(port, { cursor: step.done ? undefined : step.cursor })).toThrow(/changed since this fingerprint began/);
  });

  it("builds its order in steps on a port written before it kept one, then hashes as core does", () => {
    const { memory, ops } = history();
    const port = portOf(make, ops, 3);
    // A port written before Z: no order and no format for it.
    port.batch([{ deleteRange: layout.Z.all() }, { delete: formatKey("Z") }]);
    expect(keepsSnapshotOrder(port)).toBe(false);
    expect(() => snapshotHashStep(port)).toThrow(/build it first/);
    let steps = 0;
    for (; steps < 100 && !stepSnapshotOrder(port, { entries: 2 }).done; ) steps++;
    expect(steps).toBeGreaterThan(2);
    expect(keepsSnapshotOrder(port)).toBe(true);
    expect(snapshotHashOf(port, { entries: 3 })).toBe(snapshotHash(memory.graph.snapshot()));
  });

  it("hashes an empty port as core hashes an empty graph", () => {
    expect(snapshotHashOf(make())).toBe(snapshotHash({ nodes: [], edges: [] }));
  });
});
