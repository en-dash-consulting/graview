import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import { historyInWords } from "../../src/history.js";
import { labelOf, Store, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { search } from "../../src/search.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { find } from "../../src/storage/history.js";
import { coach, MUTATIONS, parent, policy, schema } from "../support/hidden-phones.js";

/**
 * A RECORD'S NAME IS SAID AS ITS SEAT MAY SEE IT, IN MEMORY AND THROUGH THE
 * PORT. A contact is named with its phone number, which a parent may not
 * see: every surface that names a record to a parent — the records it is
 * served, a search, the history in words, through the memory store and
 * through its port alike — names it from the fields the parent is served,
 * and says the same whatever the number. A coach is named it whole, and an
 * agent acting for the parent is named it as the parent is.
 */
const agent: Principal = { kind: "agent", id: "agent:helper", onBehalfOf: parent } as Principal;
const SEATS = [coach, parent, agent] as const;
const NUMBERS = /555|777|0101|0202/;
const named = (node: { id: string; kind: string } | undefined) => (node ? labelOf(schema.tryDefinition(node.kind) as never, node as never) : undefined);

/** The memory store, its records made by its log, and a port that holds the same log. */
function both(phone: string): { memory: Store<AnySchema>; port: PortStore<AnySchema> } {
  const clock = () => {
    let n = 0;
    return { now: () => "2026-06-01T09:00:00.000Z", ids: () => `op${++n}` };
  };
  const memory = new Store<AnySchema>({ schema: schema as unknown as AnySchema, mutations: MUTATIONS as never, policy, ...clock() });
  const seed = [
    { id: "person:cora", kind: "person", name: "Cora" },
    { id: "person:pat", kind: "person", name: "Pat" },
    { id: "player:bea", kind: "player", name: "Bea", phone: "444 0303" },
    { id: "contact:doc", kind: "contact", name: "Doc", phone: `${phone} 9` },
  ];
  memory.applyPrimitives([...seed.map((node) => ({ op: "add-node", node })), { op: "add-edge", edge: { kind: "guardian", from: "player:bea", to: "person:pat" } }] as never, { author: { kind: "system" } as never });
  memory.apply({ name: "add-player", args: { name: "Ann", phone, medical: "asthma" } }, { author: coach });
  memory.apply({ name: "set-phone", args: { id: "contact:doc", phone: `${phone} 8` } }, { author: coach });
  const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: schema as unknown as AnySchema, mutations: MUTATIONS as never, policy }, ...clock() });
  port.commitOps(memory.log.all() as Operation[]);
  return { memory, port };
}

/** Every name of the contact one seat is told, through each store. */
function namesTold(phone: string, seat: Principal) {
  const { memory, port } = both(phone);
  return {
    served: named(memory.seenBy(seat).graph.getNode("contact:doc") as never),
    searched: search(memory, "Doc", { principal: seat }).hits.flatMap((hit) => ("label" in hit ? [hit.label] : [])),
    history: historyInWords(memory.seenBy(seat) as never, { me: seat }).map((one) => one.sentence),
    port: {
      listed: (port.listPage(seat, { kind: "contact", limit: 50 }).items as readonly { id: string; kind: string }[]).map(named),
      shown: named(port.shownTo(seat, "contact:doc") as never),
      found: find(port, seat, "Doc").hits.flatMap((hit) => ("label" in hit ? [hit.label] : [])),
    },
  };
}

describe("a contact named with a number a parent may not see", () => {
  it("is named without it to a parent and an agent acting for them, on every surface and through both stores, whatever the number", () => {
    for (const seat of [parent, agent]) {
      const told = namesTold("555 0101", seat);
      expect(JSON.stringify(told)).not.toMatch(NUMBERS);
      expect(told.served).toBe("Doc");
      expect(told.port.listed).toEqual(["Doc"]);
      expect(told.port.shown).toBe("Doc");
      expect(told.searched).toContain("Doc");
      expect(told.port.found).toContain("Doc");
      expect(JSON.stringify(told)).toBe(JSON.stringify(namesTold("777 0202", seat)));
    }
  });

  it("is named whole to a coach, through both stores", () => {
    const told = namesTold("555 0101", coach);
    expect(told.served).toBe("Doc (555 0101 8)");
    expect(told.port.listed).toEqual(["Doc (555 0101 8)"]);
    expect(told.port.shown).toBe("Doc (555 0101 8)");
  });

  it("is told every seat alike in memory and through the port", () => {
    for (const seat of SEATS) {
      const told = namesTold("555 0101", seat);
      expect(told.port.listed).toEqual([told.served]);
      expect(told.port.shown).toBe(told.served);
    }
  });
});
