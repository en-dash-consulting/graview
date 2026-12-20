import { createSchema, defineNode, Store, type AnySchema, type Policy, type Principal } from "@graview/core";
import { bindPerson, hostSeat } from "@graview/core/binding";
import { sightKeyOf } from "@graview/core/seat";
import { describe, expect, it } from "vitest";
import { z } from "zod";

/**
 * A SEAT'S SIGHT KEY MOVES WITH WHAT IT IS JUDGED UNDER (Graview HQ
 * feature:f-page-keeps-its-copy). The key a page keeps beside its copy is
 * the same for the same seat under the same policy however the records
 * move, and another for anything sight is judged by that no op says: a
 * role, the person, the binding, the policy's sees, a kind turned off.
 */
const person = defineNode("person", { people: true, label: (node: { name: string }) => node.name, fields: z.object({ name: z.string() }) } as never);
const note = defineNode("note", { fields: z.object({ title: z.string(), secret: z.string().optional() }) });
const schema = createSchema([person, note]) as unknown as AnySchema;
const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["member", "editor"], kinds: ["note", "person"] }] };
const ada: Principal = { kind: "human", id: "ada", roles: ["member", "editor"] };
const made = (sights: Policy = policy) => new Store<AnySchema>({ schema, policy: sights, snapshot: { nodes: [{ id: "person:ada", kind: "person", name: "Ada" }, { id: "note:n", kind: "note", title: "N" }] as never, edges: [] } });

describe("a seat's sight key", () => {
  it("is 16 hex characters, and the same while only records move", () => {
    const store = made();
    const key = sightKeyOf(store, ada);
    expect(key).toMatch(/^[0-9a-f]{16}$/);
    store.applyPrimitives([{ op: "patch-node", id: "note:n", before: { title: "N" }, after: { title: "Renamed" } }] as never, { author: hostSeat() });
    expect(sightKeyOf(store, ada)).toBe(key);
    expect(sightKeyOf(made(), { ...ada, name: "Ada L.", session: "tab-2" } as Principal)).toBe(key);
  });

  it("is another for a role dropped, another person, a binding, a sight changed or a field hidden", () => {
    const store = made();
    const key = sightKeyOf(store, ada);
    expect(sightKeyOf(store, { ...ada, roles: ["member"] })).not.toBe(key);
    expect(sightKeyOf(store, { ...ada, id: "bo" })).not.toBe(key);
    expect(sightKeyOf(made({ ...policy, sees: [{ ...policy.sees![0]!, hide: ["secret"] }] }), ada)).not.toBe(key);
    expect(sightKeyOf(made({ ...policy, sees: [{ ...policy.sees![0]!, kinds: ["note"] }] }), ada)).not.toBe(key);
    bindPerson(store, ada, "person:ada", { author: hostSeat() });
    expect(sightKeyOf(store, ada)).not.toBe(key);
  });
});
