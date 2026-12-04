import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { createStoreHandler, SEAT_HEADERS, seatFromHeaders } from "../../src/runtime.js";
import { seatHeaders } from "../../src/remote.js";

/**
 * A SERVED STORE HOLDS A PERSON ON A LINK TO TALK'S VISITOR LIMITS (Graview
 * HQ feature:f-talk-link-visitor-principal): a person signed in on a shared
 * link who is not a member (`Principal.linkVisitor`) travels as one in the
 * seat headers, so a remote store holds them to `talk.visitors` as a store
 * on the page does, and a member of the same role is not held to it.
 */
const installation = declareInstallation({ roles: ["keeper", "viewer"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const app = defineApp({ name: "household", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }] }), version: 1 });
const member: Principal = { kind: "human", id: "user:ines", name: "Ines", roles: ["viewer"] };
const onTheLink: Principal = { ...member, id: "user:omar", name: "Omar", linkVisitor: true };

const request = (headers: Record<string, string>) => new Request("http://x/graview/ops", { headers });

describe("the seat's headers", () => {
  it("carry a person on a link who is not a member, and read back as they were", () => {
    expect(seatHeaders(onTheLink)[SEAT_HEADERS.visitor]).toBe("l:");
    expect(seatFromHeaders(request(seatHeaders(onTheLink)))).toEqual(onTheLink);
    const agent: Principal = { kind: "agent", id: "claude", roles: ["viewer"], onBehalfOf: onTheLink };
    expect(seatFromHeaders(request(seatHeaders(agent))).onBehalfOf).toEqual(onTheLink);
    expect(Object.keys(seatHeaders(member))).not.toContain(SEAT_HEADERS.visitor);
  });
});

describe("a served store reached through the seat headers", () => {
  it("keeps a person on a link out of the room for everybody, and lets a member of the same role in", async () => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, talk: { visitors: "limited" } });
    const served = await createStoreHandler({ app, store, trustSeatHeaders: true } as never);
    const post = async (who: Principal, room: string, body: string) => served.handle(new Request("http://store/graview/ops", { method: "POST", headers: { "content-type": "application/json", ...seatHeaders(who) }, body: JSON.stringify({ seq: -1, calls: [{ name: "post-message", args: { room, body } }] }) }));
    expect((await post(onTheLink, "everyone", "Hello all")).status).not.toBe(200);
    expect((await post(member, "everyone", "Hello all")).status).toBe(200);
    expect((await post(onTheLink, "owners", "Please add a map")).status).toBe(200);
    const kept = (store.graph.nodesOfKind("message" as never) as unknown as { body: string; author: string }[]).map((one) => `${one.author}: ${one.body}`).sort();
    expect(kept).toEqual(["user:ines: Hello all", "user:omar: Please add a map"]);
    await served.close();
  });
});
