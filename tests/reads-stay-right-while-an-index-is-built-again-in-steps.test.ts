import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { defineMutation, nodeRef, NotUniqueError, Store, z, type AnySchema, type GraviewApp, type Operation, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { encodeNumber, formatKey, layout, memoryPort, openPortStore, PortNotReady, sqlitePort, type StoragePort } from "@graview/core/storage";
import { uniqueWithin } from "@graview/core/storage/unique-within";
import { indexesToRebuild, stepIndexRebuild } from "@graview/core/storage/rebuild";

/*
 * READS STAY RIGHT WHILE AN INDEX IS BUILT AGAIN IN STEPS (D10). A port
 * written before records set aside were kept apart (K and C in format 1, F
 * in format 2) is built into this version's formats a step at a time, each
 * from a store opened afresh. Before the first step, after every one, and
 * once it is whole, a seat that sees only some records is served the list
 * and the count the store in memory serves it, and a name held within its
 * sight is refused exactly where memory refuses it, for a holder about a
 * record set aside before the port was built further as well. A port whose
 * far ends are built again (E in format 4) keeps every link by its own id
 * already, and refuses an act that makes a link carrying an id another
 * link holds as memory does, before and after every step; one kept before
 * links were kept by their own ids (E in format 3) is built again from the
 * log.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const ADMIN: Principal = { kind: "human", id: "seat-admin", roles: ["admin"] };
const OWNER: Principal = { kind: "human", id: "seat-owner", roles: ["owner"] };
const WATCHER: Principal = { kind: "human", id: "seat-watcher", roles: ["watcher"] };

function app(): GraviewApp<AnySchema> {
  const roles = ["admin", "owner", "watcher"];
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Labels",
    kinds: {
      topic: { noun: "topic", plural: "topics", fields: { name: { type: "string", required: true }, watched: { type: "boolean", default: false } } },
      label: {
        noun: "label",
        plural: "labels",
        label: "{note}",
        fields: { note: { type: "string", required: true }, name: { type: "string", required: true, unique: { within: "sight" } } },
        edges: { about: { to: ["topic"], cardinality: "one", inverse: "labels" }, tied: { to: ["topic"], cardinality: "many" } },
      },
    },
    acts: {
      "add-topic": { title: "Add a topic", creates: "topic" },
      "add-label": { title: "Add a label", creates: "label" },
      "rename-label": { title: "Rename a label", on: "label", writes: ["name"] },
      "set-about": { title: "Say what it is about", on: "label", connects: "about" },
    },
    roles,
    policy: {
      grants: [{ roles, mutations: "*" }],
      sees: [
        { roles: ["admin"], kinds: ["topic", "label"] },
        { roles: ["owner"], kinds: ["topic"], own: true },
        { roles: ["watcher"], kinds: ["topic"], where: { field: "watched", is: [true] } },
        { roles: ["owner", "watcher"], kinds: ["label"], follows: "about" },
      ],
    },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const declared = compiled.app as GraviewApp<AnySchema>;
  return { ...declared, mutations: [...(declared.mutations ?? []), tie as never, untie as never, untieHeld as never] };
}

const untieHeld = defineMutation("untie-held", {
  title: "Read a label's ties, and take two out by their own ids",
  input: z.object({ id: nodeRef(["label"]), linkIds: z.array(z.string()) }),
  apply(ctx, args) {
    (ctx.graph as unknown as { out(id: string, relation: string): unknown }).out(args.id, "tied");
    for (const id of args.linkIds) ctx.removeEdge({ kind: "tied", from: "", to: "", id } as never);
  },
});
const untie = defineMutation("untie", {
  title: "Take a tie out by its own id",
  input: z.object({ linkId: z.string() }),
  apply(ctx, args) {
    ctx.removeEdge({ kind: "tied", from: "", to: "", id: args.linkId } as never);
  },
});
const tie = defineMutation("tie", {
  title: "Tie a label to a topic by a link of its own",
  input: z.object({ id: nodeRef(["label"]), to: nodeRef(["topic"]), linkId: z.string() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "tied", from: args.id, to: args.to, id: args.linkId } as never);
  },
});

const PORTS: Readonly<Record<string, () => StoragePort>> = {
  "the memory port": () => memoryPort(),
  "the SQLite port": () => sqlitePort({ database: new DatabaseSync(":memory:") }),
};

/** A port and the log it wrote; each act through a store opened afresh, as each request of a host would open one. */
function world(port: StoragePort) {
  const declared = app();
  const log: Operation[] = [];
  const count = { n: 0 };
  const open = () => openPortStore<AnySchema>({ parts: [uniqueWithin], port, app: declared, now: () => NOW, ids: () => `p${++count.n}`, seatMarks: (me) => `m${me.length}` });
  const run = (name: string, args: Record<string, unknown>, author: Principal = ADMIN): string => {
    const done = open().apply({ name, args }, { author });
    if (!done.ok) throw done.error;
    log.push(...done.ops);
    return (done.ops[0]!.primitives[0] as { node?: { id: string } }).node?.id as string;
  };
  const memory = () => new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], ...(declared.policy ? { policy: declared.policy } : {}), now: () => NOW, ids: () => "m", log: structuredClone(log) });
  return { port, log, open, run, memory };
}

