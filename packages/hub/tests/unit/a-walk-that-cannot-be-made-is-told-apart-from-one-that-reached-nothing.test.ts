import { describe, expect, it } from "vitest";
import { answerInApp } from "../../src/runtime/in-app.js";
import { universeLinkedRecords } from "../../src/runtime/linked.js";
import type { UniverseSeat } from "../../src/runtime/types.js";
import { held, host } from "../support/universe.js";

/*
 * A WALK THAT CANNOT BE MADE IS TOLD APART FROM ONE THAT REACHED NOTHING
 * (Graview HQ feature:f-universe-host-per-writer-links). One step on from a
 * far record, by a relation the far app does not have, or from a record not
 * there for the seat, can't walk there: the app answers so (`walkable:
 * false`) and the universe's reader answers null, which a rule reads as no
 * such relation. A walk by a relation the record has, reaching nothing the
 * seat may see, is an empty list.
 */
const org = {
  format: "graview-document",
  formatVersion: 1,
  name: "Org",
  kinds: {
    team: { label: "{name}", fields: { name: { type: "string", required: true } }, edges: { members: { to: ["person"], cardinality: "many" } } },
    person: { label: "{name}", fields: { name: { type: "string", required: true } } },
  },
};
const seed = {
  nodes: [
    { id: "team:core", kind: "team", name: "Core" },
    { id: "team:empty", kind: "team", name: "Empty" },
    { id: "person:ann", kind: "person", name: "Ann" },
  ],
  edges: [{ id: "e1", kind: "members", from: "team:core", to: "person:ann" }],
};
const seat: UniverseSeat = { person: { kind: "human", id: "user:nick" }, via: "system" };
const budget = { records: 10 };

describe("a walk in another app", () => {
  it("is answered can't walk there by the app, apart from a walk that reached nothing", () => {
    const app = held("@nick/org", org, seed);
    const walk = (id: string, relation: string) => answerInApp(app.store, app.app, seat.person, { q: "linked", address: "@nick/org", walk: { kind: "team", id, direction: "out", relation }, budget });
    expect(walk("team:core", "members")).toMatchObject({ found: [expect.objectContaining({ label: "Ann" })] });
    expect(walk("team:empty", "members")).toEqual({ found: [] });
    expect(walk("team:core", "managers")).toMatchObject({ walkable: false });
    expect(walk("team:gone", "members")).toMatchObject({ walkable: false });
  });

  it("is null through the universe when it can't walk there, and [] when it reached nothing", async () => {
    const reader = universeLinkedRecords(host([held("@nick/org", org, seed)], { lookup: true }), seat);
    const walk = (id: string, relation: string) => reader.walk({ from: { address: "@nick/org", kind: "team", id }, direction: "out", relation }, seat.person as never);
    expect(await walk("team:empty", "members")).toEqual([]);
    expect(await walk("team:core", "managers")).toBeNull();
    expect(await walk("team:gone", "members")).toBeNull();
    expect((await walk("team:core", "members")) as unknown[]).toHaveLength(1);
  });
});
