import "@graview/core/field-sight";
import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { answerInApp } from "../../src/runtime/in-app.js";
import { held } from "../support/universe.js";

/*
 * ROUTE PREFERS AN ACT THAT WOULD CHANGE SOMETHING, JUDGED ONLY ON WHAT THE
 * SEAT IS SERVED (Graview HQ feature:f-universe-host-carries-cross-app; Nick
 * 2026-12-14). "Book the florist", the florist already booked, offers Edit
 * vendor rather than Book to a seat that sees the vendor's status. For a seat
 * whose sight keeps a field an act writes, whether that field already holds
 * the value is never read: route offers that seat the same act whatever the
 * hidden value is, so the act it names hints at nothing.
 */

const document = (hide: readonly string[]) => ({
  format: "graview-document",
  formatVersion: 1,
  name: "Wedding",
  roles: ["planner", "helper"],
  kinds: {
    vendor: { noun: "vendor", plural: "vendors", label: "{name}", fields: { name: { type: "string", required: true }, service: { type: "string" }, status: { type: "enum", options: ["open", "booked"] }, notes: { type: "text" } } },
  },
  acts: {
    "book-vendor": { title: "Book", on: "vendor", sets: { status: "booked" } },
    "edit-vendor": { title: "Edit vendor", on: "vendor", args: { name: { type: "string", required: true } }, sets: { name: "$name" } },
  },
  policy: { grants: [{ roles: ["planner", "helper"], mutations: "*" }], sees: [{ roles: ["planner"], kinds: ["vendor"] }, { roles: ["helper"], kinds: ["vendor"], ...(hide.length ? { hide } : {}) }] },
});

const vendorKind = defineNode("vendor", { fields: z.object({ name: z.string(), service: z.string().optional(), status: z.enum(["open", "booked"]).optional() }), plural: "Vendors", label: (n) => n.name });
const schema = createSchema([vendorKind]);
const { defineMutation } = bindSchema(schema);
/** The same app in code, its Book saying what it writes or not: a body that patches the status either way. */
const coded = (says: boolean): GraviewApp<AnySchema> =>
  defineApp({
    name: "Wedding",
    schema,
    mutations: [
      defineMutation("book-vendor", { title: "Book", description: "Book a vendor", subject: { kinds: ["vendor"], arg: "id" }, ...(says ? { writes: ["status"], sets: { status: "booked" } } : {}), input: z.object({ id: nodeRef(["vendor"]) }), apply: (ctx, args) => ctx.patchNode(args.id, { status: "booked" }) }),
      defineMutation("edit-vendor", { title: "Edit vendor", description: "Rename a vendor", subject: { kinds: ["vendor"], arg: "id" }, writes: ["name"], input: z.object({ id: nodeRef(["vendor"]), name: z.string() }), apply: (ctx, args) => ctx.patchNode(args.id, { name: args.name }) }),
    ],
    policy: { roles: ["planner", "helper"], grants: [{ roles: ["planner", "helper"], mutations: "*" }], sees: [{ roles: ["planner"], kinds: ["vendor"] }, { roles: ["helper"], kinds: ["vendor"], hide: ["status"] }] },
  } as never) as GraviewApp<AnySchema>;

const planner: Principal = { kind: "human", id: "user:pia", roles: ["planner"] };
const helper: Principal = { kind: "human", id: "user:hal", roles: ["helper"] };
const budget = { ms: 60_000, records: 10_000 };
const florist = (status: string) => ({ nodes: [{ id: "vendor:bloom", kind: "vendor", name: "Bloom florist", service: "florist", status }], edges: [] });

/** The act route names on the florist for "book the florist". */
function offered(app: GraviewApp<AnySchema>, store: Store<AnySchema>, seat: Principal): string | null {
  return answerInApp(store, app, seat, { q: "route", said: "book the florist", most: 3, budget }).records.find((r) => r.id === "vendor:bloom")?.act?.name ?? null;
}
const fromDocument = (status: string, seat: Principal, hide: readonly string[] = ["status"]) => {
  const one = held("@nick/wedding", document(hide), florist(status));
  return offered(one.app, one.store, seat);
};
const fromCode = (status: string, seat: Principal, says: boolean) => {
  const app = coded(says);
  return offered(app, new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, snapshot: florist(status) as never }), seat);
};

describe("route's preference for an act that would change something", () => {
  it("holds where the seat sees the field: an open florist is booked, a booked one is edited", () => {
    expect(fromDocument("open", planner)).toBe("book-vendor");
    expect(fromDocument("booked", planner)).toBe("edit-vendor");
    expect(fromDocument("booked", helper, [])).toBe("edit-vendor");
    for (const says of [true, false]) {
      expect(fromCode("open", planner, says), `says what it writes: ${says}`).toBe("book-vendor");
      expect(fromCode("booked", planner, says), `says what it writes: ${says}`).toBe("edit-vendor");
    }
  });

  it("gives no hint where the field is kept from the seat: the same act whether the hidden status is open or booked", () => {
    expect(fromDocument("booked", helper)).toBe(fromDocument("open", helper));
    for (const says of [true, false]) expect(fromCode("booked", helper, says), `says what it writes: ${says}`).toBe(fromCode("open", helper, says));
  });
});
