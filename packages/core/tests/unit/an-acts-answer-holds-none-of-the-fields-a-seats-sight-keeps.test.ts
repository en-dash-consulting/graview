import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import "../../src/publishing.js";
import { bindSchema, createSchema, defineNode, nodeRef, PUBLISH, Store, z, type AnySchema, type Principal, type Publishing } from "../../src/index.js";

/*
 * AN ACT'S ANSWER HOLDS NONE OF THE FIELDS A SEAT'S SIGHT KEEPS (Roadmap
 * f-field-sight). Asked through the seat's view, a preview, a batch's
 * preview, an apply and an undo answer with the records, primitives and
 * ops the seat is served: a field its sight keeps from it is in none of
 * them, nor in a sentence that read it.
 */
const player = defineNode("player", { fields: z.object({ name: z.string(), phone: z.string().optional() }), label: (node) => node.name, plural: "Players" });
const schema = createSchema([player]);
const { defineMutation, defineInvariant } = bindSchema(schema);
const rename = defineMutation("rename-player", {
  title: "Rename the player",
  subject: { kinds: ["player"], arg: "id" },
  input: z.object({ id: nodeRef(["player"]), name: z.string().min(1) }),
  describe: (args, graph) => `Rename ${(graph.getNode(args.id) as { phone?: string } | undefined)?.phone ?? "someone"}`,
  apply(ctx, args) {
    ctx.patchNode(args.id, { name: args.name });
  },
});
const remove = defineMutation("remove-player", {
  title: "Remove the player",
  subject: { kinds: ["player"], arg: "id" },
  input: z.object({ id: nodeRef(["player"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
/** A problem that says a player's phone in its name, its words and its repair. */
const callAbout = defineInvariant("call-about", {
  label: "A player keeps a short name",
  scope: { kind: "player" },
  evaluate({ subject }) {
    const player = subject as unknown as { id: string; name: string; phone?: string };
    if (player.name.length < 6) return [];
    return [{ invariant: "call-about", subjectId: player.id, label: `Call ${player.phone}`, message: `Call ${player.phone} about the name`, nodeIds: [player.id], repairs: [{ mutation: "rename-player", args: { id: player.id, name: player.phone }, label: "Shorten it" }] }];
  },
});
const coach: Principal = { kind: "human", id: "cam", name: "Cam", roles: ["coach"] };
const parent: Principal = { kind: "human", id: "pia", name: "Pia", roles: ["parent"] };
const PHONE = "555 0101";
const policy = {
  grants: [{ roles: ["coach", "parent"], mutations: ["rename-player", "remove-player"] }],
  sees: [
    { roles: ["coach"], kinds: ["player"] },
    { roles: ["parent"], kinds: ["player"], hide: ["phone"] },
  ],
};
const seed = { nodes: [{ id: "player:ada", kind: "player", name: "Ada", phone: PHONE }], edges: [] };
const renamed = { name: "rename-player", args: { id: "player:ada", name: "Ada B" } };

const made = (publishing?: Publishing) => new Store<AnySchema>({ schema: schema as never, mutations: [rename, remove] as never, policy, snapshot: seed as never, ...(publishing ? { publishing } : {}) });

describe("an act's answer holds none of the fields a seat's sight keeps", () => {
  it("previews a change without them", () => {
    const view = made().seenBy(parent);
    expect(JSON.stringify(view.preview(renamed, undefined, { author: parent }))).not.toContain(PHONE);
    expect(JSON.stringify(view.previewAll([renamed], { author: parent }))).not.toContain(PHONE);
    expect(JSON.stringify(view.previewAll([{ name: "remove-player", args: { id: "player:ada" } }], { author: parent }))).not.toContain(PHONE);
  });

  it("answers a change, and its undo, without them", () => {
    const store = made();
    const view = store.seenBy(parent);
    const done = view.apply(renamed, { author: parent });
    expect(JSON.stringify(done)).not.toContain(PHONE);
    expect(done.diff.changedNodes.map((change) => change.fields)).toEqual([["name"]]);
    expect(done.ops[0]!.intent).toBe("Rename the player");
    expect(JSON.stringify(view.undo(done.batch, { author: parent }))).not.toContain(PHONE);
    // The store's own answer, to its host, holds it.
    expect(JSON.stringify(store.preview(renamed, undefined, { author: coach }))).toContain(PHONE);
    const gone = view.applyAll([{ name: "remove-player", args: { id: "player:ada" } }], { author: parent });
    expect(JSON.stringify(gone)).not.toContain(PHONE);
    expect(gone.diff.removedNodes).toMatchObject([{ id: "player:ada", kind: "player", name: "Ada" }]);
    expect(gone.diff.removedNodes[0]).not.toHaveProperty("phone");
  });

  it("says no problem whose words hold one", () => {
    const store = new Store<AnySchema>({ schema: schema as never, mutations: [rename, remove] as never, invariants: [callAbout] as never, policy, snapshot: seed as never });
    const asked = { name: "rename-player", args: { id: "player:ada", name: "Adalind" } };
    const answer = store.seenBy(parent).preview(asked, undefined, { author: parent });
    expect(JSON.stringify(answer)).not.toContain(PHONE);
    expect(JSON.stringify(store.seenBy(parent).apply(asked, { author: parent }))).not.toContain(PHONE);
    // A seat that sees the field is told it.
    expect(JSON.stringify(store.seenBy(coach).preview({ name: "rename-player", args: { id: "player:ada", name: "Adalinda" } }, undefined, { author: coach }))).toContain(PHONE);
  });

  it("is answered so through a seat that sees every field too", () => {
    const store = made();
    expect(JSON.stringify(store.seenBy(coach).preview(renamed, undefined, { author: coach }))).toContain(PHONE);
  });

  it("answers a reader of an app that publishes without them", () => {
    const store = made({ mode: "on-publish", working: ["coach"], publishers: ["coach"] });
    const publisher = { ...coach };
    (store as unknown as { policy: unknown }).policy = { ...policy, grants: [...policy.grants, { roles: ["coach"], mutations: [PUBLISH] }] };
    store.apply({ name: PUBLISH, args: {} }, { author: publisher });
    store.apply({ name: "rename-player", args: { id: "player:ada", name: "Ada C" } }, { author: publisher });
    const view = store.seenBy(parent);
    const done = view.apply(renamed, { author: parent });
    expect(JSON.stringify(done)).not.toContain(PHONE);
    expect(JSON.stringify(done)).not.toContain("Ada C");
    expect(JSON.stringify(view.preview(renamed, undefined, { author: parent }))).not.toContain(PHONE);
  });
});
