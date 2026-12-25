import { describe, expect, it } from "vitest";
import { actedInMemory, actedThroughPort, actsOnASeenRecord, DISTANT, distanceStores, holdsASeenRecordToItsSeq, refusesAnUnseenRecord, stepKind } from "../packages/core/src/storage/conformance-acts.js";

/*
 * AN ACT ON A RECORD SEEN AT A DISTANCE (Graview HQ
 * feature:f-port-acts-on-records-seen-by-follows): a seat may act on a
 * record it sees only because the record `follows` another, or is
 * `reachedFrom` one, however many records lie between it and the one the
 * seat sees by itself. The port's working set holds the records an act
 * names and one hop of their links; what lies further is read and the act
 * run again. Through the port the act is allowed or refused as in memory,
 * in the same words, at every distance, and a record the seat may not see
 * is refused as an id nobody holds is. The storage conformance suite runs
 * the same app over a host's own port.
 */

describe("through a port, a seat acts on a record it sees by follows or reachedFrom as in memory", () => {
  for (const { kind, by, hops } of DISTANT)
    it(`renames a ${kind} the seat sees by ${by}, ${hops} record${hops === 1 ? "" : "s"} away from one it sees by itself`, () => {
      expect(actsOnASeenRecord(distanceStores(), kind)).toBeUndefined();
    });
});

describe("through a port, a record the seat may not see is refused at every distance, as an id nobody holds is", () => {
  for (const { kind, hops } of DISTANT)
    it(`refuses renaming a ${kind} ${hops} record${hops === 1 ? "" : "s"} below one the seat may not see, in the words it refuses an id nobody holds`, () => {
      expect(refusesAnUnseenRecord(distanceStores(), kind)).toBeUndefined();
    });
});

describe("through a port, an act asked with ifUnchangedSince on a record seen at a distance", () => {
  for (const { kind, hops } of DISTANT)
    it(`refuses renaming a ${kind} ${hops} record${hops === 1 ? "" : "s"} away that changed after the seq asked, and allows it asked with the head`, () => {
      expect(holdsASeenRecordToItsSeq(distanceStores(), kind)).toBeUndefined();
    });
});

describe("through a port, a chain longer than an act's runs", () => {
  it("refuses a record seen past the last run in the words an id nobody holds is refused, and one the seat may not see alike", () => {
    const stores = distanceStores(undefined, 70);
    const far = `rename-${stepKind(70)}`;
    const nobody = actedThroughPort(stores, far, { id: "step70_nobody", title: "taken" });
    expect(nobody).toMatch(/^MissingRecordError/);
    expect(actedInMemory(stores, far, { id: "step70_seen", title: "far" })).toBe("ok");
    expect(actedThroughPort(stores, far, { id: "step70_seen", title: "far" })).toBe(nobody);
    expect(actedThroughPort(stores, far, { id: "step70_hidden", title: "taken" })).toBe(nobody);
    expect(actedThroughPort(stores, far, { id: "step70_hidden", title: "taken" }, undefined, 0)).toBe(actedThroughPort(stores, far, { id: "step70_nobody", title: "taken" }, undefined, 0));
    expect(actedThroughPort(stores, `rename-${stepKind(55)}`, { id: "step55_seen", title: "near enough" })).toBe("ok");
  });
});
