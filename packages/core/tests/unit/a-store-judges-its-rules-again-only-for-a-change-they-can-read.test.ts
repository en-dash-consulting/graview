import { describe, expect, it, vi } from "vitest";
import { Store, type AnySchema, type GraviewApp } from "../../src/index.js";
import { compileDocument } from "../../src/check.js";
import { ruleReach } from "../../src/document/computed-reach.js";
import { computedReach } from "../../src/blocks.js";
import { heldShapesOf } from "../../src/document/rules.js";

/*
 * A STORE JUDGES ITS RULES AGAIN ONLY FOR A CHANGE THEY CAN READ (HQ
 * feature:f-hq-feels-laggy).
 *
 * On a large app a lease renewed by somebody else every few minutes — a
 * record no rule is about — had an open page judge every rule over every
 * record again. A rule written in the rule language says what it can read:
 * the kind it judges, the relations and kinds its words name, and what the
 * computed values of those kinds read in turn. A write that touches none of
 * them carries the store's judgment past it; one that does has the rules
 * judged again where it reached (HQ
 * feature:f-live-write-costs-what-it-touches: each record whose verdict
 * read what it wrote), and a rule over the whole graph, or one that cannot
 * say what it reads, is judged again at every change.
 */
const doc = {
  format: "graview-document",
  formatVersion: 1,
  name: "Factory",
  kinds: {
    feature: { fields: { name: { type: "string", required: true }, stage: { type: "string" } }, edges: { partOf: { to: ["area"], cardinality: "one" } }, computed: { demand: { expr: "sum(in('became'), votes)" } } },
    request: { fields: { name: { type: "string", required: true } }, edges: { became: { to: ["feature"] }, votedBy: { to: ["person"] } }, computed: { votes: { expr: "count(out('votedBy'))" } } },
    area: { fields: { name: { type: "string", required: true } } },
    person: { people: true, fields: { name: { type: "string", required: true } } },
    lease: { fields: { name: { type: "string", required: true }, until: { type: "string" } } },
  },
  rules: {
    placed: { title: "Every feature is in an area", over: "feature", require: "count(partOf) > 0" },
    wanted: { title: "A shipped feature was asked for", over: "feature", when: "stage == 'shipped'", require: "demand > 0" },
  },
  acts: {
    renew: { title: "Renew", on: "lease", args: { until: { type: "string", required: true } }, effects: [{ set: { until: "$until" } }] },
    rename: { title: "Rename", on: "area", args: { to: { type: "string", required: true } }, effects: [{ set: { name: "$to" } }] },
    ship: { title: "Ship", on: "feature", effects: [{ set: { stage: "shipped" } }] },
    vote: { title: "Vote", on: "request", connects: "votedBy" },
  },
};

function opened(document: Record<string, unknown> = doc) {
  const compiled = compileDocument(document, { today: () => "2026-12-11" });
  if (!compiled.ok) throw new Error(`the document compiles: ${JSON.stringify(compiled.findings.filter((f) => f.severity === "error"))}`);
  const app = compiled.app as GraviewApp<AnySchema>;
  // Every judgment a rule makes is one call to its evaluate, counted before the store holds the rules as they are.
  const judged = vi.fn();
  for (const rule of (app.invariants ?? []) as unknown as { evaluate: (...args: unknown[]) => unknown }[]) {
    const evaluate = rule.evaluate.bind(rule);
    rule.evaluate = (...args: unknown[]) => {
      judged();
      return evaluate(...args);
    };
  }
  const store = new Store<AnySchema>({
    schema: app.schema,
    mutations: (app.mutations ?? []) as never,
    invariants: (app.invariants ?? []) as never,
    snapshot: {
      nodes: [
        { id: "f1", kind: "feature", name: "Lists stay quick" },
        { id: "f2", kind: "feature", name: "Views stay quick" },
        { id: "a1", kind: "area", name: "Lists" },
        { id: "r1", kind: "request", name: "Quicker lists" },
        { id: "p1", kind: "person", name: "Ada" },
        { id: "l1", kind: "lease", name: "A lease", until: "2026-12-11T10:00:00Z" },
      ] as never,
      edges: [
        { kind: "partOf", from: "f1", to: "a1" },
        { kind: "became", from: "r1", to: "f1" },
      ] as never,
    },
  });
  return { store, judged, schema: app.schema };
}

