import { bindSchema, createSchema, deferLongText, defineNode, nodeRef, setDeferredFiller, Store, z } from "@graview/core";
import { describe, expect, it } from "vitest";
import { createToolRuntime } from "../../src/index.js";

/*
 * AN AGENT NEVER READS A PREVIEW AS THE VALUE (Graview HQ
 * feature:f-page-keeps-its-copy): where the host sent long text as its first
 * words, an agent's tools wait for the rest before they answer, so what it
 * reads, finds and writes back is the whole text.
 */
const LONG = `${Array.from({ length: 150 }, (_, at) => `word${at}`).join(" ")} needle at the end`;
const brief = defineNode("brief", { fields: z.object({ title: z.string(), body: z.string().max(20000) }), plural: "Briefs" });
const schema = createSchema([brief]);
const { defineMutation } = bindSchema(schema);
const rename = defineMutation("rename-brief", {
  title: "Rename",
  subject: { kinds: ["brief"], arg: "id" },
  input: z.object({ id: nodeRef(["brief"]), title: z.string() }),
  apply: (ctx, args) => void ctx.patchNode(args.id, { title: args.title }),
});

describe("an agent's tools over a store whose long text has not arrived", () => {
  it("wait for it: get_node reads the whole text's length and search finds words past the preview", async () => {
    const sent = deferLongText({ nodes: [{ id: "b1", kind: "brief", title: "One", body: LONG }], edges: [] } as never, 100);
    const store = new Store({ schema, mutations: [rename], snapshot: sent.snapshot as never, deferred: sent.deferred! });
    let asked = 0;
    setDeferredFiller(store, async () => {
      asked++;
      await new Promise((done) => setTimeout(done, 5));
      store.fill({ b1: { body: LONG } });
    });
    const runtime = createToolRuntime(store);
    const node = await runtime.call("get_node", { id: "b1" });
    expect(asked).toBe(1);
    // A long read is cut at 600 characters, and says how long the whole is: the whole text's length, never the preview's.
    expect(JSON.stringify(node)).toContain(`of ${LONG.length} characters`);
    const found = await runtime.call("search_graph", { query: "needle" });
    expect(JSON.stringify(found)).toContain("b1");
    expect(asked).toBe(1);
  });
});
