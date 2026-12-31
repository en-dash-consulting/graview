import { compileDocument } from "@graview/core/check";
import { logSeenBy, Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { acceptSuggestion, propose, suggestions, voteSuggestion } from "@graview/core/tidying";
import { describe, expect, it } from "vitest";
import { liveProtocol, type LivePeer, type LiveServerMessage } from "../../src/index.js";

/*
 * Security and reliability fixes.
 */
const OWNER: Principal = { kind: "human", id: "u:owner", name: "Olive", roles: ["owner"] };
const VI: Principal = { kind: "human", id: "user:vi", name: "Zephyrine", roles: ["proposer"] };
const RHEA: Principal = { kind: "human", id: "u:rhea", name: "Rhea", roles: ["reader"] };
const RORY: Principal = { kind: "human", id: "u:rory", name: "Rory", roles: ["reader"] };
const VISITORS: Record<string, Principal> = {
  "a link visitor": { kind: "human", id: "u:lee", name: "Lee", roles: ["reader"], linkVisitor: true },
  "the signed-out seat": { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1", roles: [] },
  "a member served only the present": { kind: "human", id: "u:pia", name: "Pia", roles: ["reader"], seesPast: false },
};
const NAMES = [VI.id, VI.name!, RHEA.id, RORY.id];

const app = (() => {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Desk",
    kinds: { note: { label: "{name}", fields: { name: { type: "string", required: true }, target: { type: "string" } } } },
    acts: { "add-note": { title: "Add a note", creates: "note" } },
    roles: ["owner", "reader", "proposer"],
    policy: {
      grants: [
        { roles: ["owner"], mutations: "*" },
        { roles: ["proposer"], mutations: [], propose: "*" },
      ],
      sees: [{ roles: "*", kinds: ["note"] }],
    },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
})();

const holds = (served: Record<string, unknown>) => {
  for (const [where, payload] of Object.entries(served)) {
    const text = JSON.stringify(payload);
    for (const name of NAMES) expect(text, `${where} names ${name}`).not.toContain(name);
  }
};

describe("security and reliability fixes", () => {
  for (const by of ["votes", "the owner"] as const) {
    for (const [who, visitor] of Object.entries(VISITORS)) {
      it(`holds case 1 for ${who}, by ${by}`, async () => {
        const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, tidying: { autoAcceptAt: 2 } });
        store.apply({ name: "add-note", args: { name: "Look at it" } }, { author: OWNER });
        const note = (store.graph.nodesOfKind("note" as never)[0] as unknown as { id: string }).id;
        const live = liveProtocol({ store, version: 1 });
        const heard: LiveServerMessage[] = [];
        const peer: LivePeer = { ...live.open(visitor, "web"), send: (text) => heard.push(JSON.parse(text) as LiveServerMessage) };
        await live.receive(peer, JSON.stringify({ t: "hello", seq: -1, opFormat: 3 }), [], [peer]);
        const before = store.log.length;
        const asked = propose(store, VI, [{ name: "edit-note", args: { id: note, target: "the house" } }])!;
        live.publish(store.log.opsFrom(before), [peer]);
        const asking = { seat: visitor, via: "web", opFormat: 3 };
        holds({ since: live.since(before - 1, asking).body, state: live.state(asking).body, seen: store.seenBy(visitor).log.all(), logSeenBy: logSeenBy(store as never, visitor) });
        const voted = voteSuggestion(store, asked.id, "for", { author: RHEA }) && store.log.all().at(-1)!;
        for (const payload of [live.since(before - 1, asking).body, live.state(asking).body, suggestions(store.seenBy(visitor))]) for (const op of [asked, voted]) expect(JSON.stringify(payload)).not.toContain(`"${op.batch}"`);
        const one = store.log.length - 1;
        if (by === "votes") voteSuggestion(store, asked.id, "for", { author: RORY });
        else acceptSuggestion(store, asked.id, { author: OWNER });
        live.publish(store.log.opsFrom(one), [peer]);
        for (const op of [asked, voted]) expect(JSON.stringify(heard)).not.toContain(`"${op.batch}"`);
        expect(store.log.all().find((op) => op.lineage?.suggestion === asked.id)?.lineage?.proposedBy).toBe(VI.id);
        holds({
          socket: heard.slice(1),
          since: live.since(before - 1, asking).body,
          state: live.state(asking).body,
          seen: store.seenBy(visitor).log.all(),
          logSeenBy: logSeenBy(store as never, visitor),
        });
      });
    }
  }
});
