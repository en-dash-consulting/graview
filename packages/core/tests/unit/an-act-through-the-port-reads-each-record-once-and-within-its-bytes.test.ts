import { describe, expect, it } from "vitest";
import { createSchema, defineMutation, defineNode, nodeRef, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { actedInMemory, actedThroughPort, distanceStores, stepKind, type DistanceStores } from "../../src/storage/conformance-acts.js";
import { memoryPort } from "../../src/storage/memory.js";

/*
 * AN ACT THROUGH THE PORT READS EACH RECORD ONCE, AND WITHIN ITS BYTES
 * (Graview HQ). An act
 * that reads past its working set runs again with what it read, a run a link
 * further; what every run reads is read once for them all, and held to the
 * act's bytes (`actBytes`). A record's links are read a relation one way at
 * a time, one of many links only once a run walks it, so an act on a record
 * under a busy one is judged without reading what it never walks; past its bytes it runs no
 * further and is answered only where what it read settles it. However it
 * ends, a record the seat may not see and an id nobody holds are refused in
 * the same words.
 */

const rowsRead = (stores: DistanceStores, act: () => string): { readonly rows: number; readonly said: string } => {
  const before = stores.port.rows.read;
  const said = act();
  return { rows: stores.port.rows.read - before, said };
};

const without = (said: string, id: string): string => said.replaceAll(id, "");

describe("an act many links down a chain", () => {
  it("reads each record once over all its runs, not once a run", () => {
    const depth = 40;
    const stores = distanceStores(memoryPort(), depth);
    const kind = stepKind(depth);
    const { rows, said } = rowsRead(stores, () => actedThroughPort(stores, `rename-${kind}`, { id: `step${depth}_seen`, title: "renamed" }));
    expect(said).toBe("ok");
    expect(actedInMemory(stores, `rename-${kind}`, { id: `step${depth}_seen`, title: "renamed" })).toBe("ok");
    // About six rows a link down (the record, its links, its counts, who made it): read once a run, it was the sum over forty runs.
    expect(rows).toBeLessThan(depth * 8);
  });

  it("past all one act reads on, answers a record many links down in the words of an id nobody holds", () => {
    const depth = 700;
    const stores = distanceStores(memoryPort(), depth);
    const kind = stepKind(depth);
    const head = stores.port.head;
    const nobody = actedThroughPort(stores, `rename-${kind}`, { id: `step${depth}_nobody`, title: "taken" });
    expect(nobody).toMatch(/^MissingRecordError/);
    for (const side of ["seen", "hidden"]) {
      const said = actedThroughPort(stores, `rename-${kind}`, { id: `step${depth}_${side}`, title: "taken" });
      expect(without(said, `step${depth}_${side}`)).toBe(without(nobody, `step${depth}_nobody`));
    }
    expect(stores.port.head).toBe(head);
  });
});

describe("an act under a busy record", () => {
  const busy = 600;

  it("reads none of the busy record's links it never walks, and is answered as in memory", () => {
    const stores = distanceStores(memoryPort(), 3, busy, { actBytes: 20_000 });
    for (const [name, id] of [
      ["rename-project", "project_seen"],
      ["rename-task", "task_seen"],
      ["rename-step1", "step1_seen"],
    ] as const) {
      const { rows, said } = rowsRead(stores, () => actedThroughPort(stores, name, { id, title: `${id} renamed` }));
      expect(said).toBe(actedInMemory(stores, name, { id, title: `${id} renamed` }));
      expect(said).toBe("ok");
      expect(rows).toBeLessThan(busy);
    }
  });

  it("past its bytes, refuses a record it may not see as it refuses an id nobody holds", () => {
    const stores = distanceStores(memoryPort(), 3, busy, { actBytes: 20_000 });
    const head = stores.port.head;
    for (const kind of ["project", "task", "step1"]) {
      const hidden = actedThroughPort(stores, `rename-${kind}`, { id: `${kind}_hidden`, title: "taken" });
      const nobody = actedThroughPort(stores, `rename-${kind}`, { id: `${kind}_nobody`, title: "taken" });
      expect(hidden).toBe(actedInMemory(stores, `rename-${kind}`, { id: `${kind}_hidden`, title: "taken" }));
      expect(without(hidden, `${kind}_hidden`)).toBe(without(nobody, `${kind}_nobody`));
    }
    expect(stores.port.head).toBe(head);
  });

  it("with every byte it may read, still reads none of the busy record's links it never walks", () => {
    const stores = distanceStores(memoryPort(), 3, busy);
    const { rows, said } = rowsRead(stores, () => actedThroughPort(stores, "rename-project", { id: "project_seen", title: "renamed" }));
    expect(said).toBe("ok");
    expect(rows).toBeLessThan(busy);
  });

  it.each([
    ["many", busy, 20_000],
    ["few", 40, 6_000],
    ["few", 40, 12_000],
  ])("answers an act alike whatever its other arguments name, a record of %s links or none (%i links, %i bytes)", (_, links, actBytes) => {
    // Each asked of an app of its own, so the title one act writes is not what the next reads.
    const fresh = () => distanceStores(memoryPort(), 3, links, { actBytes });
    for (const [name, id] of [
      ["rename-task", "task_seen"],
      ["rename-step1", "step1_seen"],
      ["rename-task", "task_hidden"],
    ] as const) {
      const stores = fresh();
      const hidden = actedThroughPort(stores, name, { id, title: "project_hidden" });
      const nobody = actedThroughPort(fresh(), name, { id, title: "project_nobody" });
      expect(hidden).toBe(nobody);
      expect(hidden).toBe(actedInMemory(stores, name, { id, title: "project_hidden" }));
    }
  });

  it("refuses an act whose own walk passes its bytes, and changes nothing", () => {
    // Too few bytes for even the task's own links: its walk to the project is never read.
    const stores = distanceStores(memoryPort(), 3, busy, { actBytes: 10 });
    const head = stores.port.head;
    const said = actedThroughPort(stores, "rename-task", { id: "task_seen", title: "renamed" });
    expect(said).not.toBe("ok");
    expect(without(said, "task_seen")).toBe(without(actedThroughPort(stores, "rename-task", { id: "task_nobody", title: "renamed" }), "task_nobody"));
    expect(stores.port.head).toBe(head);
  });
});

const task = defineNode("task", { fields: z.object({ label: z.string() }), edges: { after: { to: ["task"], cardinality: "many" } }, plural: "Tasks" });
const secret = defineNode("secret", { fields: z.object({ label: z.string() }), edges: { after: { to: ["task"], cardinality: "many" } }, plural: "Secrets" });
const sam: Principal = { kind: "human", id: "user:sam", roles: ["member"] };
const policy = { grants: [{ roles: ["member"], mutations: "*" as const }], sees: [{ roles: ["member"], kinds: ["task"] }] };
const clock = () => {
  let n = 0;
  return { now: () => "2026-06-01T09:00:00.000Z", ids: () => `op${++n}` };
};
const node = (id: string, kind = "task", label = id) => ({ op: "add-node", node: { id, kind, label } });
const link = (from: string, to: string) => ({ op: "add-edge", edge: { kind: "after", from, to } });

/** One app in memory and through a port, seeded alike with `primitives`. */
function seeded(mutations: readonly unknown[], primitives: readonly unknown[], actBytes?: number) {
  const schema = createSchema([task, secret]);
  const memory = new Store<AnySchema>({ schema, mutations: mutations as never, policy, ...clock() });
  const { ops } = memory.applyPrimitives(primitives as never, { author: { kind: "system" } });
  const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: mutations as never, policy }, ...clock(), ...(actBytes !== undefined ? { actBytes } : {}) });
  port.commitOps(ops as readonly Operation[]);
  return { memory, port };
}

