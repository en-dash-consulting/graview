import "@graview/core/serving";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { advisoryVoterOf, holdsVisitorKeys, keepsVisitorMakers, Store, visitorAskerOf, visitorsApart, visitorsApartKeyOf, type AnySchema, type Principal, type VisitorKeyLog } from "../../src/index.js";

/*
 * A HOST KEYS WHAT IT KEEPS OF A SEAT'S ANSWER AS CORE SERVES IT APART
 * (HQ feature:f-core-exports-visitor-key-helpers). `visitorsApart` serves
 * one signed-out visitor otherwise than another; a host that keeps a seat's
 * answer splits askers as core does with `visitorsApartKeyOf` (or
 * `visitorAskerOf` and `advisoryVoterOf`), and only once the log names a
 * visitor at all (`holdsVisitorKeys`).
 */

const board = JSON.parse(readFileSync(new URL("../document/fixtures/idea-board.gdd.json", import.meta.url), "utf8"));
board.policy.grants[0].visitors = true;
const compiled = compileDocument(board);
if (!compiled.ok) throw new Error("the idea board does not compile");
const app = compiled.app;
const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const keyed = (key: string): Principal => ({ ...seat, visitorKey: key });
const member: Principal = { kind: "human", id: "ann", roles: [] };
const open = () => new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy!, snapshot: { nodes: [], edges: [] } as never });

describe("advisoryVoterOf", () => {
  it("is the host's key for a shared seat's visitor, a form visitor's own id, and nobody for a person or a shared seat naming no visitor", () => {
    expect(advisoryVoterOf(keyed("key-of-ann"))).toBe("key-of-ann");
    expect(advisoryVoterOf({ kind: "visitor", id: "visitor:form-1", roles: [] })).toBe("visitor:form-1");
    expect(advisoryVoterOf(seat)).toBeUndefined();
    expect(advisoryVoterOf(member)).toBeUndefined();
    expect(advisoryVoterOf(undefined)).toBeUndefined();
  });

  it("is the visitor an agent acts for", () => {
    expect(advisoryVoterOf({ kind: "agent", id: "agent:helper", roles: [], onBehalfOf: keyed("key-of-bea") })).toBe("key-of-bea");
  });
});

describe("visitorsApartKeyOf", () => {
  it("is one key for two seats served alike, and two keys for two visitors served apart", () => {
    const store = open();
    store.apply({ name: "add-idea", args: { title: "A picnic" } } as never, { author: keyed("A") });
    const ops = store.log.all();
    const a = visitorsApart(keyed("A"), ops);
    const b = visitorsApart(keyed("B"), ops);
    expect(a).not.toEqual(b);
    expect(visitorsApartKeyOf(keyed("A"))).not.toBe(visitorsApartKeyOf(keyed("B")));
    // The same visitor, handed as a fresh principal, is served as before and keyed as before.
    expect(visitorsApart(keyed("A"), ops)).toBe(a);
    expect(visitorsApartKeyOf(keyed("A"))).toBe(visitorsApartKeyOf(keyed("A")));
    // Two seats that name no visitor are served alike, and keyed alike.
    expect(visitorsApart(member, ops)).toEqual(visitorsApart(seat, ops));
    expect(visitorsApartKeyOf(member)).toBe(visitorsApartKeyOf(seat));
  });

  it("carries the visitor core names, and never the host's key", () => {
    const key = visitorsApartKeyOf(keyed("key-of-ann"));
    expect(key).toContain(visitorAskerOf(keyed("key-of-ann"))!);
    expect(key).not.toContain("key-of-ann");
  });

  it("keys the host's own seat apart from every other", () => {
    expect(visitorsApartKeyOf({ kind: "system", roles: [] } as never)).not.toBe(visitorsApartKeyOf(seat));
  });
});

describe("holdsVisitorKeys", () => {
  it("is false for a log no visitor acted in, and true once one did", () => {
    const store = open();
    store.apply({ name: "add-idea", args: { title: "A picnic" } } as never, { author: member });
    expect(holdsVisitorKeys(store.log)).toBe(false);
    store.apply({ name: "add-idea", args: { title: "A walk" } } as never, { author: keyed("A") });
    expect(holdsVisitorKeys(store.log)).toBe(true);
  });

  it("is false for a log that holds nothing", () => {
    const log: VisitorKeyLog = { length: 0, horizon: 0, opsFrom: () => [] };
    expect(holdsVisitorKeys(log)).toBe(false);
  });

  it("answers true or false, and nothing of the key", () => {
    const store = open();
    store.apply({ name: "add-idea", args: { title: "A walk" } } as never, { author: keyed("key-of-ann") });
    expect(holdsVisitorKeys(store.log)).toBe(true);
    expect(keepsVisitorMakers(store.log as never)).toBe(false);
  });
});
