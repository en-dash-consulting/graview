import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineNode, memorySubscriptions, Store, z, type AnySchema, type Person, type Principal, type SubscriptionMatch } from "../../src/index.js";
import { mentionablesOf, mentionsIn, reachedBy, unreadFor } from "../../src/rooms.js";
import { watchSubscriptions } from "../../src/subscriptions.js";

/*
 * AN APP WITH NO PEOPLE KIND NAMES ITS HOST'S MEMBERS (Graview HQ
 * feature:f-at-offers-an-apps-members). The directory a host hands its page
 * is what `@` offers there, and the same directory on the server is who is
 * told: whoever is offered is whoever a mention reaches.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks", label: (node) => node.label });
const app = defineApp({ name: "household", schema: createSchema([task]), mutations: [], rooms: { household: { title: "Household" }, keepers: { title: "Keepers", read: ["keeper"] } } });
const sam: Principal = { kind: "human", id: "acct-sam", name: "Sam", roles: ["keeper"] };
const nora: Principal = { kind: "human", id: "acct-nora", name: "Nora Quinn", roles: ["member"] };
const people: readonly Person[] = [
  { id: "agent-old", name: "Importer", kind: "agent" },
  { id: "agent-desk", name: "Desk", kind: "agent", mentionable: true },
  { id: "acct-sam", name: "Sam" },
  { id: "acct-nora", name: "Nora Quinn", kind: "human" },
  { id: "acct-gone", name: "Gone Gary", mentionable: false },
  { id: "system", name: "The importer", kind: "system" },
];
const open = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, snapshot: { nodes: [], edges: [] } });
const offered = (store: Store<AnySchema>, members?: readonly Person[]) => mentionablesOf(store.graph as never, store.schema, { people: members });

describe("the members a host names", () => {
  it("are offered where no kind is the people: a person unless the host says not, an agent where it says so", () => {
    const store = open();
    expect(offered(store)).toEqual([]);
    expect(offered(store, people).map((one) => `${one.group}: ${one.name} (${one.badge})`)).toEqual(["people: Sam (Person)", "people: Nora Quinn (Person)", "agents: Desk (Agent)"]);
  });

  it("are not offered where the app declares who its people are", () => {
    const installation = declareInstallation({ roles: ["keeper"], admin: "keeper" });
    const declared = new Store<AnySchema>({ schema: createSchema([task, ...installation.kinds]) as never, snapshot: { nodes: [{ id: "user:ada", kind: "user", label: "Ada", email: "a@x.test", roles: ["keeper"], status: "active" }] as never, edges: [] } });
    expect(offered(declared, people)).toEqual(offered(declared));
    expect(offered(declared, people).map((one) => one.name)).toEqual(["Ada"]);
  });

  it("are one entry that reaches both where two share a name", () => {
    const twins = offered(open(), [{ id: "a", name: "Sam" }, { id: "b", name: "sam " }]);
    expect(twins).toHaveLength(1);
    expect(reachedBy(mentionsIn("hi @Sam", twins), twins).map((one) => one.id)).toEqual(["a", "b"]);
  });

  it("have a message that names them counted as theirs, by a whole name or a first name alone", () => {
    const store = open();
    store.apply({ name: "post-message", args: { room: "household", body: "@Nora the van is back" } }, { author: sam });
    expect(unreadFor("acct-nora", store.graph as never, {}, offered(store, people)).mentions).toBe(1);
    expect(unreadFor("acct-nora", store.graph as never, {}, offered(store)).mentions).toBe(0);
  });
});

describe("a message that names a member", () => {
  const roles = new Map([sam, nora].map((one) => [one.id, one] as const));
  function watched(members: Parameters<typeof watchSubscriptions>[1]["people"]) {
    const store = open();
    const told: SubscriptionMatch[] = [];
    watchSubscriptions(store, { subscriptions: memorySubscriptions(), app: "household", onSubscriptionMatch: (match) => void told.push(match), typingQuietMs: 0, subscriber: (who) => (who.kind === "agent" ? who : roles.get(who.id!)), ...(members ? { people: members } : {}) });
    return { store, who: () => told.map((one) => `${one.subscription.who.kind} ${one.subscription.who.id}`), told };
  }

  it("tells that member's seat, and the agent the host tells, through the subscriptions' hook", () => {
    const { store, who, told } = watched(people);
    store.apply({ name: "post-message", args: { room: "household", body: "@Nora Quinn and @Desk: the van is back" } }, { author: sam });
    expect(who()).toEqual(["human acct-nora", "agent agent-desk"]);
    expect(told[0]!.byName).toBe("Sam");
    expect(told[0]!.subscription.when).toEqual({ on: "mentioned" });
  });

  it("tells nobody the host does not offer, nor its own author, nor a member who may not read the room", () => {
    const { store, who } = watched(people);
    store.apply({ name: "post-message", args: { room: "household", body: "@Importer @Gone Gary @Sam hello" } }, { author: sam });
    store.apply({ name: "post-message", args: { room: "keepers", body: "@Nora Quinn never sees this" } }, { author: sam });
    expect(who()).toEqual([]);
  });

  it("reads the directory at each commit for whoever made it, where the host hands a way to ask", () => {
    let now: readonly Person[] = [];
    const asked: (string | undefined)[] = [];
    const { store, who } = watched((by) => (asked.push(by.id), now));
    store.apply({ name: "post-message", args: { room: "household", body: "@Nora one" } }, { author: sam });
    now = people;
    store.apply({ name: "post-message", args: { room: "household", body: "@Nora two" } }, { author: sam });
    expect(who()).toEqual(["human acct-nora"]);
    expect(new Set(asked)).toEqual(new Set(["acct-sam"]));
  });
});
