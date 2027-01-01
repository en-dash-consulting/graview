import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import { labelOf, refusalOf, Store, type AnySchema, type MutationCall, type Principal } from "../../src/index.js";
import { keptArguments } from "../../src/forms.js";
import { search } from "../../src/search.js";
import { answerSeenBy, mayRun } from "../../src/seat.js";
import { listCsvRows, toCsv } from "../../src/csv.js";
import { readableFields } from "../../src/words.js";
import { withComputed } from "../../src/blocks.js";
import { readLinkedRecord } from "../../src/linked.js";
import { untouched } from "../../src/graph/touched.js";
import { FIELD_SIGHT } from "../../src/permissions/sight.js";
import { member, MUTATIONS, policy, schema, visitor, world } from "../support/kept-billing.js";

/**
 * A SEAT IS SERVED A RECORD WHOSE REQUIRED FIELD IT MAY NOT SEE (Graview HQ
 * feature:f-sights-say-a-control-plane).
 *
 * Every workspace needs a billing contact, and visitors are shown only its
 * name and slug. The visitor was served no workspace at all, since a
 * record without a field its kind requires could not be served. Now the
 * record is served with the field withheld. Each claim compares the world
 * where Acme's billing contact is one address with the world where it is
 * another, and finds nothing the visitor reads that differs: the graph,
 * the log, its problems, a search, a name, an export, a linked read, its
 * own acts and their refusals.
 */
const BILLING = /acme\.test|else\.test/;

/** Everything one seat reads of a store, minted ids and clocks said alike. */
function reads(store: Store<AnySchema>, seat: Principal): string {
  const view = store.seenBy(seat);
  const found = (query: string) => search(store, query, { principal: seat }).hits.map((hit) => ("id" in hit ? hit.id : hit.about));
  const rows = listCsvRows({ words: { labelOf, readableFields, withComputed }, schema: view.schema, graph: view.graph, kind: "workspace", groups: [{ nodes: view.graph.nodesOfKind("workspace" as never) as never }], grouped: false });
  return JSON.stringify({
    snapshot: view.snapshot(),
    log: view.log.all(),
    batches: view.batches(),
    problems: view.violations(),
    findings: view.findings(),
    undo: view.batches().map((batch) => view.canUndo(batch.id)),
    searches: [found("bill"), found("pay"), found("acme.test"), found("else"), found("Acme")],
    names: [store.resolveRef({ name: "id", kinds: ["workspace"] }, "Acme", seat)],
    csv: toCsv(rows),
    linked: readLinkedRecord(store, { address: "@here/workspaces", kind: "workspace", id: "workspace:acme" }, seat),
  })
    .replace(/(batch|op):[a-z0-9:]+/g, "$1:minted")
    .replace(/"(at|createdAt|updatedAt)":"[^"]*"/g, '"$1":"now"');
}

/** What a seat is told of one call: its answer as served, or its refusal, and everything it reads after. */
function told(store: Store<AnySchema>, call: MutationCall, author: Principal): string {
  let answer: unknown;
  try {
    answer = answerSeenBy(store, author, store.apply(call, { author }));
  } catch (error) {
    answer = { refused: refusalOf(error) };
  }
  return JSON.stringify({ answer, after: reads(store, author) }).replace(/(batch|op):[a-z0-9:]+/g, "$1:minted").replace(/"(at|createdAt|updatedAt)":"[^"]*"/g, '"$1":"now"');
}

