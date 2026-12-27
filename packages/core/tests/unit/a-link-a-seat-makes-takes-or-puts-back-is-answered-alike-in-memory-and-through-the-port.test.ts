import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, KEEP_LINK, nodeRef, refusalOf, seatMark, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { seenBy } from "../../src/seen.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { memoryPort } from "../../src/storage/memory.js";

/*
 * A LINK A SEAT MAKES, TAKES OUT OR PUTS BACK IS ANSWERED ALIKE (FR-55), in
 * memory and through a port. A seat that does not see every record links
 * only records it sees, and one it may not see is answered as one nobody
 * holds; "Keep this link" reads only the link it keeps; a link taken out by
 * its ends comes back on undo as it was, its own id and data with it; an
 * undo is answered in the same words whatever holds a link's id since; and
 * several acts asked as one gesture through the port are refused whole, as
 * the memory store refuses them.
 */

const task = defineNode("task", {
  fields: z.object({ label: z.string() }),
  edges: { after: { to: ["task"], cardinality: "many" }, about: { to: ["secret"], cardinality: "many" } },
  plural: "Tasks",
});
const secret = defineNode("secret", { fields: z.object({ label: z.string() }), plural: "Secrets" });
const sam: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const kim: Principal = { kind: "human", id: "user:kim", roles: ["keeper"] };
const policy = {
  roles: ["member", "keeper"],
  grants: [{ roles: "*" as const, mutations: "*" as const }],
  sees: [
    { roles: ["member"], kinds: ["task"] },
    { roles: ["keeper"], kinds: ["task", "secret"] },
  ],
};

const chain = defineMutation("chain", {
  title: "Put one task after another",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), after: nodeRef(["task"]), linkId: z.string().optional() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "after", from: args.id, to: args.after, ...(args.linkId ? { id: args.linkId } : {}) } as never);
  },
});
const tag = defineMutation("tag", {
  title: "Tag a task with a secret",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), to: z.string(), linkId: z.string().optional() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "about", from: args.id, to: args.to, ...(args.linkId ? { id: args.linkId } : {}) } as never);
  },
});
const tagOnly = defineMutation("tag-only", {
  title: "Make a secret a task's only tag",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), to: z.string() }),
  apply(ctx, args) {
    ctx.setSingleSource("about", args.to, args.id);
  },
});
const unchainEnds = defineMutation("unchain-ends", {
  title: "Take one task from after another, by its ends",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), after: z.string() }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: "after", from: args.id, to: args.after } as never);
  },
});
const unchainId = defineMutation("unchain-id", {
  title: "Take a link out by its own id",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), linkId: z.string() }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: "after", from: "", to: "", id: args.linkId } as never);
  },
});
const tagEmitted = defineMutation("tag-emitted", {
  title: "Tag a task with a secret, as an op of its own",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), to: z.string() }),
  apply(ctx, args) {
    ctx.emit({ op: "add-edge", edge: { kind: "about", from: args.id, to: args.to } } as never);
  },
});
const MUTATIONS = [chain, tag, tagOnly, tagEmitted, unchainEnds, unchainId];

const SECRET = "the app's own";
const seatMarks = (me: string) => seatMark(me, SECRET);
/** A link id of sam's own: one ending in his mark. */
const own = (id: string) => `${id}.${seatMark("user:sam", SECRET)}`;

const node = (id: string, kind = "task") => ({ op: "add-node", node: { id, kind, label: id } });
/** Tasks a, b, c and d, and a secret x sam may not see; c is after b by a link of sam's own that carries data, and d after b by one that is not his. */
const SEED = [
  node("a"),
  node("b"),
  node("c"),
  node("d"),
  node("x", "secret"),
  { op: "add-edge", edge: { kind: "after", from: "c", to: "b", id: own("shown"), data: { note: "kept with it" } } },
  { op: "add-edge", edge: { kind: "after", from: "d", to: "b", id: "foreign" } },
];

