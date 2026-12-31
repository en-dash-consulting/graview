import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { actingSeat } from "../../src/permissions/policy.js";
import { createSchema, declareInstallation, defineApp, defineNode, Store, visitorAskerOf, visitorMeOf, z, type AnySchema, type Principal } from "../../src/index.js";
import { messagesIn } from "../../src/rooms.js";

/*
 * A VISITOR'S TALK IS KEPT UNDER A NAME OF ITS OWN. Whom a signed-out
 * visitor's conversations are kept under (`visitorAskerOf`), as a message's
 * `asker` and as the acting seat's `visitorAsker`, is `visitor~` and 24 hex:
 * the same for the same visitor, another for another, and worked out from
 * the key the host names the visitor by, never that key itself.
 */

const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const keyed = (key: string): Principal => ({ ...seat, visitorKey: key });

describe("whom a visitor's talk is kept under", () => {
  it("is a name of its own, the same for the same visitor", () => {
    const asker = visitorAskerOf(keyed("key-of-ann"));
    expect(asker).toMatch(/^visitor~[0-9a-f]{24}$/);
    expect(asker).not.toContain("key-of-ann");
    expect(visitorAskerOf(keyed("key-of-ann"))).toBe(asker);
    expect(visitorAskerOf(keyed("key-of-bea"))).not.toBe(asker);
    expect(visitorMeOf(keyed("key-of-ann"))).not.toBe(asker);
    expect(actingSeat(keyed("key-of-ann")).visitorAsker).toBe(asker);
    expect(visitorAskerOf(seat)).toBeUndefined();
  });

  it("names a visitor no other shares by their own id, the same way", () => {
    const form: Principal = { kind: "visitor", id: "form:abc", roles: ["visitor"] };
    expect(visitorAskerOf(form)).toMatch(/^visitor~[0-9a-f]{24}$/);
    expect(visitorAskerOf(form)).not.toContain("form:abc");
  });

  it("is what a request to the owners keeps, and only the same visitor changes it", () => {
    const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
    const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
    const app = defineApp({ name: "household", schema: createSchema([task, ...installation.kinds]), mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }] }) });
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, talk: { visitors: "limited" }, now: () => "2026-12-02T10:00:00.000Z", snapshot: { nodes: [], edges: [] } as never });
    store.apply({ name: "post-message", args: { room: "owners", body: "Please add a map" } }, { author: keyed("key-of-ann") });
    const [message] = messagesIn(store.graph as never, "owners");
    expect(message!.asker).toBe(visitorAskerOf(keyed("key-of-ann")));
    expect(JSON.stringify(store.graph.getNode(message!.id))).not.toContain("key-of-ann");
    expect(() => store.apply({ name: "edit-message", args: { id: message!.id, body: "Changed" } }, { author: keyed("key-of-bea") })).toThrow();
    store.apply({ name: "edit-message", args: { id: message!.id, body: "Please add a garden map" } }, { author: keyed("key-of-ann") });
    expect(messagesIn(store.graph as never, "owners")[0]!.body).toBe("Please add a garden map");
  });
});

describe("who a visitor is in what an act writes", () => {
  it("is worked out from the key, as it was before, and apart from whom their talk is kept under", async () => {
    const { sha256Hex } = await import("../../src/sha256.js");
    expect(visitorMeOf(keyed("key-of-ann"))).toBe(`visitor~${sha256Hex("graview:me\u0000visitor~key-of-ann").slice(0, 24)}`);
    expect(visitorMeOf(keyed("key-of-ann"))).not.toBe(`visitor~${sha256Hex(`graview:me\u0000${visitorAskerOf(keyed("key-of-ann"))}`).slice(0, 24)}`);
  });
});
