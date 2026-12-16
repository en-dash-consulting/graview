import { createSchema, defineApp, defineNode, z, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { draftSight } from "../../src/draft.js";

/**
 * A DRAFT FOR A SEAT BOUNDED BY ANOTHER SEAT'S SIGHT READS ONLY THE KINDS
 * BOTH SEE (Graview HQ feature:f-seat-bounded-by-another-seat): an owner
 * viewing the app as a member is never drafted over a kind the owner's
 * sight keeps from them.
 */
const person = defineNode("person", { fields: z.object({ name: z.string() }), plural: "People" });
const note = defineNode("note", { fields: z.object({ words: z.string() }), plural: "Notes" });
const schema = createSchema([person, note]);
const policy: Policy = { grants: [], sees: [{ roles: ["member"], kinds: ["person", "note"] }, { roles: ["owner"], kinds: ["person"] }] };
const app = defineApp({ name: "club", schema, mutations: [], policy, version: 1 });
const olive: Principal = { kind: "human", id: "olive", roles: ["owner"] };
const mia: Principal = { kind: "human", id: "mia", roles: ["member"] };

describe("a draft for a bounded seat", () => {
  it("reads only the kinds both seats see", () => {
    expect(draftSight(app, mia).kinds).toEqual(expect.arrayContaining(["person", "note"]));
    const bounded = draftSight(app, { ...mia, boundBy: olive }).kinds;
    expect(bounded).toContain("person");
    expect(bounded).not.toContain("note");
  });
});
