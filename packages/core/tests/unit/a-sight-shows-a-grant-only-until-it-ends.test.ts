import { describe, expect, it } from "vitest";
import { createSchema, defineNode, sees, Store, z, type AnySchema, type Policy, type Principal, type Sight } from "../../src/index.js";

/**
 * A SIGHT SHOWS A GRANT ONLY UNTIL IT ENDS (Graview HQ
 * feature:f-sights-say-a-control-plane). A sight's `where` and `unless`
 * take a list of tests, and a test may ask whether a field is empty or
 * compare its time with the sight clock: `{ field: "expiresAt", after:
 * "now" }` shows a grant until it runs out. `where` shows a record that
 * meets every test, `unless` keeps back one that meets any. A test that
 * cannot be judged — no clock, a value that is no time — shows nothing.
 */
const grant = defineNode("grant", {
  fields: z.object({ title: z.string(), expiresAt: z.string().optional(), revokedAt: z.string().optional(), startsOn: z.string().optional(), status: z.string().optional() }),
});
const schema = createSchema([grant]) as unknown as AnySchema;
const staff: Principal = { kind: "human", id: "staff:ada", roles: ["staff"] };
const NOW = Date.parse("2026-12-16T12:00:00Z");

const shown = (sight: Omit<Sight, "roles" | "kinds">, record: Record<string, unknown>, options: { now?: number; timeZone?: string } = { now: NOW }): boolean => {
  const policy: Policy = { grants: [], sees: [{ roles: ["staff"], kinds: ["grant"], ...sight }] };
  return sees(policy, staff, { id: "grant:g", kind: "grant", title: "G", ...record } as { id: string; kind: string }, { out: () => [], in: () => [] }, options);
};

