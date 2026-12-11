import { bindSchema, createSchema, deckLead, deckOf, defineApp, defineNode, nodeRef, Store, type Policy, type Presence, type PresenceDeck, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, LIVE_PATH, presenceFrom, presenceSeenBy, type LiveServerMessage } from "../../src/runtime.js";

/**
 * A DECK'S LEAD IS SAID IN PRESENCE, AND TAKEN ONLY WITH EDIT ACCESS (Graview
 * HQ feature:f-present-lead-and-follow). Where somebody stands in a deck they
 * present rides their presence, never the log; the latest to take the lead
 * leads. A server keeps a claim to lead only from a seat that may change the
 * app, keeps a deck only as one, and says a slide named for a record a seat
 * may not see by no name, so a follower holds where it is.
 */
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People" });
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
const schema = createSchema([person, task]);
const { defineMutation } = bindSchema(schema);
const rename = defineMutation("rename", {
  title: "Rename it",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["task"]), label: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label });
  },
});
const policy: Policy = {
  grants: [{ roles: ["editor"], mutations: "*" }],
  sees: [
    { roles: ["editor"], kinds: ["task", "person"] },
    { roles: ["viewer"], kinds: ["person"] },
  ],
};
const snapshot = {
  nodes: [
    { id: "person:ada", kind: "person", label: "Ada" },
    { id: "person:bo", kind: "person", label: "Bo" },
    { id: "t1", kind: "task", label: "Book the hall" },
  ],
  edges: [],
};
const app = defineApp({ name: "talk", schema, mutations: [rename], policy, version: 1 });
const ada: Principal = { kind: "human", id: "person:ada", name: "Ada", roles: ["editor"] };
const bo: Principal = { kind: "human", id: "person:bo", name: "Bo", roles: ["viewer"] };
const SEATS: Record<string, Principal> = { ada, bo };
const at = (path: string, who: string) => new Request(`https://talk.example${path}`, { headers: { authorization: who } });
const tick = () => new Promise((settle) => setTimeout(settle, 1));
const LEADS = "2026-12-01T09:00:00.000Z";

async function socket(handler: Awaited<ReturnType<typeof createStoreHandler<typeof schema>>>, who: string, deck?: PresenceDeck) {
  const heard: LiveServerMessage[] = [];
  const connection = await handler.connect(at(LIVE_PATH, who), { send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) });
  if (connection instanceof Response) throw new Error(`Refused: ${connection.status}`);
  connection.receive(JSON.stringify({ t: "hello", seq: -1 }));
  connection.receive(JSON.stringify({ t: "here", presence: { participant: `human:${who}:tab`, hue: 1, stop: "/", at: "", ...(deck ? { deck } : {}) } }));
  for (let tries = 0; tries < 50; tries++) await tick();
  return { lastWho: () => (heard.filter((message) => message.t === "presence").at(-1) as Extract<LiveServerMessage, { t: "presence" }> | undefined)?.who ?? [] };
}

const here = (participant: string, deck?: PresenceDeck): Presence => ({ participant, hue: 1, stop: "/", at: "", ...(deck ? { deck } : {}) });

describe("a deck in a presence", () => {
  it("names the latest to take the lead as the lead, the same on every page", () => {
    const view = "talk";
    const first = here("human:ada:1", { view, slide: 2, build: 0, leads: "2026-12-10T09:00:00.000Z" });
    const later = here("human:lin:1", { view, slide: 0, build: 0, leads: "2026-12-10T09:05:00.000Z" });
    const follows = here("human:bo:1", { view, slide: 2, build: 0 });
    const elsewhere = here("human:cy:1", { view: "other", slide: 0, build: 0, leads: "2026-12-10T10:00:00.000Z" });
    expect(deckLead([first, follows], view)?.participant).toBe("human:ada:1");
    expect(deckLead([first, later, follows, elsewhere], view)?.participant).toBe("human:lin:1");
    expect(deckLead([later, first], view)?.participant).toBe("human:lin:1");
    expect(deckLead([follows], view)).toBeUndefined();
  });

  it("is kept from what a client claims only when it is a deck, and its lead only with edit access", () => {
    expect(deckOf({ view: "talk", slide: 1, build: 2, key: "t1", leads: LEADS, extra: "<b>" }, true)).toEqual({ view: "talk", slide: 1, build: 2, key: "t1", leads: LEADS });
    expect(deckOf({ view: "talk", slide: 1, build: 0, leads: LEADS }, false)).toEqual({ view: "talk", slide: 1, build: 0 });
    expect(deckOf({ view: "talk", slide: -1, build: 0 }, true)).toBeUndefined();
    expect(deckOf({ view: "", slide: 0, build: 0 }, true)).toBeUndefined();
    expect(deckOf({ view: "talk", slide: 0, build: 0, leads: "not a time" }, true)).toEqual({ view: "talk", slide: 0, build: 0 });
    expect(deckOf("talk:1", true)).toBeUndefined();
    // No clock holds the lead by being set ahead: a claim dated past the host's clock and its grace is dropped.
    const hostNow = Date.parse(LEADS);
    expect(deckOf({ view: "talk", slide: 0, build: 0, leads: "2099-01-01T00:00:00.000Z" }, true, hostNow)).toEqual({ view: "talk", slide: 0, build: 0 });
    expect(deckOf({ view: "talk", slide: 0, build: 0, leads: "2026-12-01T09:00:20.000Z" }, true, hostNow)?.leads).toBe("2026-12-01T09:00:20.000Z");
    const now = new Date("2026-12-10T09:00:00Z");
    expect(presenceFrom(here("human:person:ada:tab", { view: "talk", slide: 0, build: 0, leads: LEADS }), ada, now).deck?.leads).toBeUndefined();
    expect(presenceFrom(here("human:person:ada:tab", { view: "talk", slide: 0, build: 0, leads: LEADS }), ada, now, undefined, true).deck?.leads).toBe(LEADS);
  });

  it("carries an editor's lead over a socket and drops a viewer's claim to it", async () => {
    const handler = await createStoreHandler({ app, store: new Store({ schema, mutations: [rename], policy, snapshot: snapshot as never }), seatOf: (request) => SEATS[request.headers.get("authorization") ?? ""] ?? ada });
    const watching = await socket(handler, "bo");
    await socket(handler, "ada", { view: "talk", slide: 1, build: 1, key: "intro", leads: LEADS });
    const theirs = await socket(handler, "ada");
    await socket(handler, "bo", { view: "talk", slide: 0, build: 0, leads: LEADS });
    const adaSeen = watching.lastWho().find((one) => one.name === "Ada");
    expect(adaSeen?.deck).toEqual({ view: "talk", slide: 1, build: 1, key: "intro", leads: LEADS });
    const boSeen = theirs.lastWho().find((one) => one.name === "Bo" && one.deck !== undefined);
    expect(boSeen?.deck).toEqual({ view: "talk", slide: 0, build: 0 });
  });

  it("says a slide named for a record the seat may not see by no name, and nothing of the slide", () => {
    const lead = here("human:person:ada:tab", { view: "talk", slide: 3, build: 0, key: "t1", leads: LEADS });
    const named = here("human:person:ada:tab", { view: "talk", slide: 1, build: 0, key: "intro", leads: LEADS });
    const sees = (id: string) => id !== "t1";
    expect(presenceSeenBy([lead], sees)[0]!.deck).toEqual({ view: "talk", slide: 3, build: 0, key: "", leads: LEADS });
    expect(presenceSeenBy([named], sees)[0]!.deck).toEqual(named.deck);
    expect(presenceSeenBy([lead], () => true)[0]!.deck).toEqual(lead.deck);
  });
});
