import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { createStoreHandler } from "../../src/runtime.js";
import { seatHeaders } from "../../src/remote.js";

/**
 * A PERSON ON A LINK IS A VISITOR TO TALK, WHATEVER THE LINK'S ROLE, ON A
 * SERVED STORE (Graview HQ feature:f-talk-link-visitor-kept-out-of-owners-room):
 * reached through the seat headers, somebody on a link who has not joined the
 * app (`Principal.linkVisitor`) is served their own requests to the owners and
 * the owners' answers in them, even where the link gives them the owners'
 * role, and is not the owners' side of anybody else's. A member holding that
 * role is served every conversation, and the same account served both ways
 * is served each as it is.
 */
const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const app = defineApp({ name: "household", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }] }), version: 1 });
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["keeper"] };
const omar: Principal = { kind: "human", id: "user:omar", name: "Omar", roles: ["keeper"], linkVisitor: true };
const omarJoined: Principal = { kind: "human", id: "user:omar", name: "Omar", roles: ["keeper"] };

interface Said {
  readonly id: string;
  readonly kind: string;
  readonly body?: string;
}

async function talked() {
  let clock = 0;
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, talk: { visitors: "limited" }, now: () => `2026-12-03T10:00:${String(clock++).padStart(2, "0")}.000Z` });
  const served = await createStoreHandler({ app, store, trustSeatHeaders: true } as never);
  const post = async (who: Principal, args: Record<string, unknown>) =>
    served.handle(new Request("http://store/graview/ops", { method: "POST", headers: { "content-type": "application/json", ...seatHeaders(who) }, body: JSON.stringify({ seq: -1, calls: [{ name: "post-message", args: { room: "owners", ...args } }] }) }));
  const idOf = (body: string) => (store.graph.nodesOfKind("message" as never) as unknown as Said[]).find((one) => one.body === body)!.id;
  await post(sam, { body: "Sam asks for a van field" });
  await post(nora, { body: "Nora answers Sam", replyTo: idOf("Sam asks for a van field") });
  await post(omar, { body: "Omar asks for a map" });
  await post(nora, { body: "Nora answers Omar", replyTo: idOf("Omar asks for a map") });
  const read = async (who: Principal) => {
    const state = (await (await served.handle(new Request("http://store/graview/state", { headers: seatHeaders(who) }))).json()) as { snapshot: { nodes: Said[] } };
    return state.snapshot.nodes.filter((node) => node.kind === "message").map((node) => node.body).sort();
  };
  return { store, served, post, idOf, read };
}

describe("a served store reached through the seat headers", () => {
  it("serves a person on a link with the owners' role only their own requests and the answers in them", async () => {
    const { served, read } = await talked();
    expect(await read(omar)).toEqual(["Nora answers Omar", "Omar asks for a map"]);
    await served.close();
  });

  it("serves a member with the same role every conversation, and the same account on a link as a visitor still", async () => {
    const { served, read } = await talked();
    expect(await read(omarJoined)).toEqual(["Nora answers Omar", "Nora answers Sam", "Omar asks for a map", "Sam asks for a van field"]);
    expect(await read(omar)).toEqual(["Nora answers Omar", "Omar asks for a map"]);
    await served.close();
  });

  it("does not let a person on a link answer somebody else's conversation or say where a request stands", async () => {
    const { store, served, post, idOf } = await talked();
    const reasonOf = async (response: Response) => ((await response.json()) as { reason?: string }).reason;
    // Somebody else's conversation is not one they can name.
    expect(await reasonOf(await post(omar, { body: "Omar answers Sam", replyTo: idOf("Sam asks for a van field") }))).toBe("missing");
    const mark = (id: string) => served.handle(new Request("http://store/graview/ops", { method: "POST", headers: { "content-type": "application/json", ...seatHeaders(omar) }, body: JSON.stringify({ seq: -1, calls: [{ name: "graview:set-request-status", args: { id, status: "done" } }] }) }));
    expect(await reasonOf(await mark(idOf("Sam asks for a van field")))).toBe("missing");
    // Their own, the owners' act refuses them.
    expect(await reasonOf(await mark(idOf("Omar asks for a map")))).toBe("forbidden");
    const kept = store.graph.nodesOfKind("message" as never) as unknown as (Said & { readonly status?: string })[];
    expect(kept.map((one) => one.body)).not.toContain("Omar answers Sam");
    expect(kept.every((one) => one.status === undefined)).toBe(true);
    await served.close();
  });
});
