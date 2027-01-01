import { describe, expect, it } from "vitest";
import "../../src/serving.js";
import { createSchema, defineNode, logSeenBy, Store, visitorsApart, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { largeLog, largeSchema } from "../support/large-log.js";

/*
 * A SEAT'S VIEW TAKEN EARLY IS SERVED AS ONE TAKEN NOW (Graview HQ
 * feature:f-seat-view-held-before-first-visitor). While nothing is kept
 * from a seat, its view reads the store as it is, at the store's own cost;
 * a page holds the view it was handed for as long as it draws, and is
 * served through it what a view asked for now is served. A seat something
 * is kept from reads only what is new as the log grows.
 */
const seat: Principal = { kind: "human", id: "anonymous", roles: ["reader"], shared: true, seesPast: true };
const ann: Principal = { ...seat, visitorKey: "key-of-ann-7f3a" };
const member: Principal = { kind: "human", id: "ria", roles: ["reader"] };
const host: Principal = { kind: "system", id: "host" };

const act = (store: Store<AnySchema>, note: string, author?: Principal) => store.applyPrimitives([{ op: "patch-node", id: "i2", before: {}, after: { note } }], author ? { author: author as never } : {});
const fresh = (store: Store<AnySchema>, who: Principal) => visitorsApart(who, [...store.log.all()]);

/** Counts each read of what serving an op judges it by, on every op the list holds now. */
function counted(ops: readonly Operation[]) {
  let reads = 0;
  for (const op of ops) {
    for (const field of ["author", "vote", "seq", "primitives"] as const) {
      const value = op[field];
      Object.defineProperty(op, field, {
        configurable: true,
        enumerable: value !== undefined,
        get: () => {
          reads++;
          return value;
        },
      });
    }
  }
  return () => reads;
}

describe("a seat's view taken while nothing is kept from it", () => {
  it("is served, its log and its subscribers, as a view taken now", () => {
    const store = new Store<AnySchema>({ schema: largeSchema, log: largeLog(100, 20) });
    const views = [member, seat].map((who) => store.seenBy(who));
    const [early] = views;
    const log = early!.log;
    const all = early!.log.all;
    const opsFrom = early!.log.opsFrom;
    const batches = early!.batches;
    const heard: Operation[] = [];
    const off = early!.subscribe((_diff, ops) => heard.push(...ops));
    const before = early!.log.all();
    const length = before.length;

    act(store, "By a visitor", ann);
    act(store, "The host's");
    off();

    const now = fresh(store, member);
    expect(heard).toEqual(now.slice(-2));
    expect(log.all()).toEqual(now);
    expect(all()).toEqual(now);
    expect(opsFrom(store.log.length - 2)).toEqual(now.slice(-2));
    expect(log.live()).toHaveLength(now.length);
    expect(log.get(now.at(-2)!.id)).toEqual(now.at(-2));
    expect(log.opsInBatch(now.at(-2)!.batch)).toEqual([now.at(-2)]);
    expect(before).toHaveLength(length);
    for (const read of [heard, log.all(), all(), opsFrom(0), log.live(), batches(), early!.batches(), log.toJSON(), before]) expect(JSON.stringify(read)).not.toContain("key-of-");
    for (const view of views) expect(JSON.stringify(view.log.all())).not.toContain("key-of-");
    // The same view, asked for again.
    expect(store.seenBy(member)).toBe(early);
    // The visitor is served their own, and the host the store itself.
    expect(JSON.stringify(store.seenBy(ann).log.all())).toContain("key-of-ann-7f3a");
    expect(store.seenBy(host)).toBe(store);
  });

  it("hands a list the log never grows into", () => {
    const store = new Store<AnySchema>({ schema: largeSchema, log: largeLog(100, 5) });
    const view = store.seenBy(member);
    const held = view.log.all();
    expect(held).not.toBe(store.log.all());
    act(store, "By a visitor", ann);
    expect(held).toHaveLength(store.log.length - 1);
    expect(JSON.stringify(held)).not.toContain("key-of-");
  });

  it("reads no op of the log while nothing is kept from it", () => {
    const store = new Store<AnySchema>({ schema: largeSchema, log: largeLog(100, 5000) });
    const view = store.seenBy(member);
    const heard: Operation[] = [];
    const off = view.subscribe((_diff, ops) => heard.push(...ops));
    view.log.all();
    // Each seat's first reading reads the log once; what is counted is what twenty acts after it read.
    store.seenBy(seat).log.all();
    const reads = counted(store.log.all());
    for (let k = 0; k < 20; k++) {
      act(store, `Act ${k}`);
      for (const who of [member, seat]) {
        const seen = store.seenBy(who);
        expect(seen.log.all()).toHaveLength(store.log.length);
        expect(seen.log.opsFrom(store.log.length - 1)).toHaveLength(1);
        expect(seen.graph.getNode("i2")).toBeDefined();
      }
    }
    off();
    expect(heard).toHaveLength(20);
    // Twenty acts read by two seats over more than 5,000 ops: a whole read of the log is thousands of reads alone.
    expect(reads()).toBeLessThan(100);
    expect(store.seenBy(member)).toBe(view);
  });
});

describe("a seat's view of an app whose people could be bound to a seat", () => {
  const note = defineNode("note", { fields: z.object({ title: z.string() }) });
  const person = defineNode("person", { fields: z.object({ name: z.string() }), people: true } as never);
  it("is served, what it held from before too, as a view taken now", () => {
    const store = new Store<AnySchema>({ schema: createSchema([note, person]) });
    store.applyPrimitives([{ op: "add-node", node: { id: "n:1", kind: "note", title: "First" } as never }]);
    const view = store.seenBy(member);
    const held = view.log.all();
    const all = view.log.all;
    const batches = view.batches;
    const live = view.log.live;
    const heard: Operation[] = [];
    const off = view.subscribe((_diff, ops) => heard.push(...ops));
    store.applyPrimitives([{ op: "add-node", node: { id: "n:2", kind: "note", title: "Second" } as never }], { author: ann as never });
    off();
    expect(held).toHaveLength(1);
    expect(all()).toEqual(fresh(store, member));
    for (const read of [held, all(), batches(), live(), view.batches(), view.log.all(), heard]) expect(JSON.stringify(read)).not.toContain("key-of-");
  });
});

describe("a seat's view's log", () => {
  it("answers with its reads alone, and refuses to be changed", () => {
    const store = new Store<AnySchema>({ schema: largeSchema, log: largeLog(10, 2) });
    act(store, "By a visitor", ann);
    const keeper = new Store<AnySchema>({ schema: createSchema([defineNode("note", { fields: z.object({ title: z.string() }) })]), policy: { roles: ["reader"], grants: [], sees: [{ roles: ["reader"], kinds: ["note"] }] } });
    for (const [one, who] of [[store, member], [store, seat], [keeper, member], [new Store<AnySchema>({ schema: largeSchema, log: largeLog(10, 2) }), member]] as [Store<AnySchema>, Principal][]) {
      const log = one.seenBy(who).log as unknown as Record<string, unknown>;
      expect(log.ops).toBeUndefined();
      for (const change of ["truncate", "compact", "replace", "append", "markEpoch"]) expect(() => (log[change] as () => unknown)()).toThrow();
      expect(one.seenBy(who).log.length).toBe(one.log.length);
    }
    expect(JSON.stringify(store.seenBy(member).log.all())).not.toContain("key-of-");
  });
});

describe("a seat something is kept from", () => {
  const note = defineNode("note", { fields: z.object({ title: z.string() }) });
  const secret = defineNode("secret", { fields: z.object({ title: z.string() }) });
  const policy = { roles: ["reader", "keeper"], grants: [], sees: [{ roles: ["reader"], kinds: ["note"] }, { roles: ["keeper"], kinds: ["note", "secret"] }] };
  const kept = () => {
    const store = new Store<AnySchema>({ schema: createSchema([note, secret]), policy });
    for (let k = 0; k < 2000; k++) store.applyPrimitives([{ op: "add-node", node: { id: `${k % 2 ? "s" : "n"}:${k}`, kind: k % 2 ? "secret" : "note", title: `Record ${k}` } as never }]);
    return store;
  };
  const add = (store: Store<AnySchema>, k: number, author?: Principal) => store.applyPrimitives([{ op: "add-node", node: { id: `n:more-${k}`, kind: "note", title: `More ${k}` } as never }], author ? { author: author as never } : {});

  it("reads only what is new as the log grows", () => {
    const store = kept();
    store.seenBy(member).log.all();
    // The ops as the seat is served them, and as the log holds them.
    const reads = counted([...logSeenBy(store as never, member), ...store.log.all()]);
    for (let k = 0; k < 10; k++) {
      add(store, k);
      const view = store.seenBy(member);
      expect(logSeenBy(store as never, member)).toHaveLength(store.log.length);
      expect(view.log.opsFrom(store.log.length - 1).map((op) => op.seq)).toEqual([store.log.length - 1]);
    }
    // Ten acts over 2,000 ops: serving the whole log again is thousands of reads alone.
    expect(reads()).toBeLessThan(500);
  });

  it("is served as a reading from nothing serves it, however it grew", () => {
    const store = kept();
    const early = logSeenBy(store as never, member);
    const length = early.length;
    for (let k = 0; k < 12; k++) {
      add(store, k, k % 3 === 0 ? ann : undefined);
      if (k % 2 === 0) store.seenBy(member).log.all();
    }
    const again = new Store<AnySchema>({ schema: createSchema([note, secret]), policy, log: [...store.log.all()] });
    expect(store.seenBy(member).log.all()).toEqual(again.seenBy(member).log.all());
    expect(logSeenBy(store as never, member)).toEqual(logSeenBy(again as never, member));
    expect(early).toHaveLength(length);
    expect(JSON.stringify(store.seenBy(member).log.all())).not.toContain("key-of-");
    expect(JSON.stringify(store.seenBy(member).log.all())).not.toContain("Record 1\"");
  });
});
