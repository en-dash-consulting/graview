import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, memorySubscriptions, roomsOfSchema, Store, z, type AnySchema, type Principal, type SubscriptionMatch } from "../../src/index.js";
import { editorRolesOf, HIDE_MESSAGE, messagesIn, SET_REQUEST_STATUS, talkSeenBy, unreadFor } from "../../src/rooms.js";
import { watchSubscriptions } from "../../src/subscriptions.js";

/*
 * THE HOST MARKS A REQUEST AND HOLDS BACK A MESSAGE TO THE OWNERS (Graview
 * HQ feature:f-talk-request-status-and-moderation). A thread in the room to
 * the owners carries where it stands — open, planned, done — set by the
 * host's own seat (or the owners), and seen by whoever asked and the
 * owners. The host hides a message there: nobody is shown it, the owners
 * included, and nobody is told of it. Neither act is offered to a visitor
 * or a member who is not an owner, and either refuses them.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
const policy = installation.withPolicy({ grants: [{ roles: ["member"], mutations: ["add-task"] }, { roles: ["keeper"], mutations: "*" }] });
const app = defineApp({ name: "household", schema, mutations: [addTask, ...installation.mutations] as never, policy });

const host: Principal = { kind: "system" };
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const ada: Principal = { kind: "human", id: "user:ada", name: "Ada", roles: ["member"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["keeper"] };
const stranger: Principal = { kind: "visitor", id: "visitor:1", name: "a visitor", roles: [], visitorAsker: "visitor:1" } as Principal;

const people = [
  { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["member"], status: "active" },
  { id: "user:ada", kind: "user", label: "Ada", email: "ada@home.test", roles: ["member"], status: "active" },
  { id: "user:nora", kind: "user", label: "Nora", email: "nora@home.test", roles: ["keeper"], status: "active" },
];

function open() {
  let clock = 0;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-03T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: people, edges: [] } as never,
    talk: { visitors: "limited" },
  });
}

const post = (store: Store<AnySchema>, who: Principal, args: Record<string, unknown>) => store.apply({ name: "post-message", args }, { author: who });
const ownersSeenBy = (store: Store<AnySchema>, who: Principal) => messagesIn(store.seenBy(who).graph as never, "owners");

describe("where a request to the owners stands", () => {
  it("is set by the host on the thread's first message, and seen by whoever asked and by the owners", () => {
    const store = open();
    post(store, sam, { room: "owners", body: "Please add a field for the van's plate" });
    const asked = ownersSeenBy(store, nora)[0]!;
    post(store, nora, { room: "owners", body: "Good idea", replyTo: asked.id });
    const answer = ownersSeenBy(store, nora).find((one) => one.replyTo === asked.id)!;
    store.apply({ name: SET_REQUEST_STATUS, args: { id: asked.id, status: "planned" } }, { author: host });
    expect(ownersSeenBy(store, sam).find((one) => one.id === asked.id)?.status).toBe("planned");
    expect(ownersSeenBy(store, nora).find((one) => one.id === asked.id)?.status).toBe("planned");
    // Named by a reply, it is still the thread's: kept on the message the thread began with.
    store.apply({ name: SET_REQUEST_STATUS, args: { id: answer.id, status: "done" } }, { author: host });
    expect(ownersSeenBy(store, sam).find((one) => one.id === asked.id)?.status).toBe("done");
    expect(ownersSeenBy(store, sam).find((one) => one.id === answer.id)?.status).toBeUndefined();
  });

  it("stands where the thread's readers see it begin when its first message was held back", () => {
    const store = open();
    post(store, sam, { room: "owners", body: "Buy cheap watches here" });
    const first = messagesIn(store.graph as never, "owners")[0]!;
    post(store, nora, { room: "owners", body: "What do you need?", replyTo: first.id });
    const answer = messagesIn(store.graph as never, "owners").find((one) => one.replyTo === first.id)!;
    store.apply({ name: HIDE_MESSAGE, args: { id: first.id } }, { author: host });
    store.apply({ name: SET_REQUEST_STATUS, args: { id: answer.id, status: "done" } }, { author: host });
    expect(ownersSeenBy(store, sam).map((one) => [one.body, one.status])).toEqual([["What do you need?", "done"]]);
  });

  it("is said only of a thread in a room to the owners", () => {
    const store = open();
    post(store, sam, { room: "everyone", body: "Who has the van keys?" });
    const said = messagesIn(store.graph as never, "everyone")[0]!;
    expect(() => store.apply({ name: SET_REQUEST_STATUS, args: { id: said.id, status: "done" } }, { author: host })).toThrow(/room to the owners/);
  });
});

describe("a message the host holds back", () => {
  it("is shown to nobody — whoever said it and the owners alike — on the store and on a page handed the whole graph", () => {
    const store = open();
    post(store, stranger, { room: "owners", body: "Buy cheap watches here" });
    post(store, sam, { room: "owners", body: "Please add a plate field" });
    const spam = messagesIn(store.graph as never, "owners").find((one) => one.body === "Buy cheap watches here")!;
    expect(ownersSeenBy(store, nora)).toHaveLength(2);
    store.apply({ name: HIDE_MESSAGE, args: { id: spam.id } }, { author: host });
    expect(ownersSeenBy(store, nora).map((one) => one.body)).toEqual(["Please add a plate field"]);
    expect(ownersSeenBy(store, stranger)).toEqual([]);
    expect(ownersSeenBy(store, sam).map((one) => one.body)).toEqual(["Please add a plate field"]);
    const rooms = roomsOfSchema(store.schema);
    const editors = editorRolesOf(store.policy);
    expect(messagesIn(talkSeenBy(store.graph, rooms, nora, editors) as never, "owners").map((one) => one.body)).toEqual(["Please add a plate field"]);
    expect(messagesIn(talkSeenBy(store.graph, rooms, stranger, editors) as never, "owners")).toEqual([]);
    // Still kept: the host's own seat reads it, and shows it again.
    expect(messagesIn(store.graph as never, "owners")).toHaveLength(2);
    store.apply({ name: HIDE_MESSAGE, args: { id: spam.id, hidden: false } }, { author: host });
    expect(ownersSeenBy(store, nora)).toHaveLength(2);
  });

  it("is told to nobody: no unread count, and no notice to the owners of what becomes of it", () => {
    const store = open();
    const subscriptions = memorySubscriptions();
    subscriptions.add({ who: nora, app: "household", when: { on: "requested" } });
    subscriptions.add({ who: nora, app: "household", when: { on: "mentioned" } });
    const told: SubscriptionMatch[] = [];
    const stop = watchSubscriptions(store, { subscriptions, onSubscriptionMatch: (match) => void told.push(match), typingQuietMs: 0 });
    post(store, stranger, { room: "owners", body: "Buy cheap watches here" });
    const spam = messagesIn(store.graph as never, "owners")[0]!;
    const toldBefore = told.length;
    expect(unreadFor("user:nora", store.seenBy(nora).graph as never, {}).total).toBe(1);
    store.apply({ name: HIDE_MESSAGE, args: { id: spam.id } }, { author: host });
    expect(unreadFor("user:nora", store.seenBy(nora).graph as never, {}).total).toBe(0);
    expect(unreadFor("user:nora", talkSeenBy(store.graph, roomsOfSchema(store.schema), nora, editorRolesOf(store.policy)) as never, {}).total).toBe(0);
    // Changed while held back — said again as a request — it reaches no owner, and it stays hidden.
    // Whoever said it no longer reaches it either.
    expect(() => store.apply({ name: "edit-message", args: { id: spam.id, body: "@Nora buy cheap watches" } }, { author: stranger })).toThrow();
    store.apply({ name: "set-message-intent", args: { id: spam.id, intent: "report" } }, { author: host });
    store.apply({ name: "set-message-intent", args: { id: spam.id, intent: "request" } }, { author: host });
    expect(told.length).toBe(toldBefore);
    expect(ownersSeenBy(store, nora)).toEqual([]);
    stop();
  });
});

describe("who may", () => {
  it("offers neither act to a visitor, a member who is not an owner, or an owner among the app's acts", () => {
    const store = open();
    for (const who of [stranger, sam, ada, nora]) {
      const offered = store.permittedMutations(who).map((act) => act.name);
      expect(offered).not.toContain(SET_REQUEST_STATUS);
      expect(offered).not.toContain(HIDE_MESSAGE);
      expect(store.allMutations().map((act) => act.name)).not.toContain(HIDE_MESSAGE);
    }
  });

  it("refuses either act to a visitor and to a member who is not an owner", () => {
    const store = open();
    post(store, sam, { room: "owners", body: "Please add a plate field" });
    const asked = messagesIn(store.graph as never, "owners")[0]!;
    for (const who of [stranger, sam, ada]) {
      expect(() => store.apply({ name: SET_REQUEST_STATUS, args: { id: asked.id, status: "done" } }, { author: who })).toThrow();
      expect(() => store.apply({ name: HIDE_MESSAGE, args: { id: asked.id } }, { author: who })).toThrow();
    }
    expect(messagesIn(store.graph as never, "owners")[0]?.status).toBeUndefined();
    expect(messagesIn(store.graph as never, "owners")[0]?.hidden).toBeUndefined();
    // The owners may: the room is theirs to keep.
    store.apply({ name: SET_REQUEST_STATUS, args: { id: asked.id, status: "planned" } }, { author: nora });
    expect(messagesIn(store.graph as never, "owners")[0]?.status).toBe("planned");
  });
});
