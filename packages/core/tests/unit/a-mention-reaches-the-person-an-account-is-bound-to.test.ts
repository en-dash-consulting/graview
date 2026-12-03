import { describe, expect, it } from "vitest";
import { bindPerson, hostSeat } from "../../src/binding.js";
import { createSchema, declareInstallation, defineApp, memorySubscriptions, Store, type AnySchema, type Operation, type Principal, type Subscription, type SubscriptionMatch } from "../../src/index.js";
import { matchSubscriptions, mentionSubscriptions, watchSubscriptions } from "../../src/subscriptions.js";

/*
 * A MENTION REACHES THE PERSON AN ACCOUNT IS BOUND TO (Graview HQ
 * feature:f-mention-matches-the-seats-person). A message names people by
 * their records; a host's subscribers are accounts, each bound to the
 * record entered for them. A subscriber is mentioned when a message names
 * the record their seat is bound to, and the mention a commit makes is
 * given to that seat, so it is judged as the seat: never of the seat's own
 * message, and as the seat may read it. A seat whose id is the record
 * itself is mentioned as it always was.
 */

const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
const schema = createSchema([...installation.kinds]);
const app = defineApp({ name: "household", schema, mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [] }), rooms: { household: { title: "Household" } } });

const host: Principal = hostSeat({ id: "host" });
const sam: Principal = { kind: "human", id: "acct-sam", name: "sam@home.test", roles: ["member"] };
const nora: Principal = { kind: "human", id: "acct-nora", name: "nora@home.test", roles: ["member"] };

const people = [
  { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["member"], status: "active" },
  { id: "user:nora", kind: "user", label: "Nora Quinn", email: "nora@home.test", roles: ["member"], status: "active" },
];

function open(): Store<AnySchema> {
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, snapshot: { nodes: people, edges: [] } as never });
}

/** A household whose two people are accounts, each bound to the record entered for them. */
function household(): Store<AnySchema> {
  const store = open();
  bindPerson(store, sam, "user:sam", { author: host });
  bindPerson(store, nora, "user:nora", { author: host });
  return store;
}

const post = (store: Store<AnySchema>, who: Principal, body: string) => {
  const result = store.apply({ name: "post-message", args: { room: "household", body } }, { author: who });
  return result.ops as readonly Operation[];
};
const mentioned = (who: Principal): Subscription => ({ id: `sub:${who.id}`, who, app: "household", when: { on: "mentioned" }, at: "2026-12-01T00:00:00.000Z" }) as Subscription;

describe("a mention of a person an account is bound to", () => {
  it("matches the subscription of the account bound to the record it names", () => {
    const store = household();
    const told = matchSubscriptions(store, post(store, sam, "@Nora Quinn can you take the van?"), [mentioned(nora), mentioned(sam)], { app: "household" });
    expect(told.map((match) => match.subscription.who.id)).toEqual(["acct-nora"]);
    expect(told[0]!.records[0]).toMatchObject({ kind: "message", change: "created" });
  });

  it("is given to the account's seat unasked, and never of the person's own message", () => {
    const store = household();
    const told: SubscriptionMatch[] = [];
    const stop = watchSubscriptions(store, { subscriptions: memorySubscriptions(), app: "household", onSubscriptionMatch: (match) => void told.push(match) });
    post(store, sam, "@Nora Quinn can you take the van?");
    post(store, nora, "Noted, @Nora Quinn");
    stop();
    expect(told.map((match) => `${match.subscription.who.id} ${match.byName}`)).toEqual(["acct-nora Sam"]);
  });

  it("is given as the seat bound to the record, and not again to a seat that already asked", () => {
    const store = household();
    const given = mentionSubscriptions(store, post(store, nora, "@Nora Quinn and @Sam"), [mentioned(sam)], "household");
    expect(given.map((one) => one.who.id)).toEqual(["acct-nora"]);
  });
});

describe("a mention of a person a profile is bound to", () => {
  it("is given to the account at that profile, and matches it", () => {
    const store = open();
    const family: Principal = { kind: "human", id: "acct-family", roles: ["member"], profile: { id: "prf_nora", name: "Nora" } };
    bindPerson(store, family, "user:nora", { author: host });
    bindPerson(store, sam, "user:sam", { author: host });
    const ops = post(store, sam, "@Nora Quinn can you take the van?");
    const given = mentionSubscriptions(store, ops, [], "household");
    expect(given.map((one) => [one.who.id, one.who.profile?.id])).toEqual([["acct-family", "prf_nora"]]);
    expect(matchSubscriptions(store, ops, [mentioned(family)], { app: "household" })).toHaveLength(1);
  });

  it("tells one profile of an account when another profile of it names them, and never a profile of its own message", () => {
    const store = open();
    const noraAtHome: Principal = { kind: "human", id: "acct-family", roles: ["member"], profile: { id: "prf_nora", name: "Nora" } };
    const samAtHome: Principal = { kind: "human", id: "acct-family", roles: ["member"], profile: { id: "prf_sam", name: "Sam" } };
    bindPerson(store, noraAtHome, "user:nora", { author: host });
    bindPerson(store, samAtHome, "user:sam", { author: host });
    const told: SubscriptionMatch[] = [];
    const stop = watchSubscriptions(store, { subscriptions: memorySubscriptions(), app: "household", onSubscriptionMatch: (match) => void told.push(match) });
    post(store, samAtHome, "@Nora Quinn can you take the van?");
    post(store, noraAtHome, "Noted, @Nora Quinn");
    stop();
    expect(told.map((match) => `${match.subscription.who.id}~${match.subscription.who.profile?.id}`)).toEqual(["acct-family~prf_nora"]);
  });

  it("is nobody's to a profile bound to no record", () => {
    const store = household();
    const unbound: Principal = { kind: "human", id: "user:nora", roles: ["member"], profile: { id: "prf_kid", name: "Kid" } };
    expect(matchSubscriptions(store, post(store, sam, "@Nora Quinn hello"), [mentioned(unbound)], { app: "household" })).toEqual([]);
  });
});

describe("a mention where a seat's id is the person's record", () => {
  it("matches as it always did", () => {
    const store = open();
    const samRecord: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
    const noraRecord: Principal = { kind: "human", id: "user:nora", name: "Nora Quinn", roles: ["member"] };
    const ops = post(store, samRecord, "@Nora Quinn can you take the van?");
    expect(matchSubscriptions(store, ops, [mentioned(noraRecord), mentioned(samRecord)], { app: "household" }).map((match) => match.subscription.who.id)).toEqual(["user:nora"]);
    expect(mentionSubscriptions(store, ops, [], "household").map((one) => one.who.id)).toEqual(["user:nora"]);
  });
});
