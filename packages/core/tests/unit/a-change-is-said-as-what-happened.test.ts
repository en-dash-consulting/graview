import { describe, expect, it } from "vitest";
import { changeStatement } from "../../src/history.js";
import { bindSchema, createSchema, defineNode, Store, z } from "../../src/index.js";

/**
 * A CHANGE IS SAID AS WHAT HAPPENED, NOT AS WHAT TO DO (Graview HQ
 * feature:f-change-toast-view-and-undo). The notice after an act read
 * `Take back “Set the person of Ron's adjustable seat to Ron”`, and a
 * person pressed it to go to the record. It says the change as a statement
 * about the record it was to, and names that record, so its View can go
 * there.
 */
const person = defineNode("person", { fields: z.object({ label: z.string() }), plural: "People" });
const seat = defineNode("seat", {
  fields: z.object({ label: z.string(), done: z.optional(z.boolean()), stage: z.optional(z.enum(["open", "taken"])), holder: z.optional(z.string()) }),
  edges: { person: { to: ["person"], cardinality: "one" }, tags: { to: ["person"] } },
});
const schema = createSchema([person, seat]);
const { defineMutation } = bindSchema(schema);
const seed = defineMutation("seed", {
  title: "Seed",
  creates: ["person", "seat"],
  input: z.object({}),
  apply: (ctx) => {
    ctx.addNode({ id: "p-ron", kind: "person", label: "Ron" });
    ctx.addNode({ id: "p-ann", kind: "person", label: "Ann" });
    ctx.addNode({ id: "s1", kind: "seat", label: "Ron's adjustable seat" });
  },
});
const lastBatch = (store: Store<typeof schema>) => store.batches().at(-1)!.id;

describe("a change said as what happened", () => {
  it("says a link that holds one as what it is now, and names the record it was to", () => {
    const store = new Store({ schema, mutations: [seed] });
    store.apply({ name: "seed", args: {} });
    store.apply({ name: "connect-seat-person", args: { id: "s1", to: "p-ron" } });
    expect(store.batches().at(-1)!.intent).toBe("Set the person of Ron's adjustable seat to Ron");
    expect(changeStatement(store, lastBatch(store))).toEqual({ sentence: "Ron's adjustable seat: person is now Ron", record: { id: "s1", kind: "seat", name: "Ron's adjustable seat" } });
    // Replacing the one it holds is said as what it is now, never "unlinked from Ron".
    store.apply({ name: "connect-seat-person", args: { id: "s1", to: "p-ann" } });
    expect(changeStatement(store, lastBatch(store)).sentence).toBe("Ron's adjustable seat: person is now Ann");
  });

  it("says fields by their labels and values as the record says them, and a rename as one", () => {
    const store = new Store({ schema, mutations: [seed] });
    store.apply({ name: "seed", args: {} });
    store.apply({ name: "edit-seat", args: { id: "s1", stage: "taken", done: true } });
    expect(changeStatement(store, lastBatch(store)).sentence).toBe("Ron's adjustable seat: marked done and stage is now Taken");
    store.apply({ name: "edit-seat", args: { id: "s1", label: "The window seat" } });
    expect(changeStatement(store, lastBatch(store)).sentence).toBe("Renamed “Ron's adjustable seat” to “The window seat”");
  });

  it("says a field that holds another record's id by that record's name, never the id", () => {
    const store = new Store({ schema, mutations: [seed] });
    store.apply({ name: "seed", args: {} });
    store.apply({ name: "edit-seat", args: { id: "s1", holder: "p-ann" } });
    const said = changeStatement(store, lastBatch(store)).sentence;
    expect(said).toBe("Ron's adjustable seat: holder is now Ann");
    expect(said).not.toContain("p-ann");
  });

  it("says a record added by its name, and one removed with no record to go to", () => {
    const store = new Store({ schema, mutations: [seed] });
    store.apply({ name: "seed", args: {} });
    store.apply({ name: "connect-seat-tags", args: { id: "s1", to: "p-ann" } });
    expect(changeStatement(store, lastBatch(store)).sentence).toBe("Ron's adjustable seat: linked to Ann");
    store.apply({ name: "remove-seat", args: { id: "s1" } });
    const removed = changeStatement(store, lastBatch(store));
    expect(removed.sentence).toBe("Removed “Ron's adjustable seat”");
    expect(removed.record).toBeUndefined();
  });
});

describe("one act on several records", () => {
  it("is said by what it did, counted, with no one record to go to", () => {
    const store = new Store({ schema, mutations: [seed] });
    store.apply({ name: "seed", args: {} });
    store.applyAll([
      { name: "edit-person", args: { id: "p-ron", label: "Ronald" } },
      { name: "edit-person", args: { id: "p-ann", label: "Annie" } },
    ]);
    const said = changeStatement(store, lastBatch(store));
    expect(said.record).toBeUndefined();
    expect(said.sentence).toBe("Changed name on 2 people");
  });
});

