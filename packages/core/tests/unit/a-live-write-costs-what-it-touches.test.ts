import { afterEach, describe, expect, it, vi } from "vitest";
import { ARCHIVED, Graph, Store, TouchedRows, type AnySchema, type GraviewApp } from "../../src/index.js";
import { compileDocument } from "../../src/check.js";

/*
 * A LIVE WRITE COSTS WHAT IT TOUCHES (Graview HQ
 * feature:f-live-write-costs-what-it-touches; docs/larger-apps.md, section 7
 * item 3 and D13).
 *
 * A preview is the change made on the live graph and put back from its
 * journal, never a copy of the graph; a change has judged again only the
 * judgments that read what it wrote, a record's dependents up to the
 * fan-out limit and the rest said as still being checked until a sweep or
 * a read judges them; and what a change did is said row by row, for an
 * adapter to save. Whatever the path, the store answers what a store
 * opened on the same graph answers.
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
    quiet: { title: "No feature is asked for by more than two", over: "feature", require: "demand < 3" },
    named: { title: "An area's name is its own", over: "area", require: "count(all('area')) < 4 || name != 'Lists'" },
    few: { title: "The factory keeps to a dozen features", over: "graph", require: "count(all('feature')) <= 12" },
  },
  acts: {
    propose: { title: "Propose", creates: "feature", args: { name: { type: "string", required: true } }, effects: [{ create: "feature", set: { name: "$name" } }] },
    ask: { title: "Ask", creates: "request", args: { name: { type: "string", required: true } }, effects: [{ create: "request", set: { name: "$name" } }] },
    open: { title: "Open an area", creates: "area", args: { name: { type: "string", required: true } }, effects: [{ create: "area", set: { name: "$name" } }] },
    place: { title: "Place", on: "feature", connects: "partOf" },
    become: { title: "Became", on: "request", connects: "became" },
    vote: { title: "Vote", on: "request", connects: "votedBy" },
    ship: { title: "Ship", on: "feature", effects: [{ set: { stage: "shipped" } }] },
    reopen: { title: "Reopen", on: "feature", effects: [{ set: { stage: "open" } }] },
    rename: { title: "Rename", on: "area", args: { to: { type: "string", required: true } }, effects: [{ set: { name: "$to" } }] },
    renew: { title: "Renew", on: "lease", args: { until: { type: "string", required: true } }, effects: [{ set: { until: "$until" } }] },
    retire: { title: "Retire", on: "feature", removes: true },
    withdraw: { title: "Withdraw", on: "request", removes: true },
  },
};

const compiled = compileDocument(doc, { today: () => "2026-12-11" });
if (!compiled.ok) throw new Error(`the document compiles: ${JSON.stringify(compiled.findings.filter((f) => f.severity === "error"))}`);
const app = compiled.app as GraviewApp<AnySchema>;

const SNAPSHOT = {
  nodes: [
    { id: "f1", kind: "feature", name: "Lists stay quick" },
    { id: "f2", kind: "feature", name: "Views stay quick" },
    { id: "a1", kind: "area", name: "Lists" },
    { id: "r1", kind: "request", name: "Quicker lists" },
    { id: "p1", kind: "person", name: "Ada" },
    { id: "p2", kind: "person", name: "Grace" },
    { id: "p3", kind: "person", name: "Edsger" },
    { id: "l1", kind: "lease", name: "A lease", until: "2026-12-11T10:00:00Z" },
  ],
  edges: [
    { kind: "partOf", from: "f1", to: "a1" },
    { kind: "became", from: "r1", to: "f1" },
  ],
};

function storeOver(snapshot: unknown = SNAPSHOT, more: { fanOut?: number } = {}): Store<AnySchema> {
  let n = 0;
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: (app.mutations ?? []) as never,
    invariants: (app.invariants ?? []) as never,
    snapshot: structuredClone(snapshot) as never,
    now: () => "2026-12-11T09:00:00.000Z",
    ids: () => `id${++n}`,
    invariantOptions: { today: "2026-12-11" },
    ...more,
  });
}

/** What a store opened on the same graph answers: the oracle every path is held to. */
const judgedAfresh = (store: Store<AnySchema>) => storeOver(store.snapshot()).violations();

