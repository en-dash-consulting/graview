import "@graview/core/field-sight";
import { createSchema, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { nodeIsolate } from "../../src/headless/node.js";
import { pressedHere } from "../../src/headless/pressed-here.js";
import type { WorkerViewManifest } from "../../src/host/manifest.js";

/**
 * A DRAFT'S PRESS, PRESSED IN THE PAGE, IS SAID AS ITS SEAT SEES THE
 * RECORD. Each act a draft binds is applied in a copy and the draft drawn
 * again; what it says of a press that changes nothing names the record as
 * the seat is served it.
 */
const memo = defineNode("memo", { fields: z.object({ code: z.string().optional(), done: z.boolean() }), plural: "Memos", label: (node) => (node.code ? `Memo ${node.code}` : "A memo") });
const schema = createSchema([memo]);
const finish = defineMutation("finish-memo", {
  title: "Finish the memo",
  subject: { kinds: ["memo"], arg: "memoId" },
  writes: ["done"],
  input: z.object({ memoId: nodeRef(["memo"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.memoId, { done: true });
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
const store = () => new Store<AnySchema>({ schema: schema as AnySchema, mutations: [finish] as never, policy, snapshot: { nodes: [{ id: "memo:gate", kind: "memo", code: "7731", done: true }] as never, edges: [] } });
const manifest: WorkerViewManifest = { name: "memo", attach: "memo", cardinality: "one", acts: ["finish-memo"] };
const source = `graview.onProps((props) => graview.render(graview.html\`<p>\${props.node.label}</p><button data-act="finish-memo" data-record="\${props.node.id}">Finish</button>\`));`;
const said = async (principal: Principal) => {
  const ran = await pressedHere({ manifest, source, store: store(), principal, run: nodeIsolate(), input: { node: { id: "memo:gate" } } });
  if (!ran.ok) throw new Error(`${ran.reason}: ${ran.detail}`);
  return (ran.presses?.problems ?? []).map((one) => one.says).join("\n");
};

describe("a draft's press that changes nothing where it stands", () => {
  it("names the record as a seat served every field sees it", async () => {
    expect(await said({ kind: "human", id: "member:mo", roles: ["member"] })).toContain("On “Memo 7731” it asks for “finish-memo”, which changes nothing there");
  });

  it("names the record as a seat whose sight keeps a field sees it, never by that field", async () => {
    const words = await said({ kind: "human", id: "parent:pat", roles: ["parent"] });
    expect(words).toContain("On “A memo” it asks for “finish-memo”, which changes nothing there");
    expect(words).not.toContain("7731");
  });
});