// Each store's ops and batches named its own way, so the port never draws an id the seed it was handed holds.
const options = (store: string) => {
  let n = 0;
  let batches = 0;
  return { now: () => "2026-06-01T09:00:00.000Z", ids: () => `${store}-op${++n}`, batchIds: (kind: "batch" | "undo") => `${store}-${kind}:${++batches}` };
};

const said = (error: unknown): string => `${(error as Error).name}: ${(error as Error).message}`;

type Call = { readonly name: string; readonly args: Record<string, unknown> };
/** What both stores answered: "ok" or the refusal's name and words, and the batch each kept it in. */
type Answer = { readonly memory: string; readonly port: string; readonly batches: { readonly memory?: string; readonly port?: string } };

interface Both {
  readonly memory: Store<AnySchema>;
  readonly port: PortStore<AnySchema>;
  /** Calls on both as one gesture, as `author`. */
  act(calls: Call | readonly Call[], author?: Principal): Answer;
  /** A batch each kept taken back, as `author`. */
  undo(batches: Answer["batches"], author?: Principal): Answer;
}

function both(): Both {
  const schema = createSchema([task, secret]);
  const memory = new Store<AnySchema>({ schema, mutations: MUTATIONS as never, policy, seatMarks, ...options("memory") });
  const { ops } = memory.applyPrimitives(SEED as never, { author: { kind: "system" } });
  const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: MUTATIONS as never, policy }, seatMarks, ...options("port") });
  port.commitOps(ops as readonly Operation[]);
  const answered = (inMemory: () => { readonly batch: string }, throughPort: () => ReturnType<PortStore["apply"]>): Answer => {
    let memoryAnswer: string;
    let memoryBatch: string | undefined;
    try {
      memoryBatch = inMemory().batch;
      memoryAnswer = "ok";
    } catch (error) {
      memoryAnswer = said(error);
    }
    const done = throughPort();
    return { memory: memoryAnswer, port: done.ok ? "ok" : said(done.error), batches: { ...(memoryBatch ? { memory: memoryBatch } : {}), ...(done.ok && done.ops[0] ? { port: done.ops[0].batch } : {}) } };
  };
  return {
    memory,
    port,
    act(calls, author = sam) {
      const list = Array.isArray(calls) ? (calls as readonly Call[]) : [calls as Call];
      return answered(
        () => memory.applyAll(list as never, { author }),
        () => port.applyAll(list, { author }),
      );
    },
    undo(batches, author = sam) {
      return answered(
        () => memory.undo(batches.memory!, { author }),
        () => port.undo(batches.port!, { author }),
      );
    },
  };
}

/** A link as each store holds it, by its own id. */
const heldBoth = (stores: Both, from: string, id: string) => ({
  memory: stores.memory.graph.linkById(id),
  port: stores.port.edges(from, "out", "after").find((edge) => edge.id === id),
});

describe("a link to a record the seat may not see", () => {
  it("is refused in the words, the reason and the sentence of a link to a record nobody holds, in memory and through the port", () => {
    for (const call of [
      { name: "tag", args: { id: "a", to: "@" } },
      { name: "tag", args: { id: "a", to: "@", linkId: own("tag") } },
      { name: "tag-only", args: { id: "a", to: "@" } },
      { name: "tag-emitted", args: { id: "a", to: "@" } },
    ]) {
      const ask = (to: string) => ({ ...call, args: { ...call.args, to } });
      const stores = both();
      const hidden = stores.act(ask("x"));
      const missing = both().act(ask("nobody"));
      expect(hidden.port, call.name).toBe(hidden.memory);
      expect(missing.port, call.name).toBe(missing.memory);
      expect(hidden.memory, call.name).toBe(missing.memory);
      expect(hidden.memory, call.name).toBe("MissingRecordError: A link names a record that is not there.");
      expect(stores.memory.graph.inEdges("x"), call.name).toEqual([]);
      expect(stores.port.edges("a", "out", "about"), call.name).toEqual([]);
      const refusal = (to: string) => {
        try {
          both().memory.applyAll([ask(to)] as never, { author: sam });
        } catch (error) {
          const { reason, sentence } = refusalOf(error) as { reason: string; sentence: string };
          return { reason, sentence };
        }
        return "ok";
      };
      expect(refusal("x"), call.name).toEqual(refusal("nobody"));
    }
  });

  it("is made for a seat that sees it, in memory and through the port", () => {
    const stores = both();
    expect(stores.act({ name: "tag", args: { id: "a", to: "x" } }, kim)).toMatchObject({ memory: "ok", port: "ok" });
    expect(stores.port.edges("a", "out", "about")).toEqual([{ kind: "about", from: "a", to: "x" }]);
  });
});

