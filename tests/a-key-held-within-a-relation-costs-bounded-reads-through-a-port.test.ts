import { beforeAll, describe, expect, it } from "vitest";
import { NotUniqueError, Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { layout, memoryPort, openPortStore, type PortStore, type StoragePort } from "@graview/core/storage";
import { uniqueWithin } from "@graview/core/storage/unique-within";
import { rebuildFieldIndex } from "@graview/core/storage/rebuild";

/*
 * A KEY HELD WITHIN A RELATION COSTS A BOUNDED NUMBER OF READS PER WRITE
 * THROUGH A PORT. A ticket's key is held per team (`unique: { within:
 * "team" }`), so every team may hold "X". Whether another ticket in the
 * writer's scope holds it is read from F kept by scope: one read for each
 * scope the writer is in, or one for no team, however many other teams
 * hold the key. The answer is the one the store in memory gives.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const ADMIN: Principal = { kind: "human", id: "seat-admin", roles: ["admin"] };

function app(within: "team" | "app" = "team"): GraviewApp<AnySchema> {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Tickets",
    kinds: {
      team: { noun: "team", plural: "teams", fields: { name: { type: "string", required: true } } },
      ticket: {
        noun: "ticket",
        plural: "tickets",
        // Labeled by another field, so an act's working set never holds a record for its key.
        label: "{note}",
        fields: {
          note: { type: "string", required: true },
          key: { type: "string", required: true, unique: within === "team" ? { within: "team" } : true },
        },
        edges: { team: { to: ["team"], cardinality: "one", inverse: "tickets" } },
      },
    },
    acts: {
      "add-team": { title: "Add a team", creates: "team" },
      "add-ticket": { title: "Add a ticket", creates: "ticket" },
      "add-team-ticket": {
        title: "Add a ticket to the team",
        on: "team",
        args: { note: { type: "string", required: true }, key: { type: "string", required: true } },
        effects: [{ create: "ticket", as: "made", set: { note: "$note", key: "$key" } }, { connect: "team", from: "$made", to: "$subject" }],
      },
      "move-ticket": { title: "Move to a team", on: "ticket", connects: "team", replaces: true },
      "leave-team": { title: "Leave the team", on: "ticket", severs: "team" },
    },
    roles: ["admin"],
    policy: { grants: [{ roles: ["admin"], mutations: "*" }] },
  });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

/** A memory port that counts the calls made of it: a get of many keys or a scan of a range is one. */
function countedPort() {
  const inner = memoryPort();
  const calls = { read: 0 };
  const port: StoragePort = {
    get: (keys) => (calls.read++, inner.get(keys)),
    scan: (range) => (calls.read++, inner.scan(range)),
    batch: (writes, expect) => inner.batch(writes, expect),
    formats: () => inner.formats(),
  };
  return { port, calls };
}

/**
 * `teams` teams, each holding one ticket keyed "X" (written "x", "X" or
 * "x " in turn, which compare alike), and Red, whose ticket is keyed "R":
 * through a counted port, and in memory from the same records.
 */
function crowded(teams: number) {
  const declared = app();
  const { port, calls } = countedPort();
  let n = 0;
  const store = openPortStore<AnySchema>({ parts: [uniqueWithin], port, app: declared, now: () => NOW, ids: () => `p${++n}` });
  const teamIds: string[] = [];
  const all = [...Array.from({ length: teams }, (_, at) => `Team ${at}`), "Red"];
  for (let from = 0; from < all.length; from += 500) {
    const made = store.commit(all.slice(from, from + 500).map((name) => ({ act: { name: "add-team", args: { name } }, author: ADMIN })));
    for (const one of made) {
      if (!one.ok) throw one.error;
      teamIds.push((one.ops[0]!.primitives[0] as { node: { id: string } }).node.id);
    }
  }
  for (let from = 0; from < teamIds.length; from += 500) {
    const made = store.commit(teamIds.slice(from, from + 500).map((id, at) => ({ act: { name: "add-team-ticket", args: { id, note: `t${from + at}`, key: from + at === teams ? "R" : ["x", "X", "x "][(from + at) % 3]! } }, author: ADMIN })));
    for (const one of made) if (!one.ok) throw one.error;
  }
  const red = teamIds.at(-1)!;
  // The store in memory, opened on the records the port holds.
  const nodes: unknown[] = [];
  const edges: unknown[] = [];
  for (const [, value] of port.scan({ ...layout.records.all(), limit: Number.MAX_SAFE_INTEGER })) nodes.push(JSON.parse(new TextDecoder().decode(value)).n);
  for (const [, value] of port.scan({ ...layout.E.all(), limit: Number.MAX_SAFE_INTEGER })) edges.push(JSON.parse(new TextDecoder().decode(value)));
  const unique = new Map(edges.map((edge) => [JSON.stringify(edge), edge]));
  let m = 0;
  const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], now: () => NOW, ids: () => `m${++m}`, snapshot: { nodes, edges: [...unique.values()] } as never });
  return { store: store as PortStore<AnySchema>, memory, calls, red };
}

