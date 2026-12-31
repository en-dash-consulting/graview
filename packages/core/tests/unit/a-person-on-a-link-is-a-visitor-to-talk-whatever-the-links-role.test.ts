import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, roomsOfSchema, Store, z, type AnySchema, type Principal } from "../../src/index.js";
import { editorRolesOf, HIDE_MESSAGE, mayReadToOwners, mayRemove, messagesIn, SET_REQUEST_STATUS, talkSeatOf, talkSeenBy } from "../../src/rooms.js";
import { OWNERS_ROOM } from "../../src/rooms/talk.js";

/*
 * A PERSON ON A LINK IS A VISITOR TO TALK, WHATEVER THE LINK'S ROLE (Graview
 * HQ feature:f-talk-link-visitor-kept-out-of-owners-room). Somebody signed in
 * on a shared link who has not joined the app (`Principal.linkVisitor`) holds
 * the link's role for the app's records, an owner's included. In Talk they
 * are a visitor: in the room to the owners they read their own requests and
 * the owners' answers in them, they are never the owners' side of somebody
 * else's conversation, and the owners' acts are not theirs. A member holding
 * the same role is an owner as before.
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

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["keeper"] };
/** On a link whose role is the app's owners', and not a member. */
const omar: Principal = { kind: "human", id: "user:omar", name: "Omar", roles: ["keeper"], linkVisitor: true };
const agentForOmar: Principal = { kind: "agent", id: "claude", roles: ["keeper"], onBehalfOf: omar };
/** The same person, once they have joined with the same role. */
const omarJoined: Principal = { kind: "human", id: "user:omar", name: "Omar", roles: ["keeper"] };

function open() {
  let clock = 0;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-03T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    talk: { visitors: "limited" },
  });
}

const post = (store: Store<AnySchema>, who: Principal, args: Record<string, unknown>) => store.apply({ name: "post-message", args }, { author: who });
const bodies = (graph: unknown) => messagesIn(graph as never, OWNERS_ROOM).map((one) => one.body);

/** Sam asks and Nora answers; Omar asks and Nora answers him. */
function talked() {
  const store = open();
  post(store, sam, { room: OWNERS_ROOM, body: "Sam asks for a van field" });
  const samAsked = messagesIn(store.graph as never, OWNERS_ROOM)[0]!;
  post(store, nora, { room: OWNERS_ROOM, body: "Nora answers Sam", replyTo: samAsked.id });
  post(store, omar, { room: OWNERS_ROOM, body: "Omar asks for a map" });
  const omarAsked = messagesIn(store.graph as never, OWNERS_ROOM).find((one) => one.body === "Omar asks for a map")!;
  post(store, nora, { room: OWNERS_ROOM, body: "Nora answers Omar", replyTo: omarAsked.id });
  return { store, samAsked, omarAsked };
}

describe("a person on a link with an owner's role, in the room to the owners", () => {
  it("is served only their own requests and the owners' answers in them", () => {
    const { store } = talked();
    expect(bodies(store.seenBy(omar).graph)).toEqual(["Omar asks for a map", "Nora answers Omar"]);
    expect(bodies(store.seenBy(agentForOmar).graph)).toEqual(["Omar asks for a map", "Nora answers Omar"]);
  });

  it("is shown only their own on a page handed the whole graph", () => {
    const { store } = talked();
    const editors = editorRolesOf(store.policy);
    const rooms = roomsOfSchema(store.schema);
    expect(bodies(talkSeenBy(store.graph as never, rooms, omar, editors))).toEqual(["Omar asks for a map", "Nora answers Omar"]);
    expect(bodies(talkSeenBy(store.graph as never, rooms, agentForOmar, editors))).not.toContain("Sam asks for a van field");
    expect(bodies(talkSeenBy(store.graph as never, rooms, agentForOmar, editors))).not.toContain("Nora answers Sam");
    const seat = talkSeatOf(omar);
    const shown = messagesIn(store.graph as never, OWNERS_ROOM).filter((one) => mayReadToOwners(rooms?.[OWNERS_ROOM], one, seat, editors));
    expect(shown.map((one) => one.body)).toEqual(["Omar asks for a map", "Nora answers Omar"]);
  });

  it("may not answer somebody else's conversation", () => {
    const { store, samAsked, omarAsked } = talked();
    expect(() => post(store, omar, { room: OWNERS_ROOM, body: "Omar answers Sam", replyTo: samAsked.id })).toThrow(/names a record that/);
    expect(() => post(store, agentForOmar, { room: OWNERS_ROOM, body: "Omar answers Sam", replyTo: samAsked.id })).toThrow(/names a record that/);
    // Their own goes on as it did.
    post(store, omar, { room: OWNERS_ROOM, body: "Omar thanks Nora", replyTo: omarAsked.id });
    expect(bodies(store.seenBy(nora).graph)).toContain("Omar thanks Nora");
    expect(bodies(store.graph)).not.toContain("Omar answers Sam");
  });

  it("may not say where a request stands, or hold one back", () => {
    const { store, samAsked, omarAsked } = talked();
    for (const who of [omar, agentForOmar]) {
      // Somebody else's is not theirs to name; their own, the owners' acts refuse them.
      expect(() => store.apply({ name: SET_REQUEST_STATUS, args: { id: samAsked.id, status: "done" } }, { author: who })).toThrow(/names a record that/);
      expect(() => store.apply({ name: HIDE_MESSAGE, args: { id: samAsked.id } }, { author: who })).toThrow(/names a record that/);
      expect(() => store.apply({ name: SET_REQUEST_STATUS, args: { id: omarAsked.id, status: "done" } }, { author: who })).toThrow(/Only the app.s owners, or its host, may say where a request stands/);
      expect(() => store.apply({ name: HIDE_MESSAGE, args: { id: omarAsked.id } }, { author: who })).toThrow(/Only the app.s owners, or its host, may hide a message/);
    }
    expect(messagesIn(store.graph as never, OWNERS_ROOM).every((one) => one.status === undefined && one.hidden === undefined)).toBe(true);
  });

  it("keeps the link's role for everything outside Talk", () => {
    const { store } = talked();
    store.apply({ name: "add-task", args: { label: "Draw the map" } }, { author: omar });
    expect(store.seenBy(omar).graph.nodesOfKind("task" as never).length).toBe(1);
  });
});