describe("a seat is served a record whose required field it may not see", () => {
  it("serves the visitor the workspace without its billing contact, where it was served none", () => {
    const view = world("bill@acme.test").seenBy(visitor);
    expect(untouched(view.graph.getNode("workspace:acme")!)).toEqual({ id: "workspace:acme", kind: "workspace", name: "Acme Co", slug: "acme" });
    expect(view.snapshot().nodes.map((node) => node.id)).toContain("workspace:acme");
  });

  it("still serves the member, whom a sight shows every field, the billing contact", () => {
    expect(world("bill@acme.test").seenBy(member).graph.getNode("workspace:acme")).toMatchObject({ billing: "bill@acme.test" });
  });

  it("tells the visitor nothing that differs between one billing contact and another — graph, log, problems, search, names, export, linked read", () => {
    const one = reads(world("bill@acme.test", "pay@acme.test"), visitor);
    expect(one).toBe(reads(world("one@else.test", "two@else.test"), visitor));
    expect(one).not.toMatch(BILLING);
    expect(one).toContain("Acme Co");
  });

  it("says no problem of a record served without its required field: it fits as the visitor holds it", () => {
    const view = world("bill@acme.test").seenBy(visitor);
    expect(view.findings()).toEqual([]);
  });

  it("tells the visitor nothing of a billing contact that no longer fits its declaration: no problem of the field, no repair that holds its value", () => {
    const misfit = (billing: number) => {
      const store = new Store<AnySchema>({ schema: schema as never, mutations: MUTATIONS as never, policy, snapshot: { nodes: [{ id: "workspace:acme", kind: "workspace", name: "Acme", slug: "acme", billing }], edges: [] } as never });
      return { store, said: JSON.stringify(store.seenBy(visitor).findings()) };
    };
    const one = misfit(4040);
    expect(one.store.findings()).toContainEqual(expect.objectContaining({ id: "workspace:acme", detail: "billing" }));
    expect(one.store.seenBy(member).findings()).toContainEqual(expect.objectContaining({ detail: "billing" }));
    expect(one.said).toBe(misfit(5050).said);
    expect(one.said).not.toContain("4040");
    expect(one.said).not.toContain("billing");
  });

  it("still tells the member, who sees the field, every value", () => {
    expect(reads(world("bill@acme.test", "pay@acme.test"), member)).not.toBe(reads(world("one@else.test", "two@else.test"), member));
  });

  it("keeps the field out of a linked read, which reads the record as the visitor is served it", () => {
    const linked = readLinkedRecord(world("bill@acme.test"), { address: "@here/workspaces", kind: "workspace", id: "workspace:acme" }, visitor);
    expect(linked).not.toBeNull();
    expect(JSON.stringify(linked)).not.toMatch(BILLING);
  });

  it("lets the visitor run an act that needs nothing it is kept from, and answers it the same whatever the billing contact", () => {
    const rename: MutationCall = { name: "rename-workspace", args: { id: "workspace:acme", name: "Acme Inc" } };
    const answer = told(world("bill@acme.test"), rename, visitor);
    expect(answer).toBe(told(world("one@else.test"), rename, visitor));
    expect(answer).toContain("Acme Inc");
    expect(answer).not.toMatch(BILLING);
  });
});

