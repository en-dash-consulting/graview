import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { answerInApp } from "../../src/runtime/in-app.js";

/*
 * ROUTE OFFERS POSTING ONLY TO A SEAT WITH A ROOM (Graview HQ
 * feature:f-rooms-offered-per-seat-everywhere): `post-message` is a
 * candidate act for a seat that may use one of the app's rooms, as the
 * agent's own tools offer it, and never for a seat that may use none.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const app = defineApp({
  name: "household",
  schema,
  mutations: [...installation.mutations] as never,
  policy: installation.withPolicy({ grants: [{ roles: ["keeper", "member"], mutations: "*" }] }),
  rooms: { keepers: { title: "Keepers", read: ["keeper"] } },
}) as GraviewApp<AnySchema>;
const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy });

const member: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const keeper: Principal = { kind: "human", id: "user:nora", roles: ["keeper"] };
const budget = { ms: 60_000, records: 10_000 };

const routed = (principal: Principal) => answerInApp(store, app, principal, { q: "route", said: "post a message", most: 3, budget }).alone.act?.name;

describe("route, asked to post", () => {
  it("offers post-message to a seat a room is open to", () => {
    expect(routed(keeper)).toBe("post-message");
  });

  it("offers no post-message to a seat no room is open to", () => {
    expect(routed(member)).not.toBe("post-message");
  });
});