describe("a member with the same role", () => {
  it("reads every conversation in the room to the owners, answers it and marks it", () => {
    const { store, samAsked } = talked();
    expect(bodies(store.seenBy(omarJoined).graph)).toEqual(["Sam asks for a van field", "Nora answers Sam", "Omar asks for a map", "Nora answers Omar"]);
    expect(bodies(talkSeenBy(store.graph as never, roomsOfSchema(store.schema), omarJoined, editorRolesOf(store.policy)))).toHaveLength(4);
    post(store, omarJoined, { room: OWNERS_ROOM, body: "Omar answers Sam", replyTo: samAsked.id });
    store.apply({ name: SET_REQUEST_STATUS, args: { id: samAsked.id, status: "planned" } }, { author: omarJoined });
    expect(messagesIn(store.seenBy(sam).graph as never, OWNERS_ROOM).find((one) => one.id === samAsked.id)?.status).toBe("planned");
  });

  it("is served apart from the same account on a link, whichever is served first", () => {
    for (const order of [[omarJoined, omar], [omar, omarJoined]] as const) {
      const { store } = talked();
      const [first, second] = order;
      const counts = [bodies(store.seenBy(first).graph).length, bodies(store.seenBy(second).graph).length];
      expect(counts).toEqual(first === omar ? [2, 4] : [4, 2]);
    }
  });
});

describe("a room to the owners that names who moderates it", () => {
  const moderated = defineApp({ name: "household", schema, mutations: [addTask, ...installation.mutations] as never, policy, rooms: { owners: { title: "To the owners", to: "owners", moderate: ["keeper"] } } });
  function open() {
    let clock = 0;
    return new Store<AnySchema>({ schema: moderated.schema, mutations: moderated.mutations as never, policy: moderated.policy, now: () => `2026-12-03T10:00:${String(clock++).padStart(2, "0")}.000Z` });
  }

  it("is moderated by a member with that role, never by a person on a link with it", () => {
    const store = open();
    post(store, omar, { room: OWNERS_ROOM, body: "Omar asks for a map" });
    const asked = messagesIn(store.graph as never, OWNERS_ROOM)[0]!;
    post(store, nora, { room: OWNERS_ROOM, body: "Nora answers Omar", replyTo: asked.id });
    const answer = messagesIn(store.graph as never, OWNERS_ROOM).find((one) => one.body === "Nora answers Omar")!;
    expect(() => store.apply({ name: "remove-message", args: { id: answer.id } }, { author: omar })).toThrow(/Only whoever said it, or/);
    expect(() => store.apply({ name: "set-message-intent", args: { id: answer.id, intent: "report" } }, { author: omar })).toThrow(/Only whoever said it, or the app/);
    expect(mayRemove(moderated.rooms!["owners"], answer, talkSeatOf(omar))).toBe(false);
    expect(mayRemove(moderated.rooms!["owners"], answer, talkSeatOf(omarJoined))).toBe(true);
    store.apply({ name: "remove-message", args: { id: answer.id } }, { author: omarJoined });
    expect(messagesIn(store.graph as never, OWNERS_ROOM).find((one) => one.id === answer.id)?.removed).toBe(true);
  });
});
