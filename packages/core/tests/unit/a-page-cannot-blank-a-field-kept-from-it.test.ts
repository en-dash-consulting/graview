import { describe, expect, it } from "vitest";
import { Store, type AnySchema, type Operation } from "../../src/index.js";
import { keptArguments } from "../../src/forms.js";
import { mayRun } from "../../src/seat.js";
import { describeActForm, creatingActs } from "../../src/document/describe-forms.js";
import { FIELD_SIGHT } from "../../src/permissions/sight.js";
import { member, MUTATIONS, policy, schema, visitor } from "../support/kept-billing.js";

/**
 * A PAGE CANNOT BLANK A FIELD KEPT FROM IT (Graview HQ
 * feature:f-sights-say-a-control-plane).
 *
 * A visitor's page holds what its host served it (`openRemote`): each
 * workspace without the billing contact the kind requires, which the
 * visitor's sight keeps. Field sight is not loaded on such a page, so the
 * page tells what was kept from what it holds: a required field some
 * sight may keep, that the record came without. It takes such a record as
 * it came, says no problem of it, asks for no billing contact in a form,
 * offers no act that cannot run without one, and refuses a write of one,
 * as the host would — so a form can never send an empty value over the
 * real one.
 */
const acme = { id: "workspace:acme", kind: "workspace", name: "Acme Co", slug: "acme" };
const people = [
  { id: "person:mia", kind: "person", name: "Mia" },
  { id: "person:vic", kind: "person", name: "Vic" },
];

/** A store holding what a host served the visitor, marked as `openRemote` marks one — or not, for a store of its own. */
function held(served = true): Store<AnySchema> {
  const store = new Store<AnySchema>({ schema: schema as never, mutations: MUTATIONS as never, policy, principal: visitor, snapshot: { nodes: [...people, acme], edges: [] } as never });
  if (served) FIELD_SIGHT.served.add(store);
  return store;
}

/** The op a host serves the visitor when a member makes a workspace: its record without the billing contact. */
const made = (node: Record<string, unknown>): Operation =>
  ({ id: "op:host-1", seq: 0, batch: "batch:host-1", author: member, intent: "Add Beta", mutation: null, primitives: [{ op: "add-node", node }], reads: [], writes: [node["id"]], at: "2026-12-16T12:00:00.000Z" }) as unknown as Operation;

const act = (name: string) => MUTATIONS.find((one) => one.name === name)!;

