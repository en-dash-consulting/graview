import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import "../../src/publishing.js";
import { PUBLISH, Store, type AnySchema, type Operation, type Principal, type Publishing } from "../../src/index.js";
import { formFields } from "../../src/forms.js";
import { mutationToolSchema } from "../../src/json-schema.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";

/*
 * AN ADD ACT LINKS THE RECORD IT MAKES (Graview HQ
 * feature:f-add-acts-take-links). An act that `creates` a kind takes each
 * to-one relation of that kind as an optional argument of the relation's
 * name: a vendor is added with its category in one act, one undo takes back
 * both, and the link is judged as the relation's connect act would judge it,
 * in memory and through the storage port.
 */

const document = (connectAct?: object) => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Wedding vendors",
  kinds: {
    category: { noun: "category", plural: "categories", fields: { name: { type: "string", required: true } } },
    vendor: {
      noun: "vendor",
      plural: "vendors",
      fields: { name: { type: "string", required: true } },
      edges: {
        category: { to: ["category"], cardinality: "one", description: "The category it is in" },
        shortlistedBy: { to: ["category"] },
      },
    },
  },
  acts: {
    "add-category": { title: "Add a category", creates: "category" },
    "add-vendor": { title: "Add a vendor", creates: "vendor" },
    ...(connectAct ? { "file-vendor": connectAct } : {}),
  },
  roles: ["clerk", "buyer"],
  policy: {
    grants: [
      { roles: ["clerk", "buyer"], mutations: ["add-vendor", "add-category"] },
      ...(connectAct ? [{ roles: ["buyer"], mutations: ["file-vendor"] }] : []),
    ],
  },
});

const appOf = (raw: object) => {
  const compiled = compileDocument(raw);
  if (!compiled.ok) throw new Error(compiled.findings.map((one) => one.message).join("; "));
  return compiled.app;
};
/** The app's add-vendor, as compiled. */
const addOf = (raw: object) => appOf(raw).mutations!.find((one) => one.name === "add-vendor")!;
const clerk: Principal = { kind: "human", id: "user:cleo", roles: ["clerk"] };
const buyer: Principal = { kind: "human", id: "user:bo", roles: ["buyer"] };
const open = (raw: object) => {
  const app = appOf(raw);
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy!, snapshot: { nodes: [], edges: [] } as never });
};
const madeIn = (ops: readonly Operation[], kind: string): string =>
  (ops.flatMap((op) => op.primitives).find((one) => one.op === "add-node" && one.node.kind === kind) as { node: { id: string } }).node.id;
const opsOf = (store: Store<AnySchema>, batch: string) => store.log.all().filter((op) => op.batch === batch);
// A declared act that links the relation on a vendor that stands, so the derived connect is not given: only a buyer may run it.
const FILE_VENDOR = { title: "File the vendor", on: "vendor", connects: "category" };

describe("an add act's arguments", () => {
  it("take each to-one relation of the kind it makes, optional, and no to-many one", () => {
    const add = addOf(document());
    const tool = mutationToolSchema(add as never);
    const properties = (tool.inputSchema as { properties: Record<string, unknown> }).properties;
    expect(Object.keys(properties)).toContain("category");
    expect(Object.keys(properties)).not.toContain("shortlistedBy");
    expect((tool.inputSchema as { required?: string[] }).required ?? []).not.toContain("category");
    expect(tool.nodeRefs).toContainEqual({ name: "category", kinds: ["category"], optional: true });
    expect(add.linksMade).toEqual({ kind: "vendor", acts: { category: "connect-vendor-category" } });
    // Not what it links on records that already stand: the relation's connect act is still given.
    expect(add.connects ?? []).not.toContain("category");
    expect(open(document()).allMutations().map((one) => one.name)).toContain("connect-vendor-category");
  });

  it("are asked by its form as a picker of the relation's kind", () => {
    const add = addOf(document());
    const picker = formFields(add.input).find((one) => one.name === "category");
    expect(picker).toMatchObject({ control: "node", name: "category", optional: true, kinds: ["category"] });
  });

  it("are not offered where a field has the relation's name: the document is refused", () => {
    const raw = document() as { kinds: { vendor: { fields: Record<string, unknown> } } };
    raw.kinds.vendor.fields.category = { type: "string" };
    const compiled = compileDocument(raw);
    expect(compiled.ok).toBe(false);
    expect(compiled.ok ? [] : compiled.findings.map((one) => one.code)).toContain("edge-field-clash");
  });

  it("are judged as the one declared act that links the relation and does nothing more", () => {
    const add = addOf(document(FILE_VENDOR));
    expect(add.linksMade).toEqual({ kind: "vendor", acts: { category: "file-vendor" } });
  });

  it("leave out a relation whose declared linking does more than link, or stands on the far end", () => {
    for (const declared of [
      { ...FILE_VENDOR, allowedWhen: "name != ''" },
      { ...FILE_VENDOR, sets: { name: "Filed" } },
      { title: "File a vendor here", on: "category", connects: "category" },
    ]) {
      const add = addOf(document(declared));
      expect(add.linksMade, JSON.stringify(declared)).toBeUndefined();
      expect(Object.keys(mutationToolSchema(add as never).inputSchema.properties as object)).not.toContain("category");
    }
  });

  it("leave out a relation whose derived connect's name an act of the app takes, and read another kind's linking act as none of this one's", () => {
    const named = document() as { acts: Record<string, unknown>; policy: { grants: { mutations: string[] }[] } };
    named.acts["connect-vendor-category"] = { title: "Mark it", on: "vendor", sets: { name: "Marked" } };
    named.policy.grants[0]!.mutations.push("connect-vendor-category");
    expect(addOf(named).linksMade).toBeUndefined();
    const raw = document() as { kinds: Record<string, unknown>; acts: Record<string, unknown>; policy: { grants: { mutations: string[] }[] } };
    raw.policy.grants[0]!.mutations.push("file-task");
    raw.kinds.task = { noun: "task", plural: "tasks", fields: { name: { type: "string", required: true } }, edges: { category: { to: ["task"], cardinality: "one" } } };
    raw.acts["file-task"] = { title: "File a task", on: "task", connects: "category", allowedWhen: "name != ''" };
    const add = addOf(raw);
    expect(add.linksMade).toEqual({ kind: "vendor", acts: { category: "connect-vendor-category" } });
  });

  it("leave out a relation the act already links itself", () => {
    const raw = document() as { acts: Record<string, unknown> };
    raw.acts["add-vendor"] = { title: "Add a vendor", creates: "vendor", args: { to: { required: false } }, effects: [{ connect: "category", from: "$new", to: "$to" }] };
    const add = addOf(raw);
    expect(add.linksMade).toBeUndefined();
  });
});