describe("keep this link", () => {
  it("keeps a link the seat sees, its own id and data with it, through the port as in memory", () => {
    const stores = both();
    expect(stores.act({ name: KEEP_LINK, args: { kind: "after", from: "c", to: "b" } })).toMatchObject({ memory: "ok", port: "ok" });
    const kept = { kind: "after", from: "c", to: "b", id: own("shown"), data: { note: "kept with it" } };
    expect(heldBoth(stores, "c", own("shown"))).toEqual({ memory: kept, port: kept });
  });

  it("is refused alike where the link is not there for the seat, or not there at all", () => {
    const missing = both().act({ name: KEEP_LINK, args: { kind: "about", from: "a", to: "nobody" } });
    const hidden = both().act({ name: KEEP_LINK, args: { kind: "about", from: "a", to: "x" } });
    expect(missing.port).toBe(missing.memory);
    expect(hidden.port).toBe(hidden.memory);
    expect(hidden.memory).toBe(missing.memory);
    expect(hidden.memory).toBe("MissingRecordError: That link is not there to take away.");
  });
});

describe("a link taken out by its ends", () => {
  it("is put back by undo as it was, its own id and data with it, in memory and through the port", () => {
    const stores = both();
    const taken = stores.act({ name: "unchain-ends", args: { id: "c", after: "b" } });
    expect(taken).toMatchObject({ memory: "ok", port: "ok" });
    expect(heldBoth(stores, "c", own("shown"))).toEqual({ memory: undefined, port: undefined });
    expect(stores.undo(taken.batches)).toMatchObject({ memory: "ok", port: "ok" });
    const back = { kind: "after", from: "c", to: "b", id: own("shown"), data: { note: "kept with it" } };
    expect(heldBoth(stores, "c", own("shown"))).toEqual({ memory: back, port: back });
  });
});

