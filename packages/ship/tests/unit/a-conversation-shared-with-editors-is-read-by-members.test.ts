import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { createStoreHandler } from "../../src/runtime.js";
import { seatHeaders } from "../../src/remote.js";

/**
 * A CONVERSATION SHARED WITH THE APP'S EDITORS IS READ BY ITS MEMBERS WHO
 * HOLD AN EDITOR ROLE, ON A SERVED STORE (Graview HQ
 * feature:f-ai-conversation-shared-with-editors-is-members-only): reached
 * through the seat headers, somebody on a link who has not joined the app
 * (`Principal.linkVisitor`) is not served it, whatever role the link gives
 * them. A member holding that role is, and so is whoever asked it; the same
 * account served both ways is served each as it is.
 */
const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const app = defineApp({ name: "household", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }], sees: [{ roles: "*", kinds: ["task", "user"] }] }), version: 1 });
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["keeper"] };
const otto: Principal = { kind: "human", id: "user:otto", name: "Otto", roles: ["keeper"], linkVisitor: true };
const ottoJoined: Principal = { kind: "human", id: "user:otto", name: "Otto", roles: ["keeper"] };

interface Said {
  readonly id: string;
  readonly kind: string;
  readonly body?: string;
  readonly replyTo?: string;
}

async function shared(with_: "editors" | "everyone" = "editors") {
  let clock = 0;
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-04T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [{ id: "task:van", kind: "task", label: "Book the van" }], edges: [] } as never,
  });
  store.apply({ name: "keep-ai-turn", args: { room: "~asks", about: "task:van", ask: "When is the van booked?", answer: "It is not booked yet.", door: "menu" } }, { author: { kind: "agent", id: "ai", name: "Helper", onBehalfOf: sam } });
  const opener = (store.graph.nodesOfKind("message" as never) as unknown as Said[]).find((one) => one.replyTo === undefined)!;
  store.apply({ name: "share-conversation", args: { id: opener.id, with: with_ } }, { author: sam });
  const served = await createStoreHandler({ app, store, trustSeatHeaders: true } as never);
  const read = async (who: Principal) => {
    const state = (await (await served.handle(new Request("http://store/graview/state", { headers: seatHeaders(who) }))).json()) as { snapshot: { nodes: Said[] } };
    return state.snapshot.nodes.filter((node) => node.kind === "message").map((node) => node.body).sort();
  };
  return { served, read };
}

describe("a conversation shared with the app's editors, on a served store reached through the seat headers", () => {
  it("is served to a member with an editor role and to whoever asked it", async () => {
    const { served, read } = await shared();
    expect(await read(ottoJoined)).toEqual(["It is not booked yet.", "When is the van booked?"]);
    expect(await read(sam)).toEqual(["It is not booked yet.", "When is the van booked?"]);
    await served.close();
  });

  it("is not served to a person on a link with an editor role, the same account served as a member first or not", async () => {
    const { served, read } = await shared();
    expect(await read(otto)).toEqual([]);
    expect(await read(ottoJoined)).toHaveLength(2);
    expect(await read(otto)).toEqual([]);
    await served.close();
  });
});

describe("a conversation shared with everybody, on a served store", () => {
  it("is served to a person on a link as before", async () => {
    const { served, read } = await shared("everyone");
    expect(await read(otto)).toEqual(["It is not booked yet.", "When is the van booked?"]);
    await served.close();
  });
});
