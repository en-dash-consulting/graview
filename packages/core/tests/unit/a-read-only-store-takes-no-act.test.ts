import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, PermissionDeniedError, Store, z, type AnySchema, type Operation, type Policy, type Principal } from "../../src/index.js";

/*
 * A READ-ONLY STORE TAKES NO ACT (Graview HQ feature:f-embed-read-only-mount).
 * A host that exports an app as one file, for anybody with the link to read,
 * opens its store with `readOnly: true`: every call is refused, by anybody,
 * with a refusal that says it is the store's and nobody's role (`readOnly`,
 * no `wouldNeed`), so a face draws nothing of it; no act is offered to a
 * seat or a view; and nothing writes. What another store sends still lands.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
const schema = createSchema([task]);
const owner: Principal = { kind: "human", id: "user:ada", name: "Ada", roles: ["owner"] };
const policy: Policy = { grants: [{ roles: ["owner"], mutations: "*" }] };
const snapshot = { nodes: [{ id: "task:van", kind: "task", label: "Book the van" }] as never, edges: [] };

const open = (options: { readOnly?: boolean; policy?: Policy } = {}) => new Store<AnySchema>({ schema, mutations: [addTask] as never, snapshot, ...options });

describe("a store opened read-only", () => {
  it("refuses every call, to the owner and to anybody, saying it is read-only and needs nobody's role", () => {
    for (const store of [open({ readOnly: true }), open({ readOnly: true, policy })]) {
      expect(store.readOnly).toBe(true);
      for (const who of [owner, { kind: "human" as const }]) {
        const verdict = store.permits({ name: "add-task", args: { label: "Post the letter" } }, who);
        expect(verdict.ok).toBe(false);
        if (verdict.ok) continue;
        expect(verdict.refusal.readOnly).toBe(true);
        expect(verdict.refusal.wouldNeed).toEqual([]);
      }
    }
  });

  it("offers no act to anybody, so a seat's tools and a view's acts are none", () => {
    expect(open({ readOnly: true, policy }).permittedMutations(owner)).toEqual([]);
    expect(open({ policy }).permittedMutations(owner).map((act) => act.name)).toContain("add-task");
  });

  it("writes nothing: an act, an undo, primitives, appended ops and modules are each refused, and the graph and log stay as they were", () => {
    const store = open({ readOnly: true });
    expect(() => store.apply({ name: "add-task", args: { label: "Post the letter" } }, { author: owner })).toThrow(PermissionDeniedError);
    expect(() => store.applyPrimitives([{ op: "add-node", node: { id: "task:x", kind: "task", label: "X" } } as never])).toThrow(PermissionDeniedError);
    expect(() => store.append([{ primitives: [{ op: "add-node", node: { id: "task:y", kind: "task", label: "Y" } }] } as never])).toThrow(PermissionDeniedError);
    expect(() => store.undo("batch:none")).toThrow(PermissionDeniedError);
    expect(() => store.setEnabledModules([])).toThrow(PermissionDeniedError);
    expect(store.graph.nodesOfKind("task" as never)).toHaveLength(1);
    expect(store.log.all()).toHaveLength(0);
  });

  it("still lands what another store sends", () => {
    const store = open({ readOnly: true });
    const op = { id: "op-1", seq: 0, batchId: "b-1", intent: "Add a task", author: owner, at: "2026-12-04T00:00:00Z", primitives: [{ op: "add-node", node: { id: "task:stamps", kind: "task", label: "Buy stamps" } }] } as unknown as Operation;
    store.receive([op]);
    expect(store.graph.getNode("task:stamps")).toBeDefined();
  });

  it("is not read-only unless the host says so", () => {
    const store = open();
    expect(store.readOnly).toBe(false);
    store.apply({ name: "add-task", args: { label: "Post the letter" } });
    expect(store.graph.nodesOfKind("task" as never)).toHaveLength(2);
  });
});
