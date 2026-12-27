import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { memoryPort } from "../../src/storage/memory.js";

/*
 * A SEAT READS ITS OWN WORDS THROUGH THE PORT AS IN MEMORY (Graview HQ
 * feature:f-own-words-on-the-read-side). A record holding words the seat
 * wrote itself is listed, served and counted through the port as the memory
 * store lists, serves and counts it, whatever the words name; and an act is
 * answered alike whatever the strings it carries or its record holds name:
 * a record the seat may not see and an id nobody holds come to the same.
 */

const sam: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const other: Principal = { kind: "human", id: "user:other", roles: ["member"] };

describe("a record holding the seat's own words, read through the port", () => {
  const task = defineNode("task", { fields: z.object({ label: z.string(), note: z.string().optional() }), plural: "Tasks" });
  const secret = defineNode("secret", { fields: z.object({ label: z.string() }), plural: "Secrets" });
  const write = defineMutation("write", {
    title: "Write a task's label and note",
    subject: { kinds: ["task"], arg: "id" },
    input: z.object({ id: nodeRef(["task"]), label: z.string(), note: z.string() }),
    apply(ctx, args) {
      ctx.patchNode(args.id, { label: args.label, note: args.note } as never);
    },
  });
  const tally = defineMutation("tally", {
    title: "Note how many tasks there are",
    subject: { kinds: ["task"], arg: "id" },
    input: z.object({ id: nodeRef(["task"]), notes: z.array(z.string()) }),
    apply(ctx, args) {
      ctx.patchNode(args.id, { note: `${ctx.graph.nodesOfKind("task" as never).length} ${args.notes.join(" ")}` } as never);
    },
  });
  const sights = {
    // Every task: the count is the kind's, less what is withheld.
    whole: [{ roles: ["member"], kinds: ["task"] }],
    // What the seat made: the count is what it made, less what is withheld.
    own: [{ roles: ["member"], kinds: ["task"], own: true }],
  } as const;

  function seeded(sees: (typeof sights)[keyof typeof sights]) {
    const schema = createSchema([task, secret]);
    const policy = { grants: [{ roles: ["member"], mutations: "*" as const }], sees };
    const options = () => {
      let n = 0;
      return { now: () => "2026-06-01T09:00:00.000Z", ids: () => `op${++n}` };
    };
    const memory = new Store<AnySchema>({ schema, mutations: [write, tally] as never, policy, ...options() });
    const ops: Operation[] = [];
    const add = (author: Principal | { kind: "system" }, ...nodes: Record<string, unknown>[]) => ops.push(...(memory.applyPrimitives(nodes.map((node) => ({ op: "add-node", node })) as never, { author: author as never }).ops as Operation[]));
    add({ kind: "system" }, { id: "h", kind: "secret", label: "hidden" });
    add(sam, { id: "a", kind: "task", label: "a" }, { id: "b", kind: "task", label: "b" });
    add(other, { id: "c", kind: "task", label: "c" });
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: [write, tally] as never, policy }, ...options() });
    port.commitOps(ops);
    /** Changes made alike in both by the system, after they were seeded. */
    const system = (primitives: readonly unknown[]) => port.commitOps(memory.applyPrimitives(primitives as never, { author: { kind: "system" } }).ops as Operation[]);
    return { memory, port, system };
  }

  /** What a seat is served of the tasks, and how many it is told there are: in memory, and through the port by its list and its count. */
  function read(memory: Store<AnySchema>, port: PortStore<AnySchema>, seat: Principal) {
    const shown = (nodes: readonly unknown[]) => (nodes as readonly Record<string, unknown>[]).map((node) => JSON.stringify([node["id"], node["label"], node["note"]])).sort();
    const page = port.listPage(seat, { kind: "task", limit: 50 });
    const inMemory = memory.seenBy(seat).graph.nodesOfKind("task" as never) as unknown as readonly unknown[];
    return { memory: { items: shown(inMemory), count: inMemory.length }, port: { items: shown(page.items), count: page.count.count, exact: page.count.exact, counted: port.countSeen(seat, "task").count } };
  }

  for (const [name, sees] of Object.entries(sights))
    it(`is served and counted as in memory, and as one holding an id nobody holds, by a sight of ${name === "whole" ? "every task" : "what the seat made"}`, () => {
      const answers = ["h", "nobody"].map((named) => {
        const { memory, port } = seeded(sees);
        for (const store of ["memory", "port"] as const) {
          const args = { id: "a", label: named, note: named };
          if (store === "memory") memory.apply({ name: "write", args } as never, { author: sam });
          else expect(port.apply({ name: "write", args }, { author: sam }).ok).toBe(true);
        }
        const said = read(memory, port, sam);
        expect(said.port.items).toEqual(said.memory.items);
        expect(said.port.count).toBe(said.memory.count);
        expect(said.port.counted).toBe(said.memory.count);
        expect(said.port.exact).toBe(true);
        return { ...said.port, items: said.port.items.map((one) => one.replaceAll(named, "")) };
      });
      expect(answers[0]).toEqual(answers[1]);
    });

  it("written again in the same words, is changed alike in memory and through the port, and as one holding an id nobody holds", () => {
    const answers = ["h", "nobody"].map((named) => {
      const { memory, port } = seeded(sights.whole);
      const args = { id: "a", label: "a", note: named };
      memory.apply({ name: "write", args } as never, { author: sam });
      expect(port.apply({ name: "write", args }, { author: sam }).ok).toBe(true);
      const head = port.head;
      const again = memory.apply({ name: "write", args } as never, { author: sam }).ops.flatMap((op) => op.primitives).length;
      const done = port.apply({ name: "write", args }, { author: sam });
      expect(done.ok).toBe(true);
      const through = done.ok ? done.ops.flatMap((op) => op.primitives).length : -1;
      expect(through).toBe(again);
      return { again, moved: port.head - head };
    });
    expect(answers[0]).toEqual(answers[1]);
  });

  it("is held to ifUnchangedSince by the records it names that the seat sees, alike whether a changed one it may not see is named or nobody is", () => {
    const answers = ["h", "nobody", "b"].map((named) => {
      const { port, system } = seeded(sights.whole);
      const since = port.head;
      // After the seq the act is asked with: a record the seat may not see, and one it sees, change; the record the act is on does not.
      system([{ op: "patch-node", id: "h", before: { label: "hidden" }, after: { label: "hidden again" } }, { op: "patch-node", id: "b", before: { label: "b" }, after: { label: "b again" } }]);
      const done = port.apply({ name: "write", args: { id: "a", label: "a", note: named }, ifUnchangedSince: since }, { author: sam });
      return done.ok ? "ok" : done.error.name;
    });
    expect(answers).toEqual(["ok", "ok", "ChangedSince"]);
  });

  it("is answered alike by an act that counts every task, whether a string it carries names a task the seat may not see or nobody", () => {
    const answers = ["c", "nobody"].map((named) => {
      const { memory, port } = seeded(sights.own);
      const args = { id: "a", notes: ["b", named] };
      expect(() => memory.apply({ name: "tally", args } as never, { author: sam })).not.toThrow();
      const done = port.apply({ name: "tally", args }, { author: sam });
      return done.ok ? "ok" : done.error.name;
    });
    expect(answers[0]).toBe(answers[1]);
  });

  it("is withheld and cleared alike in memory and through the port where someone else wrote the words", () => {
    const { memory, port } = seeded(sights.whole);
    const args = { id: "a", label: "h", note: "h" };
    memory.apply({ name: "write", args } as never, { author: sam });
    expect(port.apply({ name: "write", args }, { author: sam }).ok).toBe(true);
    const said = read(memory, port, other);
    expect(said.port.items).toEqual(said.memory.items);
    expect(said.port.counted).toBe(said.memory.count);
    expect(said.memory.items.some((one) => one.includes('"a"'))).toBe(false);
  });
});

