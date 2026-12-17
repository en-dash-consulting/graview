import { describe, expect, it } from "vitest";
import { createSchema, defineNode, logSeenBy, redact, seatLens, seenBy, Store, z, type AnySchema, type Operation, type Policy, type Principal } from "../../src/index.js";

/**
 * A FOLLOWER LEAVES SIGHT WHEN WHAT IT FOLLOWS DOES, TWO HOPS AWAY
 * (Graview HQ feature:f-sights-say-a-control-plane).
 *
 * A note follows its thread, and the thread follows its room: a seat sees a
 * note while it sees the thread, and the thread while it sees the room. A
 * change far down the chain — the room set aside, removed, or a thread
 * pointed elsewhere — touches neither the note nor the thread, and still
 * takes both out of the seat's sight. Every surface says so at once: what
 * the seat is served now, and its log, kept or served afresh.
 */
const room = defineNode("room", { fields: z.object({ title: z.string(), open: z.boolean() }) });
const thread = defineNode("thread", { fields: z.object({ title: z.string(), room: z.string().optional() }) });
const note = defineNode("note", { fields: z.object({ title: z.string(), thread: z.string().optional() }) });
const schema = createSchema([room, thread, note]) as unknown as AnySchema;

const policy: Policy = {
  grants: [{ roles: "*", mutations: "*" }],
  sees: [
    { roles: ["reader"], kinds: ["room"], where: { field: "open", is: [true] } },
    { roles: ["reader"], kinds: ["thread"], follows: "room" },
    { roles: ["reader"], kinds: ["note"], follows: "thread" },
  ],
};
const reader: Principal = { kind: "human", id: "reader:ada", roles: ["reader"] };

const op = (seq: number, primitives: Operation["primitives"]): Operation => ({
  id: `op${seq + 1}`,
  seq,
  batch: `batch:${seq + 1}`,
  author: { kind: "human", id: "u9" },
  intent: `step ${seq}`,
  mutation: null,
  primitives,
  inverse: [],
  reads: [],
  writes: [],
  at: "2026-12-16T00:00:00.000Z",
});

/** What redacting the whole log afresh serves the seat. */
const fresh = (store: Store<AnySchema>, seat: Principal): Operation[] => redact(store.log.all(), seatLens(store, seat));

const chainOps = [
  op(0, [{ op: "add-node", node: { id: "room:r", kind: "room", title: "Room", open: true } }]),
  op(1, [{ op: "add-node", node: { id: "thread:t", kind: "thread", title: "Thread", room: "room:r" } }]),
  op(2, [{ op: "add-node", node: { id: "note:n", kind: "note", title: "Note", thread: "thread:t" } }]),
  op(3, [{ op: "add-node", node: { id: "room:other", kind: "room", title: "Other", open: false } }]),
];

/** A room, a thread in it and a note on the thread, the seat served its log once. */
function chain(): Store<AnySchema> {
  const store = new Store<AnySchema>({ schema, policy });
  store.receive(chainOps);
  expect(seenBy(store, reader).graph.getNode("note:n")).toBeDefined();
  expect(JSON.stringify(logSeenBy(store, reader))).toContain("note:n");
  return store;
}

describe("a follower leaves sight when what it follows does, two hops away", () => {
  it("once the far record is closed", () => {
    const store = chain();
    store.receive([op(4, [{ op: "patch-node", id: "room:r", before: { open: true }, after: { open: false } }])]);
    expect(seenBy(store, reader).graph.getNode("note:n")).toBeUndefined();
    const kept = logSeenBy(store, reader);
    expect(kept).toEqual(fresh(store, reader));
    expect(JSON.stringify(kept)).not.toContain("note:n");
  });

  it("once the far record is removed", () => {
    const store = chain();
    store.receive([op(4, [{ op: "remove-node", node: { id: "room:r", kind: "room", title: "Room", open: true } }])]);
    expect(seenBy(store, reader).graph.getNode("thread:t")).toBeUndefined();
    expect(seenBy(store, reader).graph.getNode("note:n")).toBeUndefined();
    const kept = logSeenBy(store, reader);
    expect(kept).toEqual(fresh(store, reader));
    expect(JSON.stringify(kept)).not.toContain("note:n");
  });

  it("once the record between is pointed at one the seat may not see", () => {
    const store = chain();
    store.receive([op(4, [{ op: "patch-node", id: "thread:t", before: { room: "room:r" }, after: { room: "room:other" } }])]);
    expect(seenBy(store, reader).graph.getNode("note:n")).toBeUndefined();
    const kept = logSeenBy(store, reader);
    expect(kept).toEqual(fresh(store, reader));
    expect(JSON.stringify(kept)).not.toContain("note:n");
  });

  it("and comes back once the far record opens again", () => {
    const store = chain();
    store.receive([op(4, [{ op: "patch-node", id: "room:r", before: { open: true }, after: { open: false } }])]);
    expect(logSeenBy(store, reader)).toEqual(fresh(store, reader));
    store.receive([op(5, [{ op: "patch-node", id: "room:r", before: { open: false }, after: { open: true } }])]);
    const kept = logSeenBy(store, reader);
    expect(kept).toEqual(fresh(store, reader));
    expect(JSON.stringify(kept)).toContain("note:n");
  });

  it("once the far record is removed, though the seat still sees records of its kind", () => {
    const anyRoom: Policy = { ...policy, sees: [{ roles: ["reader"], kinds: ["room"] }, ...policy.sees!.slice(1)] };
    const store = new Store<AnySchema>({ schema, policy: anyRoom });
    store.receive(chainOps);
    expect(JSON.stringify(logSeenBy(store, reader))).toContain("note:n");
    store.receive([op(4, [{ op: "remove-node", node: { id: "room:r", kind: "room", title: "Room", open: true } }])]);
    expect(seenBy(store, reader).graph.getNode("note:n")).toBeUndefined();
    const kept = logSeenBy(store, reader);
    expect(kept).toEqual(fresh(store, reader));
    expect(JSON.stringify(kept)).not.toContain("note:n");
  });

  it("in a store opened past the ops that made the chain", () => {
    // The records made behind the log's horizon: what serving the old ops read never asked of them.
    const made = chain();
    const store = new Store<AnySchema>({ schema, policy, snapshot: made.graph.snapshot(), log: [], horizon: 4 });
    store.receive([op(4, [{ op: "patch-node", id: "note:n", before: { title: "Note" }, after: { title: "Note, renamed" } }])]);
    expect(JSON.stringify(logSeenBy(store, reader))).toContain("Note, renamed");
    store.receive([op(5, [{ op: "patch-node", id: "room:r", before: { open: true }, after: { open: false } }])]);
    const kept = logSeenBy(store, reader);
    expect(kept).toEqual(fresh(store, reader));
    expect(JSON.stringify(kept)).not.toContain("Note, renamed");
  });
});
