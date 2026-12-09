import { describe, expect, it } from "vitest";
import { z } from "zod";
import { compileDocument } from "../../src/check.js";
import { createSchema, defineNode, edgeId, Store, type AnySchema, type GraphEdge, type GraviewApp, type Policy, type Principal } from "../../src/index.js";

/**
 * A MERGE KEEPS THE KEPT RECORD'S OWN ONE-TO-ONE LINKS (Roadmap
 * f-merge-keeps-target-links). `merge-<kind>` moved every link of the
 * merged record onto the one kept, so a feature's `partOf` (one area) was
 * overwritten: merging a Cloud feature into an iOS one refiled the iOS
 * feature under Cloud. The kept record's own value of a relation of one
 * stays; the merged record's moves only where the kept one has none, and
 * the sentence names each link dropped. Relations of many move as ever,
 * never doubled, and undo puts both records and every link back.
 */

const area = defineNode("area", { fields: z.object({ label: z.string(), secret: z.boolean().optional() }).strict() });
const person = defineNode("person", { fields: z.object({ label: z.string() }).strict() });
const tag = defineNode("tag", { fields: z.object({ label: z.string() }).strict() });
const feature = defineNode("feature", {
  fields: z.object({ label: z.string() }).strict(),
  edges: {
    partOf: { to: ["area"], cardinality: "one" },
    owner: { to: ["person"], cardinality: "one" },
    tagged: { to: ["tag"] },
    supersedes: { to: ["feature"], cardinality: "one" },
  },
});
const brief = defineNode("brief", { fields: z.object({ label: z.string() }).strict(), edges: { about: { to: ["feature"], cardinality: "one" } } });
const schema = createSchema([area, person, tag, feature, brief]);

const seed = {
  nodes: [
    { id: "area-cloud", kind: "area", label: "Cloud" },
    { id: "area-ios", kind: "area", label: "iOS" },
    { id: "ann", kind: "person", label: "Ann" },
    { id: "bob", kind: "person", label: "Bob" },
    { id: "sync", kind: "tag", label: "Sync" },
    { id: "offline", kind: "tag", label: "Offline" },
    { id: "f-cloud", kind: "feature", label: "Sync drafts (Cloud)" },
    { id: "f-ios", kind: "feature", label: "Sync drafts (iOS)" },
    { id: "f-bare", kind: "feature", label: "Sync drafts" },
    { id: "b-1", kind: "brief", label: "Ask about drafts" },
  ],
  edges: [
    { kind: "partOf", from: "f-cloud", to: "area-cloud" },
    { kind: "owner", from: "f-cloud", to: "ann" },
    { kind: "tagged", from: "f-cloud", to: "sync" },
    { kind: "tagged", from: "f-cloud", to: "offline" },
    { kind: "partOf", from: "f-ios", to: "area-ios" },
    { kind: "tagged", from: "f-ios", to: "sync" },
    { kind: "about", from: "b-1", to: "f-cloud" },
  ],
};

const storeOf = () => new Store({ schema, mutations: [], snapshot: structuredClone(seed) as never });
const merge = (store: Store<typeof schema>, id: string, into: string) => store.apply({ name: "merge-feature", args: { id, into } });
const linksOf = (store: Store<typeof schema>): string[] => store.graph.allEdges({ archived: "all" }).map((edge: GraphEdge) => edgeId(edge)).sort();

