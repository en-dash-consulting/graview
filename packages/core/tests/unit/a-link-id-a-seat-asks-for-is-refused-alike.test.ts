import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, KEEP_LINK, nodeRef, refusalOf, seatMark, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { memoryPort } from "../../src/storage/memory.js";

/*
 * A LINK ID A SEAT ASKS FOR IS REFUSED ALIKE (FR-55; Graview HQ
 * feature:f-link-id-taken-says-nothing-hidden). Link ids are unique across
 * the whole store, so a seat that does not see everything asks only for a
 * link id of its own, as it does for a record's: one ending in its mark.
 * Any other it asks for is refused in one sentence and with one reason,
 * whatever holds it; one of its own is made where nothing holds it, and
 * said to be taken where a link it sees does. A link it may not see is not
 * there to take away, by its id or by its ends. Each claim holds in memory
 * and through a port alike.
 */

const task = defineNode("task", {
  fields: z.object({ label: z.string() }),
  edges: { after: { to: ["task"], cardinality: "many" }, about: { to: ["secret"], cardinality: "many" } },
  plural: "Tasks",
});
const secret = defineNode("secret", { fields: z.object({ label: z.string() }), edges: { near: { to: ["secret"], cardinality: "many" } }, plural: "Secrets" });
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
  input: z.object({ id: nodeRef(["task"]), after: nodeRef(["task"]), linkId: z.string() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "after", from: args.id, to: args.after, id: args.linkId } as never);
  },
});
const unlinkById = defineMutation("unlink-by-id", {
  title: "Take a link out by its own id",
  input: z.object({ linkId: z.string() }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: "near", from: "", to: "", id: args.linkId } as never);
  },
});
const unlinkByEnds = defineMutation("unlink-by-ends", {
  title: "Take a link out by its ends",
  input: z.object({ from: z.string(), to: z.string() }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: "near", from: args.from, to: args.to } as never);
  },
});
const linkThenUnlink = defineMutation("link-then-unlink", {
  title: "Put one task after another and take it back",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), after: nodeRef(["task"]), linkId: z.string().optional() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "after", from: args.id, to: args.after, ...(args.linkId ? { id: args.linkId } : {}) } as never);
    ctx.removeEdge({ kind: "after", from: args.id, to: args.after, ...(args.linkId ? { id: args.linkId } : {}) } as never);
  },
});
const tag = defineMutation("tag", {
  title: "Tag a task with a secret",
  input: z.object({ from: z.string(), to: z.string(), linkId: z.string() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "about", from: args.from, to: args.to, id: args.linkId } as never);
  },
});
const chainThenFail = defineMutation("chain-then-fail", {
  title: "Put one task after another, then fail",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), after: nodeRef(["task"]), linkId: z.string() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "after", from: args.id, to: args.after, id: args.linkId } as never);
    throw new Error("a later step failed");
  },
});
const addThenRemove = defineMutation("add-then-remove", {
  title: "Link two records and take the link back",
  input: z.object({ kind: z.string(), from: z.string(), to: z.string() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: args.kind, from: args.from, to: args.to } as never);
    ctx.removeEdge({ kind: args.kind, from: args.from, to: args.to } as never);
  },
});
const moveId = defineMutation("move-id", {
  title: "Take a link out by its id and give its id to a new one",
  input: z.object({ linkId: z.string(), from: z.string(), to: z.string() }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: "after", from: "", to: "", id: args.linkId } as never);
    ctx.addEdge({ kind: "about", from: args.from, to: args.to, id: args.linkId } as never);
  },
});
const followThenUnlink = defineMutation("follow-then-unlink", {
  title: "Put a task after another as its one source, and take it back",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), after: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.setSingleSource("after", args.after, args.id);
    ctx.removeEdge({ kind: "after", from: args.id, to: args.after } as never);
  },
});
const mergeThenUnlink = defineMutation("merge-then-unlink", {
  title: "Merge a task into another, and take the link it brought back",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), into: nodeRef(["task"]), to: z.string() }),
  apply(ctx, args) {
    ctx.mergeNode(args.id, args.into);
    ctx.removeEdge({ kind: "after", from: args.into, to: args.to } as never);
  },
});
const tagFor = defineMutation("tag-for", {
  title: "Tag a task with a secret, as an act on another task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), from: z.string(), to: z.string(), linkId: z.string().optional() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "about", from: args.from, to: args.to, ...(args.linkId ? { id: args.linkId } : {}) } as never);
  },
});
const unlinkFor = defineMutation("unlink-for", {
  title: "Take a link out by its ends, as an act on another task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), kind: z.string(), from: z.string(), to: z.string() }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: args.kind, from: args.from, to: args.to } as never);
  },
});
const unlinkIdFor = defineMutation("unlink-id-for", {
  title: "Take a link out by its id, as an act on another task",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), linkId: z.string() }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: "after", from: "", to: "", id: args.linkId } as never);
  },
});
const MUTATIONS = [tagFor, unlinkFor, unlinkIdFor, followThenUnlink, mergeThenUnlink, chain, unlinkById, unlinkByEnds, linkThenUnlink, tag, chainThenFail, addThenRemove, moveId];

