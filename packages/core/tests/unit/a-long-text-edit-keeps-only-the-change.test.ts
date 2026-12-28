import { describe, expect, it } from "vitest";
import {
  callOf,
  createSchema,
  defineMutation,
  defineNode,
  LONG_TEXT,
  nodeRef,
  Store,
  WRITTEN,
  writesOf,
  writtenField,
  z,
  type AnySchema,
  type GraviewApp,
  type Operation,
  type Author,
  type Primitive,
  type Principal,
} from "../../src/index.js";
import { declined } from "../../src/tidying.js";
import { compileDocument } from "../../src/check.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { memoryPort } from "../../src/storage/memory.js";

/*
 * A LONG TEXT REWRITTEN KEEPS ONLY WHAT CHANGED (Graview HQ
 * feature:f-long-text-edit-keeps-the-change). An act that set an
 * 18,000-character summary kept it three times — the value before, the
 * value after and the act's own argument — about 53 KB an edit. A whole
 * write of long text over long text is kept as the one splice that makes
 * the change, its inverse that splice turned round, and the argument the
 * splice already says is kept as the field it wrote.
 */

const doc = defineNode("doc", { fields: z.object({ label: z.string(), summary: z.string().optional() }), plural: "Docs" });
const schema = createSchema([doc]);
const rewrite = defineMutation("rewrite", {
  title: "Rewrite the summary",
  subject: { kinds: ["doc"], arg: "id" },
  input: z.object({ id: nodeRef(["doc"]), summary: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { summary: args.summary } as never);
  },
});
const rename = defineMutation("rename", {
  title: "Rename",
  subject: { kinds: ["doc"], arg: "id" },
  input: z.object({ id: nodeRef(["doc"]), label: z.string(), summary: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label, summary: args.summary } as never);
  },
});
const MUTATIONS = [rewrite, rename];
const sam: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const policy = { grants: [{ roles: ["member"], mutations: "*" as const }] };

/** 18,000 characters of prose that does not repeat itself. */
const LONG = Array.from({ length: 1300 }, (_, at) => `Line ${String(at).padStart(4, "0")} ok. `).join("").slice(0, 18_000);
const EDITED = `${LONG.slice(0, 9_000)}A sentence rewritten here.${LONG.slice(9_040)}`;
const CHANGED = 40 + "A sentence rewritten here.".length;

const options = (named = "here") => {
  let n = 0;
  let batches = 0;
  return { now: () => "2026-12-27T09:00:00.000Z", ids: () => `${named}-op${++n}`, batchIds: (kind: "batch" | "undo") => `${kind}:${named}:${++batches}` };
};
const seed = [{ op: "add-node", node: { id: "d1", kind: "doc", label: "Plan", summary: LONG } }] as unknown as Primitive[];
const seeded = (named?: string) => {
  const store = new Store<AnySchema>({ schema, mutations: MUTATIONS as never, policy, ...options(named) });
  store.applyPrimitives(seed, { author: { kind: "system" } });
  return store;
};
const summaryOf = (store: { graph: { getNode(id: string): unknown } }) => (store.graph.getNode("d1") as { summary?: string }).summary;
const bytes = (op: Operation) => JSON.stringify(op).length;

