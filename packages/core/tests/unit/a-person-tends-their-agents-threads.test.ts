import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, Store, z, type AnySchema, type Principal } from "../../src/index.js";
import { ARCHIVE_THREAD, isThreadArchived, mayEdit, mayRemove, mayResolve, messagesIn, roomsOf, talkSeatOf, UNARCHIVE_THREAD, unreadFor, type MessageRecord } from "../../src/rooms.js";

/*
 * A PERSON TENDS WHAT THEIR OWN AGENT SAID (Graview HQ
 * feature:f-person-tends-their-agents-threads). The host says whom an agent
 * acts for (`onBehalfOf`); its posts keep that person (`onBehalfOf`), and
 * that person may resolve, archive and remove them as the agent could — in a
 * room they do not moderate — but never rewrite them. Anybody else's agent
 * stays theirs, and a visitor or a person on a link gains nothing.
 */

const installation = declareInstallation({ roles: ["member"], admin: "member" });
const note = defineNode("note", { fields: z.object({ label: z.string() }) });
const app = defineApp({ name: "hq", schema: createSchema([note, ...installation.kinds]), mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["member"], mutations: "*" }] }), rooms: { comments: { title: "Comments", moderate: [] as never } } });
const nick: Principal = { kind: "human", id: "user:nick", name: "Nick", roles: ["member"] };
const ann: Principal = { kind: "human", id: "user:ann", name: "Ann", roles: ["member"] };
const nicksAgent: Principal = { kind: "agent", id: "agent:claude-code:nick", name: "Claude Code", roles: ["member"], onBehalfOf: nick };
const annsAgent: Principal = { kind: "agent", id: "agent:claude-code:ann", name: "Claude Code", roles: ["member"], onBehalfOf: ann };
const linkVisitor: Principal = { kind: "human", id: "user:nick", name: "Nick", roles: ["member"], linkVisitor: true };

let clock = 0;
function open() {
  clock = 0;
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => `2026-12-16T10:00:${String(clock++).padStart(2, "0")}.000Z`, snapshot: { nodes: [], edges: [] } });
}
const post = (store: Store<AnySchema>, who: Principal, body: string, replyTo?: string) => store.apply({ name: "post-message", args: { room: "comments", body, ...(replyTo ? { replyTo } : {}) } }, { author: who });
const said = (store: Store<AnySchema>) => messagesIn(store.graph as never, "comments") as MessageRecord[];
const room = roomsOf(app).find((one) => one.id === "comments");

describe("a person and their agent's thread", () => {
  it("keeps whom an agent said it for, as the host said it", () => {
    const store = open();
    post(store, nicksAgent, "Framework picked it up.");
    expect(said(store)[0]).toMatchObject({ author: "agent:claude-code:nick", authorKind: "agent", onBehalfOf: "user:nick", forName: "Nick" });
  });

  it("is theirs to resolve, archive and remove in a room they do not moderate, never to edit", () => {
    const store = open();
    post(store, nicksAgent, "Framework picked it up.");
    const opener = said(store)[0]!;
    post(store, nicksAgent, "Built, PR open.", opener.id);
    const reply = said(store)[1]!;
    expect([mayResolve(room, opener, talkSeatOf(nick)), mayRemove(room, reply, talkSeatOf(nick)), mayEdit(reply, talkSeatOf(nick))]).toEqual([true, true, false]);
    store.apply({ name: "graview:resolve-thread", args: { id: opener.id } }, { author: nick });
    store.apply({ name: "graview:reopen-thread", args: { id: opener.id } }, { author: nick });
    const archived = store.apply({ name: ARCHIVE_THREAD, args: { id: opener.id } }, { author: nick });
    expect(isThreadArchived(said(store)[0]!)).toBe(true);
    expect(said(store)[0]!.archivedBy).toBe("user:nick");
    // Set aside, whole: every message kept, and out of what is unread.
    expect(said(store).map((one) => one.body)).toEqual(["Framework picked it up.", "Built, PR open."]);
    expect(unreadFor("user:ann", store.graph as never, {}).total).toBe(0);
    store.undo((archived as unknown as { batch: string }).batch, { author: nick });
    expect(isThreadArchived(said(store)[0]!)).toBe(false);
    store.apply({ name: ARCHIVE_THREAD, args: { id: opener.id } }, { author: nick });
    store.apply({ name: UNARCHIVE_THREAD, args: { id: opener.id } }, { author: nick });
    expect(isThreadArchived(said(store)[0]!)).toBe(false);
    store.apply({ name: "remove-message", args: { id: reply.id } }, { author: nick });
    expect(said(store)[1]).toMatchObject({ removed: true, body: "" });
    expect(() => store.apply({ name: "edit-message", args: { id: opener.id, body: "Nick says otherwise." } }, { author: nick })).toThrow(/Only whoever said it may edit/);
  });

  it("leaves another person's agent theirs, and gives a person on a link or another agent nothing", () => {
    const store = open();
    post(store, annsAgent, "Cloud took it on staging.");
    const opener = said(store)[0]!;
    expect([mayResolve(room, opener, talkSeatOf(nick)), mayRemove(room, opener, talkSeatOf(nick))]).toEqual([false, false]);
    expect(() => store.apply({ name: ARCHIVE_THREAD, args: { id: opener.id } }, { author: nick })).toThrow(/Only whoever began the thread/);
    expect(() => store.apply({ name: "graview:resolve-thread", args: { id: opener.id } }, { author: nick })).toThrow(/Only whoever began the thread/);
    expect(() => store.apply({ name: "remove-message", args: { id: opener.id } }, { author: nick })).toThrow(/Only whoever said it/);
    post(store, nicksAgent, "Mine.");
    const mine = said(store)[1]!;
    expect([mayRemove(room, mine, talkSeatOf(linkVisitor)), mayResolve(room, mine, talkSeatOf(annsAgent))]).toEqual([false, false]);
    expect(() => store.apply({ name: ARCHIVE_THREAD, args: { id: mine.id } }, { author: annsAgent })).toThrow(/Only whoever began the thread/);
  });
});
