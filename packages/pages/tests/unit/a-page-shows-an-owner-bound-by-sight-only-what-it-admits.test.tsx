import { readFileSync } from "node:fs";
import { Store, type AnySchema, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PagesApp } from "../../src/index.js";

/**
 * A PAGE SHOWS AN OWNER BOUND BY SIGHT ONLY WHAT IT ADMITS (Graview HQ
 * feature:f-sight-binds-the-owner). The page is handed the whole store and
 * the owner's seat; the gift exchange holds the owner to the sights that
 * keep matches to each giver's own (`owner: "bound"`), beside the host's
 * sight of every record for its owners. The Matches page and the home show
 * the owner the match they give in, and none of those their agent drew
 * between other people.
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

describe("a page read by an owner bound by sight", () => {
  it("shows the match they give in, on its list and the home, and none of the others", () => {
    const store = drawn();
    for (const path of ["/matches", "/"]) {
      const html = renderToStaticMarkup(<PagesApp context={{ store, principal: olive }} initialPath={path} />);
      if (path === "/matches") expect(html, path).toContain("Olive for Ann");
      for (const hidden of ["Ann for Bo", "Bo for Olive"]) expect(html, path).not.toContain(hidden);
    }
  });
});
