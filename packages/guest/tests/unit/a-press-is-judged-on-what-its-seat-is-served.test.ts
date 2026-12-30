import "@graview/core/field-sight";
import { createSchema, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import type { WorkerViewManifest } from "../../src/host/manifest.js";
import { judgePress } from "../../src/host/press.js";

/**
 * A PRESS IS JUDGED ON WHAT ITS SEAT IS SERVED. A value the view wrote into
 * a field is sent as what the bound record holds there only where the seat
 * is served that field: a field its sight keeps from it is judged as one
 * the record holds nothing in, whatever the store keeps.
 */
const memo = defineNode("memo", { fields: z.object({ label: z.string(), code: z.string() }), plural: "Memos" });
const schema = createSchema([memo]);
const setCode = defineMutation("set-code", {
  title: "Change the code",
  subject: { kinds: ["memo"], arg: "memoId" },
  writes: ["code"],
  input: z.object({ memoId: nodeRef(["memo"]), code: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.memoId, { code: args.code });
  },
});
const policy: Policy = {
  roles: ["member", "parent"],
  grants: [{ roles: ["member", "parent"], mutations: "*" }],
  sees: [
    { roles: ["member"], kinds: ["memo"] },
    { roles: ["parent"], kinds: ["memo"], hide: ["code"] },
  ],
};
const store = () =>
  new Store<AnySchema>({
    schema: schema as AnySchema,
    mutations: [setCode] as never,
    policy,
    snapshot: { nodes: [{ id: "memo:gate", kind: "memo", label: "Gate", code: "7731" }] as never, edges: [] },
  });
const member: Principal = { kind: "human", id: "member:mo", roles: ["member"] };
const parent: Principal = { kind: "human", id: "parent:pat", roles: ["parent"] };
const manifest: WorkerViewManifest = { name: "memo", attach: "memo", cardinality: "one", acts: ["set-code"] };
const shown = new Set(["memo:gate"]);
const press = (seat: Principal, code: string) => judgePress(store(), seat, manifest, shown, { as: "set-code", record: "memo:gate", fields: [{ name: "code", value: code, typed: false, empty: false }] });

describe("a value a view wrote into a field", () => {
  it("is sent as what the record holds, to a seat served that field", () => {
    expect(press(member, "7731")).toMatchObject({ ok: true, args: { memoId: "memo:gate", code: "7731" } });
    expect(press(member, "1234")).toMatchObject({ ok: false, reason: "untyped" });
  });

  it("is answered alike, right or wrong, where the seat's sight keeps the field", () => {
    const right = press(parent, "7731");
    const wrong = press(parent, "1234");
    expect(right).toMatchObject({ ok: false, reason: "untyped" });
    expect(right).toEqual(wrong);
  });
});