type Said = { readonly ok: boolean; readonly unique?: boolean };

/** One act in memory and through the port: each answer, and the port's reads for it. */
function write(world: ReturnType<typeof crowded>, act: { readonly name: string; readonly args: Record<string, unknown> }) {
  let inMemory: Said = { ok: true };
  try {
    world.memory.apply({ name: act.name, args: act.args as never }, { author: ADMIN });
  } catch (error) {
    inMemory = { ok: false, unique: error instanceof NotUniqueError };
  }
  const before = world.calls.read;
  const done = world.store.apply(act, { author: ADMIN });
  const reads = world.calls.read - before;
  return { memory: inMemory, port: done.ok ? ({ ok: true } as Said) : { ok: false, unique: done.error instanceof NotUniqueError }, reads };
}

describe("a key held within a relation costs a bounded number of reads per write through a port", () => {
  let few: ReturnType<typeof crowded>;
  let many: ReturnType<typeof crowded>;
  beforeAll(() => {
    few = crowded(10);
    many = crowded(10_000);
  }, 300_000);

  it("a ticket in no team takes a key ten thousand teams hold, and the port reads no more than where ten teams hold it", () => {
    const one = write(few, { name: "add-ticket", args: { note: "loose", key: "X" } });
    const other = write(many, { name: "add-ticket", args: { note: "loose", key: "X" } });
    expect(other.port).toEqual(other.memory);
    expect(other.memory).toEqual({ ok: true });
    expect(other.reads).toBe(one.reads);
    // A second ticket in no team is held among the first.
    const again = write(many, { name: "add-ticket", args: { note: "loose again", key: "x" } });
    expect(again.port).toEqual(again.memory);
    expect(again.memory).toEqual({ ok: false, unique: true });
  }, 120_000);

  it("a ticket of one team is judged among its own team's tickets alone, as many reads as where ten teams hold the key", () => {
    const one = write(few, { name: "add-team-ticket", args: { id: few.red, note: "red", key: "X" } });
    const other = write(many, { name: "add-team-ticket", args: { id: many.red, note: "red", key: "X" } });
    expect(other.port).toEqual(other.memory);
    expect(other.memory).toEqual({ ok: true });
    expect(other.reads).toBe(one.reads);
    const taken = write(many, { name: "add-team-ticket", args: { id: many.red, note: "red again", key: "r" } });
    expect(taken.port).toEqual(taken.memory);
    expect(taken.memory).toEqual({ ok: false, unique: true });
  }, 120_000);
});

