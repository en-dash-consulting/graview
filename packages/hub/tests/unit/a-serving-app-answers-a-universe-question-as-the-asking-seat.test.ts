import { createStoreHandler, SEAT_HEADERS, type UniverseAnswerer } from "@graview/ship/runtime";
import { describe, expect, it } from "vitest";
import { askOverHttp } from "../../src/runtime/http.js";
import { answerInApp } from "../../src/runtime/in-app.js";
import type { AppFound } from "../../src/runtime/types.js";
import { held } from "../support/universe.js";

/*
 * A SERVING APP ANSWERS A UNIVERSE QUESTION AS THE ASKING SEAT (Graview HQ
 * feature:f-universe-catalog-and-find). `graview serve` and `preview` take
 * `POST /graview/universe`, so a local hub reads a store they hold through
 * them and never opens a second reader of a store being written. The seat is
 * the request's, as every other route's is; never the body's.
 */

const roster = {
  format: "graview-document",
  formatVersion: 1,
  name: "Roster",
  kinds: { player: { noun: "player", plural: "players", label: "{name}", fields: { name: { type: "string", required: true }, phone: { type: "string" } } } },
  acts: { "add-player": { title: "Add a player", creates: "player" } },
  roles: ["coach", "parent"],
  policy: { grants: [{ roles: ["coach"], mutations: "*" }], sees: [{ roles: ["coach"], kinds: ["player"] }, { roles: ["parent"], kinds: ["player"], hide: ["phone"] }] },
};

async function served(universe = true) {
  const one = held("@club/roster", roster, { nodes: [{ id: "player:ann", kind: "player", name: "Ann", phone: "555 0101" }], edges: [] });
  const answerer: UniverseAnswerer = (store, app, seat, question) => answerInApp(store, app, seat, question as never);
  const handler = await createStoreHandler({ app: one.app, store: one.store, trustSeatHeaders: true, trustSystemSeat: true, ...(universe ? { universe: answerer } : {}) } as never);
  const through = (async (input: RequestInfo | URL, init?: RequestInit) => handler.handle(new Request(String(input), init))) as typeof fetch;
  return through;
}
const as = (roles: string) => ({ [SEAT_HEADERS.seat]: "person:pat", [SEAT_HEADERS.roles]: roles });
const find = { q: "find", words: "555", conditions: [], limit: 10, budget: { records: 100 } } as const;

describe("a serving app answers a universe question", () => {
  it("as the seat its request carries, with nothing that seat's sight keeps", async () => {
    const through = await served();
    const coach = (await askOverHttp("http://app", find, { fetch: through, headers: as("coach") })) as AppFound;
    expect(coach.hits.map((hit) => hit.id)).toEqual(["player:ann"]);
    const parent = (await askOverHttp("http://app", find, { fetch: through, headers: as("parent") })) as AppFound;
    expect(parent.hits).toEqual([]);
    expect(JSON.stringify(parent)).not.toContain("555");
  });

  it("refuses the system seat, a question it cannot read, and answers none where the host hands no answerer", async () => {
    const through = await served();
    expect(await askOverHttp("http://app", find, { fetch: through, headers: { [SEAT_HEADERS.kind]: "system" } })).toMatchObject({ refused: expect.stringMatching(/as a person/) });
    expect(await askOverHttp("http://app", { q: "nonsense" } as never, { fetch: through, headers: as("coach") })).toMatchObject({ refused: expect.stringMatching(/No such question/) });
    expect(await askOverHttp("http://app", find, { fetch: await served(false), headers: as("coach") })).toEqual({ refused: "This host answers no universe question." });
  });
});
