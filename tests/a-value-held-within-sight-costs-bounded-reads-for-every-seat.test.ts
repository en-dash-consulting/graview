import { beforeAll, describe, expect, it } from "vitest";
import { NotUniqueError, Store, type AnySchema, type GraviewApp, type Operation, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { memoryPort, openPortStore, type PortStore, type StoragePort } from "@graview/core/storage";
import { uniqueWithin } from "@graview/core/storage/unique-within";

/*
 * A VALUE HELD WITHIN SIGHT COSTS A BOUNDED NUMBER OF READS FOR A SEAT OF
 * ANY SIGHT, THROUGH A PORT. A label's name is held among the labels the
 * writer sees (`unique: { within: "sight" }`), and thousands of labels no
 * seat here sees hold "X". A seat whose sight one index leads (`own`) was
 * cheap already; these seats are not led by one: two roles, `own` with a
 * condition beside it, a sight that follows the topic a label is about, one
 * that shows what a topic pins, one that shows the seat's credential, and
 * one that follows a topic the seat made or a topic watched, set aside or not.
 * Each is read from the parts of its sights an index answers, so renaming
 * its own label to "x" reads about as many times where three thousand
 * labels hold "X" as where a hundred do, not once a holder; and a holder
 * it sees still refuses the name, in memory and through the port alike.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const ADMIN: Principal = { kind: "human", id: "seat-admin", roles: ["admin"] };
const SEAT = {
  maker: { kind: "human", id: "seat-maker", roles: ["maker"] },
  both: { kind: "human", id: "seat-both", roles: ["maker", "reader"] },
  kept: { kind: "human", id: "seat-kept", roles: ["kept"] },
  follower: { kind: "human", id: "seat-follower", roles: ["follower"] },
  granted: { kind: "human", id: "seat-granted", roles: ["granted"] },
  reached: { kind: "human", id: "seat-reached", roles: ["reached"] },
  holder: { kind: "human", id: "seat-holder", roles: ["holder"] },
  watcher: { kind: "human", id: "seat-watcher", roles: ["watcher"] },
} satisfies Record<string, Principal>;
type Seat = keyof typeof SEAT;

function app(): GraviewApp<AnySchema> {
  const roles = ["admin", "maker", "reader", "kept", "follower", "granted", "holder", "reached", "watcher"];
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Labels",
    kinds: {
      topic: { noun: "topic", plural: "topics", fields: { name: { type: "string", required: true }, watched: { type: "boolean", default: false } }, edges: { pins: { to: ["label"], cardinality: "many", inverse: "pinnedBy" } } },
      label: {
        noun: "label",
        plural: "labels",
        // Labeled by another field, so an act's working set never holds a record for its name.
        label: "{note}",
        fields: {
          note: { type: "string", required: true },
          name: { type: "string", required: true, unique: { within: "sight" } },
          shared: { type: "boolean", default: false },
          tier: { type: "enum", options: ["plain", "gold"], default: "plain", required: true },
        },
        edges: { about: { to: ["topic"], cardinality: "one", inverse: "labels" }, under: { to: ["pass"], cardinality: "one", inverse: "labels" } },
      },
      pass: { noun: "pass", plural: "passes", credential: true, label: "{note}", fields: { note: { type: "string", required: true }, name: { type: "string", required: true, unique: { within: "sight" } } } },
    },
    acts: {
      "add-topic": { title: "Add a topic", creates: "topic" },
      "add-label": { title: "Add a label", creates: "label" },
      "add-pass": { title: "Add a pass", creates: "pass" },
      "rename-label": { title: "Rename a label", on: "label", writes: ["name"] },
      "rename-pass": { title: "Rename a pass", on: "pass", writes: ["name"] },
      "set-about": { title: "Say what it is about", on: "label", connects: "about" },
      "set-under": { title: "Put it under a pass", on: "label", connects: "under" },
      "pin-label": { title: "Pin a label", on: "topic", connects: "pins" },
    },
    roles,
    policy: {
      grants: [{ roles, mutations: "*" }],
      sees: [
        { roles: ["admin"], kinds: ["topic", "label", "pass"] },
        { roles: ["maker"], kinds: ["label", "pass"], own: true },
        { roles: ["reader"], kinds: ["label"], where: { field: "shared", is: [true] } },
        { roles: ["kept"], kinds: ["label"], own: true, unless: { field: "tier", is: ["gold"] } },
        { roles: ["follower", "reached"], kinds: ["topic"], own: true },
        { roles: ["watcher"], kinds: ["topic"], where: { field: "watched", is: [true] } },
        { roles: ["follower", "watcher"], kinds: ["label"], follows: "about" },
        { roles: ["granted", "holder"], kinds: ["pass"], credential: true },
        { roles: ["granted"], kinds: ["label"], follows: "under" },
        { roles: ["reached"], kinds: ["label"], reachedFrom: { kind: "topic", relation: "pins" } },
      ],
    },
  } as never);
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
 * `holders` labels about a topic of the admin's, and as many passes, each
 * holding "X" (written "x", "X" or "x " in turn, which compare alike) and
 * made by a seat of its own that sees only what it made; each seat's own
 * label or pass to rename; and for each seat a label it sees holding a
 * value of its own. Through a counted port, and in memory from its log.
 */
function crowded(holders: number) {
  const declared = app();
  const { port, calls } = countedPort();
  let n = 0;
  const store = openPortStore<AnySchema>({ parts: [uniqueWithin], port, app: declared, now: () => NOW, ids: () => `p${++n}` }) as PortStore<AnySchema>;
  const log: Operation[] = [];
  const run = (act: { readonly name: string; readonly args: Record<string, unknown> }, author: Principal): string => {
    const done = store.apply(act, { author });
    if (!done.ok) throw done.error;
    log.push(...done.ops);
    return (done.ops[0]!.primitives[0] as { node?: { id: string } }).node?.id as string;
  };
  const many = (acts: readonly { readonly act: { readonly name: string; readonly args: Record<string, unknown> }; readonly author: Principal }[]): string[] =>
    store.commit(acts).map((one) => {
      if (!one.ok) throw one.error;
      log.push(...one.ops);
      return (one.ops[0]!.primitives[0] as { node?: { id: string } }).node?.id as string;
    });
  const theirs = run({ name: "add-topic", args: { name: "Theirs" } }, ADMIN);
  const written = (at: number) => ["x", "X", "x "][at % 3]!;
  for (let from = 0; from < holders; from += 500) {
    const size = Math.min(500, holders - from);
    const maker = (at: number): Principal => ({ kind: "human", id: `seat-m${from + at}`, roles: ["maker"] });
    const labels = many(Array.from({ length: size }, (_, at) => ({ act: { name: "add-label", args: { note: `l${from + at}`, name: written(from + at) } }, author: maker(at) })));
    many(labels.map((id) => ({ act: { name: "set-about", args: { id, to: theirs } }, author: ADMIN })));
    many(Array.from({ length: size }, (_, at) => ({ act: { name: "add-pass", args: { note: `p${from + at}`, name: written(from + at) } }, author: maker(at) })));
  }
  const subject = {} as Record<Seat, { readonly act: string; readonly id: string }>;
  for (const seat of ["maker", "both", "kept"] as const) subject[seat] = { act: "rename-label", id: run({ name: "add-label", args: { note: seat, name: `${seat}-own` } }, SEAT[seat]) };
  const followed = run({ name: "add-topic", args: { name: "Followed" } }, SEAT.follower);
  subject.follower = { act: "rename-label", id: run({ name: "add-label", args: { note: "follower", name: "follower-own" } }, ADMIN) };
  run({ name: "set-about", args: { id: subject.follower.id, to: followed } }, ADMIN);
  // A topic the follower made and set aside, a label still about it: the follower sees it.
  const aside = run({ name: "add-topic", args: { name: "Aside" } }, SEAT.follower);
  run({ name: "set-about", args: { id: run({ name: "add-label", args: { note: "about the topic set aside", name: "Aside" } }, ADMIN), to: aside } }, ADMIN);
  run({ name: "archive-topic", args: { id: aside } }, SEAT.follower);
  // A topic watched, the watcher's label about it, and one watched and set aside, a label still about it: the watcher sees both labels.
  const watched = run({ name: "add-topic", args: { name: "Watched", watched: true } }, ADMIN);
  subject.watcher = { act: "rename-label", id: run({ name: "add-label", args: { note: "watcher", name: "watcher-own" } }, ADMIN) };
  run({ name: "set-about", args: { id: subject.watcher.id, to: watched } }, ADMIN);
  const watchedAside = run({ name: "add-topic", args: { name: "Watched aside", watched: true } }, ADMIN);
  run({ name: "set-about", args: { id: run({ name: "add-label", args: { note: "about the watched topic set aside", name: "Watched aside" } }, ADMIN), to: watchedAside } }, ADMIN);
  run({ name: "archive-topic", args: { id: watchedAside } }, ADMIN);
  const grant = run({ name: "add-pass", args: { note: "grant", name: "grant-own" } }, ADMIN);
  subject.granted = { act: "rename-label", id: run({ name: "add-label", args: { note: "granted", name: "granted-own" } }, ADMIN) };
  run({ name: "set-under", args: { id: subject.granted.id, to: grant } }, ADMIN);
  run({ name: "set-under", args: { id: run({ name: "add-label", args: { note: "under the grant", name: "Granted" } }, ADMIN), to: grant } }, ADMIN);
  const pinning = run({ name: "add-topic", args: { name: "Pinning" } }, SEAT.reached);
  subject.reached = { act: "rename-label", id: run({ name: "add-label", args: { note: "reached", name: "reached-own" } }, ADMIN) };
  run({ name: "pin-label", args: { id: pinning, to: subject.reached.id } }, ADMIN);
  subject.holder = { act: "rename-pass", id: run({ name: "add-pass", args: { note: "held", name: "holder-own" } }, ADMIN) };
  // A holder each seat sees, of a value of its own: made by it, shared, about or pinned from its topic.
  run({ name: "add-label", args: { note: "maker's other", name: "Mine" } }, SEAT.maker);
  run({ name: "add-label", args: { note: "shared", name: "Shared", shared: true } }, ADMIN);
  run({ name: "add-label", args: { note: "kept's other", name: "Plain" } }, SEAT.kept);
  run({ name: "add-label", args: { note: "kept's gold", name: "Gold", tier: "gold" } }, SEAT.kept);
  run({ name: "set-about", args: { id: run({ name: "add-label", args: { note: "on the followed topic", name: "Followed" } }, ADMIN), to: followed } }, ADMIN);
  run({ name: "set-about", args: { id: run({ name: "add-label", args: { note: "on the watched topic", name: "Watched" } }, ADMIN), to: watched } }, ADMIN);
  run({ name: "pin-label", args: { id: pinning, to: run({ name: "add-label", args: { note: "pinned", name: "Pinned" } }, ADMIN) } }, ADMIN);
  const seats: Record<Seat, Principal> = { ...SEAT, holder: { ...SEAT.holder, credential: subject.holder.id }, granted: { ...SEAT.granted, credential: grant } };
  let m = 0;
  const memory = new Store<AnySchema>({ schema: declared.schema, mutations: declared.mutations ?? [], ...(declared.policy ? { policy: declared.policy } : {}), now: () => NOW, ids: () => `m${++m}`, log: structuredClone(log) });
  return { store, memory, calls, subject, seats };
}

type Said = { readonly ok: boolean; readonly unique?: boolean };

/** A seat renames its own label or pass, in memory and through the port: each answer, and the port's reads for it. */
function rename(world: ReturnType<typeof crowded>, seat: Seat, name: string) {
  const { act, id } = world.subject[seat];
  const author = world.seats[seat];
  let inMemory: Said = { ok: true };
  try {
    world.memory.apply({ name: act, args: { id, name } as never }, { author });
  } catch (error) {
    inMemory = { ok: false, unique: error instanceof NotUniqueError };
  }
  const before = world.calls.read;
  const done = world.store.apply({ name: act, args: { id, name } }, { author });
  const reads = world.calls.read - before;
  return { memory: inMemory, port: done.ok ? ({ ok: true } as Said) : { ok: false, unique: done.error instanceof NotUniqueError }, reads };
}

const SHAPES: readonly { readonly seat: Seat; readonly shape: string; readonly seen?: string; readonly unseen?: string; readonly aside?: string }[] = [
  { seat: "maker", shape: "one role whose sight is its own", seen: "mine" },
  { seat: "both", shape: "two roles, its own and a where", seen: "shared" },
  { seat: "kept", shape: "its own, with a condition that keeps some back", seen: "plain", unseen: "gold" },
  { seat: "granted", shape: "a sight that follows the pass a label is under, the seat's credential", seen: "granted" },
  { seat: "reached", shape: "a sight that shows what a topic it sees pins", seen: "pinned" },
  { seat: "holder", shape: "a sight that shows the seat's credential" },
  { seat: "follower", shape: "a sight that follows the topic a label is about, among the topics the seat made", seen: "followed", aside: "aside" },
  { seat: "watcher", shape: "a sight that follows the topic a label is about, among the topics watched", seen: "watched", aside: "watched aside" },
];

describe("a value held within sight costs a bounded number of reads for a seat of any sight, through a port", () => {
  let few: ReturnType<typeof crowded>;
  let many: ReturnType<typeof crowded>;
  beforeAll(() => {
    few = crowded(100);
    many = crowded(3_000);
  }, 600_000);

  for (const { seat, shape, seen, unseen, aside } of SHAPES) {
    it(`${shape}: a name three thousand unseen records hold reads about as many as where a hundred do, and a holder it sees still refuses`, () => {
      const one = rename(few, seat, "x");
      const other = rename(many, seat, "x");
      expect([one.memory, one.port, other.memory, other.port]).toEqual([{ ok: true }, { ok: true }, { ok: true }, { ok: true }]);
      // A step more at most for each record it may reach, where the holders' ranks fall around it: never a read for each holder (some five thousand before, for a hundred).
      expect(other.reads - one.reads).toBeLessThanOrEqual(8);
      // Written again as it compares alike, its own record aside.
      const again = rename(many, seat, "X ");
      expect([again.memory, again.port]).toEqual([{ ok: true }, { ok: true }]);
      expect(again.reads - one.reads).toBeLessThanOrEqual(8);
      if (seen !== undefined) {
        const refused = rename(many, seat, seen);
        expect(refused.port).toEqual(refused.memory);
        expect(refused.memory).toEqual({ ok: false, unique: true });
      }
      // A label about a topic set aside is still seen where the topic would be: a record set aside is still followed.
      if (aside !== undefined) {
        const refused = rename(many, seat, aside);
        expect(refused.port).toEqual(refused.memory);
        expect(refused.memory).toEqual({ ok: false, unique: true });
      }
      if (unseen !== undefined) {
        const allowed = rename(many, seat, unseen);
        expect(allowed.port).toEqual(allowed.memory);
        expect(allowed.memory).toEqual({ ok: true });
      }
    }, 120_000);
  }
});

describe("a sight that follows a record the seat reaches by its own or a where costs a handful of reads at ten thousand holders, through a port", () => {
  let few: ReturnType<typeof crowded>;
  let most: ReturnType<typeof crowded>;
  beforeAll(() => {
    few = crowded(100);
    most = crowded(10_000);
  }, 600_000);

  for (const seat of ["follower", "watcher"] as const) {
    it(`${seat === "follower" ? "the topics the seat made" : "the topics watched"}: a name ten thousand unseen labels hold reads as many as where a hundred do, and the labels about its topics, set aside or not, still refuse theirs`, () => {
      const one = rename(few, seat, "x");
      const other = rename(most, seat, "x");
      expect([one.port, other.port]).toEqual([{ ok: true }, { ok: true }]);
      // The act's own reads and the few the seat's topics take: some forty thousand before, a holder at a time.
      expect(other.reads - one.reads).toBeLessThanOrEqual(8);
      expect(other.reads).toBeLessThanOrEqual(100);
      for (const name of seat === "follower" ? ["followed", "aside"] : ["watched", "watched aside"]) {
        const refused = rename(most, seat, name);
        expect(refused.port).toEqual(refused.memory);
        expect(refused.memory).toEqual({ ok: false, unique: true });
      }
    }, 120_000);
  }
});
