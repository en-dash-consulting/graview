import { describe, expect, it } from "vitest";
import type { AppAddress, DescribedApp, Overlap, UniverseDescription } from "@graview/hub/runtime";
import { connectionsOf, connectionsLitBy } from "../../src/lines.js";

/*
 * A LINE SAYS WHAT IT JOINS AND WHY (Graview HQ feature:f-graverse-legible).
 * A line between two apps is drawn only for a reason the hub said under the
 * seat's sight: records that look the same, a relation from one app's kind
 * to the other's, or kinds both keep. Each reason names both apps as the
 * page names them and only kinds the seat sees in each; a pair with no such
 * reason is no line at all.
 */

type Kind = { kind: string; noun?: string; plural?: string; supplied?: boolean };
function app(address: `@${string}/${string}`, name: string, kinds: Kind[], reachesOut: { kind: string; field: string; address: string; kinds: string[] }[] = []): DescribedApp {
  const space = address.slice(1).split("/")[0]!;
  return {
    app: { address: address as AppAddress, name, url: `/${address}/`, space },
    state: "ready",
    host: { kind: "local", checkouts: [] },
    shape: {
      description: "",
      kinds: kinds.map((one) => ({ kind: one.kind, noun: one.noun ?? one.kind, plural: one.plural ?? `${one.kind}s`, dates: [], fields: [], relations: [], supplied: one.supplied ?? false })),
      acts: [],
      reachesOut,
      places: [],
      rooms: false,
      workflows: [],
    } as unknown as DescribedApp["shape"],
  };
}

const OURS = app("@labs/our-fair-deal", "Our Fair Deal", [{ kind: "deal" }, { kind: "party", plural: "parties" }]);
const THEIRS = app("@labs/fair-deal", "Fair Deal", [{ kind: "deal" }, { kind: "party", plural: "parties" }]);
const WEDDING = app("@labs/wedding", "Wedding", [{ kind: "vendor" }], [{ kind: "vendor", field: "venue", address: "@labs/venue-finder", kinds: ["venue"] }]);
const VENUES = app("@labs/venue-finder", "Venue Finder", [{ kind: "venue" }]);
const PLANNER = app("@work/planner", "Planner", [{ kind: "task" }, { kind: "person", plural: "people" }]);
const HQ = app("@graview/hq", "Graview HQ", [{ kind: "task" }, { kind: "person", plural: "people" }]);

const same: Overlap = { apps: [OURS.app.address, THEIRS.app.address], kinds: [{ kind: "deal", fields: ["title", "amount"] }, { kind: "party", fields: ["name", "email"] }], records: "nearly-the-same" };
const kinds: Overlap = { apps: [PLANNER.app.address, HQ.app.address], kinds: [{ kind: "task", fields: ["title", "status"] }, { kind: "person", fields: ["name", "email"] }] };

const universe = (apps: DescribedApp[], overlap: Overlap[] = []): Pick<UniverseDescription, "apps" | "overlap"> => ({ apps, overlap });

