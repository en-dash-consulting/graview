import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { conversationsOf, mentionablesOf, messagesIn, roomKey, roomsOf, roomWords, talkAbout, threadKey, threadsIn, unreadFor, withoutTalk } from "../../src/rooms.js";
import { describeApp } from "../../src/check.js";

/*
 * REPLIES FOLD UNDER THE MESSAGE THEY ANSWER, AND EVERY CONVERSATION IS
 * FOUND (Graview HQ feature:f-chat-threads-and-plain-words,
 * feature:f-conversations-in-the-graph). A reply is filed under the
 * message its thread began with, one level deep; what is unread is counted
 * by thread as well as by room; every room and record thread a reader may
 * see is one list, newest first, whatever room it is.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora Quinn", roles: ["keeper"] };
const people = [
  { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["member"], status: "active" },
  { id: "user:nora", kind: "user", label: "Nora Quinn", email: "nora@home.test", roles: ["keeper"], status: "active" },
];

const app = defineApp({
  name: "household",
  schema,
  mutations: [...installation.mutations] as never,
  policy: installation.withPolicy({ grants: [] }),
  rooms: {
    household: { title: "Household" },
    keepers: { title: "Keepers", read: ["keeper"] },
    "task-talk": { title: "Comments", about: "task" },
  },
});

let clock = 0;
function open(declared: GraviewApp<AnySchema> = app as never) {
  clock = 0;
  return new Store<AnySchema>({
    schema: declared.schema,
    mutations: declared.mutations as never,
    policy: declared.policy,
    now: () => `2026-11-26T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [...people, { id: "task:van", kind: "task", label: "Book the van" }, { id: "task:bins", kind: "task", label: "Bins" }], edges: [] } as never,
  });
}
const post = (store: Store<AnySchema>, who: Principal, args: Record<string, unknown>): string => {
  store.apply({ name: "post-message", args }, { author: who });
  const all = store.graph.nodesOfKind("message" as never) as unknown as { id: string; at: string }[];
  return all.slice().sort((a, b) => (a.at < b.at ? -1 : 1)).at(-1)!.id;
};

describe("a reply", () => {
  it("is filed under the message its thread began with, and a reply to a reply under that same first message", () => {
    const store = open();
    const first = post(store, sam, { room: "household", body: "Who has the van keys?" });
    const answer = post(store, nora, { room: "household", body: "On the hook.", replyTo: first });
    post(store, sam, { room: "household", body: "Which hook?", replyTo: answer });
    post(store, nora, { room: "household", body: "Bins go out tonight." });
    const threads = threadsIn(messagesIn(store.graph as never, "household"));
    expect(threads.map((thread) => [thread.root.body, thread.replies.map((one) => one.body)])).toEqual([
      ["Who has the van keys?", ["On the hook.", "Which hook?"]],
      ["Bins go out tonight.", []],
    ]);
    expect(threads[0]!.lastAt).toBe(threads[0]!.replies.at(-1)!.at);
  });

  it("whose message is not served to its reader stands on its own", () => {
    const threads = threadsIn([{ id: "m2", kind: "message", room: "household", body: "Yes", author: "user:sam", at: "2026-11-26T10:00:01.000Z", replyTo: "m1" }]);
    expect(threads.map((thread) => thread.root.id)).toEqual(["m2"]);
  });

  it("is unread by thread until its own thread is read, not by the room read past it, and still counts on the bell", () => {
    const store = open();
    const first = post(store, nora, { room: "household", body: "Who has the van keys?" });
    post(store, sam, { room: "household", body: "Me", replyTo: first });
    post(store, sam, { room: "household", body: "@Nora Quinn by the door", replyTo: first });
    const graph = store.seenBy(nora).graph as never;
    const known = mentionablesOf(graph, store.schema);
    const thread = threadKey("household", undefined, first);
    const [opened, , last] = messagesIn(graph, "household");
    const before = unreadFor("user:nora", graph, { [roomKey("household")]: opened!.at }, known);
    expect(before).toMatchObject({ total: 2, mentions: 1, byRoom: { household: 2 }, byThread: { [thread]: 2 }, mentionsByThread: { [thread]: 1 }, mentionsByRoom: { household: 1 } });
    expect(unreadFor("user:nora", graph, { [roomKey("household")]: last!.at }, known).byThread).toEqual({ [thread]: 2 });
    const read = unreadFor("user:nora", graph, { [roomKey("household")]: opened!.at, [thread]: last!.at }, known);
    expect(read.total).toBe(0);
    expect(read.byThread).toEqual({});
  });

  it("is a tool an agent's seat is given, and the describer says how", () => {
    const post = app.mutations!.find((one) => one.name === "post-message")!;
    const shape = (post.input as unknown as { _zod: { def: { shape: Record<string, unknown> } } })._zod.def.shape;
    expect(Object.keys(shape)).toContain("replyTo");
    expect(describeApp(app as never)).toMatch(/replyTo/);
  });
});

describe("every conversation", () => {
  it("is listed newest first, rooms and record threads together, with what is unread there, and nothing a reader may not read", () => {
    const store = open();
    post(store, sam, { room: "household", body: "Who has the van keys?" });
    post(store, nora, { room: "keepers", body: "Budget is tight." });
    post(store, nora, { room: "task-talk", about: "task:van", body: "Saturday works." });
    const rooms = roomsOf(app);
    const forSam = conversationsOf(store.seenBy(sam).graph as never, { rooms, person: "user:sam", roles: ["member"] });
    expect(forSam.map((one) => [one.key, one.title, one.unread])).toEqual([
      ["task-talk@task:van", "Comments", 1],
      ["household", "Household", 0],
    ]);
    const forNora = conversationsOf(store.seenBy(nora).graph as never, { rooms, person: "user:nora", roles: ["keeper"] });
    expect(forNora.map((one) => one.key)).toEqual(["task-talk@task:van", "keepers", "household"]);
  });

  it("includes a room the app does not declare — one of the framework's own — titled by the lookup it is handed, else by its address word in words", () => {
    const graph = {
      nodesOfKind: () => [
        { id: "a1", kind: "message", room: "inline-ai", about: "task:van", body: "What is left?", author: "user:sam", at: "2026-11-26T10:00:01.000Z" },
        { id: "a2", kind: "message", room: "graview:better-ui", body: "Make it calmer", author: "user:sam", at: "2026-11-26T10:00:02.000Z" },
      ],
    };
    expect(conversationsOf(graph, { rooms: roomsOf(app) }).map((one) => [one.title, one.declared])).toEqual([
      ["Better UI", false],
      ["Inline AI", false],
    ]);
    expect(conversationsOf(graph, { titleOf: (room) => (room === "inline-ai" ? "Asked of AI" : undefined) }).map((one) => one.title)).toEqual(["Better UI", "Asked of AI"]);
    expect(roomWords("seat_turns")).toBe("Seat turns");
  });

  it("counts what is said about each record, for the badge on the record", () => {
    const store = open();
    post(store, sam, { room: "task-talk", about: "task:van", body: "One" });
    post(store, nora, { room: "task-talk", about: "task:van", body: "Two" });
    post(store, nora, { room: "household", body: "Not about a task" });
    expect([...talkAbout(store.graph as never)]).toEqual([["task:van", 2]]);
  });
});

describe("a snapshot", () => {
  it("keeps what was said, and a copy for strangers is made without it", () => {
    const store = open();
    post(store, sam, { room: "household", body: "Who has the van keys?" });
    const snapshot = store.snapshot();
    expect(snapshot.nodes.some((node) => node.kind === "message")).toBe(true);
    expect(withoutTalk(snapshot).nodes.some((node) => node.kind === "message")).toBe(false);
  });
});