describe("an act that rewrites part of a long text field", () => {
  it("keeps the splice that makes the change, under twice the changed text and a small overhead", () => {
    const store = seeded();
    const { ops } = store.apply({ name: "rewrite", args: { id: "d1", summary: EDITED } }, { author: sam });
    expect(summaryOf(store)).toBe(EDITED);
    const [op] = ops;
    expect(op!.primitives).toEqual([{ op: "splice-text", id: "d1", field: "summary", at: 9_000, removed: LONG.slice(9_000, 9_040), inserted: "A sentence rewritten here." }]);
    // What it was: the value before and after whole, the argument again, and the act's sentence saying the argument.
    const whole = {
      ...op!,
      intent: `rewrite(id="d1", summary=${JSON.stringify(EDITED)})`,
      mutation: { name: "rewrite", args: { id: "d1", summary: EDITED } },
      primitives: [{ op: "patch-node", id: "d1", before: { summary: LONG }, after: { summary: EDITED } }],
    };
    expect(JSON.stringify(whole).length).toBeGreaterThan(4 * 17_900);
    expect(op!.intent.length).toBeLessThan(200);
    expect(bytes(op!)).toBeLessThan(2 * CHANGED + 600);
    expect(op!.writes).toEqual(["d1"]);
  });

  it("keeps the argument the splice says as the field it wrote, and this store remembers the call it was given", () => {
    const store = seeded();
    const { ops } = store.apply({ name: "rewrite", args: { id: "d1", summary: EDITED } }, { author: sam });
    const kept = ops[0]!.mutation!;
    expect(kept.args["id"]).toBe("d1");
    expect(String(kept.args["summary"]).startsWith(`${WRITTEN}summary\u0000`)).toBe(true);
    expect(String(kept.args["summary"]).length).toBeLessThan(60);
    expect(writtenField(kept.args["summary"])).toBe("summary");
    expect(callOf(ops[0]!)).toEqual({ name: "rewrite", args: { id: "d1", summary: EDITED } });
    // An op read from elsewhere keeps no text in its call: there is no call to make again from it.
    expect(callOf(JSON.parse(JSON.stringify(ops[0])) as Operation)).toBeUndefined();
  });

  it("is undone exactly, and the undo is as small", () => {
    const store = seeded();
    const { batch } = store.apply({ name: "rewrite", args: { id: "d1", summary: EDITED } }, { author: sam });
    const undone = store.undo(batch, { author: sam });
    expect(summaryOf(store)).toBe(LONG);
    expect(undone.ops[0]!.primitives).toEqual([{ op: "splice-text", id: "d1", field: "summary", at: 9_000, removed: "A sentence rewritten here.", inserted: LONG.slice(9_000, 9_040) }]);
    expect(bytes(undone.ops[0]!)).toBeLessThan(2 * CHANGED + 600);
    // And the undo of the undo puts the change back.
    store.undo(undone.batch, { author: sam });
    expect(summaryOf(store)).toBe(EDITED);
  });

  it("folds from its own log to the same text, and a store opened on the log as JSON undoes it", () => {
    const store = seeded();
    const { batch } = store.apply({ name: "rewrite", args: { id: "d1", summary: EDITED } }, { author: sam });
    const log = JSON.parse(JSON.stringify(store.log.all())) as Operation[];
    const again = new Store<AnySchema>({ schema, mutations: MUTATIONS as never, policy, log, ...options() });
    expect(summaryOf(again)).toBe(EDITED);
    again.undo(batch, { author: sam });
    expect(summaryOf(again)).toBe(LONG);
  });

  it("writes a short field, a first text and a field cleared whole, as before", () => {
    const store = seeded();
    const short = store.apply({ name: "rename", args: { id: "d1", label: "Plan B", summary: EDITED } }, { author: sam });
    // The short field beside it stays a patch; the long one is the splice.
    expect(short.ops[0]!.primitives.map((one) => one.op)).toEqual(["patch-node", "splice-text"]);
    expect(short.ops[0]!.primitives[0]).toEqual({ op: "patch-node", id: "d1", before: { label: "Plan" }, after: { label: "Plan B" } });
    const cut = store.apply({ name: "rewrite", args: { id: "d1", summary: "Short now." } }, { author: sam });
    expect(cut.ops[0]!.primitives).toEqual([{ op: "patch-node", id: "d1", before: { summary: EDITED }, after: { summary: "Short now." } }]);
    expect(cut.ops[0]!.mutation!.args["summary"]).toBe("Short now.");
    const grown = store.apply({ name: "rewrite", args: { id: "d1", summary: "x".repeat(LONG_TEXT) } }, { author: sam });
    expect(grown.ops[0]!.primitives[0]!.op).toBe("patch-node");
  });
});

