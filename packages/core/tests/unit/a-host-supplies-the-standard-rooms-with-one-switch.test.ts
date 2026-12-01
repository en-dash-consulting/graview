import { beforeAll, describe, expect, it } from "vitest";
import { createSchema, declareInstallation, roomsOfSchema, talkOfSchema, threadRoomsFor, withTalk, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { toDocument } from "../../src/document/index.js";
import { checkApp } from "../../src/check.js";
import { editorRolesOf, isVisitorPrincipal, mayPostIn, messagesIn, roomsOf, STANDARD_ROOMS, talkRooms, talkSeenBy, readTalk } from "../../src/rooms.js";

// A message's readers are fetched as somebody says one (`readTalk`): here, before the first is said.
beforeAll(() => readTalk());

/*
 * A HOST SUPPLIES THE STANDARD ROOMS WITH ONE SWITCH (Graview HQ
 * feature:f-talk-to-the-app). `talk: true` where the store opens gives an
 * app that declares no room a room for everybody, a thread on any record
 * and a room to the owners — with the message kind, the acts and the
 * sights — and the declaration stays the author's. An app's own rooms stand
 * beside them; `chat: false` still wins.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const note = defineNode("note", { fields: z.object({ text: z.string().min(1) }), plural: "Notes" });
const schema = createSchema([task, note, ...installation.kinds]);
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
// The keepers may change everything: the app's owners, who read what is said to them.
const policy = installation.withPolicy({ grants: [{ roles: ["member"], mutations: ["add-task"] }, { roles: ["keeper"], mutations: "*" }] });

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const ada: Principal = { kind: "human", id: "user:ada", name: "Ada", roles: ["member"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["keeper"] };
const stranger: Principal = { kind: "visitor", id: "visitor:1", name: "a visitor", roles: [] };

const people = [
  { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["member"], status: "active" },
  { id: "user:ada", kind: "user", label: "Ada", email: "ada@home.test", roles: ["member"], status: "active" },
  { id: "user:nora", kind: "user", label: "Nora", email: "nora@home.test", roles: ["keeper"], status: "active" },
];
const records = [
  { id: "task:van", kind: "task", label: "Book the van" },
  { id: "note:keys", kind: "note", text: "Spare keys" },
];

const plain = (rooms?: GraviewApp["rooms"]) => defineApp({ name: "household", schema, mutations: [addTask, ...installation.mutations] as never, policy, ...(rooms ? { rooms } : {}) });

function open(app: GraviewApp<AnySchema>, options: Partial<ConstructorParameters<typeof Store<AnySchema>>[0]> = {}) {
  let clock = 0;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-01T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [...people, ...records], edges: [] } as never,
    ...options,
  });
}

const post = (store: Store<AnySchema>, who: Principal, args: Record<string, unknown>) => store.apply({ name: "post-message", args }, { author: who });

describe("one switch", () => {
  it("gives an app that declares no room the standard set, and leaves the declaration as its author wrote it", () => {
    const app = plain();
    expect(roomsOfSchema(app.schema)).toBeUndefined();
    const store = open(app, { talk: true });
    expect(Object.keys(roomsOfSchema(store.schema) ?? {})).toEqual(["everyone", "comments", "owners"]);
    expect(store.talk).toEqual({});
    post(store, sam, { room: "everyone", body: "Who has the van keys?" });
    post(store, sam, { room: "comments", about: "task:van", body: "Booked for Friday" });
    post(store, sam, { room: "comments", about: "note:keys", body: "In the drawer" });
    expect(messagesIn(store.seenBy(ada).graph as never, "comments", "task:van").map((one) => one.body)).toEqual(["Booked for Friday"]);
    // The declaration is the author's: no room in it, and the checker finds nothing to say of the host's.
    const talked = withTalk(app, true);
    expect(toDocument(talked as never).document.rooms).toBeUndefined();
    expect(roomsOf(talked)).toEqual([]);
    expect(checkApp(talked as never).findings.filter((one) => one.code.startsWith("room-"))).toEqual([]);
  });

  it("is the same schema each time it is asked, so the server's store and the page's agree", () => {
    const app = plain();
    expect(withTalk(app, true)).toBe(withTalk(app, true));
    expect(withTalk(app, { rooms: "standard" })).toBe(withTalk(app, true));
    expect(open(app, { talk: true }).schema).toBe(open(app, { talk: true }).schema);
    expect(withTalk(app, false)).toBe(app);
    expect(open(app, { talk: false }).schema).toBe(app.schema);
  });

  it("leaves a store without it as it was", () => {
    const store = open(plain());
    expect(store.talk).toBeUndefined();
    expect(() => post(store, sam, { room: "everyone", body: "hello" })).toThrow();
  });

  it("merges with the app's own rooms: the app's thread on a kind stands, and the standard thread is on every other kind", () => {
    const app = plain({ household: { title: "Household" }, "task-talk": { title: "Task talk", about: "task" } });
    const rooms = talkRooms(app.rooms, {});
    // The app has a room for everybody, so the standard one is not added beside it.
    expect(Object.keys(rooms)).toEqual(["household", "task-talk", "comments", "owners"]);
    expect(threadRoomsFor(rooms, "task")).toEqual(["task-talk"]);
    expect(threadRoomsFor(rooms, "note")).toEqual(["comments"]);
    const store = open(app, { talk: true });
    post(store, sam, { room: "task-talk", about: "task:van", body: "On it" });
    expect(() => post(store, sam, { room: "comments", about: "task:van", body: "Twice" })).toThrow(/has its own thread/);
    post(store, sam, { room: "comments", about: "note:keys", body: "Found them" });
  });

  it("takes rooms of the host's own instead of the standard set, the app's winning a word they share", () => {
    const app = plain({ lobby: { title: "Lobby" } });
    const store = open(app, { talk: { rooms: { lobby: { title: "Host lobby" }, staff: { title: "Staff", read: ["keeper"] } } } });
    const rooms = roomsOfSchema(store.schema) ?? {};
    expect(Object.keys(rooms)).toEqual(["lobby", "staff"]);
    expect(rooms["lobby"]?.title).toBe("Lobby");
    expect(STANDARD_ROOMS["everyone"]).toBeDefined();
    expect(() => post(store, sam, { room: "staff", body: "psst" })).toThrow();
    post(store, nora, { room: "staff", body: "hello staff" });
  });

  it("is turned off by chat: false, which still wins", () => {
    const store = open(plain(), { talk: true, chat: false });
    expect(() => post(store, sam, { room: "everyone", body: "hello" })).toThrow();
  });
});

describe("the room to the owners", () => {
  it("shows each conversation to whoever began it and to the owners, and lets only them answer", () => {
    const store = open(plain(), { talk: true });
    post(store, sam, { room: "owners", body: "Please add a field for the van's plate" });
    const [asked] = messagesIn(store.seenBy(nora).graph as never, "owners");
    expect(asked?.intent).toBe("request");
    expect(asked?.asker).toBe("user:sam");
    expect(messagesIn(store.seenBy(sam).graph as never, "owners")).toHaveLength(1);
    expect(messagesIn(store.seenBy(ada).graph as never, "owners")).toHaveLength(0);
    post(store, nora, { room: "owners", body: "Added it", replyTo: asked!.id });
    expect(messagesIn(store.seenBy(sam).graph as never, "owners").map((one) => one.body)).toEqual(["Please add a field for the van's plate", "Added it"]);
    expect(messagesIn(store.seenBy(ada).graph as never, "owners")).toHaveLength(0);
    expect(() => post(store, ada, { room: "owners", body: "Me too", replyTo: asked!.id })).toThrow();
  });

  it("holds only requests and reports", () => {
    const store = open(plain(), { talk: true });
    post(store, sam, { room: "owners", body: "This button does nothing" });
    post(store, sam, { room: "owners", body: "Lovely app" });
    expect(messagesIn(store.graph as never, "owners").map((one) => one.intent)).toEqual(["report", "request"]);
  });
});

describe("visitors", () => {
  it("say nothing by default", () => {
    const store = open(plain(), { talk: true });
    expect(() => post(store, stranger, { room: "everyone", body: "hi" })).toThrow();
    expect(() => post(store, stranger, { room: "owners", body: "The map does not load" })).toThrow();
  });

  it("may send the owners a request or a report when the host lets them, never a message in a room", () => {
    const store = open(plain(), { talk: { visitors: "limited" } });
    expect(() => post(store, stranger, { room: "everyone", body: "hi" })).toThrow();
    expect(() => post(store, stranger, { room: "comments", about: "task:van", body: "hi" })).toThrow();
    post(store, stranger, { room: "owners", body: "The map does not load" });
    expect(messagesIn(store.seenBy(nora).graph as never, "owners").map((one) => one.intent)).toEqual(["report"]);
  });

  it("include the shared signed-out seat and an agent acting for a visitor", () => {
    const store = open(plain(), { talk: { visitors: "limited" } });
    const signedOut: Principal = { kind: "human", id: "anonymous", name: "Anyone", roles: ["member"], shared: true };
    const forStranger: Principal = { kind: "agent", id: "agent:x", name: "X", roles: [], onBehalfOf: stranger };
    expect(() => post(store, signedOut, { room: "everyone", body: "hi" })).toThrow(/visitor/);
    expect(() => post(store, forStranger, { room: "everyone", body: "hi" })).toThrow(/visitor/);
    expect(isVisitorPrincipal(signedOut) && isVisitorPrincipal(forStranger) && !isVisitorPrincipal(sam)).toBe(true);
    const owners = roomsOfSchema(store.schema)!["owners"]!;
    expect(mayPostIn(owners, [], talkOfSchema(store.schema))).toBe(true);
    expect(mayPostIn(roomsOfSchema(store.schema)!["everyone"]!, [], talkOfSchema(store.schema))).toBe(false);
  });
});

describe("a page handed the whole graph", () => {
  it("shows a conversation with the owners only to whoever began it and the owners", () => {
    const store = open(plain(), { talk: true });
    post(store, sam, { room: "owners", body: "Please add a plate field" });
    const rooms = roomsOfSchema(store.schema);
    const editors = editorRolesOf(store.policy);
    expect(messagesIn(talkSeenBy(store.graph, rooms, sam, editors) as never, "owners")).toHaveLength(1);
    expect(messagesIn(talkSeenBy(store.graph, rooms, nora, editors) as never, "owners")).toHaveLength(1);
    expect(messagesIn(talkSeenBy(store.graph, rooms, ada, editors) as never, "owners")).toHaveLength(0);
  });

  it("is not told of talk by a store whose schema no fold made", () => {
    const bare = new Store<AnySchema>({ schema: createSchema([task]), talk: true });
    expect(bare.talk).toBeUndefined();
  });
});

describe("a host that folds the rooms in itself", () => {
  it("still tells the page, and a page lookup of another's conversation with the owners finds nothing", () => {
    const talked = withTalk(plain(), true);
    const store = open(talked, { talk: true });
    expect(store.talk).toEqual({});
    post(store, sam, { room: "owners", body: "Please add a plate field" });
    const id = messagesIn(store.graph as never, "owners")[0]!.id;
    const editors = editorRolesOf(store.policy);
    expect(talkSeenBy(store.graph, roomsOfSchema(store.schema), ada, editors).getNode(id)).toBeUndefined();
    expect(talkSeenBy(store.graph, roomsOfSchema(store.schema), sam, editors).getNode(id)).toBeDefined();
  });
});
