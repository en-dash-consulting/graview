import { describe, expect, it } from "vitest";
import { universeLinkedRecords } from "../../src/runtime/linked.js";
import { held, host } from "../support/universe.js";
import type { UniverseSeat } from "../../src/runtime/types.js";

/*
 * AN APP A READER MAY NOT OPEN ANSWERS AS AN ADDRESS WITH NO APP. Read
 * through the universe, a record, a search and a walk at an app the reader
 * may not open are answered exactly as at an address where no app is: null,
 * nothing found, null — whether the host looks the app up by its address
 * (`appAt`) or finds it in reach.
 */

const house = {
  format: "graview-document",
  formatVersion: 1,
  name: "House",
  roles: ["owner"],
  kinds: { room: { noun: "room", plural: "rooms", label: "{name}", fields: { name: { type: "string", required: true } } } },
  acts: { "add-room": { title: "Add a room", creates: "room" } },
  policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: "*", kinds: ["room"] }] },
};
const rooms = { nodes: [{ id: "room:attic", kind: "room", name: "Attic" }], edges: [] };
const reader: UniverseSeat = { person: { kind: "human", id: "user:kim" }, via: "web" };

const asked = async (lookup: boolean, address: string) => {
  const universe = host([held("@nick/house", house, rooms, { unlisted: lookup, seat: () => ({ refused: "Not yours." }) })], { lookup });
  const read = universeLinkedRecords(universe, reader);
  return [
    await read.resolve({ address, kind: "room", id: "room:attic" }, reader.person),
    await read.find({ address, kinds: ["room"], query: "", limit: 5 }, reader.person),
    await read.walk!({ from: { address, kind: "room", id: "room:attic" }, direction: "out", relation: "next" }, reader.person),
    await read.resolveMany!([{ address, kind: "room", id: "room:attic" }]),
  ];
};

describe("an app a reader may not open", () => {
  for (const lookup of [true, false]) {
    it(`is answered as an address with no app, ${lookup ? "looked up by its address" : "found in reach"}`, async () => {
      const there = await asked(lookup, "@nick/house");
      expect(there).toEqual(await asked(lookup, "@nick/nowhere"));
      expect(there).toEqual([null, [], null, [null]]);
    });
  }
});