describe("a log written before", () => {
  it("whose ops wrote long text whole folds, replays and undoes as it did", () => {
    const old: Operation[] = [
      { id: "a1", seq: 0, batch: "batch:old:0", author: { kind: "system" }, intent: "Seed", mutation: null, primitives: seed, reads: [], writes: ["d1"], at: "2026-10-01T00:00:00.000Z" },
      {
        id: "a2",
        seq: 1,
        batch: "batch:old:1",
        author: { kind: "human", id: "user:sam" },
        intent: "Rewrite the summary",
        mutation: { name: "rewrite", args: { id: "d1", summary: EDITED } },
        primitives: [{ op: "patch-node", id: "d1", before: { summary: LONG }, after: { summary: EDITED } }],
        reads: ["d1"],
        writes: ["d1"],
        at: "2026-10-01T00:01:00.000Z",
      },
    ];
    const store = new Store<AnySchema>({ schema, mutations: MUTATIONS as never, policy, log: old, ...options() });
    expect(summaryOf(store)).toBe(EDITED);
    expect(store.log.all()[1]!.primitives[0]!.op).toBe("patch-node");
    store.undo("batch:old:1", { author: sam });
    expect(summaryOf(store)).toBe(LONG);
  });
});

describe("through the port and across two stores", () => {
  it("is kept through a port as in memory, and the port reads it back", () => {
    const memory = seeded();
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: MUTATIONS as never, policy }, ...options("port") });
    port.commitOps(memory.log.all());
    const inMemory = memory.apply({ name: "rewrite", args: { id: "d1", summary: EDITED } }, { author: sam });
    const done = port.apply({ name: "rewrite", args: { id: "d1", summary: EDITED } }, { author: sam });
    if (!done.ok) throw done.error;
    expect(JSON.parse(JSON.stringify(done.ops.map((op) => [op.primitives, op.mutation])))).toEqual(JSON.parse(JSON.stringify(inMemory.ops.map((op) => [op.primitives, op.mutation]))));
    expect((port.node("d1") as { summary?: string } | undefined)?.summary).toBe(EDITED);
    const back = port.undo(done.ops[0]!.batch, { author: sam });
    if (!back.ok) throw back.error;
    expect((port.node("d1") as { summary?: string } | undefined)?.summary).toBe(LONG);
  });

  it("is received by another store to the same text, and a client's own pending rewrite is made again over what lands under it", () => {
    const server = seeded("server");
    const client = seeded("client");
    // The client rewrites the middle and has not heard back; somebody else changed the start on the server.
    const mine = client.apply({ name: "rewrite", args: { id: "d1", summary: EDITED } }, { author: sam });
    const theirs = server.apply({ name: "rewrite", args: { id: "d1", summary: `Intro. ${LONG.slice(7)}` } }, { author: { kind: "human", id: "user:ana", roles: ["member"] } as Principal });
    expect(theirs.ops[0]!.primitives[0]!.op).toBe("splice-text");
    const rebased = client.rebase({ confirmed: JSON.parse(JSON.stringify(theirs.ops)), pending: [mine.batch] });
    expect(rebased.refused).toEqual([]);
    // Made again from the call it was given: the whole value, as the act said it.
    expect(summaryOf(client)).toBe(EDITED);
    // The server takes the client's call, and a third store receiving every op agrees.
    server.apply({ name: "rewrite", args: { id: "d1", summary: EDITED } }, { author: sam, batch: mine.batch });
    const reader = new Store<AnySchema>({ schema, mutations: MUTATIONS as never, policy, ...options("reader") });
    reader.receive(JSON.parse(JSON.stringify(server.log.all())));
    expect(summaryOf(reader)).toBe(EDITED);
    expect(summaryOf(server)).toBe(EDITED);
    expect(reader.log.all().slice(1).every((op) => writesOf(op.primitives[0]!)[0] === "d1")).toBe(true);
  });
});

