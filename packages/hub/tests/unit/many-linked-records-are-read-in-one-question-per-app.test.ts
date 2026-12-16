import { describe, expect, it } from "vitest";
import type { LinkedRecord } from "@graview/core";
import { answerInApp } from "../../src/runtime/in-app.js";
import { universeLinkedRecords } from "../../src/runtime/linked.js";
import { MOST_READ } from "../../src/runtime/budget.js";
import { held, host, seatOf } from "../support/universe.js";

/*
 * MANY LINKED RECORDS ARE READ IN ONE QUESTION PER APP (Graview HQ
 * feature:f-universe-host-carries-cross-app). A link just set, or a far
 * change said to the apps that link it, names many records; each far app is
 * asked once (`linked` with `refs`) and answers each in the order asked, as
 * the seat sees it — null for one kept from it or not there — and denied for
 * every record of an app the seat may not open.
 */

const doc = (name: string, kind: string) => ({
  format: "graview-document",
  formatVersion: 1,
  name,
  roles: ["owner", "guest"],
  kinds: { [kind]: { noun: kind, plural: `${kind}s`, label: "{name}", fields: { name: { type: "string", required: true }, secret: { type: "string" }, shown: { type: "boolean" } } } },
  acts: {},
  policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner"], kinds: [kind] }, { roles: ["guest"], kinds: [kind], hide: ["secret"], where: { field: "shown", is: [true] } }] },
});
const rooms = { nodes: [{ id: "room:a", kind: "room", name: "Attic", secret: "4242", shown: true }, { id: "room:b", kind: "room", name: "Hidden", shown: false }, { id: "room:c", kind: "room", name: "Cellar", shown: true }], edges: [] };
const cars = { nodes: [{ id: "car:1", kind: "car", name: "Van", shown: true }], edges: [] };
const guest = { kind: "human", id: "person:gus", roles: ["guest"] } as const;
const ref = (address: string, kind: string, id: string) => ({ address, kind, id });

describe("many linked records", () => {
  it("are read in one question per app, each answered in the order asked, as the seat sees it", async () => {
    const universe = host([held("@nick/house", doc("House", "room"), rooms), held("@nick/garage", doc("Garage", "car"), cars)]);
    const asked = [ref("@nick/house", "room", "room:c"), ref("@nick/garage", "car", "car:1"), ref("@nick/house", "room", "room:b"), ref("@nick/house", "room", "room:a"), ref("@nick/house", "room", "room:gone")];
    const answers = await universeLinkedRecords(universe, seatOf(guest)).resolveMany(asked);
    expect(answers.map((one) => (one && "label" in one ? (one as LinkedRecord).label : one))).toEqual(["Cellar", "Van", null, "Attic", null]);
    expect(JSON.stringify(answers)).not.toContain("4242");
    expect((answers[1] as LinkedRecord).href).toBe("/@nick/garage/cars/car%3A1");
    expect(universe.recorded.questions.map((q) => q.q)).toEqual(["linked", "linked"]);
  });

  it("answers denied for every record of an app the seat may not open", async () => {
    const universe = host([held("@nick/house", doc("House", "room"), rooms, { seat: () => ({ refused: "Not yours." }) }), held("@nick/garage", doc("Garage", "car"), cars)]);
    const answers = await universeLinkedRecords(universe, seatOf(guest)).resolveMany([ref("@nick/house", "room", "room:a"), ref("@nick/garage", "car", "car:1"), ref("@nick/house", "room", "room:c")]);
    expect(answers.map((one) => (one && "label" in one ? (one as LinkedRecord).label : one))).toEqual([{ denied: true }, "Van", { denied: true }]);
  });

  it("reads at most MOST_READ of one app in one question, saying the rest were not read", () => {
    const one = held("@nick/house", doc("House", "room"), rooms);
    const refs = Array.from({ length: MOST_READ + 3 }, () => ({ kind: "room", id: "room:a" }));
    const answer = answerInApp(one.store, one.app, guest, { q: "linked", address: "@nick/house", refs, budget: { records: 1_000 } });
    expect(answer.records).toHaveLength(MOST_READ);
    expect(answer.more?.said).toBe("Stopped at its budget: 3 of the records asked were not read.");
  });
});
