import { bindSchema, createSchema, defineApp, defineNode, z, type Policy, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { shapeOf, shapeSeenBy } from "../../src/runtime/index.js";

/**
 * A BOUNDED SEAT'S SHAPE IS WHAT BOTH SEATS SEE (Graview HQ
 * feature:f-seat-bounded-by-another-seat): an owner viewing an app as a
 * member is told, through the hub, only the kinds both see, without a field
 * either keeps, and no act.
 */
const person = defineNode("person", { fields: z.object({ name: z.string(), phone: z.string().optional() }), plural: "People" });
const note = defineNode("note", { fields: z.object({ words: z.string() }), plural: "Notes" });
const schema = createSchema([person, note]);
const { defineMutation } = bindSchema(schema);
const addNote = defineMutation("add-note", { title: "Add a note", creates: ["note"], input: z.object({ words: z.string() }), apply: (ctx, args) => void ctx.addNode({ id: ctx.freshId(args.words, "note"), kind: "note", words: args.words }) });
const policy: Policy = {
  grants: [{ roles: ["member"], mutations: "*" }],
  sees: [
    { roles: ["member"], kinds: ["person", "note"] },
    { roles: ["owner"], kinds: ["person"], hide: ["phone"] },
  ],
};
const app = defineApp({ name: "club", schema, mutations: [addNote], policy, version: 1 });
const olive: Principal = { kind: "human", id: "olive", roles: ["owner"] };
const mia: Principal = { kind: "human", id: "mia", roles: ["member"] };

describe("a bounded seat's shape", () => {
  it("names the kinds both see, no field either keeps, and no act", () => {
    const shape = shapeOf(app);
    const own = shapeSeenBy(shape, mia);
    expect(own.kinds.map((kind) => kind.kind)).toContain("note");
    expect(own.acts.map((act) => act.name)).toContain("add-note");
    const bounded = shapeSeenBy(shape, { ...mia, boundBy: olive });
    expect(bounded.kinds.map((kind) => kind.kind)).toEqual(["person"]);
    expect(bounded.kinds[0]!.fields.map((field) => field.key)).not.toContain("phone");
    expect(bounded.acts).toEqual([]);
  });

  it("names no place drawn only for roles the bounding seat holds none of", () => {
    const shape = shapeOf(app);
    const withPlaces = { ...shape, places: [...shape.places, { as: "members-only", title: "Members only", roles: ["member"] }] } as typeof shape;
    expect(shapeSeenBy(withPlaces, mia).places.map((place) => place.as)).toContain("members-only");
    expect(shapeSeenBy(withPlaces, { ...mia, boundBy: olive }).places.map((place) => place.as)).not.toContain("members-only");
  });
});
