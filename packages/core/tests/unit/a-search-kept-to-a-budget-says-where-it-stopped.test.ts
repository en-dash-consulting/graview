import { describe, expect, it } from "vitest";
import { createSchema, defineNode, Store, z } from "../../src/index.js";
import { search } from "../../src/search.js";

/**
 * A SEARCH KEPT TO A BUDGET SAYS WHERE IT STOPPED. A host that answers a
 * question within a budget asks `more` before each record is read; once it
 * says no, nothing further is read, and the result names the kinds read in
 * part and those not reached. A question that names only kinds
 * (`everyRecord`) finds every record of them; a box typed into still finds
 * nothing until something is typed.
 */
const player = defineNode("player", { fields: z.object({ name: z.string() }), plural: "Players" });
const team = defineNode("team", { fields: z.object({ name: z.string() }), plural: "Teams" });
const schema = createSchema([player, team]);
const store = new Store({
  schema,
  snapshot: { nodes: [...Array.from({ length: 50 }, (_, i) => ({ id: `player:${i}`, kind: "player", name: `Player ${i}` })), { id: "team:red", kind: "team", name: "Red players" }], edges: [] } as never,
});

describe("a search kept to a budget", () => {
  it("reads no record once more says no, and names the kind it stopped inside and the kinds it never reached", () => {
    let read = 0;
    const found = search(store, "player", { more: () => read++ < 10 });
    expect(found.total).toBe(10);
    expect(found.stopped).toEqual({ kinds: ["team"], partly: ["player"] });
    expect(read).toBe(11);
  });

  it("says nothing stopped when every record was read", () => {
    const found = search(store, "player", { more: () => true });
    expect(found.total).toBe(51);
    expect(found.stopped).toBeUndefined();
  });
});

describe("a question that names only kinds", () => {
  it("finds every record of them with everyRecord, and nothing without it", () => {
    expect(search(store, "kind:teams", { everyRecord: true }).matched).toEqual(["team:red"]);
    expect(search(store, "kind:teams").total).toBe(0);
  });
});
