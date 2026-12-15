import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { compileDocumentWithoutCheck } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import { shapeOf, shapeSeenBy } from "../../src/runtime/shape.js";

/**
 * A PLACE SAID FOR A ROLE IS NO PLACE TO ANOTHER SEAT (Graview HQ
 * feature:f-places-and-views-by-role). The hub keeps each app's places in
 * its shape, and every answer that says a shape says it as one seat reads
 * it: a place said for roles the seat holds none of is not among them, so
 * describe, find and route never name it.
 */
const tasks = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../core/tests/document/fixtures/tasks.gdd.json"), "utf8"));
const compiled = compileDocumentWithoutCheck({ ...tasks, views: { ...tasks.views, items: [{ ...tasks.views.items[0], roles: ["owner"] }] } });
if (!compiled.ok) throw new Error("tasks did not compile");

describe("a kept shape's places, as one seat reads them", () => {
  const shape = shapeOf(compiled.app as never);

  it("keeps the roles a place is drawn for", () => {
    expect(shape.places.find((place) => place.as === "the-board")?.roles).toEqual(["owner"]);
  });

  it("names the place to a seat in the role and to no other", () => {
    expect(shapeSeenBy(shape, { kind: "human", id: "p1", roles: ["owner"] }).places.map((place) => place.as)).toContain("the-board");
    expect(shapeSeenBy(shape, { kind: "human", id: "p2", roles: ["viewer"] }).places.map((place) => place.as)).not.toContain("the-board");
  });
});
