import { createSchema, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { z } from "zod";
import { describe, expect, it } from "vitest";
import { keepsTheApp } from "../../src/index.js";

/**
 * A SEAT HELD TO ITS OWN END DOES NOT KEEP THE APP (Graview HQ
 * feature:f-held-in-everywhere-it-is-judged). Whoever may run every act on
 * every kind keeps the app — tidies its views — where nothing is
 * administered. A grant of every act held to the seat's own end of a link,
 * or held in a record, is no grant of every act.
 */
const schema = createSchema([defineNode("doc", { fields: z.object({ title: z.string() }) })]) as unknown as AnySchema;
const store = new Store<AnySchema>({
  schema,
  policy: {
    grants: [
      { roles: ["owner"], mutations: "*" },
      { roles: ["linker"], mutations: "*", ownEnd: true },
      { roles: ["member"], mutations: "*", heldIn: {} },
    ],
  },
});
const seat = (role: string): Principal => ({ kind: "human", id: `u:${role}`, roles: [role] });

describe("who keeps the app", () => {
  it("is a role granted every act on every kind, and no role held to its own end or to a record", () => {
    expect(keepsTheApp(store, seat("owner"))).toBe(true);
    expect(keepsTheApp(store, seat("linker"))).toBe(false);
    expect(keepsTheApp(store, seat("member"))).toBe(false);
  });
});
