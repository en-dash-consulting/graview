import { bindSchema, createSchema, defineNode, nodeRef, Store, z, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { runWorkerViewHeadless, type HeadlessDescribed } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import { checkPresses } from "../../src/headless/presses.js";
import type { WorkerViewManifest } from "../../src/host/manifest.js";

/**
 * THE PRESS CHECK SAYS AN ACT THAT COULD NOT BE APPLIED IN THE HOST'S WORDS.
 * A control bound to an act that fails when it runs fails the check, and
 * the finding says the act could not be applied, as a view's host tells the
 * view itself: never what the act's own error said, whatever it held.
 */
const note = defineNode("note", { fields: z.object({ title: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const stamp = defineMutation("stamp-note", {
  title: "Stamp the note",
  subject: { kinds: ["note"], arg: "id" },
  writes: ["title"],
  input: z.object({ id: nodeRef(["note"]) }),
  apply() {
    throw new Error("the ledger holds 555 0101 for this note");
  },
} as never);
const seat: Principal = { kind: "human", id: "ann", roles: [] };
const manifest = { name: "note", attach: "note", cardinality: "one", acts: ["stamp-note"] } as unknown as WorkerViewManifest;
const SOURCE = `
graview.onProps((props) => {
  graview.render(graview.html\`<button data-act="stamp-note" data-record="\${props.node.id}">Stamp</button>\`);
});
`;

describe("the press check, on an act that fails as it runs", () => {
  it("fails the control and says the act could not be applied, and nothing of what its error said", async () => {
    const store = new Store({ schema, mutations: [stamp] as never, snapshot: { nodes: [{ id: "note:a", kind: "note", title: "A" }] as never, edges: [] } }) as unknown as Store<AnySchema>;
    const result = await runWorkerViewHeadless({ manifest, source: SOURCE, store, principal: seat, run: nodeIsolate(), input: { node: { id: "note:a" } }, presses: checkPresses });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    const { presses } = result as HeadlessDescribed;
    expect(presses?.ok).toBe(false);
    expect(presses?.problems.map((one) => one.says).join(" ")).toContain("the act could not be applied");
    expect(JSON.stringify(presses)).not.toMatch(/555|ledger/);
  });
});
