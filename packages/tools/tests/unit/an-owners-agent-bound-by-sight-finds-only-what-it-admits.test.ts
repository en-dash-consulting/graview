import { readFileSync } from "node:fs";
import { Store, type AnySchema, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { describe, expect, it } from "vitest";
import { createToolRuntime } from "../../src/index.js";

/**
 * AN OWNER'S AGENT BOUND BY SIGHT FINDS ONLY WHAT IT ADMITS (Graview HQ
 * feature:f-sight-binds-the-owner). The gift exchange holds the owner to the
 * sights that keep matches to each giver's own (`owner: "bound"`), beside the
 * host's sight of every record for its owners. The owner's agent drew every
 * match, and its tools — search_graph, get_graph, get_node, describe_place —
 * answer it the match the owner gives in and no other.
 */
const document = JSON.parse(readFileSync(new URL("../../../core/tests/document/fixtures/gift-exchange.gdd.json", import.meta.url), "utf8"));
const compiled = compileDocument(document);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
const app = compiled.app;
const olive: Principal = { kind: "human", id: "p_olive", roles: ["owner"] };
const olivesAgent: Principal = { kind: "agent", id: "agent:olive", onBehalfOf: olive };

function drawn() {
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    policy: { ...app.policy!, sees: [...app.policy!.sees!, { roles: ["owner"], kinds: ["participant", "match", "idea"] }] },
    snapshot: {
      nodes: [
        { id: "p_olive", kind: "participant", name: "Olive" },
        { id: "p_ann", kind: "participant", name: "Ann" },
        { id: "p_bo", kind: "participant", name: "Bo" },
      ] as never,
      edges: [],
    },
  });
  for (const [giver, receiver, note] of [["p_olive", "p_ann", "Olive for Ann"], ["p_ann", "p_bo", "Ann for Bo"], ["p_bo", "p_olive", "Bo for Olive"]] as const) {
    store.apply({ name: "draw", args: { note, giver, receiver } }, { author: olivesAgent });
  }
  return store;
}

describe("an owner's agent bound by sight", () => {
  it("finds, reads and is told of only the match the owner gives in, though it drew them all", async () => {
    const store = drawn();
    const theirs = store.graph.in("p_ann", "givenBy")[0]!.id;
    const tools = createToolRuntime(store, { author: olivesAgent, app });
    const said = JSON.stringify([
      await tools.call("search_graph", { query: "for" } as never),
      await tools.call("get_graph", {} as never),
      await tools.call("get_node", { id: "p_olive" } as never),
      await tools.call("describe_place", { place: "matches" } as never),
    ]);
    expect(said).toContain("Olive for Ann");
    for (const hidden of ["Ann for Bo", "Bo for Olive", theirs]) expect(said).not.toContain(hidden);
    const asked = JSON.stringify(await tools.call("get_node", { id: theirs } as never));
    expect(asked).not.toContain("Ann for Bo");
  });
});