/** A seeded walk: the same acts every run. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** One act, picked at random among those the graph can take now. */
function anAct(store: Store<AnySchema>, random: () => number): { name: string; args: Record<string, unknown> } {
  const pick = <T>(list: readonly T[]): T | undefined => (list.length === 0 ? undefined : list[Math.floor(random() * list.length)]);
  const ids = (kind: string) => (store.graph.nodesOfKind(kind as never) as readonly { readonly id: string }[]).map((node) => node.id);
  const feature = pick(ids("feature"));
  const request = pick(ids("request"));
  const area = pick(ids("area"));
  const person = pick(ids("person"))!;
  const choices = [
    () => ({ name: "propose", args: { name: `Feature ${Math.floor(random() * 1000)}` } }),
    () => ({ name: "ask", args: { name: `Request ${Math.floor(random() * 1000)}` } }),
    () => (random() < 0.3 ? { name: "open", args: { name: random() < 0.5 ? "Lists" : "Views" } } : undefined),
    () => (feature && area ? { name: "place", args: { id: feature, to: area } } : undefined),
    () => (request && feature ? { name: "become", args: { id: request, to: feature } } : undefined),
    () => (request ? { name: "vote", args: { id: request, to: person } } : undefined),
    () => (feature ? { name: "ship", args: { id: feature } } : undefined),
    () => (feature ? { name: "reopen", args: { id: feature } } : undefined),
    () => (area ? { name: "rename", args: { id: area, to: random() < 0.5 ? "Lists" : "Long lists" } } : undefined),
    () => ({ name: "renew", args: { id: "l1", until: `2026-12-11T1${Math.floor(random() * 10)}:00:00Z` } }),
    () => (feature && random() < 0.4 ? { name: "retire", args: { id: feature } } : undefined),
    () => (request && random() < 0.4 ? { name: "withdraw", args: { id: request } } : undefined),
  ];
  for (;;) {
    const act = pick(choices)!();
    if (act) return act;
  }
}

afterEach(() => vi.restoreAllMocks());

describe("a preview of one change", () => {
  it("copies nothing of the graph, and leaves it as it was", () => {
    const store = storeOver();
    store.violations();
    const before = store.snapshot();
    const revision = store.graph.revision;
    const copied = vi.spyOn(Graph, "from");
    const read = vi.spyOn(Graph.prototype, "snapshot");
    const preview = store.preview({ name: "ship", args: { id: "f2" } });
    expect(preview.violationsAfter.map((violation) => `${violation.invariant}:${violation.subjectId}`).sort()).toEqual(["placed:f2", "wanted:f2"]);
    expect(copied).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    copied.mockRestore();
    read.mockRestore();
    expect(store.snapshot()).toEqual(before);
    expect(store.graph.revision).toBe(revision);
    expect(store.violations()).toEqual(judgedAfresh(store));
  });
});

describe("past the fan-out limit", () => {
  // One request that ten features came from: a vote for it reaches each one's demand.
  const many = Array.from({ length: 10 }, (_, at) => `g${at}`);
  const crowded = {
    nodes: [...SNAPSHOT.nodes, ...many.map((id) => ({ id, kind: "feature", name: `Lists, part ${id}` }))],
    edges: [...SNAPSHOT.edges, ...many.flatMap((id) => [{ kind: "partOf", from: id, to: "a1" }, { kind: "became", from: "r1", to: id }])],
  };
  const said = (store: Store<AnySchema>) => store.violations().map((violation) => `${violation.invariant}:${violation.subjectId}`).sort();

  it("judges the record changed and its dependents up to the limit, says the rest are still being checked, and judges them in a sweep", () => {
    const store = storeOver(crowded, { fanOut: 1 });
    expect(said(store)).toEqual(["placed:f2"]);
    const results = ["p1", "p2", "p3"].map((to) => store.apply({ name: "vote", args: { id: "r1", to } } as never));
    const checking = results.at(-1)!.checking;
    expect(checking?.judgments).toBeGreaterThan(0);
    expect(checking?.said).toMatch(/^Still checking/);
    expect(store.checking()).toEqual(checking);
    // What is still being checked says what it said before the change: not every feature is said to be asked for by three yet.
    expect(said(store).length).toBeLessThan(12);
    store.sweep(Number.POSITIVE_INFINITY);
    expect(store.checking()).toBeUndefined();
    expect(said(store)).toEqual(["placed:f2", "quiet:f1", ...many.map((id) => `quiet:${id}`)].sort());
    expect(store.violations()).toEqual(judgedAfresh(store));
  });

  it("judges a record it is still checking when that record is asked for", () => {
    const store = storeOver(crowded, { fanOut: 0 });
    store.violations();
    for (const to of ["p1", "p2", "p3"]) store.apply({ name: "vote", args: { id: "r1", to } } as never);
    expect(store.checking()).toBeDefined();
    expect(said(store)).not.toContain("quiet:g9");
    store.sweep(Number.POSITIVE_INFINITY, ["g9"]);
    expect(said(store)).toContain("quiet:g9");
  });

  it("judges a limit's worth more at each read, until nothing is left to check", () => {
    const store = storeOver(crowded, { fanOut: 2 });
    store.violations();
    for (const to of ["p1", "p2", "p3"]) store.apply({ name: "vote", args: { id: "r1", to } } as never);
    const left = [store.checking()?.judgments ?? 0];
    while (left.at(-1)! > 0 && left.length < 20) {
      store.violations();
      left.push(store.checking()?.judgments ?? 0);
    }
    expect(left.at(-1)).toBe(0);
    for (let at = 1; at < left.length; at++) expect(left[at]).toBe(Math.max(0, left[at - 1]! - 2));
    expect(store.violations()).toEqual(judgedAfresh(store));
  });

  it("leaves nothing to check when a change reaches no more than the limit", () => {
    const store = storeOver(crowded);
    store.violations();
    const result = store.apply({ name: "vote", args: { id: "r1", to: "p1" } } as never);
    expect(result.checking).toBeUndefined();
    expect(store.checking()).toBeUndefined();
  });
});

