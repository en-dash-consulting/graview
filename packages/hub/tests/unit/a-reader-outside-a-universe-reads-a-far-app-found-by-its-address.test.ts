import { describe, expect, it } from "vitest";
import type { LinkedRecord } from "@graview/core";
import { describeUniverse } from "../../src/runtime/describe.js";
import { universeLinkedRecords } from "../../src/runtime/linked.js";
import { held, host } from "../support/universe.js";
import type { UniverseSeat } from "../../src/runtime/types.js";

/*
 * A READER OUTSIDE A UNIVERSE READS A FAR APP FOUND BY ITS ADDRESS (Graview
 * HQ feature:f-universe-host-carries-cross-app). A linked record is read by
 * people who hold no universe — a signed-out visitor, a session minted on one
 * app's own domain, a linking app's owner read for by the host's own process
 * — and the far app may be any app their door opens, a public one by its
 * link, which no reach lists. The host admits them to `linked` alone and
 * looks the app up by its address (`appAt`); everything else is refused.
 */

const garden = {
  format: "graview-document",
  formatVersion: 1,
  name: "Community garden",
  roles: ["keeper"],
  kinds: { bed: { noun: "bed", plural: "beds", label: "{name}", fields: { name: { type: "string", required: true }, crop: { type: "string" }, plot: { type: "string" } } } },
  acts: { "add-bed": { title: "Add a bed", creates: "bed" } },
  policy: { grants: [{ roles: ["keeper"], mutations: "*" }], sees: [{ roles: ["keeper"], kinds: ["bed"] }, { roles: "*", kinds: ["bed"], hide: ["plot"] }] },
};
const beds = { nodes: [{ id: "bed:north", kind: "bed", name: "North bed", crop: "Tomatoes", plot: "P-17" }, { id: "bed:south", kind: "bed", name: "South bed", crop: "Beans" }], edges: [] };

const visitor: UniverseSeat = { person: { kind: "human" }, via: "web" };
const owner: UniverseSeat = { person: { kind: "human", id: "user:ola" }, via: "system" };
/** A host that gives a reader outside a universe `linked` alone. */
const onlyLinked = (seat: UniverseSeat, call: string) => (call === "linked" || (call === "far" && seat.via === "system") ? null : { refused: "This reader holds no universe." });

describe("a reader outside a universe", () => {
  it("reads a public app no reach lists, found by its address, as a visitor is served it", async () => {
    const universe = host([held("@ola/garden", garden, beds, { unlisted: true })], { lookup: true, admit: onlyLinked });
    const reader = universeLinkedRecords(universe, visitor);
    const north = (await reader.resolve({ address: "@ola/garden", kind: "bed", id: "bed:north" }, visitor.person)) as LinkedRecord;
    expect(north).toMatchObject({ label: "North bed", fields: { crop: "Tomatoes" }, app: "Community garden", href: "/@ola/garden/beds/bed%3Anorth" });
    expect(JSON.stringify(north)).not.toContain("P-17");
    expect(((await reader.find({ address: "@ola/garden", kinds: ["bed"], query: "beans", limit: 5 }, visitor.person)) as LinkedRecord[]).map((one) => one.id)).toEqual(["bed:south"]);
  });

  it("is refused describe, find and route while it is admitted to linked", async () => {
    const universe = host([held("@ola/garden", garden, beds, { unlisted: true })], { lookup: true, admit: onlyLinked });
    expect(await describeUniverse(universe, visitor)).toEqual({ refused: "This reader holds no universe." });
    expect(universe.recorded.admitted).toEqual(["describe"]);
  });

  it("is read as the host's own process for a linking app's owner, never as the system seat", async () => {
    const universe = host([held("@ola/garden", garden, beds, { unlisted: true })], { lookup: true, admit: onlyLinked });
    expect(await universeLinkedRecords(universe, owner).resolve({ address: "@ola/garden", kind: "bed", id: "bed:south" }, owner.person)).toMatchObject({ label: "South bed" });
    const system: UniverseSeat = { person: { kind: "system" } };
    expect(await universeLinkedRecords(universe, system).resolve({ address: "@ola/garden", kind: "bed", id: "bed:south" }, system.person)).toEqual({ denied: true });
  });

  it("is denied an app at that address its door does not open, and reads none at an address that names no app", async () => {
    const shut = host([held("@ola/garden", garden, beds, { unlisted: true, seat: () => ({ refused: "This garden is private." }) })], { lookup: true, admit: onlyLinked });
    const reader = universeLinkedRecords(shut, visitor);
    expect(await reader.resolve({ address: "@ola/garden", kind: "bed", id: "bed:north" }, visitor.person)).toEqual({ denied: true });
    expect(await reader.find({ address: "@ola/garden", kinds: ["bed"], query: "", limit: 5 }, visitor.person)).toEqual({ denied: true });
    expect(await reader.resolve({ address: "@ola/nowhere", kind: "bed", id: "bed:north" }, visitor.person)).toBeNull();
    expect(shut.recorded.asked).toEqual([]);
  });

  it("finds an unlisted app only where the host looks it up by address: reach alone names no such app", async () => {
    const universe = host([held("@ola/garden", garden, beds, { unlisted: true })], { admit: onlyLinked });
    expect(await universeLinkedRecords(universe, visitor).resolve({ address: "@ola/garden", kind: "bed", id: "bed:north" }, visitor.person)).toBeNull();
  });
});
