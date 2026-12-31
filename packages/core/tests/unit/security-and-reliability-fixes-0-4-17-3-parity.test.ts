import { describe, expect, it } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, logSeenBy, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { memoryPort } from "../../src/storage/memory.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { historyPage } from "../../src/storage/history.js";
import type { StoragePort } from "../../src/storage/port.js";

const installation = declareInstallation({ roles: ["keeper", "reader"], admin: "keeper" });
const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), team: z.enum(["a", "b"]).optional(), about: z.string().optional() }),
  edges: { twin: { to: ["task"], cardinality: "many" } },
  plural: "Tasks",
});
const schema = createSchema([task, ...installation.kinds]);
const noop = defineMutation("noop", { title: "Nothing", input: z.object({}), apply() {} });
const SIGHTS = {
  team: { roles: ["reader"], kinds: ["task"], where: { field: "team", is: ["a"] } },
  empty: { roles: ["reader"], kinds: ["task"], where: { field: "about", empty: true } },
} as const;
const appOf = (sight: keyof typeof SIGHTS) =>
  defineApp({
    name: "teams",
    schema,
    mutations: [noop, ...installation.mutations] as never,
    policy: installation.withPolicy({
      grants: [{ roles: ["keeper"], mutations: "*" }],
      sees: [{ roles: ["keeper"], kinds: ["task", ...installation.kinds.map((kind) => kind.kind)] }, SIGHTS[sight] as never],
    }),
  });
const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const NOW = "2026-12-31T10:00:00.000Z";
const PORTS: readonly [string, () => StoragePort][] = [
  ["memory", () => memoryPort()],
  ["sqlite", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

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

type Step = { readonly raw?: boolean; readonly primitives: unknown[] };
const SCENARIOS: Record<string, Step[]> = {
  "absent removal, hidden last state": [{ raw: true, primitives: [{ op: "remove-node", node: { id: "task-9", kind: "task", label: "x", team: "b", about: "secret-9" } }] }],
  "absent removal, seen last state": [{ raw: true, primitives: [{ op: "remove-node", node: { id: "task-9", kind: "task", label: "x", team: "a" } }] }],
  "removed then removed again absent": [
    { primitives: [{ op: "add-node", node: { id: "task-7", kind: "task", label: "Seven", team: "b", about: "secret-7" } }] },
    { primitives: [{ op: "remove-node", node: { id: "task-7", kind: "task", label: "Seven", team: "b", about: "secret-7" } }] },
    { raw: true, primitives: [{ op: "remove-node", node: { id: "task-7", kind: "task", label: "Seven", team: "b", about: "secret-7" } }] },
  ],
  "absent removal then added again": [
    { raw: true, primitives: [{ op: "remove-node", node: { id: "task-6", kind: "task", label: "x", team: "b", about: "s" } }] },
    { raw: true, primitives: [{ op: "add-node", node: { id: "task-6", kind: "task", label: "Six", team: "a" } }] },
  ],
};

for (const [portName, makePort] of PORTS)
  for (const sight of Object.keys(SIGHTS) as (keyof typeof SIGHTS)[])
    describe(`parity over ${portName}, sight ${sight}`, () => {
      for (const [name, steps] of Object.entries(SCENARIOS))
        it(name, () => {
          const app = appOf(sight);
          const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
          const store = openPortStore<AnySchema>({ port: makePort(), app: app as never, now: () => NOW });
          const commit = (primitives: unknown[]) => store.commitOps(memory.applyPrimitives(primitives as never, { author: keeper }).ops as Operation[]);
          commit([{ op: "add-node", node: { id: "task-0", kind: "task", label: "Zero", team: "a" } }]);
          let rawSeen = false;
          for (const step of steps) {
            if (!step.raw) commit(step.primitives);
            else {
              const seq = store.head;
              const op = { id: `raw-${seq}`, seq, batch: `raw:${seq}`, author: { kind: "system" }, intent: "Imported", mutation: null, primitives: step.primitives, reads: [], writes: [], at: NOW } as unknown as Operation;
              store.commitOps([op]);
              rawSeen = true;
            }
          }
          for (const limit of [1, 50]) {
            const said = JSON.stringify(backward(store, reader, limit));
            if (!rawSeen) expect(said, `pages of ${limit}`).toBe(JSON.stringify(logSeenBy(memory, reader)));
            expect(said, `pages of ${limit}`).not.toMatch(/secret/);
          }
        });
    });

describe("a removed record, then a raw patch on its absent id, over a sight of an empty field", () => {
  for (const [portName, makePort] of PORTS)
    it(`${portName}: a removed record with about set, then a raw patch on its absent id`, () => {
      const app = appOf("empty");
      const store = openPortStore<AnySchema>({ port: makePort(), app: app as never, now: () => NOW });
      const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW });
      const commit = (primitives: unknown[]) => store.commitOps(memory.applyPrimitives(primitives as never, { author: keeper }).ops as Operation[]);
      commit([{ op: "add-node", node: { id: "task-7", kind: "task", label: "Seven", about: "secret-7" } }]);
      const node = memory.graph.getNode("task-7")!;
      commit([{ op: "remove-node", node }]);
      expect(JSON.stringify(backward(store, reader, 50))).not.toMatch(/secret/);
      const seq = store.head;
      let thrown: unknown;
      try {
        store.commitOps([{ id: `raw-${seq}`, seq, batch: `raw:${seq}`, author: { kind: "system" }, intent: "Imported", mutation: null, primitives: [{ op: "patch-node", id: "task-7", before: {}, after: { label: "Later" } }], reads: [], writes: [], at: NOW } as unknown as Operation]);
      } catch (error) {
        thrown = error;
      }
      if (thrown) return; // the port refuses it: nothing to judge
      console.log("PATCHCASE", portName, JSON.stringify(backward(store, reader, 50).map((op) => [op.seq, op.withheld, op.primitives])));
      expect(JSON.stringify(backward(store, reader, 50))).not.toMatch(/secret/);
    });
});

describe("an add after a removal of a record that was not there", () => {
  for (const [portName, makePort] of PORTS)
    it(`${portName}: the record stands and is seen, and its kind is its own`, async () => {
      const app = appOf("team");
      const store = openPortStore<AnySchema>({ port: makePort(), app: app as never, now: () => NOW });
      const raw = (primitives: unknown[]) => {
        const seq = store.head;
        store.commitOps([{ id: `raw-${seq}`, seq, batch: `raw:${seq}`, author: { kind: "system" }, intent: "Imported", mutation: null, primitives, reads: [], writes: [], at: NOW } as unknown as Operation]);
      };
      raw([{ op: "remove-node", node: { id: "x-1", kind: "installation-thing", label: "x" } }]);
      raw([{ op: "add-node", node: { id: "x-1", kind: "task", label: "Six", team: "a" } }]);
      expect(store.recordOf("x-1")?.node).toMatchObject({ kind: "task" });
      expect(store.seesId(reader, "x-1")).toBe(true);
      expect(store.countSeen(reader, "task").count).toBe(1);
      const { goneKey } = await import("../../src/storage/kept.js");
      expect(store.port.get([goneKey("x-1")])[0]).toBeUndefined();
      raw([{ op: "remove-node", node: { id: "x-1", kind: "task", label: "Six", team: "a" } }]);
      expect(store.seesId(reader, "x-1")).toBe(true);
      expect(JSON.stringify(backward(store, reader, 50))).toContain("Six");
    });
});