describe("what a rule and a computed value can read", () => {
  it("is the kind judged, the relations named, and what the computed values of each kind reached read in turn", () => {
    const { schema } = opened();
    const rules = (opened().store as unknown as { invariants: { name: string; reads?: (schema: AnySchema) => unknown }[] }).invariants;
    const wanted = rules.find((rule) => rule.name === "wanted")!.reads!(schema) as { kinds: Set<string>; edges: Set<string> };
    expect([...wanted.kinds].sort()).toEqual(["feature", "person", "request"]);
    expect([...wanted.edges].sort()).toEqual(["became", "votedBy"]);
    const placed = ruleReach(schema, heldShapesOf(schema), "feature", { t: "member", object: { t: "ident", name: "partOf", at: 0 }, name: "name", at: 0 })!;
    expect([...placed.kinds].sort()).toEqual(["area", "feature", "person", "request"]);
  });

  it("takes in the people kinds, through whom a record's maker and last toucher are said", () => {
    const { schema } = opened();
    expect([...ruleReach(schema, heldShapesOf(schema), "area", { t: "ident", name: "updatedBy", at: 0 })!.kinds].sort()).toEqual(["area", "person"]);
  });

  it("cannot be told of a sweep or a walk whose kind or relation is not written out, nor of the whole graph's facts", () => {
    const sweeping = { ...doc, kinds: { ...doc.kinds, area: { fields: { name: { type: "string", required: true } }, computed: { anyOf: { expr: "count(all(name))" } } } } };
    const { schema } = opened(sweeping);
    expect(computedReach(schema, ["area"])).toBeUndefined();
    expect(computedReach(schema, ["lease"])).toEqual({ kinds: new Set(["lease"]), edges: new Set() });
    expect(ruleReach(schema, heldShapesOf(schema), "feature", { t: "call", fn: "fact", args: [{ t: "lit", value: "fresh", at: 0 }], at: 0 })).toBeUndefined();
  });
});

