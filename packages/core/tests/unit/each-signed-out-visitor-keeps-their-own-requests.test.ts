import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, roomsOfSchema, Store, visitorAskerOf, z, type AnySchema, type Principal } from "../../src/index.js";
import { editorRolesOf, mayEdit, messagesIn, SIGN_IN_TO_ASK, talkSeatOf, talkSeenBy } from "../../src/rooms.js";
import { viewsOf } from "../../src/seen.js";
import { mineBy } from "../../src/permissions/sight.js";

/*
 * EACH SIGNED-OUT VISITOR KEEPS THEIR OWN REQUESTS (Graview HQ
 * feature:f-talk-visitor-asker-per-visitor). A host serves every signed-out
 * visitor as one shared seat and names the visitor behind it
 * (`Principal.visitorKey`); a request one of them sends the owners is kept
 * under that visitor, each is served their own requests and the owners'
 * answers to them, and the owners are served every request. A shared seat
 * that names no visitor is asked to sign in.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
const schema = createSchema([task, ...installation.kinds]);
const policy = installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }] });
const app = defineApp({ name: "household", schema, mutations: [...installation.mutations] as never, policy });

const nora: Principal = { kind: "human", id: "user:nora", name: "Nora", roles: ["keeper"] };
const seat = { kind: "human", id: "anonymous", name: "Anyone", roles: [], shared: true } as const;
const first: Principal = { ...seat, visitorKey: "cookie-first" };
const second: Principal = { ...seat, visitorKey: "cookie-second" };
const unnamed: Principal = { ...seat };

function open() {
  let clock = 0;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    talk: { visitors: "limited" },
    now: () => `2026-12-02T10:00:${String(clock++).padStart(2, "0")}.000Z`,
    snapshot: { nodes: [{ id: "user:nora", kind: "user", label: "Nora", email: "nora@home.test", roles: ["keeper"], status: "active" }], edges: [] } as never,
  });
}

const post = (store: Store<AnySchema>, who: Principal, args: Record<string, unknown>) => store.apply({ name: "post-message", args }, { author: who });
const bodies = (store: Store<AnySchema>, who: Principal) => messagesIn(store.seenBy(who).graph as never, "owners").map((one) => one.body);

describe("a request from a signed-out visitor", () => {
  it("is kept under that visitor's own key, never the shared seat's id, and not the key itself", () => {
    const store = open();
    post(store, first, { room: "owners", body: "Please add a map" });
    const [message] = messagesIn(store.graph as never, "owners");
    expect(message!.asker).toBe(visitorAskerOf(first));
    expect(message!.asker).not.toBe("anonymous");
    expect(message!.asker).not.toContain("cookie-first");
    expect(visitorAskerOf(first)).not.toBe(visitorAskerOf(second));
  });

  it("is shown to that visitor with the owners' answer, and every request is shown to the owners", () => {
    const store = open();
    post(store, first, { room: "owners", body: "Please add a map" });
    post(store, second, { room: "owners", body: "The list does not load" });
    const opener = messagesIn(store.graph as never, "owners").find((one) => one.body === "Please add a map")!;
    post(store, nora, { room: "owners", body: "Added, thank you", replyTo: opener.id });
    expect(bodies(store, first)).toEqual(["Please add a map", "Added, thank you"]);
    expect(bodies(store, second)).toEqual(["The list does not load"]);
    expect(bodies(store, nora)).toEqual(["Please add a map", "The list does not load", "Added, thank you"]);
  });

  it("is answered, changed and taken back only by that visitor or the owners", () => {
    const store = open();
    post(store, first, { room: "owners", body: "Please add a map" });
    const opener = messagesIn(store.graph as never, "owners")[0]!;
    post(store, first, { room: "owners", body: "A map of the garden", replyTo: opener.id });
    expect(() => post(store, second, { room: "owners", body: "Me too", replyTo: opener.id })).toThrow();
    expect(() => store.apply({ name: "edit-message", args: { id: opener.id, body: "Changed" } }, { author: second })).toThrow();
    expect(() => store.apply({ name: "remove-message", args: { id: opener.id } }, { author: second })).toThrow();
    store.apply({ name: "edit-message", args: { id: opener.id, body: "Please add a garden map" } }, { author: first });
    expect(bodies(store, first)[0]).toBe("Please add a garden map");
  });

  it("leaves the owners' own answer theirs, though it is kept in the visitor's conversation", () => {
    const store = open();
    post(store, first, { room: "owners", body: "Please add a map" });
    const opener = messagesIn(store.graph as never, "owners")[0]!;
    post(store, nora, { room: "owners", body: "Added", replyTo: opener.id });
    const answer = messagesIn(store.graph as never, "owners").find((one) => one.body === "Added")!;
    expect(() => store.apply({ name: "edit-message", args: { id: answer.id, body: "Changed" } }, { author: first })).toThrow();
  });
});

describe("a shared seat that names no visitor", () => {
  it("is asked to sign in", () => {
    const store = open();
    expect(() => post(store, unnamed, { room: "owners", body: "Please add a map" })).toThrow(SIGN_IN_TO_ASK);
    post(store, first, { room: "owners", body: "Please add a map" });
    expect(bodies(store, unnamed)).toEqual([]);
  });
});

describe("a page handed the whole graph", () => {
  it("shows each visitor their own requests and the owners every one", () => {
    const store = open();
    post(store, first, { room: "owners", body: "Please add a map" });
    post(store, second, { room: "owners", body: "The list does not load" });
    const rooms = roomsOfSchema(store.schema);
    const editors = editorRolesOf(store.policy);
    const shown = (who: Principal) => messagesIn(talkSeenBy(store.graph, rooms, who, editors) as never, "owners").map((one) => one.body);
    expect(shown(first)).toEqual(["Please add a map"]);
    expect(shown(second)).toEqual(["The list does not load"]);
    expect(shown(unnamed)).toEqual([]);
    expect(shown(nora)).toHaveLength(2);
    const mine = messagesIn(store.graph as never, "owners").find((one) => one.body === "Please add a map")!;
    expect(mayEdit(mine, talkSeatOf(first))).toBe(true);
    expect(mayEdit(mine, talkSeatOf(second))).toBe(false);
  });
});

describe("an app where everybody may change everything", () => {
  it("keeps each visitor's requests their own, and the people who joined are its owners", () => {
    const open = defineApp({ name: "open", schema: createSchema([task]) });
    const store = new Store<AnySchema>({ schema: open.schema, mutations: open.mutations as never, policy: open.policy, talk: { visitors: "limited" } });
    const member: Principal = { kind: "human", id: "user:ada", name: "Ada", roles: [] };
    post(store, first, { room: "owners", body: "Please add a map" });
    post(store, second, { room: "owners", body: "The list does not load" });
    expect(bodies(store, first)).toEqual(["Please add a map"]);
    expect(bodies(store, second)).toEqual(["The list does not load"]);
    expect(bodies(store, member)).toHaveLength(2);
    const theirs = messagesIn(store.graph as never, "owners").find((one) => one.body === "Please add a map")!;
    expect(() => post(store, second, { room: "owners", body: "Me too", replyTo: theirs.id })).toThrow();
    const rooms = roomsOfSchema(store.schema);
    const editors = editorRolesOf(store.policy);
    expect(messagesIn(talkSeenBy(store.graph, rooms, second, editors) as never, "owners").map((one) => one.body)).toEqual(["The list does not load"]);
  });
});

describe("somebody who answers a form", () => {
  it("is still their own account to a sight of their own records", () => {
    const answering: Principal = { kind: "visitor", id: "form:abc", roles: [] };
    expect(mineBy(answering, "form:abc")).toBe(true);
    expect(mineBy(answering, visitorAskerOf(answering))).toBe(true);
    expect(mineBy(first, "anonymous")).toBe(false);
  });
});

describe("a store open to many visitors", () => {
  it("serves each their own, and keeps what it served only for the most recent of them", () => {
    const store = open();
    for (let i = 0; i < 200; i += 1) post(store, { ...seat, visitorKey: `cookie-${i}` }, { room: "owners", body: `Request ${i}` });
    for (let i = 0; i < 200; i += 1) expect(bodies(store, { ...seat, visitorKey: `cookie-${i}` })).toEqual([`Request ${i}`]);
    const kept = [...viewsOf(store).keys()].filter((key) => key.includes("|visitor:"));
    expect(kept.length).toBeLessThanOrEqual(128);
    expect(bodies(store, { ...seat, visitorKey: "cookie-0" })).toEqual(["Request 0"]);
  });
});