describe("a vendor added with its category", () => {
  it("is linked in the same change, and one undo takes back the record and the link", () => {
    const store = open(document());
    const made = store.apply({ name: "add-category", args: { name: "Florists" } } as never, { author: clerk });
    const florists = madeIn(opsOf(store, made.batch), "category");
    const added = store.apply({ name: "add-vendor", args: { name: "Petals & Co", category: florists } } as never, { author: clerk });
    const vendor = madeIn(opsOf(store, added.batch), "vendor");
    expect(store.graph.out(vendor, "category").map((one) => one.id)).toEqual([florists]);
    store.undo(added.batch, { author: clerk });
    expect(store.graph.has(vendor)).toBe(false);
    expect(store.graph.in(florists, "category")).toEqual([]);
    expect(store.graph.has(florists)).toBe(true);
  });

  it("links nothing when the category is left out or sent empty", () => {
    const store = open(document());
    for (const args of [{ name: "Alone" }, { name: "Empty", category: "" }]) {
      const added = store.apply({ name: "add-vendor", args } as never, { author: clerk });
      expect(store.graph.out(madeIn(opsOf(store, added.batch), "vendor"), "category")).toEqual([]);
    }
  });

  it("is refused a record of a kind the relation does not reach, and keeps nothing", () => {
    const store = open(document());
    const first = store.apply({ name: "add-vendor", args: { name: "Band" } } as never, { author: clerk });
    const band = madeIn(opsOf(store, first.batch), "vendor");
    expect(() => store.apply({ name: "add-vendor", args: { name: "Cake", category: band } } as never, { author: clerk })).toThrow(/not on a vendor/);
    expect(store.graph.nodesOfKind("vendor")).toHaveLength(1);
  });
});