describe("a store judges its rules again only for a change they can read", () => {
  it("carries its judgment past a lease renewed, and answers what it answered", () => {
    const { store, judged } = opened();
    const before = store.violations();
    expect(before.map((violation) => violation.subjectId)).toEqual(["f2"]);
    const once = judged.mock.calls.length;
    store.apply({ name: "renew", args: { id: "l1", until: "2026-12-11T11:00:00Z" } });
    store.apply({ name: "renew", args: { id: "l1", until: "2026-12-11T12:00:00Z" } });
    expect(store.violations()).toEqual(before);
    expect(judged.mock.calls.length).toBe(once);
  });

  it("judges again for a change to a kind a rule judges, one a relation it names reaches, or one a computed value it reads reads", () => {
    const { store, judged } = opened();
    store.violations();
    let at = judged.mock.calls.length;
    store.apply({ name: "ship", args: { id: "f2" } });
    expect(store.violations().map((violation) => `${violation.invariant}:${violation.subjectId}`).sort()).toEqual(["placed:f2", "wanted:f2"]);
    expect(judged.mock.calls.length).toBeGreaterThan(at);
    at = judged.mock.calls.length;
    store.apply({ name: "rename", args: { id: "a1", to: "Long lists" } });
    store.violations();
    expect(judged.mock.calls.length).toBeGreaterThan(at);
    // A vote on a request no shipped feature came from reaches no verdict that read it: nothing is judged again.
    at = judged.mock.calls.length;
    store.apply({ name: "vote", args: { id: "r1", to: "p1" } } as never);
    store.violations();
    expect(judged.mock.calls.length).toBe(at);
    // Once the feature it became is shipped, its demand is read, and a vote on it has that feature judged again.
    const shipped = opened();
    shipped.store.apply({ name: "ship", args: { id: "f1" } });
    expect(shipped.store.violations().map((violation) => `${violation.invariant}:${violation.subjectId}`).sort()).toEqual(["placed:f2", "wanted:f1"]);
    at = shipped.judged.mock.calls.length;
    shipped.store.apply({ name: "vote", args: { id: "r1", to: "p1" } } as never);
    expect(shipped.store.violations().map((violation) => `${violation.invariant}:${violation.subjectId}`).sort()).toEqual(["placed:f2"]);
    expect(shipped.judged.mock.calls.length).toBeGreaterThan(at);
  });

  it("judges again a rule that read a computed value another rule had worked out first, when what that value read changes", () => {
    const twice = opened({ ...doc, rules: { ...doc.rules, counted: { title: "A feature's demand is counted", over: "feature", require: "demand >= 0" }, quiet: { title: "A feature nobody voted for yet", over: "feature", require: "demand < 1" } } });
    expect(twice.store.violations().map((violation) => `${violation.invariant}:${violation.subjectId}`).sort()).toEqual(["placed:f2"]);
    twice.store.apply({ name: "vote", args: { id: "r1", to: "p1" } } as never);
    expect(twice.store.violations().map((violation) => `${violation.invariant}:${violation.subjectId}`).sort()).toEqual(["placed:f2", "quiet:f1"]);
  });

  it("judges again only the records whose verdict read what a change wrote", () => {
    const { store, judged } = opened();
    store.violations();
    const at = judged.mock.calls.length;
    store.apply({ name: "ship", args: { id: "f2" } });
    store.violations();
    // Two rules over f2, and nothing of f1's: two judgments, not four.
    expect(judged.mock.calls.length - at).toBe(2);
  });

  it("judges nothing again for an act refused and put back, and judges a rule over the whole graph again at every change", () => {
    const { store, judged } = opened();
    const before = store.violations();
    const at = judged.mock.calls.length;
    // What a refused act wrote is put back, and the store knows each record it was.
    expect(() => store.apply({ name: "renew", args: { id: "no-such-lease", until: "x" } })).toThrow();
    expect(store.violations()).toEqual(before);
    store.apply({ name: "renew", args: { id: "l1", until: "2026-12-11T11:00:00Z" } });
    expect(store.violations()).toEqual(before);
    expect(judged.mock.calls.length).toBe(at);

    const facts = opened({ ...doc, rules: { ...doc.rules, some: { title: "There is a feature", over: "graph", require: "count(all('feature')) > 0" } } });
    facts.store.violations();
    const was = facts.judged.mock.calls.length;
    facts.store.apply({ name: "renew", args: { id: "l1", until: "2026-12-11T11:00:00Z" } });
    facts.store.violations();
    expect(facts.judged.mock.calls.length).toBeGreaterThan(was);
  });
});

describe("a rehearsal that asks only whether an act goes through", () => {
  it("judges no rule, and refuses as the act refuses", () => {
    const { store, judged } = opened();
    store.violations();
    const at = judged.mock.calls.length;
    expect(store.preview({ name: "ship", args: { id: "f1" } }, undefined, { judged: false }).violationsAfter).toEqual([]);
    expect(judged.mock.calls.length).toBe(at);
    expect(() => store.preview({ name: "ship", args: { id: "no-such-feature" } }, undefined, { judged: false })).toThrow();
    // Asked whole, it says what the act would break.
    expect(store.preview({ name: "ship", args: { id: "f2" } }).violationsAfter.map((violation) => violation.invariant)).toContain("wanted");
  });
});
