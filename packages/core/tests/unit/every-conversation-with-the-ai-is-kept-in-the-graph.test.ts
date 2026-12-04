import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, roomsOfSchema, Store, z, type AnySchema, type GraviewApp, type Principal } from "../../src/index.js";
import { checkApp, compileDocument, describeApp } from "../../src/check.js";
import { toDocument } from "../../src/document/index.js";
import { ASKS_ROOM, DESIGN_ROOM, frameworkRoomTitle, KEEP_AI_TURN, MESSAGE_KIND, messagesIn, SETTLE_AI_TURN, SHARE_CONVERSATION } from "../../src/rooms.js";
import { interactionsOf, interactionTurn, type AiInteraction } from "../../src/catalog.js";

/*
 * EVERY CONVERSATION WITH THE AI IS KEPT IN THE GRAPH (Graview HQ
 * feature:f-conversations-in-the-graph). An app need not declare a room:
 * what its people ask the inline AI, the seat and "Better UI", and what the
 * AI said back, are records of the framework's `message` kind in its own
 * rooms, each conversation seen only by whoever asked it until they share
 * it — and the interaction Activity draws is read back from those records.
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

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["editor"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["owner"] };
const vic: Principal = { kind: "human", id: "user:vic", name: "Vic", roles: ["viewer"] };
const samsAi: Principal = { kind: "agent", id: "ai", name: "Helper", onBehalfOf: sam };

const people = [
  { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["editor"], status: "active" },
  { id: "user:nora", kind: "user", label: "Nora", email: "nora@home.test", roles: ["owner"], status: "active" },
  { id: "user:vic", kind: "user", label: "Vic", email: "vic@home.test", roles: ["viewer"], status: "active" },
];

const plain = (): GraviewApp<AnySchema> => defineApp({ name: "plain", schema: createSchema([task]), mutations: [addTask] as never });
const staffed = (): GraviewApp<AnySchema> =>
  defineApp({
    name: "staffed",
    schema: createSchema([task, ...installation.kinds]),
    mutations: [addTask, ...installation.mutations] as never,
    policy: installation.withPolicy({ grants: [{ roles: ["owner", "editor"], mutations: "*" }], sees: [{ roles: "*", kinds: ["task", "user"] }] }),
  });

let clock = 0;
function open(app: GraviewApp<AnySchema>, nodes: readonly Record<string, unknown>[] = []) {
  clock = 0;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    ...(app.policy ? { policy: app.policy } : {}),
    now: () => `2026-11-29T09:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [{ id: "task:van", kind: "task", label: "Book the van" }, ...nodes] as never, edges: [] },
  });
}

const entry = (id: string, over: Partial<AiInteraction> = {}): AiInteraction => ({
  id,
  at: "2026-11-29T09:00:00.000Z",
  by: { kind: "human", id: "user:sam", name: "Sam" },
  target: { on: "record", id: "task:van" },
  targetLabel: "Book the van",
  ask: { kind: "ask", said: "When is the van booked?" },
  offered: [],
  outcome: "offered",
  answer: "It is not booked yet.",
  ...over,
});

describe("every app keeps its conversations with the AI", () => {
  it("is given the message kind and the framework's rooms without declaring a room", () => {
    const app = plain();
    expect(app.schema.kinds).toContain(MESSAGE_KIND);
    expect((app.mutations ?? []).map((act) => act.name)).toEqual(["add-task", KEEP_AI_TURN, SETTLE_AI_TURN, SHARE_CONVERSATION, "set-message-intent", "graview:set-request-status", "graview:hide-message"]);
    // No room of its own is drawn: the page's rooms are the ones the app declared.
    expect(roomsOfSchema(app.schema)).toBeUndefined();
    // The declaration given back is the author's.
    expect(Object.keys((toDocument(app).document as { kinds: Record<string, unknown> }).kinds)).toEqual(["task"]);
  });

  it("names its rooms in plain words", () => {
    expect(frameworkRoomTitle(ASKS_ROOM)).toBe("Questions to the AI");
    expect(frameworkRoomTitle(DESIGN_ROOM)).toBe("Design changes");
    expect(frameworkRoomTitle("household")).toBeUndefined();
  });

  it("keeps a finished turn as the asker's message and the AI's answer, a thread about what was asked", () => {
    const store = open(staffed(), people);
    const turn = interactionTurn(store, entry("ai-one"));
    expect(turn).toMatchObject({ name: KEEP_AI_TURN });
    store.apply(turn!, { author: samsAi });
    const [ask, answer] = messagesIn(store.graph, ASKS_ROOM, "task:van");
    expect(ask).toMatchObject({ author: "user:sam", authorName: "Sam", authorKind: "human", asker: "user:sam", body: "When is the van booked?", door: "menu" });
    expect(ask!.replyTo).toBeUndefined();
    expect(answer).toMatchObject({ authorKind: "agent", authorName: "Helper", asker: "user:sam", body: "It is not booked yet.", replyTo: ask!.id, interaction: "ai-one", outcome: "offered" });
  });

  it("goes on in the same thread: a follow-up is a reply to its opening message", () => {
    const store = open(staffed(), people);
    store.apply(interactionTurn(store, entry("ai-one"))!, { author: samsAi });
    store.apply(interactionTurn(store, entry("ai-two", { follows: "ai-one", ask: { kind: "ask", said: "Book it for Friday" }, answer: "Done." }))!, { author: samsAi });
    const said = messagesIn(store.graph, ASKS_ROOM, "task:van");
    expect(said.map((message) => message.body)).toEqual(["When is the van booked?", "It is not booked yet.", "Book it for Friday", "Done."]);
    expect(new Set(said.slice(1).map((message) => message.replyTo))).toEqual(new Set([said[0]!.id]));
  });

  it("settles what became of an interaction on the AI's message, and reads the interaction back from it", () => {
    const store = open(staffed(), people);
    store.apply(interactionTurn(store, entry("ai-one"))!, { author: samsAi });
    const settled = interactionTurn(store, entry("ai-one", { outcome: "accepted", accepted: ["fill:task:van:label"], batches: ["b-1"] }));
    expect(settled).toMatchObject({ name: SETTLE_AI_TURN });
    store.apply(settled!, { author: samsAi });
    const [back] = interactionsOf(store.seenBy(sam).graph);
    expect(back).toMatchObject({ id: "ai-one", outcome: "accepted", accepted: ["fill:task:van:label"], batches: ["b-1"], answer: "It is not booked yet." });
    expect(back!.thread).toBeDefined();
    // Nothing changed is nothing kept.
    expect(interactionTurn(store, entry("ai-one", { outcome: "accepted", accepted: ["fill:task:van:label"], batches: ["b-1"] }))).toBeUndefined();
  });

  it("keeps a Better UI conversation in the design room, about the app", () => {
    const store = open(staffed(), people);
    store.apply(interactionTurn(store, entry("ai-ui", { ask: { kind: "section", said: "Make “Tasks” better: bigger" }, target: { on: "lens", place: "tasks" }, answer: undefined, offered: [{ id: "draft", type: "panel", label: "A new design" }] }))!, { author: samsAi });
    const [ask, answer] = messagesIn(store.graph, DESIGN_ROOM);
    expect(ask).toMatchObject({ door: "better", body: "Make “Tasks” better: bigger" });
    expect(answer!.body).toMatch(/A new design/);
  });
});

describe("a conversation with the AI is private by default", () => {
  it("is seen by whoever asked it and nobody else, an owner included", () => {
    const store = open(staffed(), people);
    store.apply(interactionTurn(store, entry("ai-one"))!, { author: samsAi });
    expect(messagesIn(store.seenBy(sam).graph, ASKS_ROOM, "task:van")).toHaveLength(2);
    expect(messagesIn(store.seenBy(nora).graph, ASKS_ROOM, "task:van")).toHaveLength(0);
    expect(messagesIn(store.seenBy(vic).graph, ASKS_ROOM, "task:van")).toHaveLength(0);
    // And in an app that says nothing of who sees what.
    const open2 = open(plain());
    open2.apply(interactionTurn(open2, entry("ai-one"))!, { author: samsAi });
    expect(messagesIn(open2.seenBy(sam).graph, ASKS_ROOM, "task:van")).toHaveLength(2);
    expect(messagesIn(open2.seenBy(nora).graph, ASKS_ROOM, "task:van")).toHaveLength(0);
    // Every other record is seen as before.
    expect(open2.seenBy(nora).graph.getNode("task:van")).toBeDefined();
  });

  it("is shared with the app's editors or everybody by its asker, and only by them", () => {
    const store = open(staffed(), people);
    store.apply(interactionTurn(store, entry("ai-one"))!, { author: samsAi });
    const [opener] = messagesIn(store.graph, ASKS_ROOM, "task:van");
    expect(() => store.apply({ name: SHARE_CONVERSATION, args: { id: opener!.id, with: "everyone" } }, { author: nora })).toThrow();
    store.apply({ name: SHARE_CONVERSATION, args: { id: opener!.id, with: "editors" } }, { author: sam });
    expect(messagesIn(store.seenBy(nora).graph, ASKS_ROOM, "task:van")).toHaveLength(2);
    expect(messagesIn(store.seenBy(vic).graph, ASKS_ROOM, "task:van")).toHaveLength(0);
    // A reply after it was shared is shared with it.
    store.apply(interactionTurn(store, entry("ai-two", { follows: "ai-one", ask: { kind: "ask", said: "And after?" }, answer: "Nothing." }))!, { author: samsAi });
    expect(messagesIn(store.seenBy(nora).graph, ASKS_ROOM, "task:van")).toHaveLength(4);
    store.apply({ name: SHARE_CONVERSATION, args: { id: opener!.id, with: "everyone" } }, { author: sam });
    expect(messagesIn(store.seenBy(vic).graph, ASKS_ROOM, "task:van")).toHaveLength(4);
    store.apply({ name: SHARE_CONVERSATION, args: { id: opener!.id, with: "nobody" } }, { author: sam });
    expect(messagesIn(store.seenBy(vic).graph, ASKS_ROOM, "task:van")).toHaveLength(0);
    expect(messagesIn(store.seenBy(sam).graph, ASKS_ROOM, "task:van")).toHaveLength(4);
  });

  it("goes on only for whoever asked it", () => {
    const store = open(staffed(), people);
    store.apply(interactionTurn(store, entry("ai-one"))!, { author: samsAi });
    const [opener] = messagesIn(store.graph, ASKS_ROOM, "task:van");
    expect(() => store.apply({ name: KEEP_AI_TURN, args: { room: ASKS_ROOM, ask: "mine now", answer: "no", follows: opener!.id } }, { author: { kind: "agent", id: "ai", onBehalfOf: nora } })).toThrow();
  });
});

describe("what the AI said is the AI's", () => {
  it("is kept by the app's AI acting for somebody, never by a person or nobody", () => {
    const store = open(staffed(), people);
    const turn = interactionTurn(store, entry("ai-one"))!;
    expect(() => store.apply(turn, { author: sam })).toThrow(/kept by the app's AI/);
    expect(() => store.apply(turn, { author: { kind: "agent", id: "ai", onBehalfOf: { kind: "human" } } })).toThrow();
    expect(messagesIn(store.graph, ASKS_ROOM, "task:van")).toHaveLength(0);
  });

  it("shared, is seen only by whoever may see what it is about", () => {
    const secret = defineNode("secret", { fields: z.object({ label: z.string() }), plural: "Secrets" });
    const app = defineApp({
      name: "kept",
      schema: createSchema([task, secret, ...installation.kinds]),
      mutations: [addTask, ...installation.mutations] as never,
      policy: installation.withPolicy({ grants: [{ roles: ["owner", "editor"], mutations: "*" }], sees: [{ roles: "*", kinds: ["task", "user"] }, { roles: ["editor"], kinds: ["secret"] }] }),
    });
    const store = open(app, [...people, { id: "secret:s", kind: "secret", label: "The plan" }]);
    store.apply(interactionTurn(store, entry("ai-s", { target: { on: "record", id: "secret:s" }, targetLabel: "The plan" }))!, { author: samsAi });
    const [opener] = messagesIn(store.graph, ASKS_ROOM, "secret:s");
    store.apply({ name: SHARE_CONVERSATION, args: { id: opener!.id, with: "everyone" } }, { author: sam });
    expect(messagesIn(store.seenBy(vic).graph, ASKS_ROOM, "secret:s")).toHaveLength(0);
    expect(messagesIn(store.seenBy(sam).graph, ASKS_ROOM, "secret:s")).toHaveLength(2);
  });
});

describe("an AI turn's outcome is recorded only for whoever asked", () => {
  const norasAi: Principal = { kind: "agent", id: "ai", name: "Helper", onBehalfOf: nora };

  it("is settled only by the AI acting for the asker", () => {
    const store = open(staffed(), people);
    store.apply(interactionTurn(store, entry("ai-one"))!, { author: samsAi });
    const [, answer] = messagesIn(store.graph, ASKS_ROOM, "task:van");
    expect(() => store.apply({ name: SETTLE_AI_TURN, args: { id: answer!.id, outcome: "dismissed" } }, { author: norasAi })).toThrow();
    expect(store.graph.getNode(answer!.id)).toMatchObject({ outcome: "offered" });
    store.apply({ name: SETTLE_AI_TURN, args: { id: answer!.id, outcome: "accepted" } }, { author: samsAi });
    expect(store.graph.getNode(answer!.id)).toMatchObject({ outcome: "accepted" });
  });

  it("keeps an interaction once, for its own asker, and never in another person's name", () => {
    const store = open(staffed(), people);
    store.apply(interactionTurn(store, entry("ai-one"))!, { author: samsAi });
    // The same interaction kept again, for somebody else and shared with everybody, never stands in for the asker's own.
    store.apply({ name: KEEP_AI_TURN, args: { room: ASKS_ROOM, about: "task:van", ask: "Other", answer: "Other", interaction: "ai-one", entry: JSON.stringify(entry("ai-one", { by: { kind: "human", id: "user:nora", name: "Nora" }, answer: "Other" })) } }, { author: norasAi });
    const norasOpener = messagesIn(store.seenBy(nora).graph, ASKS_ROOM, "task:van").find((one) => one.asker === "user:nora" && one.replyTo === undefined);
    store.apply({ name: SHARE_CONVERSATION, args: { id: norasOpener!.id, with: "everyone" } }, { author: nora });
    expect(messagesIn(store.seenBy(sam).graph, ASKS_ROOM, "task:van")).toHaveLength(4);
    expect(interactionsOf(store.seenBy(sam).graph).map((one) => [one.id, one.by.id, one.answer])).toEqual([["ai-one", "user:sam", "It is not booked yet."]]);
    const settle = interactionTurn(store.seenBy(sam), entry("ai-one", { outcome: "accepted" }));
    expect(settle).toMatchObject({ name: SETTLE_AI_TURN });
    store.apply(settle!, { author: samsAi });
    expect(interactionsOf(store.seenBy(sam).graph)[0]).toMatchObject({ by: { id: "user:sam" }, outcome: "accepted" });
    // Kept again by the same asker, it is refused: what became of it is settled instead.
    expect(() => store.apply(interactionTurn({ graph: { nodesOfKind: () => [] } as never, schema: store.schema }, entry("ai-one"))!, { author: samsAi })).toThrow(/already kept/);
    // An entry that names a person other than the one the AI acts for is refused, kept or settled.
    const named = interactionTurn(store, entry("ai-two", { by: { kind: "human", id: "user:sam", name: "Sam" } }))!;
    expect(() => store.apply(named, { author: norasAi })).toThrow(/whoever asked/);
    const answer = messagesIn(store.graph, ASKS_ROOM, "task:van").find((one) => one.asker === "user:sam" && one.authorKind === "agent");
    expect(() => store.apply({ name: SETTLE_AI_TURN, args: { id: answer!.id, entry: JSON.stringify(entry("ai-one", { by: { kind: "human", id: "user:nora", name: "Nora" } })) } }, { author: samsAi })).toThrow(/whoever asked/);
  });
});

describe("the checker and describe say the framework's rooms", () => {
  it("refuses a room an app names like one of them", () => {
    const app = defineApp({ name: "talky", schema: createSchema([task]), mutations: [addTask] as never, rooms: { "~asks": { title: "Mine" } } });
    expect(checkApp(app).findings.map((finding) => finding.code)).toContain("room-id-reserved");
  });

  it("warns of an app's own message kind, which leaves its conversations on the page", () => {
    const message = defineNode("message", { fields: z.object({ label: z.string() }), plural: "Messages" });
    const app = defineApp({ name: "mail", schema: createSchema([message]), mutations: [] });
    expect(app.schema.definitions).toHaveLength(1);
    expect(checkApp(app).findings.find((finding) => finding.code === "ai-room-kind-taken")?.severity).toBe("warning");
  });

  it("is said by describe, and a plain app is judged as it was declared", () => {
    expect(describeApp(plain())).toMatch(/## Where its conversations with the AI are kept\n {2}~asks — "Questions to the AI"[\s\S]*~design — "Design changes"[\s\S]*seen only by whoever asked it/);
    expect(describeApp(plain())).toMatch(/^plain — 1 kinds, /);
    expect(checkApp(plain()).findings.filter((finding) => finding.severity === "error")).toEqual([]);
  });

  it("folds into a compiled document as into a declared app", () => {
    const compiled = compileDocument(JSON.parse(readFileSync(new URL("../document/fixtures/vendors.gdd.json", import.meta.url), "utf8")));
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;
    expect(compiled.app.schema.kinds).toContain(MESSAGE_KIND);
    expect(compiled.findings.filter((finding) => finding.severity === "error")).toEqual([]);
  });
});
