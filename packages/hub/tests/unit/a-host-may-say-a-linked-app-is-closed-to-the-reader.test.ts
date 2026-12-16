import { describe, expect, it } from "vitest";
import { universeLinkedRecords } from "../../src/runtime/linked.js";
import { held, host } from "../support/universe.js";
import type { UniverseSeat } from "../../src/runtime/types.js";

/*
 * A HOST MAY SAY A LINKED APP IS CLOSED TO THE READER (`tellsDenied`). With
 * it on, a record, a search, a walk and many records at an app that is there
 * but that the reader may not open read `{ denied: true }`, whether the host
 * looks the app up by its address (`appAt` answers a Refused) or finds it in
 * reach (`seatIn` answers one). Off, they read as at an address with no app.
 * An address with no app reads as none either way.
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

const asked = async (tellsDenied: boolean, lookup: boolean, address: string, opens = false) => {
  const universe = host([held("@nick/house", house, rooms, { unlisted: lookup, ...(opens ? {} : { seat: () => ({ refused: "Not yours." }) }) })], { lookup, tellsDenied });
  const read = universeLinkedRecords(universe, reader);
  return [
    await read.resolve({ address, kind: "room", id: "room:attic" }, reader.person),
    await read.find({ address, kinds: ["room"], query: "", limit: 5 }, reader.person),
    await read.walk({ from: { address, kind: "room", id: "room:attic" }, direction: "out", relation: "next" }, reader.person),
    await read.resolveMany([{ address, kind: "room", id: "room:attic" }]),
  ];
};

const denied = { denied: true };

describe("a host that tells denied", () => {
  for (const lookup of [true, false]) {
    const how = lookup ? "looked up by its address" : "found in reach";

    it(`says an app the reader may not open is closed to them, ${how}`, async () => {
      expect(await asked(true, lookup, "@nick/house")).toEqual([denied, denied, denied, [denied]]);
    });

    it(`answers an address with no app as none, ${how}`, async () => {
      expect(await asked(true, lookup, "@nick/nowhere")).toEqual([null, [], null, [null]]);
    });

    it(`reads an app the reader may open as it is, ${how}`, async () => {
      const [record, found, walked, many] = await asked(true, lookup, "@nick/house", true);
      expect(record).toMatchObject({ label: "Attic", app: "House" });
      expect(found).toEqual([expect.objectContaining({ label: "Attic" })]);
      expect(walked).not.toEqual(denied);
      expect(many).toEqual([expect.objectContaining({ label: "Attic" })]);
    });

    it(`is off unless the host sets it: an app the reader may not open reads as none, ${how}`, async () => {
      const closed = await asked(false, lookup, "@nick/house");
      expect(closed).toEqual([null, [], null, [null]]);
      expect(closed).toEqual(await asked(false, lookup, "@nick/nowhere"));
    });
  }
});
