import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, roomsOfSchema, Store, z, type AnySchema, type Principal } from "../../src/index.js";
import { ASKS_ROOM, conversationsOf, editorRolesOf, mayReadShared, messagesIn, SHARE_CONVERSATION, talkSeatOf, talkSeenBy, threadsTouching, unreadFor } from "../../src/rooms.js";
import { interactionsOf, interactionTurn, type AiInteraction } from "../../src/catalog.js";

/*
 * A CONVERSATION SHARED WITH THE APP'S EDITORS IS READ BY ITS MEMBERS WHO
 * HOLD AN EDITOR ROLE (Graview HQ
 * feature:f-ai-conversation-shared-with-editors-is-members-only). Somebody
 * signed in on a shared link who has not joined the app
 * (`Principal.linkVisitor`) is not one of them, whatever role the link
 * gives, as Talk already holds. Whoever asked it reads it as before, and a
 * member holding the same role reads it as before; one shared with
 * everybody is read by everybody.
 */

const installation = declareInstallation({ roles: ["owner", "editor", "viewer"], admin: "owner" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label } as never);
  },
});
const app = defineApp({
  name: "staffed",
  schema: createSchema([task, ...installation.kinds]),
  mutations: [addTask, ...installation.mutations] as never,
  policy: installation.withPolicy({ grants: [{ roles: ["owner", "editor"], mutations: "*" }], sees: [{ roles: "*", kinds: ["task", "user"] }] }),
});

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["editor"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["owner"] };
const vic: Principal = { kind: "human", id: "user:vic", name: "Vic", roles: ["viewer"] };
/** On a link whose role is the editors', and not a member. */
const otto: Principal = { kind: "human", id: "user:otto", name: "Otto", roles: ["editor"], linkVisitor: true };
const agentForOtto: Principal = { kind: "agent", id: "claude", roles: ["editor"], onBehalfOf: otto };
/** The same person, once they have joined with the same role. */
const ottoJoined: Principal = { kind: "human", id: "user:otto", name: "Otto", roles: ["editor"] };
/** Whoever asked it, on a link and not a member. */
const samOnALink: Principal = { ...sam, linkVisitor: true };
const samsAi: Principal = { kind: "agent", id: "ai", name: "Helper", onBehalfOf: sam };

const entry = (id: string, over: Partial<AiInteraction> = {}): AiInteraction => ({
  id,
  at: "2026-12-04T09:00:00.000Z",
  by: { kind: "human", id: "user:sam", name: "Sam" },
  target: { on: "record", id: "task:van" },
  targetLabel: "Book the van",
  ask: { kind: "ask", said: "When is the van booked?" },
  offered: [],
  outcome: "offered",
  answer: "It is not booked yet.",
  ...over,
});

