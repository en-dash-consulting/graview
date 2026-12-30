import "@graview/core/limits";
import { createSchema, defineMutation, defineNode, LARGER_THAN_ONE_CHANGE, nodeRef, refusalOf, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { createGuestHost } from "../../src/host/session.js";

/**
 * A VIEW IS TOLD A REFUSAL IN THE WORDS EVERY SURFACE TELLS ITS SEAT
 * (`sentenceToSeat`): an act the policy keeps from the seat in the
 * sentence the wire says, and a change over the app's limits in the one
 * sentence every seat is told of it, never the numbers in it.
 */
const memo = defineNode("memo", { fields: z.object({ label: z.string() }), plural: "Memos" });
const schema = createSchema([memo]);
const rename = defineMutation("rename-memo", {
  title: "Rename the memo",
  subject: { kinds: ["memo"], arg: "memoId" },
  writes: ["label"],
  input: z.object({ memoId: nodeRef(["memo"]), label: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.memoId, { label: args.label });
  },
});
const copy = defineMutation("copy-memo", {
  title: "Copy the memo",
  creates: ["memo"],
  input: z.object({ count: z.number() }),
  apply(ctx, args) {
    for (let at = 0; at < args.count; at++) ctx.addNode({ id: `memo:copy-${at}`, kind: "memo", label: `Copy ${at}` } as never);
  },
});
const policy: Policy = { roles: ["editor", "reader"], grants: [{ roles: ["editor"], mutations: "*" }], sees: [{ roles: ["editor", "reader"], kinds: ["memo"] }] };
const reader: Principal = { kind: "human", id: "person:rea", roles: ["reader"] };
const editor: Principal = { kind: "human", id: "person:eda", roles: ["editor"] };
const opened = () => new Store<AnySchema>({ schema: schema as AnySchema, mutations: [rename, copy] as never, policy, limits: { perOp: { primitives: 1 } }, snapshot: { nodes: [{ id: "memo:gate", kind: "memo", label: "Gate" }] as never, edges: [] } });
const pressed = (principal: Principal, name: string, args: Record<string, unknown>) => {
  const host = createGuestHost({ store: opened(), principal, view: "memo", nonce: "n", send: () => {} });
  const outcome = host.pressed({ ok: true, name, args });
  host.dispose();
  return outcome;
};

describe("a refusal, to a view", () => {
  it("stays the sentence the wire tells the seat", () => {
    let wire = "";
    try {
      opened().apply({ name: "rename-memo", args: { memoId: "memo:gate", label: "Front" } }, { author: reader });
    } catch (error) {
      wire = refusalOf(error).sentence;
    }
    expect(wire).not.toBe("");
    expect(pressed(reader, "rename-memo", { memoId: "memo:gate", label: "Front" })).toMatchObject({ ok: false, reason: "refused", message: wire });
  });

  it("of a change over the app's limits is the one sentence every seat is told, with no count", () => {
    expect(pressed(editor, "copy-memo", { count: 2 })).toMatchObject({ ok: false, message: LARGER_THAN_ONE_CHANGE });
  });
});
