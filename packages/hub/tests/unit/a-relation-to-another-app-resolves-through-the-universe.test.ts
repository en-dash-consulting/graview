import { describe, expect, it } from "vitest";
import { universeLinkedRecords } from "../../src/runtime/linked.js";
import { held, host, seatOf } from "../support/universe.js";

/*
 * A RELATION TO ANOTHER APP RESOLVES THROUGH THE UNIVERSE, AS THE VIEWER
 * (FR-171 over a host): the far app found in reach by its address, read as
 * the seat the host says the person holds there.
 */

const house = {
  format: "graview-document",
  formatVersion: 1,
  name: "House",
  roles: ["owner", "guest"],
  kinds: { room: { noun: "room", plural: "rooms", label: "{name}", fields: { name: { type: "string", required: true }, code: { type: "string" } } } },
  acts: { "add-room": { title: "Add a room", creates: "room" } },
  policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner"], kinds: ["room"] }, { roles: ["guest"], kinds: ["room"], hide: ["code"] }] },
};
const rooms = { nodes: [{ id: "room:attic", kind: "room", name: "Attic", code: "4242" }, { id: "room:den", kind: "room", name: "Den" }], edges: [] };

describe("a relation to another app", () => {
  it("resolves as the seat the host says the viewer holds there, with nothing its sight keeps", async () => {
    const owner = { kind: "human", id: "person:ada", roles: ["owner"] } as const;
    const guest = { kind: "human", id: "person:gus", roles: ["guest"] } as const;
    const universe = host([held("@nick/house", house, rooms)]);
    const asOwner = await universeLinkedRecords(universe, seatOf(owner)).resolve({ address: "@nick/house", kind: "room", id: "room:attic" }, owner);
    expect(asOwner).toMatchObject({ label: "Attic", fields: { code: "4242" }, href: "/@nick/house/rooms/room%3Aattic", app: "House" });
    const asGuest = await universeLinkedRecords(universe, seatOf(guest)).resolve({ address: "@nick/house", kind: "room", id: "room:attic" }, guest);
    expect(asGuest).toMatchObject({ label: "Attic" });
    expect(JSON.stringify(asGuest)).not.toContain("4242");
    expect(await universeLinkedRecords(universe, seatOf(guest)).find({ address: "@nick/house", kinds: ["room"], query: "de", limit: 5 }, guest)).toEqual([expect.objectContaining({ id: "room:den" })]);
  });

  it("is no record outside reach, nor where the person holds no seat, and denied to a seat given no universe", async () => {
    const shut = host([held("@nick/house", house, rooms, { seat: () => ({ refused: "Not yours." }) })]);
    expect(await universeLinkedRecords(shut, seatOf()).resolve({ address: "@nick/house", kind: "room", id: "room:attic" }, { kind: "human" })).toBeNull();
    expect(await universeLinkedRecords(shut, seatOf()).find({ address: "@nick/house", kinds: ["room"], query: "", limit: 5 }, { kind: "human" })).toEqual([]);
    const refused = host([held("@nick/house", house, rooms)], { admit: () => ({ refused: "No universe for a visitor." }) });
    expect(await universeLinkedRecords(refused, seatOf()).resolve({ address: "@nick/house", kind: "room", id: "room:attic" }, { kind: "human" })).toEqual({ denied: true });
    expect(refused.recorded.admitted).toEqual(["linked"]);
    expect(refused.recorded.asked).toEqual([]);
    expect(await universeLinkedRecords(host([held("@nick/house", house, rooms)]), { person: { kind: "system" } }).resolve({ address: "@nick/house", kind: "room", id: "room:attic" }, { kind: "system" })).toEqual({ denied: true });
    expect(await universeLinkedRecords(shut, seatOf()).resolve({ address: "@other/app", kind: "room", id: "room:attic" }, { kind: "human" })).toBeNull();
  });
});