const SECRET = "the app's own";
const seatMarks = (me: string) => seatMark(me, SECRET);
/** A link id of sam's own: one ending in his mark. */
const own = (id: string) => `${id}.${seatMark("user:sam", SECRET)}`;

const node = (id: string, kind = "task") => ({ op: "add-node", node: { id, kind, label: id } });
const link = (kind: string, from: string, to: string, id: string) => ({ op: "add-edge", edge: { kind, from, to, id } });
/**
 * Tasks a, b, c and d; secrets x and y. Links sam may not see: `hidden`
 * between two secrets, `toHidden` from a task to a secret, and one between
 * two secrets with an id of sam's own. Between two tasks he sees `shown`,
 * an id of his own, and `foreign`, one that is not.
 */
const SEED = [
  node("a"),
  node("b"),
  node("c"),
  node("d"),
  node("x", "secret"),
  node("y", "secret"),
  link("near", "x", "y", "hidden"),
  link("about", "a", "x", "toHidden"),
  link("after", "d", "b", "foreign"),
  link("near", "y", "x", own("hidden")),
  link("after", "c", "b", own("shown")),
];

const options = () => {
  let n = 0;
  let batches = 0;
  return { now: () => "2026-06-01T09:00:00.000Z", ids: () => `op${++n}`, batchIds: (kind: "batch" | "undo") => `${kind}:${++batches}` };
};

const said = (error: unknown): string => `${(error as Error).name}: ${(error as Error).message}`;

interface Both {
  readonly memory: Store<AnySchema>;
  readonly port: PortStore<AnySchema>;
  /** One act on both, as `author`: "ok", or the refusal's name and words. */
  act(name: string, args: Record<string, unknown>, author?: Principal): { readonly memory: string; readonly port: string };
}

function both(): Both {
  const schema = createSchema([task, secret]);
  const memory = new Store<AnySchema>({ schema, mutations: MUTATIONS as never, policy, seatMarks, ...options() });
  const { ops } = memory.applyPrimitives(SEED as never, { author: { kind: "system" } });
  const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: MUTATIONS as never, policy }, seatMarks, ...options() });
  port.commitOps(ops as readonly Operation[]);
  return {
    memory,
    port,
    act(name, args, author = sam) {
      let inMemory: string;
      try {
        memory.apply({ name, args } as never, { author });
        inMemory = "ok";
      } catch (error) {
        inMemory = said(error);
      }
      const done = port.apply({ name, args }, { author });
      return { memory: inMemory, port: done.ok ? "ok" : said(done.error) };
    },
  };
}

/** An answer with the id it quotes said alike. */
const alike = (answer: string, id: string): string => answer.replaceAll(JSON.stringify(id), '"<id>"');