describe("a page holding what its host served, field sight not loaded", () => {
  it("is a page without field sight: nothing here judges a field", () => {
    expect(FIELD_SIGHT.on).not.toBe(true);
  });

  it("takes a record its host served without a required field some sight may keep, and says no problem of it", () => {
    const store = held();
    store.receive([made({ id: "workspace:beta", kind: "workspace", name: "Beta", slug: "beta" })]);
    expect(store.graph.getNode("workspace:beta")).toMatchObject({ name: "Beta", slug: "beta" });
    expect(store.graph.getNode("workspace:beta")).not.toHaveProperty("billing");
    expect(store.findings()).toEqual([]);
  });

  it("still refuses what does not fit: a value the record holds is judged, and a required field no sight may keep must be there", () => {
    expect(() => held().receive([made({ id: "workspace:beta", kind: "workspace", name: "Beta", slug: "beta", billing: 5 })])).toThrow(/does not match/);
    expect(() => held().receive([made({ id: "workspace:beta", kind: "workspace", name: "Beta" })])).toThrow(/does not match/);
  });

  it("takes no such record in a store that is not its host's mirror", () => {
    expect(() => held(false).receive([made({ id: "workspace:beta", kind: "workspace", name: "Beta", slug: "beta" })])).toThrow(/does not match/);
    expect(held(false).findings().map((finding) => finding.code)).toEqual(["node-shape"]);
  });

  it("asks for no billing contact, on a workspace it holds without one or on one it would make", () => {
    const store = held();
    expect([...keptArguments(store, visitor, act("set-billing") as never, "workspace:acme")]).toEqual(["billing"]);
    expect([...keptArguments(store, visitor, act("add-workspace") as never)]).toEqual(["billing"]);
    expect([...keptArguments(store, visitor, act("rename-workspace") as never, "workspace:acme")]).toEqual([]);
    expect(describeActForm(store, visitor, act("add-workspace") as never).fields.map((field) => field.name)).toEqual(["name", "slug"]);
  });

  it("tells a workspace served without its contact from its own, served whole, where a sight shows the visitor its own", () => {
    const own = { ...policy, sees: [...(policy.sees ?? []), { roles: ["visitor"], kinds: ["workspace"], own: true }] };
    const mine = { id: "workspace:vics", kind: "workspace", name: "Vic's", slug: "vics", billing: "vic@here.test" };
    const store = new Store<AnySchema>({ schema: schema as never, mutations: MUTATIONS as never, policy: own as never, principal: visitor, snapshot: { nodes: [...people, acme, mine], edges: [] } as never });
    FIELD_SIGHT.served.add(store);
    expect([...keptArguments(store, visitor, act("set-billing") as never, "workspace:acme")]).toEqual(["billing"]);
    expect([...keptArguments(store, visitor, act("set-billing") as never, "workspace:vics")]).toEqual([]);
    expect(mayRun(store, visitor, { act: "set-billing", record: "workspace:acme" })).toMatchObject({ answer: "refused", rule: "sight" });
    expect(mayRun(store, visitor, { act: "set-billing", record: "workspace:vics" })).toMatchObject({ answer: "fill", toFill: ["billing"] });
    expect(() => store.apply({ name: "set-billing", args: { id: "workspace:acme", billing: "" } }, { author: visitor })).toThrow(/does not take "billing"/);
    store.apply({ name: "set-billing", args: { id: "workspace:vics", billing: "new@here.test" } }, { author: visitor });
    expect(store.graph.getNode("workspace:vics")).toMatchObject({ billing: "new@here.test" });
  });

  it("offers no act that cannot run without it: mayRun refuses it by the seat's sight, and no form for making one is said", () => {
    const store = held();
    expect(mayRun(store, visitor, { act: "set-billing", record: "workspace:acme" })).toMatchObject({ answer: "refused", rule: "sight" });
    expect(mayRun(store, visitor, { act: "add-workspace" })).toMatchObject({ answer: "refused", rule: "sight" });
    expect(mayRun(store, visitor, { act: "rename-workspace", record: "workspace:acme" })).toMatchObject({ answer: "fill", toFill: ["name"] });
    expect(creatingActs(store, visitor, "workspace").map((one) => one.name)).toEqual([]);
  });

  it("refuses a write of the billing contact on the page, empty or not, and the record stays as served", () => {
    const store = held();
    for (const billing of ["", "x@y.test"]) {
      expect(() => store.apply({ name: "set-billing", args: { id: "workspace:acme", billing } }, { author: visitor })).toThrow(/does not take "billing"/);
    }
    expect(store.graph.getNode("workspace:acme")).not.toHaveProperty("billing");
    store.apply({ name: "rename-workspace", args: { id: "workspace:acme", name: "Acme Inc" } }, { author: visitor });
    expect(store.graph.getNode("workspace:acme")).toMatchObject({ name: "Acme Inc" });
  });

  it("takes an act that leaves the billing contact unset as no write of it, as the host does, and refuses one that sets it", () => {
    const store = held();
    store.apply({ name: "tidy-workspace", args: { id: "workspace:acme", note: "Open on Fridays" } }, { author: visitor });
    expect(store.graph.getNode("workspace:acme")).toMatchObject({ note: "Open on Fridays" });
    expect(store.graph.getNode("workspace:acme")).not.toHaveProperty("billing");
    expect(() => store.apply({ name: "tidy-workspace", args: { id: "workspace:acme", note: "x", billing: "" } }, { author: visitor })).toThrow(/does not take "billing"/);
  });
});