const chain = defineMutation("chain", {
  title: "Put one task after another",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]), after: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "after", from: args.id, to: args.after } as never);
  },
});

describe("a link made through the port", () => {
  it("onto a record linked to more than one act may read, is made as in memory", () => {
    const { memory, port } = seeded([chain], [node("a"), node("b"), ...Array.from({ length: 400 }, (_, n) => [node(`y${n}`), link(`y${n}`, "b")]).flat()], 20_000);
    const made = memory.apply({ name: "chain", args: { id: "a", after: "b" } } as never, { author: sam });
    const done = port.apply({ name: "chain", args: { id: "a", after: "b" } }, { author: sam });
    expect(done.ok && JSON.parse(JSON.stringify(done.ops)).map((op: Operation) => op.primitives)).toEqual(JSON.parse(JSON.stringify(made.ops)).map((op: Operation) => op.primitives));
  });
});

describe("a link to a record the act works out for itself", () => {
  const toB = defineMutation("link-to-b", {
    title: "Put the task before b",
    subject: { kinds: ["task"], arg: "id" },
    input: z.object({ id: nodeRef(["task"]), note: z.string() }),
    apply(ctx, args) {
      ctx.addEdge({ kind: "after", from: args.id, to: "b" } as never);
    },
  });
  const fromH = defineMutation("link-from-h", {
    title: "Put h before the task",
    subject: { kinds: ["task"], arg: "id" },
    input: z.object({ id: nodeRef(["task"]), note: z.string() }),
    apply(ctx, args) {
      ctx.addEdge({ kind: "after", from: "h", to: args.id } as never);
    },
  });
  const toLast = defineMutation("link-to-last", {
    title: "Put the task before the last one named",
    subject: { kinds: ["task"], arg: "id" },
    input: z.object({ id: nodeRef(["task"]), ids: z.array(z.string()) }),
    apply(ctx, args) {
      ctx.addEdge({ kind: "after", from: args.id, to: args.ids.at(-1)! } as never);
    },
  });
  const answer = (stores: ReturnType<typeof seeded>, name: string, args: Record<string, unknown>) => {
    const done = stores.port.apply({ name, args }, { author: sam });
    let inMemory = "ok";
    try {
      stores.memory.apply({ name, args } as never, { author: sam });
    } catch (error) {
      inMemory = `${(error as Error).name}: ${(error as Error).message}`;
    }
    return { port: done.ok ? "ok" : `${done.error.name}: ${done.error.message}`, memory: inMemory };
  };

  it("is made as in memory, whatever else the act names", () => {
    for (const note of ["nothing", "b"]) {
      const said = answer(seeded([toB], [node("a"), node("b")]), "link-to-b", { id: "a", note });
      expect(said.port).toBe(said.memory);
    }
    for (const note of ["nothing", "h"]) {
      const said = answer(seeded([fromH], [node("a"), node("h", "secret")]), "link-from-h", { id: "a", note });
      expect(said.port).toBe(said.memory);
    }
  });

  it("is made as in memory, to a record named past the strings an act is first read for", () => {
    const said = answer(seeded([toLast], [node("a"), ...Array.from({ length: 70 }, (_, n) => node(`t${n}`))]), "link-to-last", { id: "a", ids: Array.from({ length: 70 }, (_, n) => `t${n}`) });
    expect(said).toEqual({ port: "ok", memory: "ok" });
  });
});