describe("a link id a seat that does not see everything asks for", () => {
  it("is refused alike, in memory and through the port, whatever holds it, where it is not one of its own", () => {
    const refused = both().act("chain", { id: "a", after: "b", linkId: "free" });
    expect(refused.port).toBe(refused.memory);
    expect(refused.memory).toMatch(/^GraphError: /);
    for (const id of ["hidden", "toHidden", "foreign", "not one", own("shown").replace(".", "-")]) {
      const answered = both().act("chain", { id: "a", after: "b", linkId: id });
      expect(answered.port, id).toBe(answered.memory);
      expect(alike(answered.memory, id), id).toBe(alike(refused.memory, "free"));
    }
  });

  it("is refused alike where a link it may not see holds one of its own", () => {
    const refused = both().act("chain", { id: "a", after: "b", linkId: "free" });
    const answered = both().act("chain", { id: "a", after: "b", linkId: own("hidden") });
    expect(answered.port).toBe(answered.memory);
    expect(alike(answered.memory, own("hidden"))).toBe(alike(refused.memory, "free"));
  });

  it("is refused with one reason and one sentence, whatever holds it", () => {
    const store = both().memory;
    const refusal = (linkId: string): unknown => {
      try {
        store.apply({ name: "chain", args: { id: "a", after: "b", linkId } }, { author: sam });
      } catch (error) {
        const { reason, sentence } = refusalOf(error) as { reason: string; sentence: string };
        return { reason, sentence: alike(sentence, linkId) };
      }
      return "ok";
    };
    for (const id of ["hidden", own("hidden"), "not one"]) expect(refusal(id), id).toEqual(refusal("free"));
    expect(refusal("hidden")).toMatchObject({ reason: "invalid" });
  });

  it("is made where it is its own and no link holds it, in memory and through the port", () => {
    const stores = both();
    expect(stores.act("chain", { id: "a", after: "b", linkId: own("free") })).toEqual({ memory: "ok", port: "ok" });
    expect(stores.memory.graph.linkById(own("free"))).toMatchObject({ from: "a", to: "b" });
  });

  it("is said to be taken where a link the seat sees holds it", () => {
    const answered = both().act("chain", { id: "a", after: "b", linkId: own("shown") });
    expect(answered.port).toBe(answered.memory);
    expect(answered.memory).toMatch(/is already taken/);
  });

  it("is said to be taken to a seat that sees the link that holds it", () => {
    const answered = both().act("chain", { id: "a", after: "b", linkId: "hidden" }, kim);
    expect(answered.port).toBe(answered.memory);
    expect(answered.memory).toMatch(/Link id "hidden" is already taken/);
  });

  it("is refused as a link to a record nobody holds where the link's ends already hold a link the seat may not see", () => {
    const refused = both().act("tag", { from: "a", to: "nobody", linkId: own("tag") });
    expect(refused.memory).toBe("MissingRecordError: A link names a record that is not there.");
    const answered = both().act("tag", { from: "a", to: "x", linkId: own("tag") });
    expect(answered.port).toBe(answered.memory);
    expect(answered.memory).toBe(refused.memory);
  });

  it("is refused as a link to a record nobody holds where the act gives an id it took from a link it saw to a link on ends holding one it may not see", () => {
    const refused = both().act("move-id", { linkId: own("shown"), from: "a", to: "nobody" });
    const answered = both().act("move-id", { linkId: own("shown"), from: "a", to: "x" });
    expect(answered.port).toBe(answered.memory);
    expect(answered.memory).toBe(refused.memory);
    expect(answered.memory).toMatch(/^MissingRecordError: /);
  });

  it("is refused alike through the port as in memory, though a later step of the act fails", () => {
    const answered = both().act("chain-then-fail", { id: "a", after: "b", linkId: own("hidden") });
    expect(answered.port).toBe(answered.memory);
    expect(answered.memory).toMatch(/can't be used here/);
    expect(both().act("chain-then-fail", { id: "a", after: "b", linkId: own("free") })).toEqual({ memory: "Error: a later step failed", port: "Error: a later step failed" });
  });

  it("is put back with a link the seat sees, kept as it is, whoever's id it is, in memory and through the port", () => {
    const stores = both();
    expect(stores.act(KEEP_LINK, { kind: "after", from: "d", to: "b" })).toEqual({ memory: "ok", port: "ok" });
    expect(stores.memory.graph.linkById("foreign")).toMatchObject({ from: "d", to: "b" });
    expect(stores.port.edges("d", "out", "after")).toContainEqual({ kind: "after", from: "d", to: "b", id: "foreign" });
  });

  it("is named again and taken out by the act that made it, in memory and through the port", () => {
    expect(both().act("link-then-unlink", { id: "a", after: "b", linkId: own("brief") })).toEqual({ memory: "ok", port: "ok" });
    expect(both().act("link-then-unlink", { id: "a", after: "b" })).toEqual({ memory: "ok", port: "ok" });
  });
});

describe("a link a seat may not see, asked to be taken out", () => {
  it("is not there to it, by its id, as an id no link holds is not, in memory and through the port", () => {
    const stores = both();
    const nothing = stores.act("unlink-by-id", { linkId: "nobody" });
    expect(nothing.memory).toMatch(/^MissingRecordError: /);
    for (const id of ["hidden", "toHidden"]) {
      const answered = stores.act("unlink-by-id", { linkId: id });
      expect(answered.port, id).toBe(answered.memory);
      expect(answered.memory, id).toBe(nothing.memory);
      expect(stores.memory.graph.linkById(id), id).toBeDefined();
    }
    expect(stores.port.edges("x", "out", "near")).toHaveLength(1);
  });

  it("is not there to it, by its ends, as a link between records nobody holds is not, in memory and through the port", () => {
    const stores = both();
    const nothing = stores.act("unlink-by-ends", { from: "nobody", to: "nowhere" });
    expect(nothing.memory).toMatch(/^MissingRecordError: /);
    const answered = stores.act("unlink-by-ends", { from: "x", to: "y" });
    expect(answered.port).toBe(answered.memory);
    expect(answered.memory).toBe(nothing.memory);
    expect(stores.memory.graph.linkById("hidden")).toBeDefined();
  });

  it("is taken out by the act that made it another way, a single source set or a merge, in memory and through the port", () => {
    expect(both().act("follow-then-unlink", { id: "a", after: "c" })).toEqual({ memory: "ok", port: "ok" });
    expect(both().act("merge-then-unlink", { id: "c", into: "a", to: "b" })).toEqual({ memory: "ok", port: "ok" });
  });

  it("is not taken out by an act that added the same link first, which made nothing, in memory and through the port", () => {
    for (const [kind, from, to, id] of [["near", "x", "y", "hidden"], ["about", "a", "x", "toHidden"]] as const) {
      const stores = both();
      const answered = stores.act("add-then-remove", { kind, from, to });
      expect(answered.port, id).toBe(answered.memory);
      expect(answered.memory, id).toMatch(/^MissingRecordError: /);
      expect(stores.memory.graph.linkById(id), id).toBeDefined();
    }
  });

  it("is taken out for a seat that sees it, and one the seat sees is taken out by its id, in memory and through the port", () => {
    expect(both().act("unlink-by-id", { linkId: "hidden" }, kim)).toEqual({ memory: "ok", port: "ok" });
    const stores = both();
    expect(stores.act("unlink-by-id", { linkId: own("shown") })).toEqual({ memory: "ok", port: "ok" });
    expect(stores.port.edges("c", "out", "after")).toEqual([]);
  });
});

describe("a link an act names on a record other than the one it is on", () => {
  // The port holds a record's links read ahead for the act only where the act is on that record, or a run read or walked them: the rules for a link's id and its taking out read them alike.
  it("is made, refused, said to be taken or taken out alike, in memory and through the port", () => {
    const cases: readonly (readonly [string, Record<string, unknown>, Principal?])[] = [
      ["tag-for", { id: "c", from: "a", to: "x", linkId: own("tag") }],
      ["tag-for", { id: "c", from: "a", to: "y", linkId: own("tag") }],
      ["tag-for", { id: "c", from: "a", to: "x" }, kim],
      ["tag-for", { id: "c", from: "a", to: "y", linkId: "toHidden" }, kim],
      ["chain", { id: "a", after: "d", linkId: own("shown") }],
      ["unlink-for", { id: "c", kind: "about", from: "a", to: "x" }],
      ["unlink-for", { id: "c", kind: "about", from: "a", to: "x" }, kim],
      ["unlink-for", { id: "a", kind: "after", from: "d", to: "b" }],
      ["unlink-id-for", { id: "a", linkId: "foreign" }],
      ["unlink-id-for", { id: "a", linkId: "toHidden" }],
    ];
    const answers = cases.map(([name, args, who]) => {
      const answered = both().act(name, args, who);
      expect(answered.port, `${name} ${JSON.stringify(args)}`).toBe(answered.memory);
      return answered.memory.split("\n")[0]!.replace(/"[^"]*"/, '"<id>"');
    });
    expect(answers).toEqual([
      "MissingRecordError: A link names a record that is not there.",
      "MissingRecordError: A link names a record that is not there.",
      "ok",
      `GraphError: Link id "<id>" is already taken`,
      `GraphError: Link id "<id>" is already taken`,
      "MissingRecordError: That link is not there to take away.",
      "ok",
      "ok",
      "ok",
      "MissingRecordError: That link is not there to take away.",
    ]);
  });
});
