import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { logSeenBy, Store, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import { bindPerson, hostSeat } from "../../src/binding.js";
import { search } from "../../src/search.js";
import { OWNER_ROLE } from "../../src/rooms.js";

/*
 * AN OWNER BOUND TO THEIR PERSON IS HELD TO A `via` SIGHT (Graview HQ
 * feature:f-sights-sharp-edges).
 *
 * A host's owner is an account bound to the person entered for them
 * (`bindPerson`), not a record under the account's own id, and the host
 * hands its owners a sight of every record. With `owner: "bound"` on the
 * sight of matches, the owner reads only the match their person gives in,
 * on every surface; without it, every match, as the change that adds such
 * a sight now says.
 */
const document = JSON.parse(readFileSync(new URL("../document/fixtures/gift-exchange.gdd.json", import.meta.url), "utf8"));
const compiled = compileDocument(document);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
const app = compiled.app;

const hostsOwnerSight = (policy: Policy): Policy => ({ ...policy, sees: [...(policy.sees ?? []), { roles: [OWNER_ROLE], kinds: ["participant", "match", "idea"] }] });
const unbound = (policy: Policy): Policy => ({ ...policy, sees: policy.sees!.map(({ owner: _owner, ...sight }) => sight) });

const olive: Principal = { kind: "human", id: "acct-olive", roles: ["owner"] };
const host: Principal = hostSeat();

function drawn(policy: Policy) {
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    policy: hostsOwnerSight(policy),
    snapshot: {
      nodes: [
        { id: "p_olive", kind: "participant", name: "Olive" },
        { id: "p_ann", kind: "participant", name: "Ann" },
        { id: "p_bo", kind: "participant", name: "Bo" },
      ] as never,
      edges: [],
    },
  });
  bindPerson(store, olive, "p_olive", { author: host });
  // The owner draws every match herself.
  for (const [giver, receiver, note] of [["p_olive", "p_ann", "Olive for Ann"], ["p_ann", "p_bo", "Ann for Bo"], ["p_bo", "p_olive", "Bo for Olive"]] as const) {
    store.apply({ name: "draw", args: { note, giver, receiver } }, { author: olive });
  }
  return store;
}
const notes = (store: Store<AnySchema>) => store.graph.allNodes().filter((node) => node.kind === "match").map((node) => (node as { note?: string }).note).sort();

describe("an owner bound to their person, under a via sight", () => {
  it("reads only the match their person gives in, though the host shows owners everything and they drew every match", () => {
    const store = drawn(app.policy!);
    expect(store.graph.personBoundTo("acct-olive")).toBe("p_olive");
    expect(notes(store.seenBy(olive))).toEqual(["Olive for Ann"]);
    const found = JSON.stringify(search(store, "for", { principal: olive }).hits);
    expect(found).toContain("Olive for Ann");
    const log = JSON.stringify(logSeenBy(store, olive));
    for (const hidden of ["Ann for Bo", "Bo for Olive"]) {
      expect(found).not.toContain(hidden);
      expect(log).not.toContain(hidden);
    }
  });

  it("reads every match without owner: \"bound\", as the change that adds such a sight says", () => {
    expect(notes(drawn(unbound(app.policy!)).seenBy(olive))).toEqual(["Ann for Bo", "Bo for Olive", "Olive for Ann"]);
  });
});
