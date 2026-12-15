import { createSchema, defineNode, Store, z, type AnySchema, type Policy, type Principal } from "@graview/core";
import "@graview/core/field-sight";
import { describe, expect, it } from "vitest";
import { unseenOf } from "../../src/host/unseen.js";

/**
 * A VIEW FOR A SEAT BOUNDED BY ANOTHER SEAT'S SIGHT IS TOLD WHAT EITHER IS
 * KEPT FROM (Graview HQ feature:f-seat-bounded-by-another-seat). An owner
 * viewing the app as a member is served what both see, so a view drawn for
 * that seat is handed, as `props.unseen`, the kinds and fields kept from
 * either: the member's own notes the owner's sight leaves out, and the
 * phone number it hides.
 */
const person = defineNode("person", { fields: z.object({ name: z.string(), phone: z.string().optional() }), plural: "People" });
const note = defineNode("note", { fields: z.object({ words: z.string() }), plural: "Notes" });
const schema = createSchema([person, note]);
const policy: Policy = {
  grants: [],
  sees: [
    { roles: ["member"], kinds: ["person", "note"] },
    { roles: ["owner"], kinds: ["person"], hide: ["phone"] },
  ],
};
const olive: Principal = { kind: "human", id: "olive", roles: ["owner"] };
const mia: Principal = { kind: "human", id: "mia", roles: ["member"] };

describe("a view for a bounded seat", () => {
  it("is told the kinds and fields kept from either seat", () => {
    const store = new Store<AnySchema>({ schema: schema as unknown as AnySchema, policy });
    expect(unseenOf(store, mia, ["person", "note"])).toBeUndefined();
    const bounded = unseenOf(store, { ...mia, boundBy: olive }, ["person", "note"]);
    expect(bounded?.kinds).toEqual(["note"]);
    expect(bounded?.fields).toEqual({ person: ["phone"] });
  });
});
