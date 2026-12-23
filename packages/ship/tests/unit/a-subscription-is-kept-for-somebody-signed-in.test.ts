import { createSchema, defineNode, memorySubscriptions, Store, z, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { answerSubscriptions } from "../../src/subscriptions.js";

/**
 * A SUBSCRIPTION IS KEPT FOR SOMEBODY SIGNED IN. Being told of changes is a
 * person's: the seat a host serves signed-out visitors as is asked to sign
 * in, and is shown none.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
const ann: Principal = { kind: "human", id: "ann", roles: [] };
const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "one" };
const ask = { add: { when: { on: "created", kind: "note" } } };

describe("a subscription", () => {
  it("is kept for somebody signed in, and the visitor seat is asked to sign in", async () => {
    const store = new Store<AnySchema>({ schema, mutations: [], policy: { grants: [], sees: [{ roles: "*", kinds: ["note"] }] } });
    const subscriptions = memorySubscriptions();
    const where = { store, app: "notes", subscriptions };
    expect((await answerSubscriptions("POST", ask, ann, where)).status).toBe(201);
    const refused = await answerSubscriptions("POST", ask, seat, where);
    expect(refused.status).toBe(403);
    expect(JSON.stringify(refused.body)).toMatch(/Sign in/);
    expect((await answerSubscriptions("GET", undefined, seat, where)).body).toEqual({ subscriptions: [] });
    expect((await answerSubscriptions("GET", undefined, ann, where)).body).toMatchObject({ subscriptions: [{ who: { id: "ann" } }] });
  });
});

describe("keeping the app", () => {
  it("is somebody's who joined, with a policy or without one", async () => {
    const { keepsTheApp } = await import("../../src/views.js");
    const { mayChangeDeclaration } = await import("@graview/tools");
    const open = new Store<AnySchema>({ schema, mutations: [] });
    const everyone = new Store<AnySchema>({ schema, mutations: [], policy: { grants: [{ roles: "*", visitors: true, mutations: "*" }] } });
    for (const store of [open, everyone]) {
      expect(keepsTheApp(store, ann)).toBe(true);
      expect(keepsTheApp(store, seat)).toBe(false);
      expect(mayChangeDeclaration(store, ann)).toBe(true);
      expect(mayChangeDeclaration(store, seat)).toBe(false);
    }
  });
});
