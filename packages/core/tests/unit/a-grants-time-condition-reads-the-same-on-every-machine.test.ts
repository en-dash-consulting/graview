import { afterEach, describe, expect, it } from "vitest";
import { createSchema, defineNode, seenBy, Store, z, type AnySchema, type Operation, type Policy, type Principal, type Sight } from "../../src/index.js";
import { flipOf, nextFlipOf, timeHolds } from "../../src/permissions/conditions/time.js";

/* A grant's time condition reads the same on every machine: each claim is held with `process.env.TZ` set to three zones in turn, and put back after. */

const ZONES = ["UTC", "Pacific/Auckland", "America/Los_Angeles"] as const;
const was = process.env.TZ;
afterEach(() => {
  if (was === undefined) delete process.env.TZ;
  else process.env.TZ = was;
});

function inEveryZone<T>(read: () => T): T[] {
  return ZONES.map((zone) => {
    process.env.TZ = zone;
    return read();
  });
}

const same = <T>(answers: T[]): T => {
  expect(new Set(answers.map((one) => JSON.stringify(one))).size, JSON.stringify(answers)).toBe(1);
  return answers[0]!;
};

/** The three zones of this run are three clocks for these words. */
const readThreeWays = (words: string) => expect(new Set(inEveryZone(() => Date.parse(words))).size, words).toBe(3);

