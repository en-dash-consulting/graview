import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { GraviewDocument } from "../../src/document/index.js";
import { compileDocument } from "../../src/check.js";
import type { AnySchema, GraviewApp } from "../../src/index.js";
import { columnReach } from "../../src/describe.js";

/*
 * A BOARD'S COLUMN REACH IS READ ONCE FOR ITS ACTS (HQ
 * feature:f-large-app-lists-and-views-quick). A status board asked which
 * acts reach which column once for every card on every draw, sifting every
 * act of the app each time: on a board of a thousand cards, a good part of
 * what opening it cost a phone. What it says depends only on the schema,
 * the acts and the columns, so it is kept for them, and read again for
 * other acts or other columns.
 */
const vendors = JSON.parse(readFileSync(new URL("./fixtures/vendor-steps.gdd.json", import.meta.url), "utf8")) as GraviewDocument;
const compiled = compileDocument(vendors, { today: () => "2026-10-06" });
if (!compiled.ok) throw new Error("the document compiles");
const app = compiled.app as GraviewApp<AnySchema>;
const acts = app.mutations ?? [];

describe("a board's column reach is read once for its acts", () => {
  it("asked again with the same acts, in a new list, is the answer it gave", () => {
    const first = columnReach(app.schema, [...acts], "vendor", "status");
    expect(first.length).toBeGreaterThan(0);
    expect(columnReach(app.schema, [...acts], "vendor", "status")).toBe(first);
  });

  it("asked with other acts, or other columns, is read again and says what they reach", () => {
    const first = columnReach(app.schema, acts, "vendor", "status");
    // As many acts, one of them another: booking renamed.
    const other = acts.map((act) => (act.name === "book" ? { ...act, name: "book-now" } : act));
    const again = columnReach(app.schema, other, "vendor", "status");
    expect(again).not.toBe(first);
    expect(again.find((column) => column.value === "booked")?.acts.map((act) => act.name)).toEqual(["book-now"]);
    expect(first.find((column) => column.value === "booked")?.acts.map((act) => act.name)).toContain("book");
    const columns = first.slice(0, 1).map((column) => ({ value: column.value, label: column.label }));
    expect(columnReach(app.schema, acts, "vendor", "status", columns as never)).toHaveLength(1);
  });
});