/** Sam asks the AI about the van, and shares the conversation with the app's editors. */
function shared(with_: "editors" | "everyone" = "editors") {
  let clock = 0;
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => `2026-12-04T09:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [{ id: "task:van", kind: "task", label: "Book the van" }] as never, edges: [] },
  });
  store.apply(interactionTurn(store, entry("ai-one"))!, { author: samsAi });
  const [opener] = messagesIn(store.graph, ASKS_ROOM, "task:van");
  store.apply({ name: SHARE_CONVERSATION, args: { id: opener!.id, with: with_ } }, { author: sam });
  return store;
}

const said = (graph: unknown) => messagesIn(graph as never, ASKS_ROOM, "task:van").map((one) => one.body);
const onThePage = (store: Store<AnySchema>, reader: Principal) => talkSeenBy(store.graph as never, roomsOfSchema(store.schema), reader, editorRolesOf(store.policy));

describe("a conversation with the AI shared with the app's editors", () => {
  it("is served to a member holding an editor role, and to whoever asked it", () => {
    const store = shared();
    expect(said(store.seenBy(nora).graph)).toHaveLength(2);
    expect(said(store.seenBy(ottoJoined).graph)).toHaveLength(2);
    expect(said(store.seenBy(sam).graph)).toHaveLength(2);
    expect(said(store.seenBy(samOnALink).graph)).toHaveLength(2);
    expect(said(store.seenBy(vic).graph)).toHaveLength(0);
  });

  it("is not served to a person on a link who is not a member, whatever the link's role", () => {
    const store = shared();
    expect(said(store.seenBy(otto).graph)).toHaveLength(0);
    expect(said(store.seenBy(agentForOtto).graph)).toHaveLength(0);
    // An account is served as a person on a link whenever it is on a link.
    expect(said(store.seenBy(ottoJoined).graph)).toHaveLength(2);
    expect(said(store.seenBy(otto).graph)).toHaveLength(0);
    // Activity, the list of conversations and what is unread, read from the graph the store serves them.
    expect(interactionsOf(store.seenBy(otto).graph as never)).toHaveLength(0);
    expect(interactionsOf(store.seenBy(ottoJoined).graph as never)).toHaveLength(1);
    expect(conversationsOf(store.seenBy(otto).graph as never, { person: otto.id! })).toHaveLength(0);
    expect(unreadFor(otto.id, store.seenBy(otto).graph as never, {}).total).toBe(0);
  });

  it("is not shown to a person on a link on a page handed the whole graph", () => {
    const store = shared();
    const editors = editorRolesOf(store.policy);
    expect(said(onThePage(store, otto))).toHaveLength(0);
    expect(said(onThePage(store, agentForOtto))).toHaveLength(0);
    expect(said(onThePage(store, ottoJoined))).toHaveLength(2);
    expect(said(onThePage(store, nora))).toHaveLength(2);
    expect(said(onThePage(store, samOnALink))).toHaveLength(2);
    expect(said(onThePage(store, vic))).toHaveLength(0);
    const [opener] = messagesIn(store.graph, ASKS_ROOM, "task:van");
    expect(mayReadShared(opener!, otto, editors)).toBe(false);
    expect(mayReadShared(opener!, talkSeatOf(otto), editors)).toBe(false);
    expect(mayReadShared(opener!, ottoJoined, editors)).toBe(true);
    expect(mayReadShared(opener!, samOnALink, editors)).toBe(true);
    expect(conversationsOf(onThePage(store, otto) as never, { person: otto.id! })).toHaveLength(0);
    expect(conversationsOf(onThePage(store, ottoJoined) as never, { person: ottoJoined.id! })).toHaveLength(1);
  });

  it("is not in Activity for a person on a link on a page handed the whole graph", () => {
    const store = shared();
    expect(interactionsOf(store.graph as never, { principal: otto, policy: store.policy })).toHaveLength(0);
    expect(interactionsOf(store.graph as never, { principal: vic, policy: store.policy })).toHaveLength(0);
    expect(interactionsOf(store.graph as never, { principal: ottoJoined, policy: store.policy })).toHaveLength(1);
    expect(interactionsOf(store.graph as never, { principal: samOnALink, policy: store.policy })).toHaveLength(1);
  });

  it("is read by an agent with the roles it acts with, bounded by its person's", () => {
    const store = shared();
    const agentForVic: Principal = { kind: "agent", id: "claude", roles: ["editor"], onBehalfOf: vic };
    expect(said(store.seenBy(agentForVic).graph)).toHaveLength(0);
    expect(said(onThePage(store, agentForVic))).toHaveLength(0);
    expect(said(onThePage(store, { kind: "agent", id: "claude", roles: ["editor"], onBehalfOf: ottoJoined }))).toHaveLength(2);
  });

  it("lights nothing on a record for a person on a link", () => {
    const store = shared();
    expect(threadsTouching(store, "task:van", otto)).toHaveLength(0);
    expect(threadsTouching(store, "task:van", ottoJoined).length).toBeGreaterThan(0);
  });
});

describe("a conversation with the AI shared with everybody", () => {
  it("is read by a person on a link as before", () => {
    const store = shared("everyone");
    expect(said(store.seenBy(otto).graph)).toHaveLength(2);
    expect(said(onThePage(store, otto))).toHaveLength(2);
    expect(said(store.seenBy(vic).graph)).toHaveLength(2);
  });
});