describe("a sight shows a grant only until it ends", () => {
  it("shows a record whose time is after now, and not once now has passed it", () => {
    const live = { where: { field: "expiresAt", after: "now" } };
    expect(shown(live, { expiresAt: "2026-12-16T12:00:01Z" })).toBe(true);
    expect(shown(live, { expiresAt: "2026-12-16T12:00:00Z" })).toBe(false);
    expect(shown(live, { expiresAt: "2026-12-16T11:59:59Z" })).toBe(false);
  });

  it("moves now by minutes, hours and days, either way", () => {
    expect(shown({ where: { field: "expiresAt", after: "now+2h" } }, { expiresAt: "2026-12-16T14:30:00Z" })).toBe(true);
    expect(shown({ where: { field: "expiresAt", after: "now+2h" } }, { expiresAt: "2026-12-16T13:30:00Z" })).toBe(false);
    expect(shown({ where: { field: "expiresAt", after: "now-30d" } }, { expiresAt: "2026-11-20T00:00:00Z" })).toBe(true);
    expect(shown({ where: { field: "expiresAt", after: "now-30d" } }, { expiresAt: "2026-11-10T00:00:00Z" })).toBe(false);
    expect(shown({ where: { field: "expiresAt", before: "now+5m" } }, { expiresAt: "2026-12-16T12:04:00Z" })).toBe(true);
    expect(shown({ where: { field: "expiresAt", before: "now+5m" } }, { expiresAt: "2026-12-16T12:06:00Z" })).toBe(false);
  });

  it("reads an empty time as meeting nothing, unless it says ifEmpty", () => {
    expect(shown({ where: { field: "expiresAt", after: "now" } }, {})).toBe(false);
    expect(shown({ where: { field: "expiresAt", after: "now", ifEmpty: true } }, {})).toBe(true);
    expect(shown({ where: { field: "expiresAt", after: "now", ifEmpty: true } }, { expiresAt: "" })).toBe(true);
    expect(shown({ where: { field: "expiresAt", after: "now", ifEmpty: true } }, { expiresAt: null })).toBe(true);
  });

  it("tests a field for empty: absent, null and the empty string alike", () => {
    const open = { where: { field: "revokedAt", empty: true } };
    for (const value of [undefined, null, ""]) expect(shown(open, value === undefined ? {} : { revokedAt: value }), String(value)).toBe(true);
    expect(shown(open, { revokedAt: "2026-12-01T00:00:00Z" })).toBe(false);
    expect(shown({ where: { field: "revokedAt", empty: false } }, { revokedAt: "2026-12-01T00:00:00Z" })).toBe(true);
  });

  it("shows by a list of where only what meets every test", () => {
    const live = { where: [{ field: "revokedAt", empty: true }, { field: "expiresAt", after: "now" }] };
    expect(shown(live, { expiresAt: "2026-12-17T00:00:00Z" })).toBe(true);
    expect(shown(live, { expiresAt: "2026-12-17T00:00:00Z", revokedAt: "2026-12-10T00:00:00Z" })).toBe(false);
    expect(shown(live, { expiresAt: "2026-12-15T00:00:00Z" })).toBe(false);
  });

  it("keeps back by a list of unless what meets any test", () => {
    const kept = { unless: [{ field: "status", is: ["archived"] }, { field: "revokedAt", before: "now" }] };
    expect(shown(kept, { status: "live" })).toBe(true);
    expect(shown(kept, { status: "archived" })).toBe(false);
    expect(shown(kept, { status: "live", revokedAt: "2026-12-10T00:00:00Z" })).toBe(false);
    expect(shown(kept, { status: "live", revokedAt: "2026-12-20T00:00:00Z" })).toBe(true);
  });

  it("reads a date against today in the app's zone", () => {
    const soon = { where: { field: "startsOn", before: "today+1d" } };
    // At 12:00 UTC on the 16th it is the 17th in Kiritimati (UTC+14) and still the 16th in Honolulu (UTC−10).
    expect(shown(soon, { startsOn: "2026-12-17" }, { now: NOW, timeZone: "Pacific/Kiritimati" })).toBe(true);
    expect(shown(soon, { startsOn: "2026-12-17" }, { now: NOW, timeZone: "Pacific/Honolulu" })).toBe(false);
    expect(shown(soon, { startsOn: "2026-12-17" }, { now: NOW })).toBe(false);
    expect(shown({ where: { field: "startsOn", after: "today" } }, { startsOn: "2026-12-17" }, { now: NOW })).toBe(true);
    expect(shown({ where: { field: "startsOn", after: "today" } }, { startsOn: "2026-12-16" }, { now: NOW })).toBe(false);
  });

  it("fails closed: no clock, a value that is no time, or an offset it cannot read shows nothing, in where and in unless", () => {
    expect(shown({ where: { field: "expiresAt", after: "now" } }, { expiresAt: "2026-12-17T00:00:00Z" }, {})).toBe(false);
    expect(shown({ unless: { field: "expiresAt", before: "now" } }, { expiresAt: "2026-12-17T00:00:00Z" }, {})).toBe(false);
    expect(shown({ where: { field: "expiresAt", after: "now" } }, { expiresAt: "soon" })).toBe(false);
    expect(shown({ unless: { field: "expiresAt", before: "now" } }, { expiresAt: "soon" })).toBe(false);
    expect(shown({ where: { field: "expiresAt", after: "tomorrow" } }, { expiresAt: "2026-12-17T00:00:00Z" })).toBe(false);
    expect(shown({ where: { field: "status" } as never }, { status: "live" })).toBe(false);
    expect(shown({ unless: { field: "status" } as never }, { status: "live" })).toBe(false);
    // A list with no test in it, as a policy in code may say: nothing to judge, so nothing shown.
    expect(shown({ where: [] }, { status: "live" })).toBe(false);
    expect(shown({ unless: [] }, { status: "live" })).toBe(false);
  });

  it("is judged by a store on its sight clock, never the wall clock read mid-judgment", () => {
    let wall = NOW;
    const store = new Store<AnySchema>({
      schema,
      policy: { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["staff"], kinds: ["grant"], where: { field: "expiresAt", after: "now" } }] },
      sightClock: () => wall,
      snapshot: { nodes: [{ id: "grant:g", kind: "grant", title: "G", expiresAt: "2026-12-16T13:00:00Z" }] as never, edges: [] },
    });
    expect(store.sees(staff, "grant:g")).toBe(true);
    expect(store.nextSightFlip()).toBe(Date.parse("2026-12-16T13:00:00Z"));
    wall = Date.parse("2026-12-16T13:00:00Z");
    expect(store.sees(staff, "grant:g")).toBe(false);
    expect(store.nextSightFlip()).toBeUndefined();
  });
});
