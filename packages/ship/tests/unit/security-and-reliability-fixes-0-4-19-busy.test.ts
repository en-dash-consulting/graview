import "@graview/core/serving";
import { compileDocument } from "@graview/core/check";
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { liveProtocol, type LivePeer, type LiveServerMessage } from "../../src/index.js";

/*
 * Security and reliability fixes.
 */
const owner: Principal = { kind: "human", id: "nick", roles: ["owner"] };
const member: Principal = { kind: "human", id: "mia", roles: ["member"] };
const guest: Principal = { kind: "human", id: "gus", roles: ["guest"] };
const system = { kind: "system" as const, id: "google-calendar" };

const app = (() => {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Meetings",
    roles: ["owner", "member", "guest"],
    kinds: { person: { fields: { name: { type: "string", required: true } } }, meeting: { fields: { name: { type: "string", required: true } }, edges: { guests: { to: ["person"] } } } },
    acts: { "add-meeting": { creates: "meeting" }, "add-person": { creates: "person" } },
    policy: { grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: ["owner", "member"], kinds: ["meeting", "person"] }, { roles: ["guest"], kinds: ["meeting"] }] },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
})();

function opened() {
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy! } as never);
  store.apply({ name: "add-person", args: { id: "person:lee", name: "Lee" } }, { author: owner });
  store.apply({ name: "add-meeting", args: { id: "meeting:one", name: "Lunch" } }, { author: owner });
  store.apply({ name: "connect-meeting-guests", args: { id: "meeting:one", to: "person:lee" } }, { author: owner });
  return store;
}

const keep = (store: Store<AnySchema>) =>
  store.applyAll([{ name: "edit-meeting", args: { id: "meeting:one", name: "Busy" } }, { name: "disconnect-meeting-guests", args: { id: "meeting:one", to: "person:lee" } }], { author: system, keptBusy: { id: "meeting:one", fields: ["name"], edges: ["guests"] } } as never);

async function heard(seat: Principal) {
  const store = opened();
  const live = liveProtocol({ store, version: 1 });
  const messages: LiveServerMessage[] = [];
  const peer: LivePeer = { ...live.open(seat, "web"), send: (text) => messages.push(JSON.parse(text) as LiveServerMessage) };
  await live.receive(peer, JSON.stringify({ t: "hello", seq: -1, opFormat: 3 }), [], [peer]);
  const before = store.log.length;
  keep(store);
  live.publish(store.log.opsFrom(before), [peer]);
  return { first: messages[0], after: messages.slice(1), asked: live.since(before - 1, { seat, via: "web", opFormat: 3 } as never).body as { reset?: boolean } };
}

describe("security and reliability fixes", () => {
  it("sends the state again only to a page that was sent what it is now served without", async () => {
    const seen = await heard(member);
    expect(JSON.stringify(seen.first)).toContain('"to":"person:lee"');
    expect(seen.after.some((message) => message.t === "welcome")).toBe(true);
    expect(seen.asked.reset).toBe(true);
    const never = await heard(guest);
    expect(JSON.stringify(never.first)).not.toContain("person:lee");
    expect(never.after.some((message) => message.t === "welcome")).toBe(false);
    expect(never.asked.reset).toBeUndefined();
  });
});
