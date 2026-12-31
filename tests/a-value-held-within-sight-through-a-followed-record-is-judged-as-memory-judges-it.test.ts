import { describe, expect, it } from "vitest";
import { NotUniqueError, Store, type AnySchema, type GraviewApp, type Operation, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { decodeKey, encodeNumber, formatKey, layout, memoryPort, openPortStore, type PortStore, type StoragePort } from "@graview/core/storage";
import { uniqueWithin } from "@graview/core/storage/unique-within";

/*
 * A VALUE HELD WITHIN SIGHT, THROUGH A RECORD THE SIGHT FOLLOWS, IS JUDGED
 * THROUGH A PORT AS IN MEMORY. A label's name is held among the labels the
 * writer sees, and a label is seen where the topic it is about is: by the
 * topics the seat made (`own`), or the topics watched (`where`). The port
 * reads the labels about the topics the seat reaches, the ones set aside
 * among them, so a label about a topic set aside, brought back, merged
 * away, taken out or put back by an undo refuses the name exactly where the
 * store in memory refuses it. A link kept from before the relation was
 * narrowed to fewer kinds names a record no sight follows to, alike in both.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const ADMIN: Principal = { kind: "human", id: "seat-admin", roles: ["admin"] };
const OWNER: Principal = { kind: "human", id: "seat-owner", roles: ["owner"] };
const WATCHER: Principal = { kind: "human", id: "seat-watcher", roles: ["watcher"] };

function app(aboutReaches: readonly string[] = ["topic"]): GraviewApp<AnySchema> {
  const roles = ["admin", "owner", "watcher"];
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Labels",
    kinds: {
      topic: { noun: "topic", plural: "topics", fields: { name: { type: "string", required: true }, watched: { type: "boolean", default: false } } },
      pin: { noun: "pin", plural: "pins", fields: { name: { type: "string", required: true } } },
      label: {
        noun: "label",
        plural: "labels",
        label: "{note}",
        fields: { note: { type: "string", required: true }, name: { type: "string", required: true, unique: { within: "sight" } } },
        edges: { about: { to: [...aboutReaches], cardinality: "one", inverse: "labels" } },
      },
    },
    acts: {
      "add-topic": { title: "Add a topic", creates: "topic" },
      "add-pin": { title: "Add a pin", creates: "pin" },
      "add-label": { title: "Add a label", creates: "label" },
      "rename-label": { title: "Rename a label", on: "label", writes: ["name"] },
      "watch-topic": { title: "Watch a topic", on: "topic", writes: ["watched"] },
      "set-about": { title: "Say what it is about", on: "label", connects: "about" },
    },
    roles,
    policy: {
      grants: [{ roles, mutations: "*" }],
      sees: [
        { roles: ["admin"], kinds: ["topic", "pin", "label"] },
        { roles: ["owner"], kinds: ["topic", "pin"], own: true },
        { roles: ["watcher"], kinds: ["topic"], where: { field: "watched", is: [true] } },
        { roles: ["owner", "watcher"], kinds: ["label"], follows: "about" },
      ],
    },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

type Said = { readonly ok: boolean; readonly unique?: boolean };

/** A port and the log it wrote, opened under a declaration; a store in memory folded from that log answers beside it. */
function world(declared: GraviewApp<AnySchema>, port: StoragePort = memoryPort(), log: Operation[] = []) {
  let n = 0;
  const store = openPortStore<AnySchema>({ parts: [uniqueWithin], port, app: declared, now: () => NOW, ids: () => `p${log.length}-${++n}` }) as PortStore<AnySchema>;
  const kept = (done: { readonly ok: boolean; readonly ops?: readonly Operation[]; readonly error?: unknown }) => {
    if (!done.ok) throw done.error;
    log.push(...done.ops!);
    return done.ops!;
  };
  const run = (name: string, args: Record<string, unknown>, author: Principal = ADMIN): string => {
    const ops = kept(store.apply({ name, args }, { author }));
    return (ops[0]!.primitives[0] as { node?: { id: string } }).node?.id as string;
  };
  /** The batch an act ran in, to undo. */
  const batchOf = (name: string, args: Record<string, unknown>, author: Principal = ADMIN): string => kept(store.apply({ name, args }, { author }))[0]!.batch!;
  const undo = (batch: string, author: Principal = ADMIN) => kept(store.undo(batch, { author }));
  /** Renaming a label to `name` as a seat, in memory folded from the log and through the port; the port's rename taken back where it was allowed. */
  const rename = (author: Principal, id: string, name: string): { readonly memory: Said; readonly port: Said } => {
    const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], ...(declared.policy ? { policy: declared.policy } : {}), now: () => NOW, ids: () => "m", log: structuredClone(log) });
    const was = (memory.graph.getNode(id) as { name?: string } | undefined)?.name;
    let inMemory: Said = { ok: true };
    try {
      memory.apply({ name: "rename-label", args: { id, name } as never }, { author });
    } catch (error) {
      inMemory = { ok: false, unique: error instanceof NotUniqueError };
    }
    const done = store.apply({ name: "rename-label", args: { id, name } }, { author });
    if (done.ok) {
      log.push(...done.ops);
      kept(store.apply({ name: "rename-label", args: { id, name: was! } }, { author }));
    }
    return { memory: inMemory, port: done.ok ? { ok: true } : { ok: false, unique: done.error instanceof NotUniqueError } };
  };
  return { store, port, log, run, batchOf, undo, rename };
}