describe("a grant's time condition reads the same on every machine", () => {
  const LIVE = { field: "expiresAt", after: "now" } as const;
  const OPEN = { field: "startsAt", before: "now" } as const;

  it("judges a window's edges alike, with the app's zone and without one", () => {
    readThreeWays("2026-12-28T10:00");
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12-28T10:00", Date.parse("2026-12-28T09:59:00Z"))))).toBe(true);
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12-28T10:00", Date.parse("2026-12-28T10:01:00Z"))))).toBe(false);
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12-28T10:00", Date.parse("2026-12-27T20:59:00Z"), "Pacific/Auckland")))).toBe(true);
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12-28T10:00", Date.parse("2026-12-27T21:01:00Z"), "Pacific/Auckland")))).toBe(false);
    expect(same(inEveryZone(() => timeHolds(OPEN, "2026-12-28 09:00", Date.parse("2026-12-28T16:59:00Z"), "America/Los_Angeles")))).toBe(false);
    expect(same(inEveryZone(() => timeHolds(OPEN, "2026-12-28 09:00", Date.parse("2026-12-28T17:01:00Z"), "America/Los_Angeles")))).toBe(true);
  });

  it("judges an end with an offset alike, and leaves what is no time unjudged alike", () => {
    readThreeWays("Dec 28 2026 10:00");
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12-28T10:00:00+13:00", Date.parse("2026-12-27T20:59:00Z"))))).toBe(true);
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12-28T10:00:00+13:00", Date.parse("2026-12-27T21:01:00Z"))))).toBe(false);
    expect(same(inEveryZone(() => timeHolds(LIVE, "Dec 28 2026 10:00", Date.parse("2026-12-28T09:00:00Z"))))).toBeUndefined();
    expect(same(inEveryZone(() => timeHolds(LIVE, "36", Date.parse("2026-12-28T09:00:00Z"))))).toBeUndefined();
  });

  it("judges a day's window alike, and says alike when a window's answer next changes", () => {
    readThreeWays("2026-12-28T00:30");
    expect(same(inEveryZone(() => timeHolds({ field: "startsAt", before: "today+1d" }, "2026-12-28T00:30", Date.parse("2026-12-27T12:00:00Z"))))).toBe(false);
    expect(same(inEveryZone(() => timeHolds({ field: "startsAt", before: "today+1d" }, "2026-12-28T00:30", Date.parse("2026-12-27T12:00:00Z"), "Pacific/Auckland")))).toBe(true);
    expect(same(inEveryZone(() => flipOf(LIVE, "2026-12-28T10:00", Date.parse("2026-12-28T00:00:00Z"))))).toBe(Date.parse("2026-12-28T10:00:00Z"));
    expect(same(inEveryZone(() => flipOf(LIVE, "2026-12-28T10:00", Date.parse("2026-12-27T00:00:00Z"), "Pacific/Auckland")))).toBe(Date.parse("2026-12-27T21:00:00Z"));
  });

  it("judges an end a record already holds with a lowercase z or a space alike", () => {
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12-28T10:00z", Date.parse("2026-12-28T09:59:00Z"))))).toBe(true);
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12-28 10:00Z", Date.parse("2026-12-28T10:01:00Z"))))).toBe(false);
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12-28t10:00Z", Date.parse("2026-12-28T10:01:00Z"))))).toBe(false);
  });

  it("judges a day alone against the clock from where the app's day begins", () => {
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12-28", Date.parse("2026-12-27T10:59:00Z"), "Pacific/Auckland")))).toBe(true);
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12-28", Date.parse("2026-12-27T11:01:00Z"), "Pacific/Auckland")))).toBe(false);
    expect(same(inEveryZone(() => timeHolds(LIVE, "2026-12", Date.parse("2026-11-30T23:59:00Z"))))).toBe(true);
    for (const early of ["0999", "0050", "0050-06", "0999-01-01", "1000", "1000-01-01", "9999-12-31", "2026-02-30", "2026-13-45"]) {
      for (const zone of ["Asia/Tokyo", "Europe/London", "America/New_York"]) {
        expect(same(inEveryZone(() => timeHolds(LIVE, early, Date.parse("2026-11-30T23:59:00Z"), zone))), early).toBeUndefined();
        expect(same(inEveryZone(() => timeHolds({ field: "startsOn", after: "today" }, early, Date.parse("2026-11-30T23:59:00Z"), zone))), early).toBeUndefined();
      }
      expect(same(inEveryZone(() => timeHolds(LIVE, early, Date.parse("2026-11-30T23:59:00Z"), "Pacific/Auckland"))), early).toBeUndefined();
      expect(same(inEveryZone(() => timeHolds(LIVE, early, Date.parse("2026-11-30T23:59:00Z")))), early).toBeUndefined();
      expect(same(inEveryZone(() => flipOf({ field: "startsOn", before: "today" }, early, Date.parse("0990-01-01T00:00:00Z"), "Pacific/Auckland"))), early).toBeUndefined();
    }
  });

  it("says the next day a window turns on alike", () => {
    const sight = { name: "soon", roles: ["support"], kinds: ["grant"], where: [{ field: "startsOn", before: "today" }] } as Sight;
    const nodes = [{ id: "grant:early", kind: "grant", startsOn: "0999-01-01" }, { id: "grant:g", kind: "grant", startsOn: "2026-12-28" }];
    expect(same(inEveryZone(() => nextFlipOf([sight], () => nodes, Date.parse("2026-12-27T00:00:00Z"), "Pacific/Auckland")))).toBe(Date.parse("2026-12-28T11:00:00Z"));
  });

  it("a store shows a grant near its end alike", () => {
    const grant = defineNode("grant", { fields: z.object({ title: z.string(), expiresAt: z.string().optional() }) });
    const schema = createSchema([grant]) as unknown as AnySchema;
    const sight: Sight = { name: "live", roles: ["support"], kinds: ["grant"], where: [LIVE] };
    const policy: Policy = { grants: [{ roles: "*", mutations: "*" }], sees: [sight] };
    const staff: Principal = { kind: "human", id: "staff:sam", roles: ["support"] };
    const made: Operation = {
      id: "op1",
      seq: 0,
      batch: "batch:1",
      author: { kind: "human", id: "u9" },
      intent: "grant",
      mutation: null,
      primitives: [{ op: "add-node", node: { id: "grant:g", kind: "grant", title: "Ticket 41", expiresAt: "2026-12-28T10:00" } }],
      inverse: [],
      reads: [],
      writes: [],
      at: "2026-12-28T00:00:00.000Z",
    };
    const shown = (wall: string, timeZone?: string) => {
      const store = new Store<AnySchema>({ schema, policy, sightClock: () => Date.parse(wall), ...(timeZone ? { timeZone } : {}) });
      store.receive([made]);
      return seenBy(store, staff).graph.allNodes().map((node) => node.id);
    };
    expect(same(inEveryZone(() => shown("2026-12-28T09:59:00Z")))).toEqual(["grant:g"]);
    expect(same(inEveryZone(() => shown("2026-12-28T10:01:00Z")))).toEqual([]);
    expect(same(inEveryZone(() => shown("2026-12-27T20:59:00Z", "Pacific/Auckland")))).toEqual(["grant:g"]);
    expect(same(inEveryZone(() => shown("2026-12-27T21:01:00Z", "Pacific/Auckland")))).toEqual([]);
  });
});