describe("a line between two apps", () => {
  it("says two apps hold nearly the same records by their names, never their addresses, and offers to compare them", () => {
    const [line] = connectionsOf(universe([OURS, THEIRS], [same]));
    expect(line).toBeDefined();
    expect(line!.reasons[0]!.said).toBe("Our Fair Deal and Fair Deal hold nearly the same records");
    expect(line!.said).not.toMatch(/@labs/);
    expect(line!.compare).toEqual({ query: "app:@labs/our-fair-deal app:@labs/fair-deal kind:deal", said: "Compare their deals" });
  });

  it("says which kind of one app links to which kind of the other", () => {
    const [line] = connectionsOf(universe([WEDDING, VENUES]));
    expect(line!.reasons.map((one) => one.said)).toEqual(["Vendors in Wedding link to venues in Venue Finder"]);
    expect(line!.reasons[0]!.short).toBe("vendors → venues");
    expect([line!.a, line!.b].sort()).toEqual(["@labs/venue-finder", "@labs/wedding"]);
  });

  it("says the kinds two apps both keep", () => {
    const [line] = connectionsOf(universe([PLANNER, HQ], [kinds]));
    expect(line!.reasons.map((one) => one.said)).toEqual(["Planner and Graview HQ both keep tasks and people"]);
    expect(line!.compare?.query).toBe("app:@work/planner app:@graview/hq kind:task");
  });

  it("is not drawn without a reason: a kind kept in one other app alone, or a link to an app the seat does not reach", () => {
    const one: Overlap = { apps: [PLANNER.app.address, HQ.app.address], kinds: [{ kind: "task", fields: ["title", "status"] }] };
    expect(connectionsOf(universe([PLANNER, HQ], [one]))).toEqual([]);
    expect(connectionsOf(universe([WEDDING]))).toEqual([]);
    // An address that only begins like another app's is no link to it.
    const near = app("@labs/wedding", "Wedding", [{ kind: "vendor" }], [{ kind: "vendor", field: "venue", address: "@labs/venue-finder-old", kinds: ["venue"] }]);
    expect(connectionsOf(universe([near, VENUES]))).toEqual([]);
  });

  it("never names a kind the seat cannot see in either app, and is not drawn when that was its only reason", () => {
    // The seat sees no venues in the venue finder: the link has nothing it may say, so no line.
    const unseen = app("@labs/venue-finder", "Venue Finder", [{ kind: "hall" }]);
    expect(connectionsOf(universe([WEDDING, unseen]))).toEqual([]);
    // Nor through a kind it does not see in the app the link starts from.
    const blind = app("@labs/wedding", "Wedding", [{ kind: "guest" }], [{ kind: "vendor", field: "venue", address: "@labs/venue-finder", kinds: ["venue"] }]);
    expect(connectionsOf(universe([blind, VENUES]))).toEqual([]);
    // Kinds an overlap names that a shape no longer shows are left out of what is said.
    const trimmed = app("@labs/fair-deal", "Fair Deal", [{ kind: "deal" }]);
    const [line] = connectionsOf(universe([OURS, trimmed], [same]));
    expect(line!.said).not.toMatch(/part/);
    // An app the seat holds no seat in shows no shape: nothing of it is said, and no line is drawn to it.
    const dark: DescribedApp = { ...VENUES, shape: undefined, refused: "No seat." } as DescribedApp;
    expect(connectionsOf(universe([WEDDING, dark]))).toEqual([]);
  });

  it("says records look the same only of a kind the seat sees in both apps, whatever its letters' case", () => {
    const hidden = app("@labs/fair-deal", "Fair Deal", [{ kind: "note" }]);
    expect(connectionsOf(universe([OURS, hidden], [same]))).toEqual([]);
    const shouted = app("@labs/fair-deal", "Fair Deal", [{ kind: "Deal" }]);
    expect(connectionsOf(universe([OURS, shouted], [same]))[0]?.reasons.map((one) => one.about)).toEqual(["same-records"]);
  });

  it("names apps as the page shows them, by folder when a person chose that", () => {
    const names = new Map([[OURS.app.address, "ofd-checkout"]]);
    const [line] = connectionsOf(universe([OURS, THEIRS], [same]), names);
    expect(line!.reasons[0]!.said).toBe("ofd-checkout and Fair Deal hold nearly the same records");
  });

  it("is lit by a place to start naming both its ends", () => {
    const lines = connectionsOf(universe([OURS, THEIRS, PLANNER, HQ], [same, kinds]));
    expect(connectionsLitBy(lines, [OURS.app.address, THEIRS.app.address]).map((one) => one.key)).toEqual([lines.find((one) => one.a === OURS.app.address || one.b === OURS.app.address)!.key]);
    expect(connectionsLitBy(lines, [OURS.app.address])).toEqual([]);
  });
});