describe("a walk over records that take many bytes", () => {
  it("reads little more than the act's bytes before it is refused", () => {
    const walkAll = defineMutation("count-after", {
      title: "Count what follows the task",
      subject: { kinds: ["task"], arg: "id" },
      input: z.object({ id: nodeRef(["task"]) }),
      apply(ctx, args) {
        ctx.patchNode(args.id, { label: `${ctx.graph.out(args.id, "after").length}` } as never);
      },
    });
    const { port } = seeded([walkAll], [node("a"), ...Array.from({ length: 600 }, (_, n) => [node(`f${n}`, "task", "f".repeat(4000)), link("a", `f${n}`)]).flat()], 100_000);
    const before = port.rows.read;
    const done = port.apply({ name: "count-after", args: { id: "a" } }, { author: sam });
    expect(done.ok).toBe(false);
    // A page of links (256 rows) and the records at their ends up to a hundred thousand bytes, about 25 of four thousand: never the 600 records whole.
    expect(port.rows.read - before).toBeLessThan(320);
  });
});

describe("what an act may read", () => {
  it("is counted alike whatever the act's other arguments name", () => {
    const peek = defineMutation("peek", {
      title: "Look two links on, and mark the task",
      subject: { kinds: ["task"], arg: "id" },
      input: z.object({ id: nodeRef(["task"]), note: z.string() }),
      apply(ctx, args) {
        for (const next of ctx.graph.out(args.id, "after")) ctx.graph.out(next.id, "after");
        ctx.patchNode(args.id, { label: "seen" } as never);
      },
    });
    const primitives = [node("v"), node("w", "task", "w".repeat(4000)), node("h", "secret"), link("v", "w"), link("h", "w")];
    for (let actBytes = 500; actBytes <= 9000; actBytes += 250) {
      const [named, none] = ["h", "nothing-here"].map((note) => {
        const { port } = seeded([peek], primitives, actBytes);
        const done = port.apply({ name: "peek", args: { id: "v", note } }, { author: sam });
        return done.ok ? "ok" : `${done.error.name}: ${done.error.message}`;
      });
      expect(named, `at ${actBytes} bytes`).toBe(none);
    }
  });
});

