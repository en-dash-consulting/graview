import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { toolDefinitions } from "@graview/tools";
import { describe, expect, it } from "vitest";
import { createGuestHost } from "../packages/guest/src/host/frame.js";
import type { GuestProps, HostMessage } from "../packages/guest/src/protocol.js";
import { actsOffered } from "../packages/hub/src/runtime/offered.js";
import { shapeOf, shapeSeenBy } from "../packages/hub/src/runtime/shape.js";

/*
 * EVERY LIST OF ACTS AGREES ON A SEAT NO ROOM ADMITS (Graview HQ
 * feature:f-room-acts-agree-everywhere): a role's shape, a view's acts, the
 * agent's tools and the acts the hub's route offers each leave out posting,
 * editing and removing a message for a seat no room is open to, and the
 * store answers such a seat's edit or removal by saying no room is open to
 * it. Its other acts are listed as before, and a seat a room admits keeps
 * all three.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const app = defineApp({
  name: "household",
  schema: createSchema([task, ...installation.kinds]),
  mutations: [...installation.mutations] as never,
  policy: installation.withPolicy({ grants: [{ roles: ["keeper", "member"], mutations: "*" }] }),
  rooms: { keepers: { title: "Keepers", read: ["keeper"] } },
}) as GraviewApp<AnySchema>;
const open = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy });

const member: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const keeper: Principal = { kind: "human", id: "user:nora", roles: ["keeper"] };
const ROOM_ACTS: readonly string[] = ["post-message", "edit-message", "remove-message"];

/** The acts each list offers a seat, by name. */
const lists = (principal: Principal): Record<string, readonly string[]> => {
  const said: HostMessage[] = [];
  createGuestHost({ store: open(), principal, view: "home", nonce: "n", send: (message: HostMessage) => said.push(structuredClone(message)) }).push();
  return {
    "a role's shape": shapeSeenBy(shapeOf(app), principal).acts.map((act) => act.name),
    "a view's acts": (said[0] as { props: GuestProps }).props.acts.map((act) => act.name),
    "the agent's tools": toolDefinitions(app, principal).definitions.flatMap((tool) => (tool.act ? [tool.act] : [])),
    "the hub's route": actsOffered(open(), app, principal).map((act) => act.summary.name),
  };
};
const roomActsOn = (principal: Principal) => Object.fromEntries(Object.entries(lists(principal)).map(([list, acts]) => [list, acts.filter((act) => ROOM_ACTS.includes(act))]));

describe("the four lists of acts", () => {
  it("offer a seat no room admits no room act, editing and removing a message included", () => {
    expect(roomActsOn(member)).toEqual({ "a role's shape": [], "a view's acts": [], "the agent's tools": [], "the hub's route": [] });
  });

  it("still offer that seat its other acts", () => {
    for (const acts of Object.values(lists(member))) expect(acts).toContain("invite");
  });

  it("offer a seat a room admits post, edit and remove alike", () => {
    for (const acts of Object.values(roomActsOn(keeper))) expect([...acts].sort()).toEqual([...ROOM_ACTS].sort());
  });
});

describe("the store, for a seat no room admits", () => {
  /** What a seat said: in the keepers' room while a keeper, and to the app's AI, kept in its own conversation. */
  const said = (by: Principal) => {
    const store = open();
    store.apply({ name: "post-message", args: { room: "keepers", body: "Bins go out Tuesday" } }, { author: { ...by, roles: ["keeper"] } });
    store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "What is due this week?", answer: "The bins." } }, { author: { kind: "agent", id: "ai", name: "Graview", onBehalfOf: by } });
    const mine = (store.graph.nodesOfKind("message" as never) as unknown as { id: string; room: string; author: string }[]).filter((one) => one.author === by.id);
    return { store, inRoom: mine.find((one) => one.room === "keepers")!.id, asked: mine.find((one) => one.room === "~asks")!.id };
  };

  it("refuses it an edit of anything it said, in a room or to the app's AI", () => {
    const { store, inRoom, asked } = said(member);
    for (const id of [inRoom, asked]) expect(() => store.apply({ name: "edit-message", args: { id, body: "Never mind" } }, { author: member })).toThrow();
    expect(() => store.apply({ name: "edit-message", args: { id: asked, body: "Never mind" } }, { author: member })).toThrow(/room/);
  });

  it("refuses it a removal of anything it said, in a room or to the app's AI", () => {
    const { store, inRoom, asked } = said(member);
    for (const id of [inRoom, asked]) expect(() => store.apply({ name: "remove-message", args: { id } }, { author: member })).toThrow();
    expect(() => store.apply({ name: "remove-message", args: { id: asked } }, { author: member })).toThrow(/room/);
  });

  it("lets a seat a room admits edit and remove what it said", () => {
    const { store, inRoom, asked } = said(keeper);
    for (const id of [inRoom, asked]) {
      store.apply({ name: "edit-message", args: { id, body: "Never mind" } }, { author: keeper });
      store.apply({ name: "remove-message", args: { id } }, { author: keeper });
      expect((store.graph.getNode(id) as unknown as { removed?: boolean }).removed).toBe(true);
    }
  });
});

describe("the shape of an app that declares no room, on a host that adds its rooms", () => {
  const plain = defineApp({
    name: "chores",
    schema: createSchema([task, ...installation.kinds]),
    mutations: [...installation.mutations] as never,
    policy: installation.withPolicy({ grants: [{ roles: ["keeper", "member"], mutations: "*" }] }),
  }) as GraviewApp<AnySchema>;

  it("names post-message among its acts and says it keeps rooms", () => {
    const shape = shapeOf(plain, { talk: true });
    expect(shape.acts.map((act) => act.name)).toContain("post-message");
    expect(shape.rooms).toBe(true);
  });

  it("names neither where the host adds no rooms", () => {
    const shape = shapeOf(plain);
    expect(shape.acts.map((act) => act.name)).not.toContain("post-message");
    expect(shape.rooms).toBe(false);
  });
});
