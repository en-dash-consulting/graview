import { readFileSync } from "node:fs";
import { createMemoryAdapter, type GraviewApp, type AnySchema, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { describe, expect, it } from "vitest";
import { memoryTold } from "@graview/core/told";
import { createStoreHandler, seatHeaders, toldDoor } from "../../src/index.js";

/**
 * AN OWNER BOUND BY SIGHT IS SERVED ONLY WHAT IT ADMITS (Graview HQ
 * feature:f-sight-binds-the-owner). The gift exchange holds the owner to
 * the sights that keep matches and gift ideas to each giver's own
 * (`owner: "bound"`); the store is handed the host's sight of every record
 * for its owners besides, as a host that gives owners everything hands it.
 * Over the wire — the state, a poll, the export — the owner is sent the
 * match they give in, and every other match is withheld in place, the ones
 * their own agent drew included.
 */
const document = JSON.parse(readFileSync(new URL("../../../core/tests/document/fixtures/gift-exchange.gdd.json", import.meta.url), "utf8"));
const compiled = compileDocument(document);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
const app: GraviewApp<AnySchema> = { ...compiled.app, policy: { ...compiled.app.policy!, sees: [...compiled.app.policy!.sees!, { roles: ["owner"], kinds: ["participant", "match", "idea"] }] } };
const olive: Principal = { kind: "human", id: "p_olive", roles: ["owner"] };
const olivesAgent: Principal = { kind: "agent", id: "agent:olive", onBehalfOf: olive };
const at = (path: string, principal: Principal) => new Request(`https://store.example${path}`, { headers: { "content-type": "application/json", ...seatHeaders(principal) } });

async function drawn() {
  const seed = {
    nodes: [
      { id: "p_olive", kind: "participant", name: "Olive" },
      { id: "p_ann", kind: "participant", name: "Ann" },
      { id: "p_bo", kind: "participant", name: "Bo" },
    ],
    edges: [],
  };
  const handler = await createStoreHandler({ app, adapter: createMemoryAdapter(), seed: seed as never, trustSeatHeaders: true });
  for (const [giver, receiver, note] of [["p_olive", "p_ann", "Olive for Ann"], ["p_ann", "p_bo", "Ann for Bo"], ["p_bo", "p_olive", "Bo for Olive"]] as const) {
    handler.store.apply({ name: "draw", args: { note, giver, receiver } }, { author: olivesAgent });
  }
  return handler;
}

describe("an owner bound by sight, over the wire", () => {
  it("serves the owner the match they give in and withholds every other, though their agent drew them all", async () => {
    const handler = await drawn();
    const others = handler.store.graph.allNodes().filter((node) => node.kind === "match" && (node as { note?: string }).note !== "Olive for Ann").map((node) => node.id);
    for (const path of ["/graview/state", "/graview/since?seq=-1", "/graview/export"]) {
      const said = JSON.stringify(await (await handler.handle(at(path, olive))).json());
      expect(said, path).toContain("Olive for Ann");
      for (const hidden of ["Ann for Bo", "Bo for Olive", ...others]) expect(said, path).not.toContain(hidden);
    }
  });

  it("does not let the owner change or read back a telling about a match kept from them, though they keep the app", async () => {
    const handler = await drawn();
    const theirs = handler.store.graph.in("p_ann", "givenBy")[0]!.id;
    const ann: Principal = { kind: "human", id: "p_ann", roles: ["editor"] };
    const told = memoryTold();
    const door = toldDoor({ store: told, app: handler.store as never, curates: (seat) => seat.roles?.includes("owner") === true });
    const telling = { words: "wrap it", target: { on: "record", kind: "match", id: theirs }, decided: { type: "act", act: "edit-match", records: 1 }, outcome: "previewed", id: "tl-1" };
    expect((await door("POST", "", JSON.stringify({ telling }), ann)).status).toBe(201);
    expect((await door("PATCH", "/tl-1", JSON.stringify({ change: { excluded: true } }), olive)).status).toBe(404);
    expect((await door("DELETE", "/tl-1", "", olive)).status).toBe(404);
    expect(told.list()).toHaveLength(1);
  });
});
