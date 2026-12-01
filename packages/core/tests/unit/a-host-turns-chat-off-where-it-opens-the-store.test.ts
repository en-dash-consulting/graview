import { describe, expect, it } from "vitest";
import { chatOn, createSchema, defineApp, defineMutation, defineNode, roomsOn, Store, talkOn, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { POST_MESSAGE } from "../../src/rooms.js";
import { pastOf } from "../../src/past.js";

/*
 * A HOST TURNS CHAT OFF WHERE IT OPENS THE STORE (Graview HQ
 * feature:f-host-turns-chat-off). `ROOMS_MODULE` said a host turned rooms
 * off with `enabledModules`, but no app was given a module by that name, so
 * nothing turned off. A store opened with `chat: false` has no act that
 * posts, edits or removes a message, and `chatOn` says chat is off for
 * every face that asks. Every other module stays as the host said it. The
 * conversations the app keeps with its AI are not chat, and stay kept.
 */

const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["editor"] };
const samsAi: Principal = { kind: "agent", id: "ai", name: "Helper", onBehalfOf: sam };

const talking = (): GraviewApp<AnySchema> => defineApp({ name: "talking", schema: createSchema([task]), mutations: [addTask] as never, rooms: { household: { title: "Household" }, "task-talk": { title: "Comments", about: "task" } } });
const plain = (): GraviewApp<AnySchema> => defineApp({ name: "plain", schema: createSchema([task]), mutations: [addTask] as never });

const open = (app: GraviewApp<AnySchema>, options: { chat?: boolean; enabledModules?: readonly string[] } = {}) =>
  new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    ...(app.policy ? { policy: app.policy } : {}),
    ...(app.modules ? { modules: app.modules } : {}),
    ...options,
    snapshot: { nodes: [{ id: "task:van", kind: "task", label: "Book the van" }] as never, edges: [] },
  });

describe("chat", () => {
  it("is on unless the host turns it off", () => {
    const store = open(talking());
    expect(chatOn(store)).toBe(true);
    expect(talkOn(store)).toBe(true);
    expect(Object.keys(roomsOn(store) ?? {})).toEqual(["household", "task-talk"]);
    expect(store.allMutations().map((act) => act.name)).toContain(POST_MESSAGE);
  });

  it("off, leaves the store no act that posts, edits or removes a message, and refuses one asked for", () => {
    const store = open(talking(), { chat: false });
    expect(chatOn(store)).toBe(false);
    expect(talkOn(store)).toBe(false);
    expect(roomsOn(store)).toBeUndefined();
    const acts = store.allMutations().map((act) => act.name);
    for (const act of ["post-message", "edit-message", "remove-message"]) expect(acts).not.toContain(act);
    expect(() => store.apply({ name: POST_MESSAGE, args: { room: "household", body: "Hello" } }, { author: sam })).toThrow();
    expect(store.graph.nodesOfKind("message" as never)).toHaveLength(0);
  });

  it("is no module: a host's enabled modules, listed as before, leave it on, and turning chat off leaves them as they were", () => {
    const app = defineApp({ name: "vehicles", schema: createSchema([task]), mutations: [addTask] as never, rooms: { household: { title: "Household" } }, modules: { vehicles: { kinds: ["task"] } } });
    expect(Object.keys(app.modules ?? {})).toEqual(["vehicles"]);
    expect(chatOn(open(app, { enabledModules: ["vehicles"] }))).toBe(true);
    const off = open(app, { enabledModules: ["vehicles"], chat: false });
    expect(chatOn(off)).toBe(false);
    expect([...off.modules.enabled]).toEqual(["vehicles"]);
  });

  it("off, still keeps a conversation with the AI: it is the AI's record of what it was asked, not chat", () => {
    const store = open(plain(), { chat: false });
    store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "What is open?", answer: "Nothing yet." } }, { author: samsAi });
    expect(store.graph.nodesOfKind("message" as never)).toHaveLength(2);
  });

  it("off, is off in the store's past too", () => {
    const store = open(talking(), { chat: false });
    store.apply({ name: "add-task", args: { label: "Fix the gate" } }, { author: sam });
    expect(chatOn(pastOf(store, 1))).toBe(false);
  });
});
