import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, logSeenBy, nodeRef, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { historyPage } from "../../src/storage/history.js";

/*
 * Security and reliability fixes (0.4.17): a page of the history through
 * the port is the log the memory store serves the seat, at every page size.
 */

const installation = declareInstallation({ roles: ["keeper", "reader"], admin: "keeper" });
const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), team: z.enum(["a", "b"]), about: z.string().optional() }),
  edges: { twin: { to: ["task"], cardinality: "many" } },
  plural: "Tasks",
});
const other = defineNode("other", { fields: z.object({ label: z.string().min(1), team: z.enum(["a", "b"]).optional() }), plural: "Others" });
const schema = createSchema([task, other, ...installation.kinds]);
const noop = defineMutation("noop", { title: "Nothing", input: z.object({}), apply() {} });
const app = defineApp({
  name: "teams",
  schema,
  mutations: [noop, ...installation.mutations] as never,
  policy: installation.withPolicy({
    grants: [{ roles: ["keeper"], mutations: "*" }],
    sees: [
      { roles: ["keeper"], kinds: ["task", "other", ...installation.kinds.map((kind) => kind.kind)] },
      { roles: ["reader"], kinds: ["task"], where: { field: "team", is: ["a"] } },
    ],
  }),
});
void nodeRef;

const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const NOW = "2026-12-31T10:00:00.000Z";

function fixture() {
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
  const store = openPortStore<AnySchema>({ port: memoryPort(), app: app as never, now: () => NOW });
  const commit = (primitives: unknown[], author: Principal = keeper) => store.commitOps(memory.applyPrimitives(primitives as never, { author }).ops as Operation[]);
  const add = (id: string, team: "a" | "b", extra: Record<string, unknown> = {}, author: Principal = keeper) => commit([{ op: "add-node", node: { id, kind: "task", label: `Task ${id}`, team, ...extra } }], author);
  for (let n = 0; n < 6; n++) add(`task-${n}`, n < 3 ? "a" : "b");
  return { memory, store, commit, add };
}

/** Every page from the newest back to the first, in log order. */
function backward(store: PortStore<AnySchema>, seat: Principal, limit: number): readonly Operation[] {
  const pages: (readonly Operation[])[] = [];
  let before: number | undefined;
  for (;;) {
    const page = historyPage(store, seat, { limit, ...(before !== undefined ? { before } : {}) });
    pages.unshift(page.ops);
    if (page.earlier === undefined) break;
    before = page.earlier;
  }
  return pages.flat();
}

const same = (store: PortStore<AnySchema>, memory: Store<AnySchema>) => {
  for (const seat of [reader, keeper]) {
    const wanted = logSeenBy(memory, seat);
    for (const limit of [1, 2, 3, 50]) expect(backward(store, seat, limit), `${seat.roles![0]}, pages of ${limit}`).toEqual(wanted);
  }
};

describe("security and reliability fixes 0.4.17, history", () => {
  it("case 1a", () => {
    const { memory, store, commit, add } = fixture();
    const node = memory.graph.getNode("task-1")!;
    commit([{ op: "remove-node", node }]);
    add("task-1", "a", {}, reader);
    commit([{ op: "patch-node", id: "task-2", before: { label: "Task task-2" }, after: { label: "Later" } }]);
    same(store, memory);
  });

  it("case 1c", () => {
    const { memory, store, commit } = fixture();
    const node = memory.graph.getNode("task-1")!;
    commit([{ op: "remove-node", node }]);
    commit([{ op: "patch-node", id: "task-2", before: { label: "Task task-2" }, after: { label: "Later" } }]);
    same(store, memory);
  });

  it("case 1b", () => {
    const { memory, store, commit } = fixture();
    commit([{ op: "patch-node", id: "task-1", before: {}, after: { about: "task-4" } }]);
    const node = memory.graph.getNode("task-1")!;
    commit([{ op: "remove-node", node }]);
    commit([{ op: "patch-node", id: "task-2", before: { label: "Task task-2" }, after: { label: "Later" } }]);
    same(store, memory);
  });

  it("case 3a", () => {
    const { store } = fixture();
    // Over a record that stands, as an import or a sync writes it: one the reader sees, made one it does not, and back.
    raw(store, [{ op: "add-node", node: { id: "task-1", kind: "task", label: "Over it", team: "b", about: "task-5" } }]);
    raw(store, [{ op: "add-node", node: { id: "task-1", kind: "task", label: "Back", team: "a" } }]);
    raw(store, [{ op: "add-node", node: { id: "task-4", kind: "task", label: "Over a hidden one", team: "b", about: "task-5" } }]);
    raw(store, [{ op: "add-node", node: { id: "task-4", kind: "task", label: "Hidden still", team: "b" } }]);
    for (const limit of [1, 2, 50]) {
      const served = backward(store, reader, limit);
      expect(served.map((op) => op.seq)).toEqual(Array.from({ length: store.head }, (_, n) => n));
      const said = JSON.stringify(served);
      // A record the reader sees now is served at every version, as the memory store serves one patched out of its sight and back; one it does not see, at none; what neither names is kept.
      for (const hidden of ["Over a hidden one", "Hidden still", "task-5", "task-4", "Task task-3"]) expect(said, `pages of ${limit}`).not.toContain(hidden);
      expect(served[7]!.primitives).toContainEqual({ op: "add-node", node: expect.objectContaining({ id: "task-1", label: "Back" }) });
      expect(served.slice(8).map((op) => [op.withheld, op.primitives])).toEqual([
        [true, []],
        [true, []],
      ]);
    }
  });

  it("case 3b", () => {
    const { store } = fixture();
    // A removal of a record that is not there, as an import or a sync writes it, of either team.
    raw(store, [{ op: "remove-node", node: { id: "task-9", kind: "task", label: "Never here", team: "a" } }]);
    raw(store, [{ op: "remove-node", node: { id: "task-8", kind: "task", label: "Never here either", team: "b", about: "task-5" } }]);
    for (const limit of [1, 2, 50]) {
      const served = backward(store, reader, limit);
      expect(served.map((op) => op.seq)).toEqual(Array.from({ length: store.head }, (_, n) => n));
      const said = JSON.stringify(served.slice(6));
      for (const hidden of ["Never here either", "task-5", "task-8"]) expect(said, `pages of ${limit}`).not.toContain(hidden);
      expect(served[7]!).toMatchObject({ withheld: true, primitives: [] });
    }
  });

  it("case 4", () => {
    const { memory, store, commit, add } = fixture();
    add("task-7", "a");
    add("other", "b");
    // A record moved to another kind and back, its kind the id of a record the reader may not see.
    commit([{ op: "patch-node", id: "task-7", before: { kind: "task" }, after: { kind: "other" } }]);
    commit([{ op: "patch-node", id: "task-7", before: { kind: "other" }, after: { kind: "task" } }]);
    commit([{ op: "patch-node", id: "task-2", before: { label: "Task task-2" }, after: { label: "Later" } }]);
    same(store, memory);
  });
});

/** Ops written straight into the port, as an import or a sync writes them: never through the memory store. */
function raw(store: PortStore<AnySchema>, primitives: unknown[]): void {
  const seq = store.head;
  store.commitOps([{ id: `raw-${seq}`, seq, batch: `raw:${seq}`, author: { kind: "system" }, intent: "Imported", mutation: null, primitives, reads: [], writes: [], at: NOW } as unknown as Operation]);
}