describe("an act that counts every task, through the port", () => {
  // Tasks under a closed team, which the seat sees only where it made them.
  const team = defineNode("team", { fields: z.object({ name: z.string(), open: z.boolean() }), plural: "Teams" });
  const task = defineNode("task", { fields: z.object({ label: z.string(), note: z.string().optional() }), edges: { under: { to: ["team"], cardinality: "one" } }, plural: "Tasks" });
  const tally = defineMutation("tally", {
    title: "Note how many tasks there are",
    subject: { kinds: ["task"], arg: "id" },
    input: z.object({ id: nodeRef(["task"]), notes: z.array(z.string()) }),
    apply(ctx, args) {
      ctx.patchNode(args.id, { note: `${ctx.graph.nodesOfKind("task" as never).length} ${args.notes.join(" ")}` } as never);
    },
  });
  const sights = {
    "what the seat made": [{ roles: ["member"], kinds: ["task"], own: true }],
    "what the seat made, and what follows an open team": [{ roles: ["member"], kinds: ["team"], where: { field: "open", is: [true] } }, { roles: ["member"], kinds: ["task"], follows: "under" }, { roles: ["member"], kinds: ["task"], own: true }],
  };
  function seeded(sees: readonly unknown[], hidden = true) {
    const schema = createSchema([team, task]);
    const policy = { grants: [{ roles: ["member"], mutations: "*" as const }], sees };
    let n = 0;
    const options = () => ({ now: () => "2026-06-01T09:00:00.000Z", ids: () => `op${++n}` });
    const memory = new Store<AnySchema>({ schema, mutations: [tally] as never, policy: policy as never, ...options() });
    const ops: Operation[] = [];
    const add = (author: Principal | { kind: "system" }, primitives: readonly unknown[]) => ops.push(...(memory.applyPrimitives(primitives as never, { author: author as never }).ops as Operation[]));
    add({ kind: "system" }, [{ op: "add-node", node: { id: "t", kind: "team", name: "Closed", open: false } }, ...(hidden ? [{ op: "add-node", node: { id: "c", kind: "task", label: "c" } }, { op: "add-edge", edge: { kind: "under", from: "c", to: "t" } }] : [])]);
    add(sam, [{ op: "add-node", node: { id: "a", kind: "task", label: "a" } }, { op: "add-node", node: { id: "b", kind: "task", label: "b" } }]);
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: [tally] as never, policy: policy as never }, ...options() });
    port.commitOps(ops);
    return { memory, port };
  }

  for (const [name, sees] of Object.entries(sights))
    it(`is answered alike whether a string it carries names a linked task the seat may not see or nobody, by a sight of ${name}`, () => {
      const answers = ["c", "nobody"].map((named) => {
        const { memory, port } = seeded(sees);
        const args = { id: "a", notes: ["b", named] };
        expect(() => memory.apply({ name: "tally", args } as never, { author: sam })).not.toThrow();
        const done = port.apply({ name: "tally", args }, { author: sam });
        return done.ok ? "ok" : done.error.name;
      });
      expect(answers[0]).toBe(answers[1]);
    });
});

