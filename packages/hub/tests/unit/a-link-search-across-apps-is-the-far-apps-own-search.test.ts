import { describe, expect, it } from "vitest";
import type { LinkedRecord } from "@graview/core";
import { answerInApp } from "../../src/runtime/in-app.js";
import { universeLinkedRecords } from "../../src/runtime/linked.js";
import { held, host, seatOf } from "../support/universe.js";

/*
 * A LINK'S SEARCH ACROSS APPS IS THE FAR APP'S OWN SEARCH (Graview HQ
 * feature:f-universe-host-carries-cross-app). The `linked` question matched
 * labels as substrings; Graview Cloud ranked with the far room's full search
 * and left archived records out. The in-app end now answers with core's
 * search as the seat is served the app, every field it may read, and never
 * an archived record.
 */

const house = {
  format: "graview-document",
  formatVersion: 1,
  name: "House hunt",
  roles: ["owner", "guest"],
  kinds: { house: { noun: "house", plural: "houses", label: "{name}", fields: { name: { type: "string", required: true }, notes: { type: "text" }, code: { type: "string" } } } },
  acts: { "add-house": { title: "Add a house", creates: "house" } },
  policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner"], kinds: ["house"] }, { roles: ["guest"], kinds: ["house"], hide: ["code"] }] },
};
const houses = {
  nodes: [
    { id: "house:elm", kind: "house", name: "12 Elm Street", notes: "Big kitchen, south garden", code: "gate 9921" },
    { id: "house:oak", kind: "house", name: "Oak", notes: "By the oak park" },
    { id: "house:oaks", kind: "house", name: "4 Oaks Lane" },
    { id: "house:mill", kind: "house", name: "Old Oak Mill", notes: "kitchen gutted", $archived: true },
  ],
  edges: [],
};
const owner = { kind: "human", id: "person:ada", roles: ["owner"] } as const;
const guest = { kind: "human", id: "person:gus", roles: ["guest"] } as const;
const ids = (found: readonly LinkedRecord[] | { readonly denied: true }) => ("denied" in found ? "denied" : found.map((one) => one.id));
const search = (query: string) => ({ address: "@nick/house", kinds: ["house"], query, limit: 10 });

describe("a link's search across apps", () => {
  it("finds by any field the seat may read, ranked as the far app's own search, never an archived record", async () => {
    const universe = host([held("@nick/house", house, houses)]);
    const reader = universeLinkedRecords(universe, seatOf(owner));
    expect(ids(await reader.find(search("kitchen"), owner))).toEqual(["house:elm"]);
    expect(ids(await reader.find(search("oak"), owner))[0]).toBe("house:oak");
    expect(ids(await reader.find(search("mill"), owner))).toEqual([]);
    expect(ids(await reader.find(search(""), owner))).not.toContain("house:mill");
  });

  it("matches nothing by a field kept from the seat", async () => {
    const universe = host([held("@nick/house", house, houses)]);
    expect(ids(await universeLinkedRecords(universe, seatOf(owner)).find(search("9921"), owner))).toEqual(["house:elm"]);
    expect(ids(await universeLinkedRecords(universe, seatOf(guest)).find(search("9921"), guest))).toEqual([]);
  });

  it("answers the same in the app, where the store is, for a host that carries the question itself", () => {
    const one = held("@nick/house", house, houses);
    const answer = answerInApp(one.store, one.app, guest, { q: "linked", address: "@nick/house", search: { kinds: ["house"], query: "kitchen", limit: 5 }, budget: { records: 5 } });
    expect(answer.found?.map((record) => record.id)).toEqual(["house:elm"]);
  });
});