describe("a record taken out of the counts (Graview HQ feature:f-activity-reads-as-sentences)", () => {
  it("says a merge as one, by both names, and goes to the record that stays", () => {
    const store = new Store({ schema, mutations: [seed] });
    store.apply({ name: "seed", args: {} });
    store.apply({ name: "merge-person", args: { id: "p-ann", into: "p-ron" } });
    expect(changeStatement(store, lastBatch(store))).toEqual({ sentence: "Merged “Ann” into “Ron”", record: { id: "p-ron", kind: "person", name: "Ron" } });
  });

  it("says an archive and a bringing back by their verbs, never the key the archive is kept in", () => {
    const store = new Store({ schema, mutations: [seed] });
    store.apply({ name: "seed", args: {} });
    store.apply({ name: "archive-seat", args: { id: "s1" } });
    const archived = changeStatement(store, lastBatch(store));
    expect(archived.sentence).toBe("Archived “Ron's adjustable seat”");
    expect(archived.sentence).not.toContain("$");
    store.apply({ name: "unarchive-seat", args: { id: "s1" } });
    expect(changeStatement(store, lastBatch(store)).sentence).toBe("Brought back “Ron's adjustable seat”");
  });

  it("names each merge, removal and archive in a batch of acts on several records, and counts the rest", () => {
    const store = new Store({ schema, mutations: [seed] });
    store.apply({ name: "seed", args: {} });
    store.applyAll(
      [
        { name: "merge-person", args: { id: "p-ann", into: "p-ron" } },
        { name: "edit-person", args: { id: "p-ron", label: "Ronald" } },
        { name: "archive-seat", args: { id: "s1" } },
      ],
      { intent: "Cursor: merge-person, edit-person" },
    );
    const said = changeStatement(store, lastBatch(store));
    expect(said.sentence).toBe("Merged “Ann” into “Ronald” and archived “Ron's adjustable seat”, and 1 more change");
    expect(said.record).toBeUndefined();
  });
});

describe("a record added to another (Graview HQ feature:f-activity-reads-as-sentences)", () => {
  it("is said as added to it, and goes to the record it added", () => {
    const addTag = defineMutation("add-tag", {
      title: "Add a person",
      subject: { kinds: ["seat"], arg: "seatId" },
      creates: ["person"],
      input: z.object({ seatId: z.string(), label: z.string() }),
      describe: (args) => `Add "${args.label}"`,
      apply: (ctx, args) => {
        ctx.addNode({ id: "p-new", kind: "person", label: args.label });
        ctx.addEdge({ kind: "tags", from: args.seatId, to: "p-new" });
      },
    });
    const store = new Store({ schema, mutations: [seed, addTag] });
    store.apply({ name: "seed", args: {} });
    store.apply({ name: "add-tag", args: { seatId: "s1", label: "Jo" } });
    expect(changeStatement(store, lastBatch(store))).toEqual({ sentence: "Added “Jo” to “Ron's adjustable seat”", record: { id: "p-new", kind: "person", name: "Jo" } });
  });
});


describe("an older change, as Activity says it after later ones (Graview HQ feature:f-activity-reads-as-sentences)", () => {
  it("says a rename with the name it gave, not the name the record has since", () => {
    const store = new Store({ schema, mutations: [seed] });
    store.apply({ name: "seed", args: {} });
    store.apply({ name: "edit-seat", args: { id: "s1", label: "The window seat" } });
    const first = lastBatch(store);
    store.apply({ name: "edit-seat", args: { id: "s1", label: "The aisle seat" } });
    expect(changeStatement(store, first).sentence).toBe("Renamed “Ron's adjustable seat” to “The window seat”");
    expect(changeStatement(store, lastBatch(store)).sentence).toBe("Renamed “The window seat” to “The aisle seat”");
  });

  it("says a change that took another back in its own words, never as the reader's own act", () => {
    const store = new Store({ schema, mutations: [seed] });
    store.apply({ name: "seed", args: {} });
    store.apply({ name: "edit-seat", args: { id: "s1", done: true } });
    store.undo(lastBatch(store));
    const said = changeStatement(store, lastBatch(store)).sentence;
    expect(said).toBe(store.batches().at(-1)!.intent);
    expect(said).not.toMatch(/^Ron's adjustable seat: no longer done/);
  });

  it("names a merge in a batch of acts that name no subject", () => {
    const tidy = defineMutation("tidy", {
      title: "Tidy",
      input: z.object({}),
      apply: (ctx) => {
        ctx.patchNode("s1", { done: true });
      },
    });
    const store = new Store({ schema, mutations: [seed, tidy] });
    store.apply({ name: "seed", args: {} });
    store.applyAll([{ name: "tidy", args: {} }, { name: "merge-person", args: { id: "p-ann", into: "p-ron" } }], { intent: "Agent: tidy" });
    expect(changeStatement(store, lastBatch(store)).sentence).toBe("Merged “Ann” into “Ron”, and 1 more change");
  });
});

describe("a change no act made", () => {
  it("is said in its own words, as a migration says what it was for", () => {
    const store = new Store({ schema, mutations: [seed] });
    store.applyPrimitives([{ op: "add-node", node: { id: "p-jo", kind: "person", label: "Jo" } } as never], { intent: "Every seat adopts the agreement" });
    expect(changeStatement(store, lastBatch(store)).sentence).toBe("Every seat adopts the agreement");
  });
});
