import { beforeAll, describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, memorySubscriptions, Store, z, type AnySchema, type Principal, type SubscriptionMatch } from "../../src/index.js";
import { watchSubscriptions } from "../../src/subscriptions.js";
import { guessIntent, INTENT_LABELS, INTENTS, intentFor, messagesIn, threadKey, threadsTouching, threadTouchpoints, touchpointsOf, type MessageRecord, readTalk } from "../../src/rooms.js";

// A message's readers are fetched as somebody says one (`readTalk`): here, before the first is said.
beforeAll(() => readTalk());

/*
 * EACH MESSAGE SAYS WHAT IT IS AND WHAT IT TOUCHED (Graview HQ
 * feature:f-talk-to-the-app). A message carries an intent — the app's own
 * guess when it is said, switched in one tap by its author — and the
 * records it names; a thread's touchpoints are the union of its messages',
 * the AI's answers adding what their batches changed. A seat is never
 * told of a record it may not see.
 */

const installation = declareInstallation({ roles: ["keeper", "member", "guest"], admin: "keeper" });
const creature = defineNode("creature", { fields: z.object({ name: z.string().min(1), seen: z.boolean().optional(), secret: z.boolean().optional() }), plural: "Creatures", label: (node: { name: string }) => node.name });
const schema = createSchema([creature, ...installation.kinds]);
const markSeen = defineMutation("mark-seen", {
  title: "Mark it as seen",
  subject: { kinds: ["creature"], arg: "id" },
  writes: ["seen"],
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { seen: true });
  },
});
const policy = installation.withPolicy({
  grants: [{ roles: ["member", "guest"], mutations: ["mark-seen"] }, { roles: ["keeper"], mutations: "*" }],
  // Guests never see a secret creature.
  sees: [{ roles: ["keeper", "member"], kinds: ["creature", "user", "invitation"] }, { roles: ["guest"], kinds: ["creature"], where: { field: "secret", is: [false] } }, { roles: ["guest"], kinds: ["user", "invitation"] }],
});
const app = defineApp({ name: "dinos", schema, mutations: [markSeen, ...installation.mutations] as never, policy });

const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const gus: Principal = { kind: "human", id: "user:gus", name: "Gus", roles: ["guest"] };
const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["keeper"] };
const bot: Principal = { kind: "agent", id: "agent:helper", name: "Helper", roles: ["member"] };
const ai: Principal = { kind: "agent", name: "AI", roles: ["member"], onBehalfOf: sam };

const nodes = [
  { id: "user:sam", kind: "user", label: "Sam", email: "sam@x.test", roles: ["member"], status: "active" },
  { id: "user:gus", kind: "user", label: "Gus", email: "gus@x.test", roles: ["guest"], status: "active" },
  { id: "user:nora", kind: "user", label: "Nora", email: "nora@x.test", roles: ["keeper"], status: "active" },
  { id: "rex", kind: "creature", name: "T. rex", secret: false },
  { id: "raptor", kind: "creature", name: "Velociraptor", secret: false },
  { id: "hidden", kind: "creature", name: "Nessie", secret: true },
];

function open() {
  let clock = 0;
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, talk: true, now: () => `2026-12-01T10:00:${String(clock++).padStart(2, "0")}.000Z`, snapshot: { nodes, edges: [] } as never });
}
const post = (store: Store<AnySchema>, who: Principal, args: Record<string, unknown>) => store.apply({ name: "post-message", args }, { author: who });
const last = (store: Store<AnySchema>, room: string, about?: string): MessageRecord => messagesIn(store.graph as never, room, about).at(-1)!;
const acts = [{ name: "mark-seen", title: "Mark it as seen" }];

describe("the app's own guess at what a message is", () => {
  it.each([
    ["How many creatures are from the Jurassic?", "answer"],
    ["Mark the T. rex as seen", "act"],
    ["I wish this had a field for where it was found", "change"],
    ["Can we have a map of the dig sites?", "change"],
    ["@owners please add a dig site field", "request"],
    ["Please add a column for the period", "request"],
    ["This button does nothing", "report"],
    ["The map is broken on my phone", "report"],
    ["@Sam did you see this one?", "discussion"],
    ["Nice find today", "discussion"],
    ["I can't make Tuesday", "discussion"],
  ] as const)("reads %j as %s", (text, intent) => {
    expect(guessIntent(text, { acts })).toBe(intent);
  });

  it("says each intent in plain words, and asks a host's guess first", async () => {
    expect(INTENTS.map((one) => INTENT_LABELS[one])).toEqual(["A question", "Something to do", "A change to the app", "A request to the owners", "A problem report", "Talk"]);
    expect(await intentFor("Nice find", {}, () => "report")).toBe("report");
    expect(await intentFor("Nice find", {}, () => Promise.reject(new Error("no model")))).toBe("discussion");
    expect(await intentFor("Nice find", {}, () => "nonsense" as never)).toBe("discussion");
  });
});

