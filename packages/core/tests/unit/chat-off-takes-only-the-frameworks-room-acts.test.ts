import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineMutation, defineNode, isRoomAct, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";

/*
 * CHAT OFF TAKES ONLY THE FRAMEWORK'S ROOM ACTS (Graview HQ
 * feature:f-room-act-is-the-rooms-own). A store opened with `chat: false`
 * refused and hid `post-message`, `edit-message` and `remove-message` by
 * name, so an app that declares a `message` kind of its own (which Graview
 * allows, with the `ai-room-kind-taken` warning) lost its own post and the
 * edit and remove derived for its kind. Chat off takes the acts the
 * framework's rooms bring, and no act of the app's that shares a name.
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

const open = (app: GraviewApp<AnySchema>, chat?: boolean) =>
  new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    ...(app.policy ? { policy: app.policy } : {}),
    ...(chat === undefined ? {} : { chat }),
  });

const ROOM_NAMES = ["post-message", "edit-message", "remove-message"];

describe("a store opened with chat off", () => {
  it("keeps the post, edit and remove of an app's own message kind, offering and applying them", () => {
    const store = open(ownMessages(), false);
    const offered = store.allMutations().map((act) => act.name);
    for (const act of ROOM_NAMES) expect(offered).toContain(act);
    for (const act of ROOM_NAMES) expect(isRoomAct(store.mutation(act))).toBe(false);
    store.apply({ name: "post-message", args: { body: "The hall is booked" } }, { author: sam });
    const [posted] = store.graph.nodesOfKind("message" as never) as unknown as { id: string; body: string }[];
    expect(posted?.body).toBe("The hall is booked");
    store.apply({ name: "edit-message", args: { id: posted!.id, body: "The hall is booked for Friday" } }, { author: sam });
    expect((store.graph.getNode(posted!.id) as unknown as { body: string }).body).toBe("The hall is booked for Friday");
    store.apply({ name: "remove-message", args: { id: posted!.id } }, { author: sam });
    expect(store.graph.getNode(posted!.id)).toBeUndefined();
  });

  it("still refuses and hides the framework's own room acts", () => {
    const store = open(talking(), false);
    const offered = store.allMutations().map((act) => act.name);
    for (const act of ROOM_NAMES) expect(offered).not.toContain(act);
    for (const act of ROOM_NAMES) expect(() => store.mutation(act)).toThrow(/chat/);
    expect(() => store.apply({ name: "post-message", args: { room: "household", body: "Hello" } }, { author: sam })).toThrow();
    // Resolve and Reopen are the rooms' too (Graview HQ feature:f-resolve-a-chat-thread): gone with chat.
    for (const act of ["graview:resolve-thread", "graview:reopen-thread"]) {
      expect(offered).not.toContain(act);
      expect(() => store.mutation(act)).toThrow(/chat/);
    }
  });

  it("tells the framework's room acts from an app's own by the act, not its name", () => {
    const on = open(talking());
    for (const act of ROOM_NAMES) expect(isRoomAct(on.mutation(act))).toBe(true);
    for (const act of ROOM_NAMES) expect(isRoomAct(open(ownMessages()).mutation(act))).toBe(false);
    expect(isRoomAct({ name: "post-message" })).toBe(false);
  });
});