describe("a run of writes", () => {
  it("is ended by an act refused before it writes, and by a rebase whose pending act is refused now", () => {
    const store = new Store<AnySchema>({
      schema: app.schema,
      mutations: (app.mutations ?? []) as never,
      invariants: (app.invariants ?? []) as never,
      snapshot: structuredClone(SNAPSHOT) as never,
      policy: { grants: [{ roles: ["maker"], mutations: "*" }] },
    });
    const open = () => (store.graph as unknown as { trials: unknown[] }).trials.length;
    const maker = { kind: "human", id: "person:ada", roles: ["maker"] } as const;
    const nobody = { kind: "human", id: "person:bo", roles: [] } as const;
    expect(() => store.apply({ name: "ship", args: { id: "f2" } }, { author: nobody as never })).toThrow();
    expect(open()).toBe(0);
    store.apply({ name: "ship", args: { id: "f2" } }, { author: maker as never });
    expect(open()).toBe(0);
  });

  it("judges a rule again when a record its walk passed over comes back from being set aside", () => {
    const store = storeOver();
    const said = () => store.violations().map((violation) => `${violation.invariant}:${violation.subjectId}`).sort();
    expect(said()).toEqual(["placed:f2"]);
    const archive = (id: string, on: boolean) => {
      store.applyPrimitives([{ op: "patch-node", id, before: { [ARCHIVED]: on ? undefined : true }, after: { [ARCHIVED]: on ? true : undefined } }]);
    };
    archive("a1", true);
    expect(said()).toEqual(["placed:f1", "placed:f2"]);
    archive("a1", false);
    expect(said()).toEqual(["placed:f2"]);
    expect(store.violations()).toEqual(judgedAfresh(store));
  });
});

describe("whatever the path, the store answers what a store opened on its graph answers", () => {
  for (const seed of [1, 7, 42, 1066]) {
    it(`over two hundred acts, undos, previews and refusals, walk ${seed}`, () => {
      const random = seeded(seed);
      const store = storeOver();
      const narrow = storeOver(SNAPSHOT, { fanOut: 1 });
      // What each change touched, folded onto the graph it began from, is the graph: order and all.
      const rows = new TouchedRows(structuredClone(SNAPSHOT) as never);
      let whole = false;
      store.subscribe((_diff, _ops, touched) => {
        if (touched) rows.fold(touched as never);
        else whole = true;
      });
      const batches: [string, string][] = [];
      for (let step = 0; step < 200; step++) {
        const roll = random();
        const before = store.snapshot();
        if (roll < 0.15 && batches.length > 0) {
          const batch = batches[Math.floor(random() * batches.length)]!;
          const refused = [store, narrow].map((one, at) => {
            try {
              one.undo(batch[at]!);
              return "undone";
            } catch (error) {
              // An undo a later change stands on is refused, and changes nothing.
              return (error as Error).name;
            }
          });
          expect(refused[1], `step ${step}: undo of ${batch[0]}`).toBe(refused[0]);
        } else if (roll < 0.25) {
          const act = anAct(store, random);
          for (const one of [store, narrow]) {
            try {
              one.preview(act as never);
            } catch {
              // Refused as the act would be.
            }
            expect(one.snapshot(), `a preview of ${act.name} leaves the graph as it was`).toEqual(before);
          }
        } else {
          const act = anAct(store, random);
          const made = [store, narrow].map((one) => {
            try {
              return one.apply(act as never).batch;
            } catch (error) {
              expect(one.snapshot(), `a refused ${act.name} leaves the graph as it was`).toEqual(before);
              return `refused: ${String(error)}`;
            }
          });
          expect(made[1]!.startsWith("refused"), `step ${step}: ${JSON.stringify(act)}`).toBe(made[0]!.startsWith("refused"));
          if (!made[0]!.startsWith("refused")) batches.push([made[0]!, made[1]!]);
        }
        expect(narrow.snapshot()).toEqual(store.snapshot());
        const fresh = judgedAfresh(store);
        expect(store.violations(), `step ${step}`).toEqual(fresh);
        narrow.sweep(Number.POSITIVE_INFINITY);
        expect(narrow.violations(), `step ${step}, past a limit of one`).toEqual(fresh);
        if (!whole) expect(rows.saved(), `step ${step}: what each change touched`).toEqual(store.snapshot());
      }
      expect(whole).toBe(false);
    }, 60_000);
  }
});
