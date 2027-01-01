import { describe, expect, it } from "vitest";
import { compare, differences, foldedFrom, largeApp, LIVE_ACTS, seats, storesAt } from "./large-apps/oracle.js";
import { type AnySchema, type Store } from "@graview/core";
import { countSeen } from "@graview/core/count";
import { countSurface, surfacesFor } from "./large-apps/surfaces.js";

/*
 * EVERY SURFACE ANSWERS THE SAME OVER A STORE REBUILT FROM ITS LOG (Graview HQ
 * feature:f-large-app-suite; docs/larger-apps.md, "How many builders work
 * on it", item 2).
 *
 * The app as a host keeps it — a snapshot, a checkpoint and the tail, acted
 * on live by three seats — against the same log folded from its checkpoint
 * and from its first op, at small sizes, as every seat of every sight
 * variant. Today every side holds the whole graph, so they agree; in 0.4
 * one side reads a paged graph, and this is each inventory row's
 * definition of done.
 */
const app = largeApp();

describe("the differential oracle", () => {
  for (const records of [400, 1_000]) {
    it(`finds no surface that answers a seat differently over the store rebuilt from its log, at ${records} records`, () => {
      const stores = storesAt(records, app);
      expect(differences(surfacesFor(stores.horizon), stores, app)).toEqual([]);
    }, 120_000);
  }

  /*
   * THE SIGHTED COUNT AGAINST THE WHOLE GRAPH (Graview HQ feature:f-sighted-count):
   * `countSeen`, led by each seat's sight, says exactly the number of records
   * the seat is served of each kind — every sight variant, on the live store
   * and on both rebuilt from its log — read whole and filtered here.
   */
  for (const records of [400, 1_000]) {
    it(`counts with countSeen exactly what each seat is served of the whole graph, every sight variant, at ${records} records`, () => {
      const stores = storesAt(records, app);
      const found: string[] = [];
      for (const [side, store] of [["live", stores.live], ["from the checkpoint", stores.fromCheckpoint], ["from the first op", stores.fromFirstOp]] as const) {
        for (const [name, seat] of Object.entries(seats())) {
          const seen = (store as Store<AnySchema>).seenBy(seat).graph;
          for (const kind of store.schema.kinds as readonly string[]) {
            const whole = seen.nodesOfKind(kind as never).length;
            const counted = countSeen(store, seat, { kind });
            if (counted.count !== whole || !counted.exact || counted.asOf !== store.servedSeq) found.push(`${side}, ${name}, ${kind}: ${JSON.stringify(counted)} against ${whole}`);
          }
        }
      }
      expect(found).toEqual([]);
    }, 120_000);
  }

  it("asks every seat of the sight variants, and each is shown some of the app and not all of it but the admin", () => {
    const stores = storesAt(400, app);
    const counts = Object.fromEntries(Object.entries(seats()).map(([name, seat]) => [name, countSurface.answer(stores.live, seat, app) as Record<string, number>]));
    const total = (name: string) => Object.values(counts[name]!).reduce((sum, n) => sum + n, 0);
    expect(Object.keys(counts).sort()).toEqual(["admin", "agentA", "guest", "reader", "staffA", "staffB"]);
    for (const name of ["agentA", "guest", "reader", "staffA", "staffB"]) {
      expect(total(name), name).toBeGreaterThan(0);
      expect(total(name), name).toBeLessThan(total("admin"));
    }
  }, 120_000);

  it("shares no record object between the live store and a rebuilt one, so a write made in place would show", () => {
    const stores = storesAt(400, app);
    const shared = stores.live.graph.allNodes().filter((node) => node === stores.fromCheckpoint.graph.getNode(node.id) || node === stores.fromFirstOp.graph.getNode(node.id));
    expect(shared).toEqual([]);
  }, 120_000);

  /*
   * KNOWN, NOT HIDDEN: search's ranking (touch weights) and the hub's facts
   * (changes by kind) read the whole log a store holds, so the same app
   * answers otherwise once a checkpoint moves its horizon. The oracle above
   * compares stores holding the same log; this pins what differs when they
   * do not, so a 0.4 row for search or facts (docs/larger-apps-inventory.json,
   * core.search and hub.facts, risk D) decides it on purpose. When it no
   * longer differs, this fails: take the surface out of the list.
   */
  it("answers search and the hub's facts otherwise over a store that holds its whole log, which 0.4 must decide (known)", () => {
    const stores = storesAt(1_000, app);
    const whole = foldedFrom(app, structuredClone(stores.wholeLog));
    const found = differences(surfacesFor(stores.horizon), { ...stores, fromCheckpoint: whole, fromFirstOp: whole }, app);
    const surfaces = [...new Set(found.map((one) => one.slice(0, one.indexOf(","))))].sort();
    expect(surfaces).toEqual(["search", "the hub's facts", "the hub's find"]);
  }, 120_000);

  it("says where two answers part", () => {
    expect(compare({ a: [1, { b: "x" }] }, { a: [1, { b: "y" }] })).toBe('$.a[1].b: "x" against "y"');
    expect(compare({ a: 1, b: 2 }, { b: 2, a: 1 })).toBeUndefined();
    expect(compare([1, 2], [1, 2, 3])).toBe("$[2]: undefined against 3");
  });

  it("would catch a rebuilt store that lost an op, on every surface it holds", () => {
    const stores = storesAt(400, app);
    const surfaces = surfacesFor(stores.horizon);
    const noticed = new Set<string>();
    // Each live act left out in turn — the state set, the record made, the person assigned, the rename — and the log folded again from the checkpoint.
    const ops = stores.live.log.all();
    for (let dropped = ops.length - LIVE_ACTS; dropped < ops.length; dropped++) {
      const without = foldedFrom(app, ops.filter((_, at) => at !== dropped).map((op, at) => ({ ...op, seq: ops[0]!.seq + at })), [stores.live.log.horizonEpoch()!]);
      for (const found of differences(surfaces, { ...stores, fromCheckpoint: without, fromFirstOp: without }, app)) noticed.add(found.slice(0, found.indexOf(",")));
    }
    expect([...noticed].sort()).toEqual(surfaces.map((surface) => surface.name).sort());
  }, 120_000);

  it("answers each surface with something to compare for the admin and for a staff seat", () => {
    const stores = storesAt(400, app);
    for (const surface of surfacesFor(stores.horizon)) {
      for (const seat of [seats()["admin"]!, seats()["staffA"]!]) expect(JSON.stringify(surface.answer(stores.live, seat, app)).length, `${surface.name} as ${seat.id}`).toBeGreaterThan(60);
    }
  }, 120_000);
});
