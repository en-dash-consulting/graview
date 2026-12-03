import { createSchema, declareInstallation, defineApp, defineNode, Store, visitorAskerOf, z, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { createStoreHandler, SEAT_HEADERS, seatFromHeaders, visitorKeyOf } from "../../src/runtime.js";
import { seatHeaders } from "../../src/remote.js";

/**
 * A SERVED STORE KEEPS EACH VISITOR'S REQUESTS AS THEIR OWN (Graview HQ
 * feature:f-talk-visitor-asker-per-visitor), reached through the seat
 * headers as a store on the page is reached: a seat no one person holds
 * and the one visitor behind it travel with the seat, so each visitor is
 * served their own requests to the owners and the owners every one.
 */
const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const app = defineApp({ name: "household", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }] }), version: 1 });
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["keeper"] };
const seat = { kind: "human", id: "anonymous", name: "Anyone", roles: [], shared: true } as const;

const request = (headers: Record<string, string>) => new Request("http://x/graview/ops", { headers });

describe("the seat's headers", () => {
  it("carry a shared seat and the one visitor behind it, and read back as they were", async () => {
    const visitor: Principal = { ...seat, visitorKey: await visitorKeyOf("cookie-first", "household") };
    const { roles: _none, ...said } = visitor;
    expect(seatFromHeaders(request(seatHeaders(visitor)))).toEqual(said);
    const agent: Principal = { kind: "agent", id: "claude", roles: [], onBehalfOf: { kind: "visitor", id: "visitor:1", visitorKey: "v1" } };
    expect(seatFromHeaders(request(seatHeaders(agent))).onBehalfOf).toEqual(agent.onBehalfOf);
  });

  it("say nothing of a visitor on a seat that joined, as they always did", () => {
    const sent = seatHeaders(nora);
    expect(Object.keys(sent)).not.toContain(SEAT_HEADERS.visitor);
    expect(seatFromHeaders(request(sent))).toEqual(nora);
  });
});

describe("a visitor's key", () => {
  it("is made by the host as an id that grants nothing: the same for the same visitor, another for another", async () => {
    const first = await visitorKeyOf("cookie-first", "household");
    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect(first).not.toContain("cookie");
    expect(await visitorKeyOf("cookie-first", "household")).toBe(first);
    expect(await visitorKeyOf("cookie-second", "household")).not.toBe(first);
    expect(await visitorKeyOf("cookie-first", "elsewhere")).not.toBe(first);
  });
});

describe("a served store reached through the seat headers", () => {
  it("keeps each visitor's request as their own, and the owners are served every one", async () => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, talk: { visitors: "limited" }, snapshot: { nodes: [{ id: "user:nora", kind: "user", label: "Nora", email: "nora@home.test", roles: ["keeper"], status: "active" }], edges: [] } as never });
    const served = await createStoreHandler({ app, store, trustSeatHeaders: true } as never);
    const first: Principal = { ...seat, visitorKey: await visitorKeyOf("cookie-first", "household") };
    const second: Principal = { ...seat, visitorKey: await visitorKeyOf("cookie-second", "household") };
    const post = async (who: Principal, body: string) => served.handle(new Request("http://store/graview/ops", { method: "POST", headers: { "content-type": "application/json", ...seatHeaders(who) }, body: JSON.stringify({ seq: -1, calls: [{ name: "post-message", args: { room: "owners", body } }] }) }));
    expect((await post(first, "Please add a map")).status).toBe(200);
    expect((await post(second, "The list does not load")).status).toBe(200);
    const said = (seen: Principal) => (store.seenBy(seen).graph.nodesOfKind("message" as never) as unknown as { body: string }[]).map((one) => one.body).sort();
    expect(said(first)).toEqual(["Please add a map"]);
    expect(said(second)).toEqual(["The list does not load"]);
    expect(said(nora)).toEqual(["Please add a map", "The list does not load"]);
    const kept = store.graph.nodesOfKind("message" as never) as unknown as { body: string; asker: string }[];
    expect(kept.find((one) => one.body === "Please add a map")!.asker).toBe(visitorAskerOf(first));
    const theirs = await (await served.handle(new Request("http://store/graview/since?seq=-1", { headers: seatHeaders(second) }))).text();
    expect(theirs).toContain("The list does not load");
    expect(theirs).not.toContain("Please add a map");
    await served.close();
  });
});