describe("a key held within a relation is kept by scope as its links change", () => {
  /** Teams Red and Blue; each call answered in memory and through the port. */
  function run(calls: readonly { readonly name: string; readonly args: Record<string, unknown> }[]) {
    const declared = app();
    let m = 0;
    let p = 0;
    const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], now: () => NOW, ids: () => `s${++m}` });
    const port = openPortStore<AnySchema>({ parts: [uniqueWithin], port: memoryPort(), app: declared, now: () => NOW, ids: () => `s${++p}` });
    const made: string[] = [];
    const answers: { memory: Said; port: Said }[] = [];
    for (const asked of [{ name: "add-team", args: { name: "Red" } }, { name: "add-team", args: { name: "Blue" } }, ...calls]) {
      const args = Object.fromEntries(Object.entries(asked.args).map(([key, value]) => [key, typeof value === "string" && /^@\d+$/.test(value) ? made[Number(value.slice(1)) - 1] : value]));
      let inMemory: Said = { ok: true };
      try {
        const done = memory.apply({ name: asked.name, args: args as never }, { author: ADMIN });
        made.push(...(done.minted ?? []).filter((id) => memory.graph.getNode(id) !== undefined));
      } catch (error) {
        inMemory = { ok: false, unique: error instanceof NotUniqueError };
      }
      const done = port.apply({ name: asked.name, args }, { author: ADMIN });
      answers.push({ memory: inMemory, port: done.ok ? { ok: true } : { ok: false, unique: done.error instanceof NotUniqueError } });
    }
    return answers.slice(2);
  }

  for (const [row, calls, last] of [
    ["a ticket moved into another team is held there, past the next act's working set", [{ name: "add-team-ticket", args: { id: "@1", note: "a", key: "M" } }, { name: "move-ticket", args: { id: "@3", to: "@2" } }, { name: "add-team-ticket", args: { id: "@2", note: "b", key: "m" } }], false],
    ["a ticket moved out of a team no longer holds its key there", [{ name: "add-team-ticket", args: { id: "@1", note: "a", key: "M" } }, { name: "move-ticket", args: { id: "@3", to: "@2" } }, { name: "add-team-ticket", args: { id: "@1", note: "b", key: "m" } }], true],
    ["a ticket that leaves its team is held among the tickets in no team", [{ name: "add-team-ticket", args: { id: "@1", note: "a", key: "L" } }, { name: "leave-team", args: { id: "@3", to: "@1" } }, { name: "add-ticket", args: { note: "b", key: "l" } }], false],
    ["a ticket in no team that joins one no longer holds its key in no team", [{ name: "add-ticket", args: { note: "a", key: "W" } }, { name: "move-ticket", args: { id: "@3", to: "@1" } }, { name: "add-ticket", args: { note: "b", key: "w" } }], true],
    ["a team removed leaves its tickets in no team, held among the others there", [{ name: "add-team-ticket", args: { id: "@1", note: "a", key: "G" } }, { name: "remove-team", args: { id: "@1" } }, { name: "add-ticket", args: { note: "b", key: "g" } }], false],
    ["an archived ticket holds its key in no scope", [{ name: "add-team-ticket", args: { id: "@1", note: "a", key: "Z" } }, { name: "archive-ticket", args: { id: "@3" } }, { name: "add-team-ticket", args: { id: "@1", note: "b", key: "z" } }], true],
    ["a ticket brought back holds its key in its team again", [{ name: "add-team-ticket", args: { id: "@1", note: "a", key: "Z" } }, { name: "archive-ticket", args: { id: "@3" } }, { name: "unarchive-ticket", args: { id: "@3" } }, { name: "add-team-ticket", args: { id: "@1", note: "b", key: "z" } }], false],
  ] as const) {
    it(row, () => {
      const answers = run(calls);
      for (const one of answers) expect(one.port).toEqual(one.memory);
      expect(answers.slice(0, -1).every((one) => one.memory.ok), JSON.stringify(answers)).toBe(true);
      expect(answers.at(-1)!.memory.ok).toBe(last);
    });
  }
});

describe("a port written before a key was held within a relation builds F by scope again", () => {
  it("F built again holds what a port written under the relation from the start holds, and judges a ticket in no team by it", () => {
    const seed = (port: StoragePort, declared: GraviewApp<AnySchema>) => {
      let n = 0;
      const store = openPortStore<AnySchema>({ parts: [uniqueWithin], port, app: declared, now: () => NOW, ids: () => `s${++n}` });
      const red = store.apply({ name: "add-team", args: { name: "Red" } }, { author: ADMIN });
      if (!red.ok) throw red.error;
      const id = (red.ops[0]!.primitives[0] as { node: { id: string } }).node.id;
      for (const call of [
        { name: "add-team-ticket", args: { id, note: "a", key: "A" } },
        { name: "add-ticket", args: { note: "b", key: "B" } },
      ]) {
        const done = store.apply(call, { author: ADMIN });
        if (!done.ok) throw done.error;
      }
    };
    const ofF = (port: StoragePort) => [layout.F.all(), layout.F.counts()].flatMap((range) => [...port.scan({ ...range, limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => `${[...key].join(",")}=${[...value].join(",")}`));
    const fresh = memoryPort();
    seed(fresh, app("team"));
    const earlier = memoryPort();
    seed(earlier, app("app"));
    expect(() => openPortStore<AnySchema>({ parts: [uniqueWithin], port: earlier, app: app("team") })).toThrow(/Build the port again/);
    expect(rebuildFieldIndex<AnySchema>({ port: earlier, app: app("team") }).rebuilt).toBe(true);
    expect(ofF(earlier)).toEqual(ofF(fresh));
    const store = openPortStore<AnySchema>({ parts: [uniqueWithin], port: earlier, app: app("team"), now: () => NOW, ids: () => "s9" });
    const loose = store.apply({ name: "add-ticket", args: { note: "c", key: "a" } }, { author: ADMIN });
    expect(loose.ok).toBe(true);
  });
});
