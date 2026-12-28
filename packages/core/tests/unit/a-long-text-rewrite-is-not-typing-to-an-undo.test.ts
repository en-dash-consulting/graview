import { describe, expect, it } from "vitest";
import "../../src/typing.js";
import { createSchema, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Principal } from "../../src/index.js";

/*
 * A LONG TEXT REWRITE IS NOT TYPING, TO AN UNDO (Graview HQ
 * feature:f-long-text-edit-keeps-the-change). With `@graview/core/typing`
 * loaded, as a server is, typing on a field typed together stands aside for
 * an undo of earlier typing there, which is carried over it. A long text an
 * act rewrote in part is kept as a splice too; on a field that is not typed
 * together, a later rewrite stands in the way of the earlier one's undo, as
 * any later write does, and the server and a page that never loads typing
 * agree.
 */
const doc = defineNode("doc", { fields: z.object({ label: z.string(), summary: z.string().optional(), body: z.string().max(50_000).optional() }), plural: "Docs" });
const schema = createSchema([doc]);
const rewrite = defineMutation("rewrite", {
  title: "Rewrite",
  subject: { kinds: ["doc"], arg: "id" },
  input: z.object({ id: nodeRef(["doc"]), field: z.enum(["summary", "body"]), text: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { [args.field]: args.text } as never);
  },
});
const policy = { grants: [{ roles: ["member"], mutations: "*" as const }] };
const sam: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const ana: Principal = { kind: "human", id: "user:ana", roles: ["member"] };
const LONG = Array.from({ length: 1300 }, (_, at) => `Line ${String(at).padStart(4, "0")} ok. `).join("").slice(0, 18_000);
const SAMS = `${LONG.slice(0, 9_000)}SAM WROTE THIS.${LONG.slice(9_040)}`;
const ANAS = `${SAMS.slice(0, 8_990)}ANA REWROTE IT ALL.${SAMS.slice(9_030)}`;

const seeded = () => new Store<AnySchema>({ schema, mutations: [rewrite] as never, policy, snapshot: { nodes: [{ id: "d1", kind: "doc", label: "Plan", summary: LONG, body: LONG }], edges: [] } as never });

describe("a long text rewrite is not typing, to an undo", () => {
  it("on a field not typed together, a later rewrite over it blocks the undo of the earlier", () => {
    const store = seeded();
    const first = store.apply({ name: "rewrite", args: { id: "d1", field: "summary", text: SAMS } }, { author: sam });
    const later = store.apply({ name: "rewrite", args: { id: "d1", field: "summary", text: ANAS } }, { author: ana });
    expect(first.ops[0]!.primitives[0]!.op).toBe("splice-text");
    expect(later.ops[0]!.primitives[0]!.op).toBe("splice-text");
    expect(store.canUndo(first.batch).ok).toBe(false);
    expect(() => store.undo(first.batch, { author: sam })).toThrow(/Cannot undo/);
    expect((store.graph.getNode("d1") as unknown as { summary: string }).summary).toBe(ANAS);
  });

  it("on a field typed together, it is carried over as typing is", () => {
    const store = seeded();
    const first = store.apply({ name: "rewrite", args: { id: "d1", field: "body", text: `${LONG.slice(0, 100)}SAM.${LONG.slice(100)}` } }, { author: sam });
    store.apply({ name: "rewrite", args: { id: "d1", field: "body", text: `${LONG.slice(0, 100)}SAM.${LONG.slice(100, 17_000)}ANA.${LONG.slice(17_000)}` } }, { author: ana });
    expect(store.canUndo(first.batch).ok).toBe(true);
    store.undo(first.batch, { author: sam });
    expect((store.graph.getNode("d1") as unknown as { body: string }).body).toBe(`${LONG.slice(0, 17_000)}ANA.${LONG.slice(17_000)}`);
  });
});