describe("an act that must set a field the seat may not see", () => {
  it("asks the visitor for no billing contact, on the record it acts on or one it makes", () => {
    const store = world("bill@acme.test");
    const act = (name: string) => MUTATIONS.find((one) => one.name === name)!;
    expect([...keptArguments(store, visitor, act("set-billing") as never, "workspace:acme")]).toEqual(["billing"]);
    expect([...keptArguments(store, visitor, act("add-workspace") as never)]).toEqual(["billing"]);
    expect([...keptArguments(store, member, act("set-billing") as never, "workspace:acme")]).toEqual([]);
  });

  it("is refused before it is offered: mayRun says the visitor cannot run it, by its sight, whatever it would be handed", () => {
    const store = world("bill@acme.test");
    // An act that writes only what the sight keeps was refused already, as an argument it does not take.
    expect(mayRun(store, visitor, { act: "set-billing", record: "workspace:acme" })).toMatchObject({ answer: "refused", rule: "arguments" });
    expect(mayRun(store, visitor, { act: "add-workspace" })).toMatchObject({ answer: "refused", rule: "sight" });
    expect(mayRun(store, visitor, { act: "rename-workspace", record: "workspace:acme" })).toMatchObject({ answer: "fill", toFill: ["name"] });
    expect(mayRun(store, member, { act: "set-billing", record: "workspace:acme" })).toMatchObject({ answer: "fill", toFill: ["billing"] });
  });

  it("is refused when run, the same refusal whatever the field held and whatever was written, and the record keeps its value", () => {
    const write = (billing: string, value: string) => told(world(billing), { name: "set-billing", args: { id: "workspace:acme", billing: value } }, visitor);
    const refused = JSON.parse(write("bill@acme.test", "")).answer.refused;
    expect(refused.reason).toBe("invalid");
    expect(JSON.stringify(refused)).toContain('does not take \\"billing\\"');
    expect(write("bill@acme.test", "")).toBe(write("one@else.test", ""));
    expect(write("bill@acme.test", "bill@acme.test")).toBe(write("one@else.test", "bill@acme.test"));
    const store = world("bill@acme.test");
    for (const value of ["", "x@y.test"]) expect(() => store.apply({ name: "set-billing", args: { id: "workspace:acme", billing: value } }, { author: visitor })).toThrow(/does not take "billing"/);
    expect(store.graph.getNode("workspace:acme")).toMatchObject({ billing: "bill@acme.test" });
  });

  it("refuses a visitor who makes a workspace, with a billing contact or without", () => {
    const store = world("bill@acme.test");
    expect(() => store.apply({ name: "add-workspace", args: { name: "Beta", slug: "beta", billing: "b@beta.test" } }, { author: visitor })).toThrow(/does not take "billing"/);
    expect(() => store.apply({ name: "add-workspace", args: { name: "Beta", slug: "beta" } }, { author: visitor })).toThrow();
    expect(store.graph.getNode("workspace:beta")).toBeUndefined();
  });
});

describe("a page holding what its host served the visitor", () => {
  /** The visitor's page: a store made from what the host served it, as `openRemote` makes one. */
  function page(host: Store<AnySchema>): Store<AnySchema> {
    const view = host.seenBy(visitor);
    const store = new Store<AnySchema>({ schema: schema as never, mutations: MUTATIONS as never, policy, principal: visitor, snapshot: view.snapshot() as never, log: view.log.all() as never });
    FIELD_SIGHT.served.add(store);
    return store;
  }

  it("takes a workspace its host made after, served without its billing contact, and says no problem of it", () => {
    const host = world("bill@acme.test");
    const held = page(host);
    const from = host.log.length;
    host.apply({ name: "add-workspace", args: { name: "Beta", slug: "beta", billing: "b@beta.test" } }, { author: member });
    held.receive(host.seenBy(visitor).log.all().slice(from));
    expect(untouched(held.graph.getNode("workspace:beta")!)).toEqual({ id: "workspace:beta", kind: "workspace", name: "Beta", slug: "beta" });
    expect(held.findings()).toEqual([]);
    // Its own act on the record, on the page, before the host has it.
    held.apply({ name: "rename-workspace", args: { id: "workspace:beta", name: "Beta Co" } }, { author: visitor });
    expect(held.graph.getNode("workspace:beta")).toMatchObject({ name: "Beta Co" });
  });

  it("is told by the host only a record without the field: the same served log whatever the billing contact", () => {
    const served = (billing: string) => {
      const host = world("bill@acme.test");
      host.apply({ name: "add-workspace", args: { name: "Beta", slug: "beta", billing } }, { author: member });
      return JSON.stringify(host.seenBy(visitor).log.all()).replace(/(batch|op):[a-z0-9:]+/g, "$1:minted").replace(/"(at|createdAt|updatedAt)":"[^"]*"/g, '"$1":"now"');
    };
    expect(served("b@beta.test")).toBe(served("z@else.test"));
    expect(served("b@beta.test")).not.toMatch(/beta\.test/);
  });
});