type Said = { readonly ok: boolean; readonly unique?: boolean };

describe("reads stay right while an index is built again in steps", () => {
  for (const [portName, makePort] of Object.entries(PORTS)) {
    it(`${portName}: a seat that sees some records is served as memory serves it, and a name held within its sight refused alike, before, during and after every step`, { timeout: 60_000 }, () => {
      const w = world(makePort());
      // Each seat reaches some topics (made by the owner, or watched); a label about each holds a name.
      const stranger = (at: number): Principal => ({ kind: "human", id: `seat-stranger-${at}`, roles: ["owner"] });
      const topics: string[] = [];
      for (let at = 0; at < 6; at++) topics.push(at % 2 === 0 ? w.run("add-topic", { name: `Mine ${at}`, watched: at % 3 === 0 }, OWNER) : w.run("add-topic", { name: `Other ${at}`, watched: at % 3 === 0 }));
      const labels = topics.map((topic, at) => {
        const label = w.run("add-label", { note: `held ${at}`, name: `Held ${at}` }, stranger(at));
        w.run("set-about", { id: label, to: topic });
        return label;
      });
      const subjects = { owner: w.run("add-label", { note: "subject", name: "owner own" }), watcher: w.run("add-label", { note: "subject", name: "watcher own" }) };
      w.run("set-about", { id: subjects.owner, to: topics[2] });
      w.run("set-about", { id: subjects.watcher, to: topics[3] });
      // Topics set aside before the port was built further: each still followed by the seats that reached it.
      w.run("archive-topic", { id: topics[0] });
      w.run("archive-topic", { id: topics[4] });
      w.run("archive-topic", { id: topics[5] });
      // What a version before records set aside were kept apart wrote.
      for (const range of [layout.K.allAside(), layout.C.allAside(), layout.F.allAside()]) w.port.batch([{ deleteRange: range }]);
      w.port.batch([{ put: formatKey("K"), value: encodeNumber(1) }, { put: formatKey("C"), value: encodeNumber(1) }, { put: formatKey("F"), value: encodeNumber(2) }]);

      const judged = () => {
        const memory = w.memory();
        for (const [seat, subject] of [[OWNER, subjects.owner], [WATCHER, subjects.watcher]] as const) {
          const store = w.open();
          const served = memory.seenBy(seat).graph;
          for (const kind of ["topic", "label"]) {
            const inMemory = (served.nodesOfKind(kind as never) as unknown as { id: string }[]).map((node) => node.id).sort();
            expect(store.listPage(seat, { kind, limit: 100 }).items.map((node) => node.id).sort(), `${seat.id}'s ${kind}s`).toEqual(inMemory);
            expect(store.countSeen(seat, kind).count, `${seat.id}'s count of ${kind}s`).toBe(inMemory.length);
          }
          for (const at of [0, 2, 3, 4, 5]) {
            const name = `held ${at}`;
            let inMemory: Said = { ok: true };
            try {
              w.memory().apply({ name: "rename-label", args: { id: subject, name } as never }, { author: seat });
            } catch (error) {
              inMemory = { ok: false, unique: error instanceof NotUniqueError };
            }
            const done = w.open().apply({ name: "rename-label", args: { id: subject, name } }, { author: seat });
            const throughPort: Said = done.ok ? { ok: true } : { ok: false, unique: done.error instanceof NotUniqueError };
            if (done.ok) {
              w.log.push(...done.ops);
              w.run("rename-label", { id: subject, name: seat === OWNER ? "owner own" : "watcher own" }, seat);
            }
            expect(throughPort, `${seat.id} renaming to "${name}"`).toEqual(inMemory);
          }
        }
        return memory;
      };

      // The labels about the topics set aside are refused to the seats that reach them: what each check reads.
      const refused = (memory: Store<AnySchema>, seat: Principal, subject: string, name: string) => {
        try {
          memory.apply({ name: "rename-label", args: { id: subject, name } as never }, { author: seat });
          return false;
        } catch (error) {
          return error instanceof NotUniqueError;
        }
      };
      const first = judged();
      expect(refused(first, OWNER, subjects.owner, "held 4")).toBe(true);
      expect(refused(w.memory(), WATCHER, subjects.watcher, "held 0")).toBe(true);
      expect(w.open().keepsAside()).toBe(false);

      let steps = 0;
      for (;;) {
        const step = stepIndexRebuild(w.open(), { limit: 1 });
        steps++;
        judged();
        if (step.left.length === 0) break;
        expect(w.open().keepsAside()).toBe(false);
        expect(steps).toBeLessThan(200);
      }
      expect(steps).toBeGreaterThan(3);
      expect(indexesToRebuild(w.open())).toEqual([]);
      expect(w.open().keepsAside()).toBe(true);
      judged();
    });

    it(`${portName}: a port that kept its links before each was kept by its own id (E in format 3) is refused, to be built again from the app's log`, () => {
      const w = world(makePort());
      const topic = w.run("add-topic", { name: "One" });
      const label = w.run("add-label", { note: "a", name: "a" });
      w.run("tie", { id: label, to: topic, linkId: "held" });
      w.port.batch([{ deleteRange: layout.E.linkIds() }, { put: formatKey("E"), value: encodeNumber(3) }]);
      expect(() => w.open()).toThrow(/Build the port again from the app's log/);
    });

    it(`${portName}: while E's far ends are built again, a link carrying an id another link holds is refused as memory refuses it, another id is made, and one taken out by its own id is taken out, before and after every step`, () => {
      const w = world(makePort());
      const topics = ["One", "Two", "Three"].map((name) => w.run("add-topic", { name }));
      const labels = ["a", "b", "c", "d"].map((note) => w.run("add-label", { note, name: note }));
      w.run("tie", { id: labels[0], to: topics[0], linkId: "held" });
      for (let at = 1; at < labels.length; at++) w.run("tie", { id: labels[at], to: topics[at % topics.length], linkId: `own-${at}` });
      for (let at = 0; at < 6; at++) w.run("tie", { id: labels[at % labels.length], to: topics[(at + 1) % topics.length], linkId: `spare-${at}` });
      // What a version before far ends were kept for every link wrote: E in format 4, its far ends not there.
      w.port.batch([{ deleteRange: layout.E.allFar() }, { deleteRange: layout.E.farCounts() }, { deleteRange: layout.E.farRelationCounts() }, { put: formatKey("E"), value: encodeNumber(4) }]);
      expect(w.open().keepsLinkIds()).toBe(true);
      const asked = { name: "tie", args: { id: labels[3], to: topics[2], linkId: "held" } };
      expect(() => w.memory().apply(asked as never, { author: ADMIN })).toThrow(/already taken/);
      // In memory, another id is made: what memory refuses is the id alone.
      expect(() => w.memory().apply({ ...asked, args: { ...asked.args, linkId: "free" } } as never, { author: ADMIN })).not.toThrow();
      let steps = 0;
      for (;;) {
        const done = w.open().apply(asked, { author: ADMIN });
        expect(done.ok).toBe(false);
        expect((done as { error: Error }).error.message).toMatch(/already taken/);
        // A link taken out by its own id alone, between the steps as after them.
        expect(w.open().apply({ name: "untie", args: { linkId: `spare-${steps}` } }, { author: ADMIN }).ok).toBe(steps < 6);
        if (indexesToRebuild(w.open()).length === 0) break;
        stepIndexRebuild(w.open(), { limit: 1 });
        steps++;
      }
      expect(steps).toBeGreaterThan(3);
      expect(w.open().formats()["E"]).toBe(5);
      expect(w.open().apply({ ...asked, args: { ...asked.args, linkId: "free" } }, { author: ADMIN }).ok).toBe(true);
    });

    it(`${portName}: a link the act has read, taken out by its own id, is taken out while E's far ends are built again`, () => {
      const w = world(makePort());
      const topics = ["One", "Two"].map((name) => w.run("add-topic", { name }));
      const label = w.run("add-label", { note: "a", name: "a" });
      w.run("tie", { id: label, to: topics[0], linkId: "one" });
      w.run("tie", { id: label, to: topics[1], linkId: "two" });
      w.port.batch([{ deleteRange: layout.E.allFar() }, { deleteRange: layout.E.farCounts() }, { deleteRange: layout.E.farRelationCounts() }, { put: formatKey("E"), value: encodeNumber(4) }]);
      const asked = { name: "untie-held", args: { id: label, linkIds: ["one", "two"] } };
      expect(() => w.memory().apply(asked as never, { author: ADMIN })).not.toThrow();
      const done = w.open().apply(asked, { author: ADMIN });
      expect(done.ok ? "ok" : (done.error as Error).name).toBe("ok");
    });
  }
});