describe("a message's intent", () => {
  it("is the app's guess when it is posted, or what its author said", () => {
    const store = open();
    post(store, sam, { room: "everyone", body: "Mark the T. rex as seen" });
    expect(last(store, "everyone").intent).toBe("act");
    post(store, sam, { room: "everyone", body: "Nice find", intent: "report" });
    expect(last(store, "everyone").intent).toBe("report");
  });

  it("is switched in one tap by its author or the app, and by nobody else", () => {
    const store = open();
    post(store, sam, { room: "everyone", body: "Is the raptor real?" });
    const id = last(store, "everyone").id;
    expect(() => store.apply({ name: "set-message-intent", args: { id, intent: "discussion" } }, { author: gus })).toThrow(/Only whoever said it/);
    store.apply({ name: "set-message-intent", args: { id, intent: "discussion" } }, { author: sam });
    expect(last(store, "everyone").intent).toBe("discussion");
    store.apply({ name: "set-message-intent", args: { id, intent: "request" } }, { author: { kind: "system" } });
    expect(last(store, "everyone").intent).toBe("request");
    // Everything else about it stays as it was said.
    expect(last(store, "everyone").body).toBe("Is the raptor real?");
  });

  it("reaches the owners as a request or a report, through a subscription the host gives them", () => {
    const store = open();
    const subscriptions = memorySubscriptions();
    subscriptions.add({ who: nora, app: "dinos", when: { on: "requested" } });
    const told: SubscriptionMatch[] = [];
    const stop = watchSubscriptions(store, { subscriptions, onSubscriptionMatch: (match) => void told.push(match), typingQuietMs: 0 });
    post(store, sam, { room: "everyone", body: "Nice find" });
    // Talk elsewhere that reads like a request is not sent to the owners.
    post(store, sam, { room: "everyone", body: "This button does nothing" });
    expect(told).toHaveLength(0);
    post(store, sam, { room: "owners", body: "The map does not load" });
    expect(told).toHaveLength(1);
    expect(told[0]!.records.map((one) => one.kind)).toEqual(["message"]);
    // A report switched to a request was sent already: the owners are not told twice.
    store.apply({ name: "set-message-intent", args: { id: last(store, "owners").id, intent: "request" } }, { author: sam });
    expect(told).toHaveLength(1);
    stop();
  });
});

describe("touchpoints", () => {
  it("are what a message is about, the records it names by @ or a link, each once", () => {
    const store = open();
    post(store, sam, { room: "comments", about: "rex", body: "Bigger than @Velociraptor — see /creatures/raptor and [the T. rex](/creatures/rex)" });
    const said = last(store, "comments", "rex");
    expect(said.touches).toEqual(["raptor"]);
    expect(touchpointsOf(said, store)).toEqual({ about: ["rex"], mentioned: ["raptor"], changed: [], all: ["rex", "raptor"] });
  });

  it("of a thread are the union over its messages, and every thread that touched a record lists it", () => {
    const store = open();
    post(store, sam, { room: "everyone", body: "Look at @T. rex" });
    const root = last(store, "everyone");
    post(store, nora, { room: "everyone", body: "And @Velociraptor", replyTo: root.id });
    post(store, sam, { room: "everyone", body: "Unrelated" });
    expect(threadTouchpoints(store, threadKey("everyone", undefined, root.id)).all).toEqual(["rex", "raptor"]);
    expect(threadTouchpoints(store, "everyone").all).toEqual(["rex", "raptor"]);
    const touching = threadsTouching(store, "raptor");
    expect(touching.map((one) => [one.key, one.via])).toEqual([[`everyone#${root.id}`, ["mentioned"]]]);
  });

  it("of the AI's answer include what its batches changed", () => {
    const store = open();
    const done = store.apply({ name: "mark-seen", args: { id: "raptor" } }, { author: ai });
    store.apply({ name: "keep-ai-turn", args: { room: "~asks", ask: "Mark the raptor as seen", answer: "Marked it.", door: "menu", batches: [done.batch] } }, { author: ai });
    const answer = messagesIn(store.graph as never, "~asks").find((one) => one.authorKind === "agent")!;
    expect(touchpointsOf(answer, store).changed).toEqual(["raptor"]);
    const asked = messagesIn(store.graph as never, "~asks").find((one) => one.authorKind === "human")!;
    expect(asked.intent).toBe("act");
    expect(threadTouchpoints(store, threadKey("~asks", undefined, asked.id), sam).all).toEqual(["raptor"]);
    // Somebody else's conversation with the AI is not theirs to read.
    expect(threadTouchpoints(store, threadKey("~asks", undefined, asked.id), nora).all).toEqual([]);
    expect(threadsTouching(store, "raptor", nora)).toEqual([]);
    expect(threadsTouching(store, "raptor", sam)).toHaveLength(1);
  });

  it("never tell a seat of a record it may not see", () => {
    const store = open();
    post(store, sam, { room: "everyone", body: "Is @Nessie real? And @T. rex" });
    const said = last(store, "everyone");
    expect(touchpointsOf(said, store, sam).all).toEqual(["hidden", "rex"]);
    expect(touchpointsOf(said, store, gus).all).toEqual(["rex"]);
    expect(threadsTouching(store, "hidden", gus)).toEqual([]);
    expect(threadsTouching(store, "hidden", sam)).toHaveLength(1);
    // Handed a seat but no way to serve it, nothing at all.
    expect(touchpointsOf(said, { graph: store.graph, schema: store.schema }, sam).all).toEqual([]);
  });
});

describe("an agent", () => {
  it("posts in a room as itself, held to the room's roles", () => {
    const store = open();
    post(store, bot, { room: "everyone", body: "I tidied the list", intent: "discussion" });
    const said = last(store, "everyone");
    expect([said.author, said.authorName, said.authorKind, said.intent]).toEqual(["agent:helper", "Helper", "agent", "discussion"]);
    // Acting for a person, still as itself — never as the person.
    post(store, ai, { room: "everyone", body: "Sam asked me to say hello" });
    expect(last(store, "everyone").author).not.toBe("user:sam");
    expect(last(store, "everyone").authorKind).toBe("agent");
    // And its own to edit, never Sam's.
    store.apply({ name: "edit-message", args: { id: last(store, "everyone").id, body: "Sam asked me to say hi" } }, { author: ai });
    expect(() => store.apply({ name: "edit-message", args: { id: last(store, "everyone").id, body: "mine" } }, { author: sam })).toThrow();
  });
});
