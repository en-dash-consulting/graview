import { describe, expect, it } from "vitest";
import "../../src/serving.js";
import { createSchema, defineNode, logSeenBy, Store, visitorsApart, voterApart, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { largeLog, largeSchema } from "../support/large-log.js";

/*
 * A SEAT READS A LOG WITH VISITORS IN IT IN WHAT IS NEW (Graview HQ
 * feature:f-visitor-ops-keep-the-fast-seat-view). Once a log holds one op a
 * signed-out visitor made, every seat but the host's reads it through its
 * view (`visitorsApart`). Measured over 100,000 ops with one visitor op, each
 * act then cost every such seat a read of the whole log: `log.all()` 1.4 ms
 * and `log.opsFrom` the tail 1.5 ms a seat, against 0.004 ms and 0.001 ms
 * for the host. Now the places that name a visitor are kept as the log
 * grows, and a seat is served only what is new: 0.17 ms and 0.005 ms.
 */
const seat: Principal = { kind: "human", id: "anonymous", roles: ["reader"], shared: true, seesPast: true };
const ann: Principal = { ...seat, visitorKey: "key-of-ann-7f3a" };
const ben: Principal = { ...seat, visitorKey: "key-of-ben-91c2" };
const member: Principal = { kind: "human", id: "ria", roles: ["reader"] };
const host: Principal = { kind: "system", id: "host" };

/** A store over a long log with one visitor's op in it. */
function visited(patches: number) {
  const store = new Store({ schema: largeSchema, log: largeLog(100, patches), authorsApartKey: KEY } as never) as Store<typeof largeSchema>;
  store.applyPrimitives([{ op: "patch-node", id: "i1", before: {}, after: { note: "By a visitor" } }], { author: ann as never });
  return store;
}
/** The key the stores here name authors apart by. */
const KEY = "the-stores-key";
/** A seat's log as it is served from nothing: a seat that came by the link as a store opened now over the same ops serves it, any other as the ops with each visitor kept apart. */
const fromNothing = (store: Store<AnySchema>, who: Principal) => (who.shared ? new Store({ schema: largeSchema, log: [...store.log.all()], authorsApartKey: KEY } as never).seenBy(who).log.all() : visitorsApart(who, [...store.log.all()]));
const act = (store: Store<typeof largeSchema>, note: string, author?: Principal) => store.applyPrimitives([{ op: "patch-node", id: "i2", before: {}, after: { note } }], author ? { author: author as never } : {});

/** Counts each read of what serving an op judges it by, on every op the log holds now. */
function counted(ops: readonly Operation[]) {
  let reads = 0;
  for (const op of ops) {
    for (const field of ["author", "vote", "seq"] as const) {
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

describe("a seat's log, once a visitor has done something", () => {
  it("is read only for what is new as the log grows", () => {
    const store = visited(5000);
    for (const who of [member, seat, ann, ben]) {
      store.seenBy(who).log.all();
      logSeenBy(store as never, who);
    }
    const reads = counted(store.log.all());
    for (let k = 0; k < 5; k++) {
      act(store, `Act ${k}`);
      for (const who of [member, seat, ann, ben]) {
        const view = store.seenBy(who);
        expect(view.log.all()).toHaveLength(store.log.length);
        expect(logSeenBy(store as never, who)).toHaveLength(store.log.length);
        expect(view.log.opsFrom(store.log.length - 1).map((op) => op.seq)).toEqual([store.log.length - 1]);
      }
    }
    // Five acts read by four seats three ways each over more than 5,000 ops: a whole read of the log is thousands of reads alone.
    expect(reads()).toBeLessThan(200);
  });

  it("is served as a reading from nothing serves it, however it grew", () => {
    const store = visited(50);
    const seats = [member, seat, ann, ben, host];
    const fresh = (who: Principal) => fromNothing(store as never, who);
    const authors = [undefined, ann, ben, member, undefined];
    for (let k = 0; k < 40; k++) {
      act(store, `Act ${k}`, authors[k % authors.length]);
      // A seat that reads only now and then, and one that reads every time.
      for (const who of k % 3 === 0 ? seats : seats.slice(0, 2)) {
        expect(store.seenBy(who).log.all()).toEqual(fresh(who));
        expect(store.seenBy(who).log.opsFrom(store.log.length - 3)).toEqual(fresh(who).slice(-3));
      }
    }
    // A seat first served now is served as the rest are.
    const cat: Principal = { ...seat, visitorKey: "key-of-cat-04d9" };
    expect(store.seenBy(cat).log.all()).toEqual(fresh(cat));
    for (const who of [member, seat, ben, cat]) expect(JSON.stringify(store.seenBy(who).log.all())).not.toContain("key-of-ann-7f3a");
    expect(JSON.stringify(store.seenBy(ann).log.all())).toContain("key-of-ann-7f3a");
  });

  it("is served again from where it was cut back", () => {
    const store = visited(20);
    act(store, "Ben's", ben);
    const before = store.seenBy(member).log.all().length;
    const cut = store.log.truncate(store.log.length - 2);
    expect(cut).toHaveLength(2);
    expect(store.seenBy(member).log.all()).toHaveLength(before - 2);
    expect(store.seenBy(member).log.all()).toEqual(visitorsApart(member, [...store.log.all()]));
    for (const op of cut) store.log.append(op);
    expect(store.seenBy(member).log.all()).toEqual(visitorsApart(member, [...store.log.all()]));
    expect(JSON.stringify(store.seenBy(member).log.all())).not.toContain("key-of-");
  });

  it("is served again where it was cut back and another visitor's op took the place", () => {
    const store = visited(20);
    // The visitor's own op the only one naming a visitor: Ann is served the log as it is served from nothing.
    expect(store.seenBy(ann).log.all()).toEqual(fromNothing(store as never, ann));
    store.seenBy(member).log.all();
    const [cut] = store.log.truncate(store.log.length - 1);
    act(store, "Ben's", ben);
    expect(store.log.all().at(-1)).not.toBe(cut);
    for (const who of [ann, member]) {
      expect(store.seenBy(who).log.all()).toEqual(fromNothing(store as never, who));
      expect(JSON.stringify(store.seenBy(who).log.all())).not.toContain("key-of-ben-91c2");
    }
  });

  it("is served from the horizon once the log is compacted", () => {
    const store = visited(20);
    act(store, "Ben's", ben);
    store.seenBy(member).log.all();
    store.compact(store.checkpoint({ seq: store.log.length - 1 })!);
    act(store, "After", ann);
    for (const who of [member, seat, ann, ben]) {
      const all = store.seenBy(who).log.all();
      // A seat that came by the link is judged as its sight serves it: each op in its place.
      if (who.shared) expect(all.map((op) => op.id)).toEqual(store.log.all().map((op) => op.id));
      else expect(all).toEqual(visitorsApart(who, [...store.log.all()]));
      expect(store.seenBy(who).log.opsFrom(store.log.length - 1)).toEqual(all.slice(-1));
    }
    expect(JSON.stringify(store.seenBy(member).log.all())).not.toContain("key-of-");
  });

  it("hands a reader a list that stays as it was served", () => {
    const note = defineNode("note", { fields: z.object({ title: z.string() }) });
    const kept = new Store<AnySchema>({ schema: createSchema([note]), policy: { roles: ["reader"], grants: [], sees: [{ roles: ["reader"], kinds: ["note"] }] } });
    const open = visited(5);
    for (const [store, kind] of [[open, "item"], [kept, "note"]] as [Store<AnySchema>, string][]) {
      const held = new Map([member, ann].map((who) => [who, store.seenBy(who).log.all()] as const));
      const lengths = [...held.values()].map((all) => all.length);
      store.applyPrimitives([{ op: "add-node", node: { id: `n:${store.log.length}`, kind, title: "Ben's", name: "Ben's", note: "" } as never }], { author: ben as never });
      store.applyPrimitives([{ op: "add-node", node: { id: `n:${store.log.length}`, kind, title: "Ann's", name: "Ann's", note: "" } as never }], { author: ann as never });
      expect([...held.values()].map((all) => all.length)).toEqual(lengths);
      expect(JSON.stringify(held.get(member))).not.toContain("key-of-");
      expect(JSON.stringify(held.get(ann))).not.toContain("key-of-ben-91c2");
      expect(JSON.stringify(store.seenBy(ann).log.all())).not.toContain("key-of-ben-91c2");
      expect(JSON.stringify(store.seenBy(member).log.all())).not.toContain("key-of-");
    }
  });

  it("names a voter apart in a list handed to it as it grows", () => {
    const vote = (voter: string, seq: number): Operation => ({ id: `v${seq}`, seq, batch: `b${seq}`, author: seat, intent: "Vote", mutation: null, primitives: [], reads: [], writes: [], at: "2026-12-26T00:00:00.000Z", vote: { on: "s1", stance: "for", voter } }) as never;
    const ops: Operation[] = [vote("key-of-ann-7f3a", 0)];
    const first = visitorsApart(member, ops);
    expect(first.map((op) => op.vote?.voter)).toEqual([voterApart("key-of-ann-7f3a")]);
    ops.push(vote("key-of-ben-91c2", 1));
    expect(visitorsApart(member, ops).map((op) => op.vote?.voter)).toEqual([voterApart("key-of-ann-7f3a"), voterApart("key-of-ben-91c2")]);
    expect(visitorsApart(ben, ops).map((op) => op.vote?.voter)).toEqual([voterApart("key-of-ann-7f3a"), "key-of-ben-91c2"]);
  });
});

describe("a subscriber to a seat's view", () => {
  it("is told each change's ops as the seat is served them", () => {
    const store = visited(5);
    const heard: Operation[] = [];
    const off = store.seenBy(member).subscribe((_diff, ops) => heard.push(...ops));
    act(store, "Ann again", ann);
    act(store, "The host's");
    off();
    expect(heard).toHaveLength(2);
    expect(JSON.stringify(heard)).not.toContain("key-of-ann-7f3a");
    expect(heard).toEqual(store.seenBy(member).log.all().slice(-2));
  });

  it("is told each change's ops as the seat is served them where something is kept from it", () => {
    const note = defineNode("note", { fields: z.object({ title: z.string() }) });
    const secret = defineNode("secret", { fields: z.object({ title: z.string() }) });
    const store = new Store<AnySchema>({
      schema: createSchema([note, secret]),
      policy: { roles: ["reader", "keeper"], grants: [], sees: [{ roles: ["reader"], kinds: ["note"] }, { roles: ["keeper"], kinds: ["note", "secret"] }] },
    });
    const heard: Operation[] = [];
    const off = store.seenBy(member).subscribe((_diff, ops) => heard.push(...ops));
    store.applyPrimitives([{ op: "add-node", node: { id: "s:plans", kind: "secret", title: "The plans" } as never }]);
    store.applyPrimitives([{ op: "add-node", node: { id: "n:hello", kind: "note", title: "Hello" } as never }], { author: ann as never });
    off();
    const text = JSON.stringify(heard);
    for (const kept of ["s:plans", "The plans", "key-of-ann-7f3a"]) expect(text).not.toContain(kept);
    expect(text).toContain("n:hello");
    expect(heard).toEqual(store.seenBy(member).log.all());
  });
});
