import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { checkApp } from "../../src/check.js";
import { mayResolve, messagesIn, REOPEN_THREAD, RESOLVE_THREAD, roomsOf, threadsTouching, unreadFor, type MessageRecord } from "../../src/rooms.js";

/*
 * A PERSON RESOLVES A THREAD, AND A REPLY REOPENS IT (Graview HQ
 * feature:f-resolve-a-chat-thread). A thread is an opening message and its
 * replies; resolving it keeps when and by whom on the opener, folds it out of
 * the unread count, and deletes nothing. Its opener's author or a role the
 * room lets moderate may; anybody else is refused. A new reply reopens it in
 * the same change. A request to the owners keeps its own status, and is not
 * resolved.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const ada: Principal = { kind: "human", id: "user:ada", name: "Ada", roles: ["member"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["keeper"] };

const people = [
  { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["member"], status: "active" },
  { id: "user:ada", kind: "user", label: "Ada", email: "ada@home.test", roles: ["member"], status: "active" },
  { id: "user:nora", kind: "user", label: "Nora", email: "nora@home.test", roles: ["keeper"], status: "active" },
];

const rooms = {
  household: { title: "Household", moderate: ["keeper"] },
  "task-talk": { title: "Comments", about: "task" },
  owners: { title: "To the owners", to: "owners" as const },
};

function household(mutations: readonly unknown[] = []) {
  return defineApp({ name: "household", schema, mutations: [...mutations, ...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper", "member"], mutations: "*" }] }), rooms }) as GraviewApp<AnySchema>;
}

function open(app = household()) {
  let clock = 0;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-11T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [...people, { id: "task:van", kind: "task", label: "Book the van" }], edges: [] } as never,
  });
}

const post = (store: Store<AnySchema>, who: Principal, args: Record<string, unknown>) => store.apply({ name: "post-message", args }, { author: who });
const message = (store: Store<AnySchema>, body: string) => store.graph.nodesOfKind("message" as never).find((one) => (one as unknown as MessageRecord).body === body) as unknown as MessageRecord;

/** Sam opens a thread in the household room and Ada answers it. */
function aThread() {
  const store = open();
  post(store, sam, { room: "household", body: "Who has the van keys?" });
  const opener = message(store, "Who has the van keys?");
  post(store, ada, { room: "household", body: "On the hook.", replyTo: opener.id });
  return { store, opener: opener.id, reply: message(store, "On the hook.").id };
}