describe("a long text rewrite a person took back", () => {
  it("is not made again by the app's own actor, though its call keeps the text as the field it wrote", () => {
    const store = seeded();
    const actor: Author = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true };
    const call = { name: "rewrite", args: { id: "d1", summary: EDITED } };
    const made = store.apply(call, { author: actor, lineage: { basis: "Shorter", confidence: 0.9 } });
    expect(writtenField(made.ops[0]!.mutation!.args["summary"])).toBe("summary");
    store.undo(made.batch, { author: sam });
    expect(declined(store, [call])).toBeDefined();
    expect(() => store.apply(call, { author: actor, lineage: { basis: "Shorter", confidence: 0.9 } })).toThrow(/declined/);
    // Another rewrite is not the one declined.
    expect(declined(store, [{ name: "rewrite", args: { id: "d1", summary: `${EDITED}!` } }])).toBeUndefined();
  });
});

describe("what reads a long text rewrite as a change", () => {
  it("a change written since without reading the record stands in the way of its undo, rather than an undo offered and refused", () => {
    const store = seeded();
    const { batch } = store.apply({ name: "rewrite", args: { id: "d1", summary: EDITED } }, { author: sam });
    // A host's repair, an import: written whole, reading nothing.
    store.applyPrimitives([{ op: "patch-node", id: "d1", before: { summary: EDITED }, after: { summary: `${LONG}.` } }], { author: { kind: "system" } });
    expect(store.canUndo(batch).ok).toBe(false);
    expect(() => store.undo(batch, { author: sam })).toThrow(/Cannot undo/);
    expect(summaryOf(store)).toBe(`${LONG}.`);
  });

  it("the port finds a person's decline of a long text rewrite, and the app's own actor does not make it again", () => {
    const memory = seeded();
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: MUTATIONS as never, policy }, ...options("port") });
    port.commitOps(memory.log.all());
    const actor: Author = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true };
    const call = { name: "rewrite", args: { id: "d1", summary: EDITED } };
    const made = port.apply(call, { author: actor as never, lineage: { basis: "Shorter", confidence: 0.9 } } as never);
    if (!made.ok) throw made.error;
    const back = port.undo(made.ops[0]!.batch, { author: sam });
    if (!back.ok) throw back.error;
    const again = port.apply(call, { author: actor as never, lineage: { basis: "Shorter", confidence: 0.9 } } as never);
    expect(again.ok).toBe(false);
    expect(again.ok ? "" : String((again.error as Error).message)).toMatch(/declined/);
  });

  it("a record that follows a long text takes the rewrite", () => {
    const result = compileDocument({
      format: "graview-document",
      formatVersion: 2,
      name: "Plans",
      kinds: {
        "plan-item": { fields: { name: { type: "string", required: true }, notes: { type: "text" } } },
        event: { fields: { title: { type: "string", required: true }, notes: { type: "text" } }, edges: { source: { to: ["plan-item"], cardinality: "one" } }, derives: { from: "plan-item", via: "source", set: { title: { expr: "name" }, notes: { expr: "notes" } } } },
      },
      acts: { "add-plan-item": { creates: "plan-item" } },
    });
    if (!result.ok) throw new Error("the document does not compile");
    const app = result.app as GraviewApp<AnySchema>;
    const store = new Store<AnySchema>({
      schema: app.schema,
      mutations: app.mutations ?? [],
      snapshot: { nodes: [{ id: "i1", kind: "plan-item", name: "Trip", notes: LONG }, { id: "e1", kind: "event", title: "Trip", notes: LONG }], edges: [{ kind: "source", from: "e1", to: "i1" }] } as never,
    });
    const { ops } = store.apply({ name: "edit-plan-item", args: { id: "i1", notes: EDITED } });
    expect(ops[0]!.primitives[0]!.op).toBe("splice-text");
    expect((store.graph.getNode("e1") as { notes?: string }).notes).toBe(EDITED);
    // And back: the follower's own rewrite goes to the record it follows.
    store.apply({ name: "edit-event", args: { id: "e1", notes: LONG } });
    expect((store.graph.getNode("i1") as { notes?: string }).notes).toBe(LONG);
  });
});