describe("a link made with the record it makes is judged as the connect act", () => {
  it("refuses a seat that may add but not link, and lets it add without the link", () => {
    const store = open(document(FILE_VENDOR));
    const made = store.apply({ name: "add-category", args: { name: "Florists" } } as never, { author: buyer });
    const florists = madeIn(opsOf(store, made.batch), "category");
    const verdict = store.permits({ name: "add-vendor", args: { name: "Petals", category: florists } }, clerk);
    expect(verdict.ok).toBe(false);
    expect(verdict.ok ? "" : verdict.refusal.message).toMatch(/File the vendor/);
    expect(() => store.apply({ name: "add-vendor", args: { name: "Petals", category: florists } } as never, { author: clerk })).toThrow(/File the vendor/);
    expect(store.graph.nodesOfKind("vendor")).toEqual([]);
    expect(store.permits({ name: "add-vendor", args: { name: "Petals" } }, clerk).ok).toBe(true);
    const added = store.apply({ name: "add-vendor", args: { name: "Petals", category: florists } } as never, { author: buyer });
    expect(store.graph.out(madeIn(opsOf(store, added.batch), "vendor"), "category").map((one) => one.id)).toEqual([florists]);
  });

  it("refuses an agent declared able to add but not to link", () => {
    const app = appOf(document());
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy!, snapshot: { nodes: [], edges: [] } as never, intelligence: [{ name: "helper", may: ["add-vendor"] }] as never });
    const made = store.apply({ name: "add-category", args: { name: "Florists" } } as never, { author: clerk });
    const florists = madeIn(opsOf(store, made.batch), "category");
    const agent: Principal = { kind: "agent", id: "helper", roles: ["clerk"] };
    expect(store.permits({ name: "add-vendor", args: { name: "Petals" } }, agent).ok).toBe(true);
    expect(store.permits({ name: "add-vendor", args: { name: "Petals", category: florists } }, agent).ok).toBe(false);
  });

  it("refuses an agent declared able to add but not to link in an app with no policy", () => {
    const raw = document() as { policy?: unknown; roles?: unknown };
    delete raw.policy;
    delete raw.roles;
    const app = appOf(raw);
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, snapshot: { nodes: [], edges: [] } as never, intelligence: [{ name: "helper", may: ["add-vendor", "add-category"] }] as never });
    const agent: Principal = { kind: "agent", id: "helper", roles: [] };
    const made = store.apply({ name: "add-category", args: { name: "Florists" } } as never, { author: agent });
    const florists = madeIn(opsOf(store, made.batch), "category");
    expect(() => store.apply({ name: "add-vendor", args: { name: "Petals", category: florists } } as never, { author: agent })).toThrow(/Set the category|connect-vendor-category/);
    expect(store.graph.nodesOfKind("vendor")).toEqual([]);
    store.apply({ name: "add-vendor", args: { name: "Petals" } } as never, { author: agent });
    expect(store.graph.nodesOfKind("vendor")).toHaveLength(1);
  });

  it("is judged alike through the storage port", () => {
    const app = appOf(document(FILE_VENDOR));
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema: app.schema, mutations: app.mutations as never, policy: app.policy! } });
    const made = port.apply({ name: "add-category", args: { name: "Florists" } }, { author: buyer });
    if (!made.ok) throw made.error;
    const florists = madeIn(made.ops, "category");
    const refused = port.apply({ name: "add-vendor", args: { name: "Petals", category: florists } }, { author: clerk });
    expect(refused.ok).toBe(false);
    expect(refused.ok ? "" : refused.error.message).toMatch(/File the vendor/);
    const added = port.apply({ name: "add-vendor", args: { name: "Petals", category: florists } }, { author: buyer });
    if (!added.ok) throw added.error;
    const vendor = madeIn(added.ops, "vendor");
    expect(added.ops.flatMap((op) => op.primitives).some((one) => one.op === "add-edge" && one.edge.kind === "category" && one.edge.from === vendor && one.edge.to === florists)).toBe(true);
    const undone = port.undo(added.ops[0]!.batch!, { author: buyer });
    if (!undone.ok) throw undone.error;
    expect(undone.ops.flatMap((op) => op.primitives).some((one) => one.op === "remove-edge")).toBe(true);
    expect(undone.ops.flatMap((op) => op.primitives).some((one) => one.op === "remove-node")).toBe(true);
    expect(port.edgesOf(florists, { direction: "in", relation: "category", limit: 10 } as never).items).toEqual([]);
  });
});

describe("a link a reader of an app that publishes makes with the record it makes", () => {
  it("reaches only a record that was published, and never one made since", () => {
    const app = appOf(document());
    // Clerks work at the head and publish; buyers read the app as it was last published.
    const publishing: Publishing = { mode: "on-publish", working: ["clerk"], publishers: ["clerk"] };
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy!, publishing, snapshot: { nodes: [], edges: [] } as never });
    const before = store.apply({ name: "add-category", args: { name: "Florists" } } as never, { author: clerk });
    const florists = madeIn(opsOf(store, before.batch), "category");
    store.apply({ name: PUBLISH, args: {} }, { author: clerk });
    const since = store.apply({ name: "add-category", args: { name: "Bakers" } } as never, { author: clerk });
    const bakers = madeIn(opsOf(store, since.batch), "category");
    const view = store.seenBy(buyer);
    for (const ask of [() => view.apply({ name: "add-vendor", args: { name: "Cake & Co", category: bakers } } as never, { author: buyer }), () => store.apply({ name: "add-vendor", args: { name: "Cake & Co", category: bakers } } as never, { author: buyer })]) {
      expect(ask).toThrow(/not there/);
      expect(store.graph.nodesOfKind("vendor")).toEqual([]);
      expect(store.graph.in(bakers, "category")).toEqual([]);
    }
    expect(view.permits({ name: "add-vendor", args: { name: "Petals & Co", category: florists } }, buyer).ok).toBe(true);
    const added = view.apply({ name: "add-vendor", args: { name: "Petals & Co", category: florists } } as never, { author: buyer });
    expect(store.graph.out(madeIn(opsOf(store, added.batch), "vendor"), "category").map((one) => one.id)).toEqual([florists]);
  });
});