describe("an undo that puts a link back under its own id", () => {
  const CANNOT = "UndoBlockedError: Cannot undo on its own — a later change you cannot see depends on it, which only somebody who can see it can take back.";

  it("puts it back where nothing holds the id since, in memory and through the port", () => {
    for (const [name, args] of [["unchain-ends", { id: "c", after: "b" }], ["unchain-id", { id: "c", linkId: own("shown") }]] as const) {
      const stores = both();
      const taken = stores.act({ name, args });
      expect(taken, name).toMatchObject({ memory: "ok", port: "ok" });
      expect(stores.undo(taken.batches), name).toMatchObject({ memory: "ok", port: "ok" });
      expect(heldBoth(stores, "c", own("shown")).port, name).toMatchObject({ from: "c", to: "b" });
    }
  });

  it("is refused in the words of a later change the seat cannot see, where a link it may not see holds the id since", () => {
    for (const id of [own("shown"), "foreign"]) {
      const stores = both();
      const from = id === "foreign" ? "d" : "c";
      const taken = stores.act({ name: "unchain-id", args: { id: from, linkId: id } });
      expect(taken, id).toMatchObject({ memory: "ok", port: "ok" });
      // A keeper gives the id to a link sam may not see.
      expect(stores.act({ name: "tag", args: { id: "a", to: "x", linkId: id } }, kim), id).toMatchObject({ memory: "ok", port: "ok" });
      const undone = stores.undo(taken.batches);
      expect(undone.port, id).toBe(undone.memory);
      expect(undone.memory, id).toBe(CANNOT);
      expect(undone.memory, id).not.toContain(id);
      // Nothing changed: the link stays out, and the keeper's link keeps the id.
      expect(stores.memory.graph.linkById(id), id).toMatchObject({ kind: "about", from: "a", to: "x" });
      expect(stores.port.edges(from, "out", "after").some((edge) => edge.id === id), id).toBe(false);
    }
  });

  it("is said to be taken to a seat that sees the link holding it", () => {
    const stores = both();
    const taken = stores.act({ name: "unchain-id", args: { id: "c", linkId: own("shown") } }, kim);
    stores.act({ name: "tag", args: { id: "a", to: "x", linkId: own("shown") } }, kim);
    const undone = stores.undo(taken.batches, kim);
    expect(undone.port).toBe(undone.memory);
    expect(undone.memory).toMatch(/is already taken/);
  });

  it("is refused alike where a link the seat sees holds the id since, as it always was", () => {
    const stores = both();
    const taken = stores.act({ name: "unchain-id", args: { id: "c", linkId: own("shown") } });
    expect(stores.act({ name: "chain", args: { id: "a", after: "d", linkId: own("shown") } })).toMatchObject({ memory: "ok", port: "ok" });
    const undone = stores.undo(taken.batches);
    expect(undone.port).toBe(undone.memory);
    expect(undone.memory).toMatch(/is already taken/);
  });
});

describe("a seat's view", () => {
  it("does not judge an undo's links for whoever holds it: that is the host's", () => {
    const stores = both();
    const view = seenBy(stores.memory, sam) as unknown as { refuseUnseenLinkIds(primitives: unknown[], author: Principal): void };
    expect(() => view.refuseUnseenLinkIds([], sam)).toThrow();
  });
});

describe("several acts asked as one gesture through the port", () => {
  it("are answered as in memory where none is asked", () => {
    const stores = both();
    expect(stores.port.applyAll([], { author: sam })).toMatchObject({ ok: true, ops: [] });
  });

  it("are refused whole where two name the same link id, as in memory, and nothing changes", () => {
    const stores = both();
    const answered = stores.act([
      { name: "chain", args: { id: "a", after: "b", linkId: own("twice") } },
      { name: "chain", args: { id: "c", after: "d", linkId: own("twice") } },
    ]);
    expect(answered.port).toBe(answered.memory);
    expect(answered.memory).toMatch(/^GraphError: Link id ".*" is already taken/);
    expect(heldBoth(stores, "a", own("twice"))).toEqual({ memory: undefined, port: undefined });
    expect(stores.port.edges("c", "out", "after")).toEqual([{ kind: "after", from: "c", to: "b", id: own("shown"), data: { note: "kept with it" } }]);
  });

  it("are kept in one batch where each may run, and taken back as one, in memory and through the port", () => {
    const stores = both();
    const answered = stores.act([
      { name: "chain", args: { id: "a", after: "b", linkId: own("one") } },
      { name: "chain", args: { id: "a", after: "d", linkId: own("two") } },
    ]);
    expect(answered).toMatchObject({ memory: "ok", port: "ok" });
    expect(stores.port.edges("a", "out", "after").map((edge) => edge.id)).toEqual([own("one"), own("two")]);
    expect(stores.undo(answered.batches)).toMatchObject({ memory: "ok", port: "ok" });
    expect(stores.port.edges("a", "out", "after")).toEqual([]);
    expect(stores.memory.graph.outEdges("a", "after")).toEqual([]);
  });
});
