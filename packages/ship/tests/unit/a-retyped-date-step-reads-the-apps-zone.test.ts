import { afterEach, describe, expect, it } from "vitest";
import { coerce } from "@graview/core/document";
import { primitivesForSteps, type MigrationStep } from "../../src/index.js";
import { applyToSnapshot } from "../../src/snapshot.js";

/*
 * A FIELD RETYPED INTO A DATE AND TIME BY A STEP READS THE APP'S ZONE. A
 * change planned for an app on Auckland's clock read "2026-12-28 10:00" as
 * ten there (`planMigration`); the step the studio wrote for the same
 * change read it as ten in UTC, so the graph the step migrated was not the
 * one the plan previewed. The step carries the zone the change was planned
 * in, and reads the same on every machine.
 */

const ZONES = ["UTC", "Pacific/Auckland", "America/Los_Angeles"] as const;
const was = process.env.TZ;
afterEach(() => {
  if (was === undefined) delete process.env.TZ;
  else process.env.TZ = was;
});
const inEveryZone = <T>(read: () => T): T[] =>
  ZONES.map((zone) => {
    process.env.TZ = zone;
    return read();
  });

const stored = { nodes: [{ id: "event:a", kind: "event", label: "Dinner", at: "2026-12-28 10:00" }], edges: [] };
const migrated = (step: MigrationStep) => applyToSnapshot(stored, primitivesForSteps([step], stored)).nodes[0]!["at"];

describe("a retyped date step reads the app's zone", () => {
  it("a value with no zone is read on the wall of the zone the step carries, as the plan read it, on every machine", () => {
    const step: MigrationStep = { what: "coerce-field", kind: "event", field: "at", from: "string", to: { type: "datetime" }, timeZone: "Pacific/Auckland" };
    const planned = coerce("2026-12-28 10:00", "string", { type: "datetime" }, "Pacific/Auckland");
    expect(planned).toBe("2026-12-27T21:00:00.000Z");
    expect(inEveryZone(() => migrated(step))).toEqual([planned, planned, planned]);
  });

  it("a step that carries no zone reads UTC's wall", () => {
    const step: MigrationStep = { what: "coerce-field", kind: "event", field: "at", from: "string", to: { type: "datetime" } };
    expect(inEveryZone(() => migrated(step))).toEqual(["2026-12-28T10:00:00.000Z", "2026-12-28T10:00:00.000Z", "2026-12-28T10:00:00.000Z"]);
  });
});