describe("what an act reads ahead of any run", () => {
  it("is counted alike whatever the act's other arguments name, by records of many bytes", () => {
    const count = defineMutation("count-after", {
      title: "Count what follows the task",
      subject: { kinds: ["task"], arg: "id" },
      input: z.object({ id: nodeRef(["task"]), note: z.string() }),
      apply(ctx, args) {
        ctx.patchNode(args.id, { label: `${ctx.graph.out(args.id, "after").length}` } as never);
      },
    });
    const primitives = [node("s"), node("big", "task", "b".repeat(900_000)), node("h", "secret"), link("h", "big"), ...Array.from({ length: 64 }, (_, n) => [node(`t${n}`, "task", "t".repeat(10_000)), link("s", `t${n}`)]).flat()];
    for (let actBytes = 600_000; actBytes <= 900_000; actBytes += 50_000) {
      const [named, none] = ["h", "nothing"].map((note) => {
        const done = seeded([count], primitives, actBytes).port.apply({ name: "count-after", args: { id: "s", note } }, { author: sam });
        return done.ok ? "ok" : `${done.error.name}: ${done.error.message}`;
      });
      expect(named, `at ${actBytes} bytes`).toBe(none);
    }
    expect(seeded([count], primitives, 900_000).port.apply({ name: "count-after", args: { id: "s", note: "h" } }, { author: sam }).ok).toBe(true);
  }, 60_000);
});

describe("a link taken out through the port", () => {
  it("between two records each linked to many others, is taken out as in memory", () => {
    const schema = createSchema([task]);
    const unchain = defineMutation("unchain", {
      title: "Take one task from after another",
      subject: { kinds: ["task"], arg: "id" },
      input: z.object({ id: nodeRef(["task"]), after: nodeRef(["task"]) }),
      apply(ctx, args) {
        ctx.removeEdge({ kind: "after", from: args.id, to: args.after } as never);
      },
    });
    const options = clock;
    const memory = new Store<AnySchema>({ schema, mutations: [unchain] as never, policy, ...options() });
    const primitives = [node("a"), node("b"), ...Array.from({ length: 70 }, (_, n) => [node(`x${n}`), node(`y${n}`), link("a", `x${n}`), link(`y${n}`, "b")]).flat(), link("a", "b")];
    const { ops } = memory.applyPrimitives(primitives as never, { author: { kind: "system" } });
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: [unchain] as never, policy }, ...options() });
    port.commitOps(ops as readonly Operation[]);
    const done = port.apply({ name: "unchain", args: { id: "a", after: "b" } }, { author: sam });
    const made = memory.apply({ name: "unchain", args: { id: "a", after: "b" } } as never, { author: sam });
    expect(done.ok && JSON.parse(JSON.stringify(done.ops)).map((op: Operation) => op.primitives)).toEqual(JSON.parse(JSON.stringify(made.ops)).map((op: Operation) => op.primitives));
    expect(port.edges("a", "out", "after").some((edge) => edge.to === "b")).toBe(false);
  });
});
