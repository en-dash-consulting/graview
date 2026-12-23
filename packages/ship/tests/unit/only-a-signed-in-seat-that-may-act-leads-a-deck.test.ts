import { bindSchema, createSchema, defineApp, defineNode, mayLeadDeck, nodeRef, Store, type Policy, type Presence, type PresenceDeck, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, LIVE_PATH, type LiveServerMessage } from "../../src/runtime.js";

/**
 * ONLY A SIGNED-IN SEAT THAT MAY ACT LEADS A DECK. A seat the host serves
 * every signed-out visitor as is nobody in particular, so it follows and
 * never leads; a member signed in leads. A slide's name that names a record the reader
 * may not see, however it is written, reaches that reader as no name. A
 * lead is judged again when the declaration changes.
 */
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People" });
const task = defineNode("task", { fields: z.object({ label: z.string(), title: z.string().optional() }), plural: "Tasks" });
const schema = createSchema([person, task]);
const { defineMutation } = bindSchema(schema);
const answer = defineMutation("answer", {
  title: "Answer",
  input: z.object({ label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "person"), kind: "person", label: args.label });
  },
});
const rename = defineMutation("rename", {
  title: "Rename it",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["task"]), label: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label });
  },
});
const open: Policy = {
  grants: [
    { roles: "*", visitors: true, mutations: ["answer"] },
    { roles: ["editor"], mutations: "*" },
  ],
  sees: [
    { roles: ["editor"], kinds: ["task", "person"] },
    { roles: "*", kinds: ["person"] },
  ],
};
const snapshot = {
  nodes: [
    { id: "person:ada", kind: "person", label: "Ada" },
    { id: "person:bo", kind: "person", label: "Bo" },
    { id: "kitchen", kind: "task", label: "Kitchen remodel", title: "Kitchen remodel" },
    { id: "task:ada", kind: "task", label: "Ada" },
  ],
  edges: [],
};
const app = defineApp({ name: "talk", schema, mutations: [answer, rename], policy: open, version: 1 });
const ada: Principal = { kind: "human", id: "person:ada", name: "Ada", roles: ["editor"] };
const bo: Principal = { kind: "human", id: "person:bo", name: "Bo", roles: [] };
const stranger: Principal = { kind: "human", id: "anonymous", name: "Visitor", roles: [], shared: true };
const SEATS: Record<string, Principal> = { ada, bo, stranger };
const LEADS = "2026-12-01T09:00:00.000Z";
const tick = () => new Promise((settle) => setTimeout(settle, 1));
const at = (path: string, who: string, init: RequestInit = {}) => new Request(`https://talk.example${path}`, { ...init, headers: { authorization: who, "content-type": "application/json" } });

const storeOf = (policy: Policy = open) => new Store({ schema, mutations: [answer, rename], policy, snapshot: snapshot as never });
const handlerOf = (store = storeOf()) => createStoreHandler({ app, store, seatOf: (request) => SEATS[request.headers.get("authorization") ?? ""] ?? stranger });
type Handler = Awaited<ReturnType<typeof handlerOf>>;

async function post(handler: Handler, who: string, deck: PresenceDeck): Promise<void> {
  const presence: Presence = { participant: `human:${who}:tab`, hue: 1, stop: "/", at: "", deck };
  const response = await handler.handle(at("/graview/here", who, { method: "POST", body: JSON.stringify({ presence }) }));
  expect(response.status).toBe(200);
}

async function whoAs(handler: Handler, who: string): Promise<Presence[]> {
  const response = await handler.handle(at("/graview/who", who));
  return ((await response.json()) as { who: Presence[] }).who;
}

async function socket(handler: Handler, who: string, deck?: PresenceDeck) {
  const connection = await handler.connect(at(LIVE_PATH, who), { send: (text) => void (JSON.parse(text) as LiveServerMessage) });
  if (connection instanceof Response) throw new Error(`Refused: ${connection.status}`);
  connection.receive(JSON.stringify({ t: "hello", seq: -1 }));
  connection.receive(JSON.stringify({ t: "here", presence: { participant: `human:${who}:tab`, hue: 1, stop: "/", at: "", ...(deck ? { deck } : {}) } }));
  for (let tries = 0; tries < 50; tries++) await tick();
}

const deckOfSeat = (who: readonly Presence[], name: string) => who.find((one) => one.name === name && one.deck !== undefined)?.deck;