describe("a merge keeps the kept record's own one-to-one links", () => {
  it("keeps the target's value of a relation of one, and does not refile it under the merged record's", () => {
    const store = storeOf();
    merge(store, "f-cloud", "f-ios");
    expect(store.graph.out("f-ios", "partOf").map((n) => n.id)).toEqual(["area-ios"]);
    expect(store.graph.isArchived("f-cloud")).toBe(true);
  });

  it("moves the merged record's value of a relation of one where the target has none", () => {
    const store = storeOf();
    merge(store, "f-cloud", "f-ios");
    expect(store.graph.out("f-ios", "owner").map((n) => n.id)).toEqual(["ann"]);
    const bare = storeOf();
    merge(bare, "f-cloud", "f-bare");
    expect(bare.graph.out("f-bare", "partOf").map((n) => n.id)).toEqual(["area-cloud"]);
  });

  it("moves relations of many as ever, without a duplicate, and links into the merged record too", () => {
    const store = storeOf();
    merge(store, "f-cloud", "f-ios");
    expect(store.graph.out("f-ios", "tagged").map((n) => n.id).sort()).toEqual(["offline", "sync"]);
    expect(linksOf(store).filter((link) => link === edgeId({ kind: "tagged", from: "f-ios", to: "sync" }))).toHaveLength(1);
    expect(store.graph.out("b-1", "about").map((n) => n.id)).toEqual(["f-ios"]);
    expect(store.graph.out("f-cloud", undefined, { archived: "all" })).toEqual([]);
  });

  it("names each link it dropped in its sentence, and nothing when it drops none", () => {
    const store = storeOf();
    const result = merge(store, "f-cloud", "f-ios");
    expect(result.intent).toBe("Merge Sync drafts (Cloud) into Sync drafts (iOS), dropping its part of Cloud (Sync drafts (iOS) keeps iOS)");
    const bare = storeOf();
    expect(merge(bare, "f-cloud", "f-bare").intent).toBe("Merge Sync drafts (Cloud) into Sync drafts");
  });

  it("names every relation of one it dropped", () => {
    const store = new Store({ schema, mutations: [], snapshot: { ...structuredClone(seed), edges: [...seed.edges, { kind: "owner", from: "f-ios", to: "bob" }] } as never });
    const result = merge(store, "f-cloud", "f-ios");
    expect(result.intent).toBe("Merge Sync drafts (Cloud) into Sync drafts (iOS), dropping its part of Cloud (Sync drafts (iOS) keeps iOS) and its owner Ann (Sync drafts (iOS) keeps Bob)");
    expect(store.graph.out("f-ios", "owner").map((n) => n.id)).toEqual(["bob"]);
  });

  it("is undone as one: both records and every link back as they were", () => {
    const store = storeOf();
    const before = linksOf(store);
    const result = merge(store, "f-cloud", "f-ios");
    store.undo(result.batch);
    expect(store.graph.isArchived("f-cloud")).toBe(false);
    expect(linksOf(store)).toEqual(before);
  });

  it("takes a link from the kept record to the merged one for no value of its own, and moves the merged one's", () => {
    const store = new Store({
      schema,
      mutations: [],
      snapshot: {
        ...structuredClone(seed),
        nodes: [...seed.nodes, { id: "f-old", kind: "feature", label: "Old drafts" }],
        edges: [...seed.edges, { kind: "supersedes", from: "f-ios", to: "f-cloud" }, { kind: "supersedes", from: "f-cloud", to: "f-old" }],
      } as never,
    });
    const result = merge(store, "f-cloud", "f-ios");
    expect(store.graph.out("f-ios", "supersedes").map((n) => n.id)).toEqual(["f-old"]);
    expect(result.intent).not.toContain("supersedes");
  });

  it("tells two linked records of one name apart by id", () => {
    const store = new Store({
      schema,
      mutations: [],
      snapshot: { ...structuredClone(seed), nodes: seed.nodes.map((node) => (node.id === "area-ios" ? { ...node, label: "Cloud" } : node)) } as never,
    });
    expect(merge(store, "f-cloud", "f-ios").intent).toBe("Merge Sync drafts (Cloud) into Sync drafts (iOS), dropping its part of Cloud (area-cloud) (Sync drafts (iOS) keeps Cloud (area-ios))");
  });

  it("decides as the seat sees the kept record: a value it may not see is replaced, never a seen link dropped on its account", () => {
    const policy: Policy = {
      roles: ["staff"],
      grants: [{ roles: "*", mutations: "*" }],
      sees: [
        { roles: ["staff"], kinds: ["person", "tag", "feature", "brief"] },
        { roles: ["staff"], kinds: ["area"], unless: { field: "secret", is: [true] } },
      ],
    };
    const staff: Principal = { kind: "human", id: "s", roles: ["staff"] };
    const store = new Store({
      schema,
      mutations: [],
      policy,
      snapshot: { ...structuredClone(seed), nodes: seed.nodes.map((node) => (node.id === "area-ios" ? { ...node, secret: true } : node)) } as never,
    });
    const before = linksOf(store);
    const result = store.apply({ name: "merge-feature", args: { id: "f-cloud", into: "f-ios" } }, { author: staff });
    expect(result.intent).toBe("Merge Sync drafts (Cloud) into Sync drafts (iOS)");
    expect(store.graph.out("f-ios", "partOf").map((n) => n.id)).toEqual(["area-cloud"]);
    store.undo(result.batch, { author: staff });
    expect(linksOf(store)).toEqual(before);
  });

  it("keeps the target's own value in an app written as a document too", () => {
    const compiled = compileDocument({
      format: "graview-document",
      formatVersion: 1,
      name: "Roadmap",
      kinds: {
        area: { fields: { name: { type: "string" } } },
        feature: { fields: { name: { type: "string" } }, edges: { partOf: { to: ["area"], cardinality: "one" } } },
      },
      policy: { grants: [{ roles: "*", mutations: "*" }] },
    } as never);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((f) => f.severity === "error")));
    const app = compiled.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({
      schema: app.schema,
      mutations: app.mutations ?? [],
      ...(app.policy ? { policy: app.policy } : {}),
      snapshot: {
        nodes: [
          { id: "area:cloud", kind: "area", name: "Cloud" },
          { id: "area:ios", kind: "area", name: "iOS" },
          { id: "feature:a", kind: "feature", name: "Drafts on Cloud" },
          { id: "feature:b", kind: "feature", name: "Drafts on iOS" },
        ],
        edges: [
          { kind: "partOf", from: "feature:a", to: "area:cloud" },
          { kind: "partOf", from: "feature:b", to: "area:ios" },
        ],
      },
    } as never);
    const result = store.apply({ name: "merge-feature", args: { id: "feature:a", into: "feature:b" } });
    expect(store.graph.out("feature:b", "partOf").map((n: { id: string }) => n.id)).toEqual(["area:ios"]);
    expect(result.intent).toContain("dropping its part of Cloud");
  });
});