const REFUSED: Said = { ok: false, unique: true };
const ALLOWED: Said = { ok: true };

describe("a value held within sight through a record the sight follows is judged through a port as in memory", () => {
  /** A seat's own label about a topic it reaches, and a label about another it reaches holding "Held"; some labels about a topic it does not reach hold it too. */
  const setUp = (seat: "owner" | "watcher", port: StoragePort = memoryPort()) => {
    const one = world(app(), port);
    const author = seat === "owner" ? OWNER : WATCHER;
    const topic = (name: string) => (seat === "owner" ? one.run("add-topic", { name }, OWNER) : one.run("add-topic", { name, watched: true }));
    const theirs = one.run("add-topic", { name: "Theirs" });
    // Each holder made by a seat of its own that sees none of them, so no one writer is refused its name.
    const stranger = (at: number): Principal => ({ kind: "human", id: `seat-stranger-${at}`, roles: ["owner"] });
    for (let at = 0; at < 5; at++) one.run("set-about", { id: one.run("add-label", { note: `unseen ${at}`, name: "Held" }, stranger(at)), to: theirs });
    const mine = topic("Mine");
    const subject = one.run("add-label", { note: "subject", name: "subject-own" });
    one.run("set-about", { id: subject, to: mine });
    const followed = topic("Followed");
    const holder = one.run("add-label", { note: "holder", name: "Held" }, stranger(5));
    one.run("set-about", { id: holder, to: followed });
    return { ...one, author, theirs, subject, followed, holder };
  };

  for (const seat of ["owner", "watcher"] as const) {
    const how = seat === "owner" ? "made" : "watches";
    it(`a topic the seat ${how}, set aside, brought back by an undo, and set aside and brought back again, still refuses the name a label about it holds`, () => {
      const w = setUp(seat);
      const said = () => w.rename(w.author, w.subject, "held");
      expect(said()).toEqual({ memory: REFUSED, port: REFUSED });
      const archived = w.batchOf("archive-topic", { id: w.followed });
      expect(said()).toEqual({ memory: REFUSED, port: REFUSED });
      w.undo(archived);
      expect(said()).toEqual({ memory: REFUSED, port: REFUSED });
      w.run("archive-topic", { id: w.followed });
      expect(said()).toEqual({ memory: REFUSED, port: REFUSED });
      w.run("unarchive-topic", { id: w.followed });
      expect(said()).toEqual({ memory: REFUSED, port: REFUSED });
    });

    it(`a topic the seat ${how}, merged into one it does not reach, takes its labels there, and an undo brings them back`, () => {
      const w = setUp(seat);
      const said = () => w.rename(w.author, w.subject, "held");
      const merged = w.batchOf("merge-topic", { id: w.followed, into: w.theirs });
      expect(said()).toEqual({ memory: ALLOWED, port: ALLOWED });
      w.undo(merged);
      expect(said()).toEqual({ memory: REFUSED, port: REFUSED });
    });

    it(`a topic the seat ${how}, taken out, leaves its label following nothing, and an undo puts it back`, () => {
      const w = setUp(seat);
      const said = () => w.rename(w.author, w.subject, "held");
      w.run("archive-topic", { id: w.followed });
      const removed = w.batchOf("remove-topic", { id: w.followed });
      expect(said()).toEqual({ memory: ALLOWED, port: ALLOWED });
      w.undo(removed);
      expect(said()).toEqual({ memory: REFUSED, port: REFUSED });
    });
  }

  it("a port written before records set aside were kept apart judges a label about a topic set aside as memory does, reading the holders whole", () => {
    for (const seat of ["owner", "watcher"] as const) {
      const port = memoryPort();
      port.batch([{ put: formatKey("K"), value: encodeNumber(1) }, { put: formatKey("C"), value: encodeNumber(1) }, { put: formatKey("F"), value: encodeNumber(2) }]);
      const w = setUp(seat, port);
      expect(w.store.keepsAside()).toBe(false);
      w.run("archive-topic", { id: w.followed });
      expect(w.rename(w.author, w.subject, "held")).toEqual({ memory: REFUSED, port: REFUSED });
    }
  });

  it("the port lists apart exactly the records set aside, after setting aside, bringing back, merging, taking out and undoing", () => {
    const w = setUp("owner");
    const apart = () => [layout.K.allAside(), layout.C.allAside(), layout.F.allAside()].map((range) => [...w.port.scan({ ...range, limit: 1000 })].map(([key]) => decodeKey(key).at(-1) as string).sort());
    const listed = () => [...w.port.scan({ ...layout.K.ofKind("topic"), limit: 1000 })].map(([key]) => decodeKey(key).at(-1) as string);
    const other = w.run("add-topic", { name: "Other" }, OWNER);
    expect(apart()).toEqual([[], [], []]);
    const archived = w.batchOf("archive-topic", { id: w.followed });
    // Listed apart by kind, by its maker, and under the value the watcher's `where` leads with.
    expect(apart()).toEqual([[w.followed], [w.followed], [w.followed]]);
    expect(listed()).not.toContain(w.followed);
    w.undo(archived);
    expect(apart()).toEqual([[], [], []]);
    expect(listed()).toContain(w.followed);
    const merged = w.batchOf("merge-topic", { id: other, into: w.followed });
    expect(apart()).toEqual([[other], [other], [other]]);
    w.undo(merged);
    expect(apart()).toEqual([[], [], []]);
    w.run("archive-topic", { id: other });
    w.run("remove-topic", { id: other });
    expect(apart()).toEqual([[], [], []]);
  });

  it("a topic set aside is followed by the watcher only while it was watched when set aside", () => {
    const w = setUp("watcher");
    const said = () => w.rename(WATCHER, w.subject, "held");
    w.run("watch-topic", { id: w.followed, watched: false });
    w.run("archive-topic", { id: w.followed });
    expect(said()).toEqual({ memory: ALLOWED, port: ALLOWED });
    w.run("unarchive-topic", { id: w.followed });
    w.run("watch-topic", { id: w.followed, watched: true });
    w.run("archive-topic", { id: w.followed });
    expect(said()).toEqual({ memory: REFUSED, port: REFUSED });
  });

  it("a link kept from before its relation was narrowed names a record no sight follows to, in memory and through the port alike", () => {
    const wide = app(["topic", "pin"]);
    const w = world(wide);
    const mine = w.run("add-topic", { name: "Mine" }, OWNER);
    const subject = w.run("add-label", { note: "subject", name: "subject-own" });
    w.run("set-about", { id: subject, to: mine });
    const pin = w.run("add-pin", { name: "Pinned" }, OWNER);
    const holder = w.run("add-label", { note: "on a pin", name: "Held" });
    w.run("set-about", { id: holder, to: pin });
    expect(w.rename(OWNER, subject, "held")).toEqual({ memory: REFUSED, port: REFUSED });
    // The same records, under a declaration whose `about` reaches topics alone.
    const narrow = world(app(["topic"]), w.port, w.log);
    expect(narrow.rename(OWNER, subject, "held")).toEqual({ memory: ALLOWED, port: ALLOWED });
    // And the label itself is no longer shown to the seat, in either.
    const declared = app(["topic"]);
    const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], policy: declared.policy!, now: () => NOW, ids: () => "m", log: structuredClone(w.log) });
    expect(memory.seenBy(OWNER).graph.getNode(holder)).toBeUndefined();
    expect(narrow.store.seesRecord(OWNER, narrow.store.load([holder])[0]!.node)).toBe(false);
  });
});