describe("who may lead a deck", () => {
  it("is a seat signed in that may act, never the seat signed-out visitors share", () => {
    const store = storeOf();
    expect(store.permittedMutations(stranger).length).toBeGreaterThan(0);
    expect(mayLeadDeck(store, stranger)).toBe(false);
    expect(mayLeadDeck(store, { kind: "visitor", id: "visitor:1", roles: [] } as Principal)).toBe(false);
    expect(mayLeadDeck(store, { kind: "agent", id: "helper", roles: [], onBehalfOf: stranger } as Principal)).toBe(false);
    expect(mayLeadDeck(store, bo)).toBe(true);
    expect(mayLeadDeck(store, ada)).toBe(true);
  });

  it("drops a signed-out seat's claim to lead over HTTP, and keeps a member's", async () => {
    const handler = await handlerOf();
    await post(handler, "stranger", { view: "talk", slide: 9, build: 0, leads: LEADS });
    await post(handler, "bo", { view: "talk", slide: 2, build: 0, leads: LEADS });
    const seen = await whoAs(handler, "ada");
    expect(deckOfSeat(seen, "Visitor")).toEqual({ view: "talk", slide: 9, build: 0 });
    expect(deckOfSeat(seen, "Bo")).toEqual({ view: "talk", slide: 2, build: 0, leads: LEADS });
  });

  it("drops a signed-out seat's claim to lead over a socket, and keeps a member's", async () => {
    const handler = await handlerOf();
    await socket(handler, "stranger", { view: "talk", slide: 9, build: 0, leads: LEADS });
    await socket(handler, "bo", { view: "talk", slide: 2, build: 0, leads: LEADS });
    const seen = await whoAs(handler, "ada");
    expect(deckOfSeat(seen, "Visitor")).toEqual({ view: "talk", slide: 9, build: 0 });
    expect(deckOfSeat(seen, "Bo")).toEqual({ view: "talk", slide: 2, build: 0, leads: LEADS });
  });

  it("is judged again when the declaration changes, so a socket that may no longer act stops leading", async () => {
    const handler = await handlerOf();
    await socket(handler, "bo", { view: "talk", slide: 2, build: 0, leads: LEADS });
    expect(deckOfSeat(await whoAs(handler, "ada"), "Bo")?.leads).toBe(LEADS);
    const closed: Policy = { grants: [{ roles: ["editor"], mutations: "*" }], sees: open.sees };
    await handler.declarationChanged({ app: defineApp({ name: "talk", schema, mutations: [answer, rename], policy: closed, version: 1 }), store: new Store({ schema, mutations: [answer, rename], policy: closed, snapshot: handler.store.snapshot() as never }) as never });
    expect(deckOfSeat(await whoAs(handler, "ada"), "Bo")).toEqual({ view: "talk", slide: 2, build: 0 });
  });
});

describe("a slide's name, as a reader is told it", () => {
  const cases: readonly [string, string][] = [
    ["an id inside it", "task:kitchen-intro"],
    ["the record's title", "Kitchen remodel"],
    ["the record's title among other words", "kitchen remodel: budget"],
  ];
  for (const [how, key] of cases) {
    it(`is no name to a reader who may not see the record it names by ${how}, and itself to one who may`, async () => {
      const handler = await handlerOf();
      await post(handler, "ada", { view: "talk", slide: 3, build: 0, key, leads: LEADS });
      expect(deckOfSeat(await whoAs(handler, "bo"), "Ada")?.key).toBe("");
      await post(handler, "bo", { view: "talk", slide: 3, build: 0, key });
      const seenByAda = await whoAs(handler, "ada");
      expect(deckOfSeat(seenByAda, "Bo")?.key).toBe(key);
    });
  }

  it("is kept for a reader who may not see every record when it is a record that reader sees, though a hidden one shares its name", async () => {
    const handler = await handlerOf();
    await post(handler, "ada", { view: "talk", slide: 1, build: 0, key: "person:ada", leads: LEADS });
    expect(deckOfSeat(await whoAs(handler, "bo"), "Ada")?.key).toBe("person:ada");
    await post(handler, "ada", { view: "talk", slide: 2, build: 0, key: "slide-1", leads: LEADS });
    expect(deckOfSeat(await whoAs(handler, "bo"), "Ada")?.key).toBe("slide-1");
  });

  it("is kept when it only shares letters with a record the reader may not see", async () => {
    const handler = await handlerOf();
    await post(handler, "ada", { view: "talk", slide: 1, build: 0, key: "kitchenette-tour", leads: LEADS });
    expect(deckOfSeat(await whoAs(handler, "bo"), "Ada")?.key).toBe("kitchenette-tour");
  });
});
