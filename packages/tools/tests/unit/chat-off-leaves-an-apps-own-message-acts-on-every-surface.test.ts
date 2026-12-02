import { createSchema, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { deriveAffordances, toolDefinitions } from "../../src/index.js";

/*
 * CHAT OFF LEAVES AN APP'S OWN MESSAGE ACTS ON EVERY SURFACE (Graview HQ
 * feature:f-room-act-is-the-rooms-own). The store keeps the post, edit and
 * remove of an app's own `message` kind with chat off; an agent's tools
 * listed from the app and the actions strip offered on a message agree with
 * it — and, for an app with the framework's rooms, still leave theirs out.
 */

const message = defineNode("message", { fields: z.object({ body: z.string().min(1) }), plural: "Messages" });
const postMessage = defineMutation("post-message", {
  title: "Post a message",
  creates: ["message"],
  input: z.object({ body: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.body, "message"), kind: "message", body: args.body } as never);
  },
});
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["editor"] };
const ownMessages = (): GraviewApp<AnySchema> => defineApp({ name: "noticeboard", schema: createSchema([message]), mutations: [postMessage] as never });
const talking = (): GraviewApp<AnySchema> => defineApp({ name: "talking", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" } } });

const listed = (app: GraviewApp<AnySchema>, chat: boolean) =>
  toolDefinitions(app as never, { kind: "agent" }, { chat }).definitions.map((one) => one.name).filter((name) => /(post|edit|remove)[-_]message/.test(name));

const ROOM_NAMES = ["post-message", "edit-message", "remove-message"];

describe("with chat off", () => {
  it("an agent's tools and the store both keep an app's own message acts", () => {
    const store = new Store<AnySchema>({ schema: ownMessages().schema, mutations: ownMessages().mutations as never, chat: false });
    const inStore = store.allMutations().map((act) => act.name).filter((name) => ROOM_NAMES.includes(name));
    expect(inStore.sort()).toEqual([...ROOM_NAMES].sort());
    expect(listed(ownMessages(), false)).toHaveLength(3);
    expect(listed(ownMessages(), false)).toEqual(listed(ownMessages(), true));
  });

  it("the actions strip offers the edit and remove of an app's own message", () => {
    const store = new Store<AnySchema>({ schema: ownMessages().schema, mutations: ownMessages().mutations as never, chat: false });
    store.apply({ name: "post-message", args: { body: "The hall is booked" } }, { author: sam });
    const [posted] = store.graph.nodesOfKind("message" as never) as unknown as { id: string }[];
    const offered = deriveAffordances(store, [posted!.id], { principal: sam }).affordances.map((affordance) => affordance.mutation);
    expect(offered).toContain("edit-message");
    expect(offered).toContain("remove-message");
  });

  it("an agent's tools, the store and the actions strip all leave out the framework's room acts", () => {
    const app = talking();
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, ...(app.policy ? { policy: app.policy } : {}), chat: false });
    expect(store.allMutations().map((act) => act.name).filter((name) => ROOM_NAMES.includes(name))).toEqual([]);
    expect(listed(app, false)).toEqual([]);
    expect(listed(app, true)).toHaveLength(3);
    const offered = deriveAffordances(store, [], { principal: sam }).affordances.map((affordance) => affordance.mutation);
    for (const act of ROOM_NAMES) expect(offered).not.toContain(act);
  });
});