describe("an act on a record many links down a chain, through the port", () => {
  // A chain of steps under a closed team: the seat sees only the one it made, at the foot; every other step is one it may not see.
  const K = 6;
  const kindOf = (n: number) => `step${((n - 1) % K) + 1}`;
  const team = defineNode("team", { fields: z.object({ name: z.string(), open: z.boolean() }), plural: "Teams" });
  const steps = Array.from({ length: K }, (_, at) => defineNode(`step${at + 1}`, { fields: z.object({ title: z.string() }), edges: { under: { to: at === 0 ? ["team", `step${K}`] : [`step${at}`], cardinality: "one" } }, plural: `Steps ${at + 1}` }));
  const kinds = steps.map((one) => one.kind);
  const policy = { grants: [{ roles: ["member"], mutations: "*" as const }], sees: [{ roles: ["member"], kinds: ["team"], where: { field: "open", is: [true] } }, { roles: ["member"], kinds, follows: "under" }, { roles: ["member"], kinds, own: true }] };
  const rename = defineMutation("rename", {
    title: "Rename a step",
    subject: { kinds, arg: "id" },
    input: z.object({ id: nodeRef(kinds), title: z.string() }),
    apply(ctx, args) {
      ctx.patchNode(args.id, { title: args.title } as never);
    },
  });

  function chain(depth: number) {
    const schema = createSchema([team, ...steps] as never) as AnySchema;
    let n = 0;
    const options = () => ({ now: () => "2026-06-01T09:00:00.000Z", ids: () => `op${++n}` });
    const memory = new Store<AnySchema>({ schema, mutations: [rename] as never, policy, ...options() });
    const primitives: unknown[] = [{ op: "add-node", node: { id: "team", kind: "team", name: "Team", open: false } }];
    for (let at = 1; at < depth; at++) primitives.push({ op: "add-node", node: { id: `s${at}`, kind: kindOf(at), title: `s${at}` } }, { op: "add-edge", edge: { kind: "under", from: `s${at}`, to: at === 1 ? "team" : `s${at - 1}` } });
    const ops = [...(memory.applyPrimitives(primitives as never, { author: { kind: "system" } }).ops as Operation[])];
    ops.push(...(memory.applyPrimitives([{ op: "add-node", node: { id: `s${depth}`, kind: kindOf(depth), title: "mine" } }, { op: "add-edge", edge: { kind: "under", from: `s${depth}`, to: `s${depth - 1}` } }] as never, { author: sam }).ops as Operation[]));
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: [rename] as never, policy }, ...options() });
    port.commitOps(ops);
    return { memory, port };
  }

  const said = (done: ReturnType<PortStore<AnySchema>["apply"]>): string => (done.ok ? "ok" : `${done.error.name}: ${done.error.message}`);
  // Each way an act comes to a string: one it carries, one it carries asked with `ifUnchangedSince`, and one the seat wrote into the record before.
  const ways = {
    carried: (depth: number, named: string) => said(chain(depth).port.apply({ name: "rename", args: { id: `s${depth}`, title: named } }, { author: sam })),
    "carried with ifUnchangedSince": (depth: number, named: string) => said(chain(depth).port.apply({ name: "rename", args: { id: `s${depth}`, title: named }, ifUnchangedSince: 0 }, { author: sam })),
    "written before": (depth: number, named: string) => {
      const { port } = chain(depth);
      port.apply({ name: "rename", args: { id: `s${depth}`, title: named } }, { author: sam });
      return said(port.apply({ name: "rename", args: { id: `s${depth}`, title: "again" } }, { author: sam }));
    },
  };
  // Either side of what was once the most one act may run: since a sight is judged within a bound (`MOST_SIGHT_ASKS`), allowed at both, as in memory.
  const DEPTHS = [318, 322];
  // Along the chain, and where a walk asks for a record's links itself: the record's parent, and about where the first chain read on ends.
  const places = (depth: number) => [1, 2, 24, 47, 70, 139, 162, 185, 186, 187, 188, 189, 190, 277, 300, depth - 2, depth - 1];

  for (const [way, act] of Object.entries(ways))
    it(`is answered alike whatever a string ${way} names, a record the seat may not see or an id nobody holds`, () => {
      for (const depth of DEPTHS) {
        const nobody = act(depth, "nobody");
        if (way === "carried") expect(nobody, `at ${depth}`).toBe("ok");
        for (const at of places(depth)) expect(act(depth, `s${at}`).replaceAll(`s${at}`, "nobody"), `${way}, s${at} at ${depth}`).toBe(nobody);
      }
    }, 120_000);

  it("is allowed in memory at either depth", () => {
    for (const depth of DEPTHS) {
      const { memory } = chain(depth);
      expect(() => memory.apply({ name: "rename", args: { id: `s${depth}`, title: "s24" } } as never, { author: sam })).not.toThrow();
    }
  });
});
