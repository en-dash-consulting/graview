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
const system = { kind: "system" as const, id: "google-calendar" };

const app = (() => {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Meetings",
    kinds: { person: { fields: { name: { type: "string", required: true } } }, meeting: { fields: { name: { type: "string", required: true } }, edges: { guests: { to: ["person"] } } } },
    acts: { "add-meeting": { creates: "meeting" }, "add-person": { creates: "person" } },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
})();

function opened() {
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [] });
  store.apply({ name: "add-person", args: { id: "person:lee", name: "Lee" } }, { author: owner });
  store.apply({ name: "add-meeting", args: { id: "meeting:one", name: "Lunch" } }, { author: owner });
  store.apply({ name: "connect-meeting-guests", args: { id: "meeting:one", to: "person:lee" } }, { author: owner });
  return store;
}

const keep = (store: Store<AnySchema>) =>
  store.applyAll([{ name: "edit-meeting", args: { id: "meeting:one", name: "Busy" } }, { name: "disconnect-meeting-guests", args: { id: "meeting:one", to: "person:lee" } }], { author: system, keptBusy: { id: "meeting:one", fields: ["name"], edges: ["guests"] } } as never);

const linksIn = (state: { snapshot: { edges: readonly { from: string }[] } }) => state.snapshot.edges.filter((edge) => edge.from === "meeting:one").length;

describe("security and reliability fixes", () => {
  it("takes a link away from a page already open when the change that keeps its record so takes it", async () => {
    const store = opened();
    const live = liveProtocol({ store, version: 1 });
    const heard: LiveServerMessage[] = [];
    const peer: LivePeer = { ...live.open(member, "web"), send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) };
    await live.receive(peer, JSON.stringify({ t: "hello", seq: -1, opFormat: 3 }), [], [peer]);
    expect(JSON.stringify(heard[0])).toContain('"to":"person:lee"');
    const before = store.log.length;
    keep(store);
    expect(store.log.all().at(-1)!.keptBusy).toBeDefined();
    live.publish(store.log.opsFrom(before), [peer]);
    const again = heard.slice(1).find((message) => message.t === "welcome") as unknown as { state: { snapshot: { edges: { from: string }[] } } } | undefined;
    expect(again).toBeDefined();
    expect(linksIn(again!.state)).toBe(0);
    // A page that asks for what is new from before it is told to take the state.
    const asked = live.since(before - 1, { seat: member, via: "web", opFormat: 3 } as never).body as { reset?: boolean };
    expect(asked.reset).toBe(true);
    expect((live.since(store.log.length - 1, { seat: member, via: "web", opFormat: 3 } as never).body as { reset?: boolean }).reset).toBeUndefined();
  });

  it("sends the owner's page the change as it is", async () => {
    const store = opened();
    const live = liveProtocol({ store, version: 1 });
    const heard: LiveServerMessage[] = [];
    const peer: LivePeer = { ...live.open(owner, "web"), send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) };
    await live.receive(peer, JSON.stringify({ t: "hello", seq: -1, opFormat: 3 }), [], [peer]);
    const before = store.log.length;
    keep(store);
    live.publish(store.log.opsFrom(before), [peer]);
    expect(heard.slice(1).some((message) => message.t === "welcome")).toBe(false);
    expect(heard.slice(1).some((message) => message.t === "ops")).toBe(true);
  });
});