describe("resolving a thread", () => {
  it("is its opener's author's: kept on the opener with when and by whom, and reopened again", () => {
    const { store, opener, reply } = aThread();
    // Named from any message of the thread, it is kept on the message the thread began with.
    store.apply({ name: RESOLVE_THREAD, args: { id: reply } }, { author: sam });
    const resolved = message(store, "Who has the van keys?");
    expect(resolved.resolvedAt).toMatch(/^2026-12-11T10:00:\d\d\.000Z$/);
    expect(resolved.resolvedBy).toBe("user:sam");
    expect(message(store, "On the hook.").resolvedAt).toBeUndefined();
    store.apply({ name: REOPEN_THREAD, args: { id: opener } }, { author: sam });
    expect(message(store, "Who has the van keys?").resolvedAt).toBeUndefined();
    expect(message(store, "Who has the van keys?").resolvedBy).toBeUndefined();
  });

  it("is a moderator's too: a role the room lets moderate resolves and reopens anybody's thread", () => {
    const { store, opener } = aThread();
    store.apply({ name: RESOLVE_THREAD, args: { id: opener } }, { author: nora });
    expect(message(store, "Who has the van keys?").resolvedBy).toBe("user:nora");
    store.apply({ name: REOPEN_THREAD, args: { id: opener } }, { author: nora });
    expect(message(store, "Who has the van keys?").resolvedAt).toBeUndefined();
  });

  it("is refused to another member, even one who replied, and where the room names no moderator", () => {
    const { store, opener } = aThread();
    expect(() => store.apply({ name: RESOLVE_THREAD, args: { id: opener } }, { author: ada })).toThrow(/Only whoever began the thread, or a keeper, may resolve or reopen it/);
    post(store, sam, { room: "task-talk", about: "task:van", body: "Saturday?" });
    expect(() => store.apply({ name: RESOLVE_THREAD, args: { id: message(store, "Saturday?").id } }, { author: nora })).toThrow(/Only whoever began the thread may resolve or reopen it/);
    expect(message(store, "Who has the van keys?").resolvedAt).toBeUndefined();
    // And the page draws Resolve to the same seats the act admits.
    const room = roomsOf({ rooms }).find((one) => one.id === "household");
    const opened = message(store, "Who has the van keys?");
    expect(mayResolve(room, opened, { id: "user:sam", roles: ["member"] })).toBe(true);
    expect(mayResolve(room, opened, { id: "user:nora", roles: ["keeper"] })).toBe(true);
    expect(mayResolve(room, opened, { id: "user:ada", roles: ["member"] })).toBe(false);
  });

  it("is not offered for a request to the owners, whose status is its state", () => {
    const store = open();
    post(store, sam, { room: "owners", body: "Please add a garage list." });
    const request = message(store, "Please add a garage list.");
    expect(() => store.apply({ name: RESOLVE_THREAD, args: { id: request.id } }, { author: sam })).toThrow(/A request says where it stands instead/);
    expect(mayResolve(roomsOf({ rooms }).find((one) => one.id === "owners"), request, { id: "user:sam", roles: ["member"] })).toBe(false);
  });

  it("is reopened by a new reply, in the same change as the reply", () => {
    const { store, opener } = aThread();
    store.apply({ name: RESOLVE_THREAD, args: { id: opener } }, { author: sam });
    const when = message(store, "Who has the van keys?").resolvedAt;
    const said = post(store, nora, { room: "household", body: "They moved to the drawer.", replyTo: opener });
    expect(message(store, "Who has the van keys?").resolvedAt).toBeUndefined();
    // One batch: taking the reply back folds the thread away again.
    store.undo(said.batch, { author: nora });
    expect(message(store, "They moved to the drawer.")).toBeUndefined();
    expect(message(store, "Who has the van keys?").resolvedAt).toBe(when);
  });

  it("leaves the unread count, and comes back to it reopened", () => {
    const { store, opener } = aThread();
    expect(unreadFor("user:nora", store.seenBy(nora).graph as never, {}).total).toBe(2);
    store.apply({ name: RESOLVE_THREAD, args: { id: opener } }, { author: sam });
    const unread = unreadFor("user:nora", store.seenBy(nora).graph as never, {});
    expect(unread.total).toBe(0);
    expect(unread.byRoom["household"]).toBeUndefined();
    store.apply({ name: REOPEN_THREAD, args: { id: opener } }, { author: sam });
    expect(unreadFor("user:nora", store.seenBy(nora).graph as never, {}).total).toBe(2);
  });

  it("deletes nothing: its messages are still read in the room, and still found on the record they name", () => {
    const store = open();
    post(store, sam, { room: "task-talk", about: "task:van", body: "Who is booking it?" });
    const opener = message(store, "Who is booking it?");
    store.apply({ name: RESOLVE_THREAD, args: { id: opener.id } }, { author: sam });
    expect(messagesIn(store.seenBy(ada).graph as never, "task-talk", "task:van").map((one) => one.body)).toEqual(["Who is booking it?"]);
    expect(threadsTouching(store as never, "task:van", ada).map((one) => one.root)).toEqual([opener.id]);
  });

  it("is taken back by undo", () => {
    const { store, opener } = aThread();
    const done = store.apply({ name: RESOLVE_THREAD, args: { id: opener } }, { author: sam });
    expect(message(store, "Who has the van keys?").resolvedAt).toBeDefined();
    store.undo(done.batch, { author: sam });
    expect(message(store, "Who has the van keys?").resolvedAt).toBeUndefined();
  });
});

describe("an app's own act named like the framework's thread acts", () => {
  const ownResolve = defineMutation("resolve-thread", {
    title: "Resolve the task",
    subject: { kinds: ["task"], arg: "id" },
    writes: ["label"],
    input: z.object({ id: z.string() }),
    apply(ctx, args) {
      ctx.patchNode(args.id, { label: "Resolved" } as never);
    },
  });
  const ownReopen = defineMutation("reopen-thread", {
    title: "Reopen the task",
    subject: { kinds: ["task"], arg: "id" },
    writes: ["label"],
    input: z.object({ id: z.string() }),
    apply(ctx, args) {
      ctx.patchNode(args.id, { label: "Open again" } as never);
    },
  });

  it("compiles beside rooms, and runs as the app's own while Talk's run under the framework's names", () => {
    const app = household([ownResolve, ownReopen]);
    expect(checkApp(app).findings.filter((finding) => finding.severity === "error").map((finding) => finding.code)).toEqual([]);
    const store = open(app);
    store.apply({ name: "resolve-thread", args: { id: "task:van" } }, { author: sam });
    expect((store.graph.getNode("task:van") as unknown as { label: string }).label).toBe("Resolved");
    post(store, sam, { room: "household", body: "Who has the van keys?" });
    store.apply({ name: RESOLVE_THREAD, args: { id: message(store, "Who has the van keys?").id } }, { author: sam });
    expect(message(store, "Who has the van keys?").resolvedAt).toBeDefined();
    store.apply({ name: "reopen-thread", args: { id: "task:van" } }, { author: sam });
    expect((store.graph.getNode("task:van") as unknown as { label: string }).label).toBe("Open again");
    expect(message(store, "Who has the van keys?").resolvedAt).toBeDefined();
  });
});
