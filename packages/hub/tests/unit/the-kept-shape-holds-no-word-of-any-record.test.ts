import { describe, expect, it } from "vitest";
import { shapeOf, shapeRead, SHAPE } from "../../src/runtime/shape.js";
import { held } from "../support/universe.js";

/*
 * THE KEPT SHAPE HOLDS NO WORD OF ANY RECORD (Graview HQ
 * feature:f-universe-catalog-and-find). A host keeps one shape per app and
 * hands it to every seat; were a record's text in it, a seat would read what
 * its sight keeps. Seeded canary text, in every field and label, never appears.
 */

const CANARY = "zqxcanary";
const app = {
  format: "graview-document",
  formatVersion: 1,
  name: "Pricing",
  description: "Quotes for fences.",
  purpose: { for: "The sales team", jobs: [{ name: "open-quotes", ask: "Which quotes are still open?", kind: "quote" }] },
  kinds: {
    quote: { noun: "quote", plural: "quotes", label: "{name}", fields: { name: { type: "string", required: true }, price: { type: "number" }, notes: { type: "text" }, due: { type: "date" }, status: { type: "enum", options: ["open", "won"] } } },
  },
  acts: { "add-quote": { title: "Add a quote", creates: "quote" } },
};

describe("the kept shape", () => {
  it("holds no word of any record", () => {
    const one = held("@neumo/pricing", app, { nodes: [{ id: `quote:${CANARY}`, kind: "quote", name: `${CANARY} fence`, notes: `${CANARY} notes`, price: 987654321, due: "2031-01-02", status: "won" }], edges: [] });
    const said = JSON.stringify(shapeOf(one.app, { document: JSON.stringify(app) }));
    expect(said).not.toContain(CANARY);
    expect(said).not.toContain("987654321");
    expect(said).not.toContain("2031");
  });

  it("says the declaration's words: kinds, fields with their types and choices, dates, acts, about, and the framework that built it", () => {
    const shape = shapeOf(held("@neumo/pricing", app, { nodes: [], edges: [] }).app, { document: JSON.stringify(app), declared: "v7" });
    expect(shape.shape).toBe(SHAPE);
    expect(shape.declared).toBe("v7");
    expect(shape.about).toBe("Quotes for fences. The sales team Which quotes are still open?");
    const quote = shape.kinds.find((k) => k.kind === "quote")!;
    expect(quote).toMatchObject({ noun: "quote", plural: "quotes", dates: ["due"], supplied: false });
    expect(quote.fields.find((f) => f.key === "status")).toEqual({ key: "status", reading: "Status", type: "choice", choices: ["open", "won"], searchable: true });
    expect(shape.acts.map((a) => a.name)).toContain("add-quote");
    expect(shape.declaredAddress).toBeNull();
    expect(shapeRead(JSON.stringify(shape))).toEqual(shape);
    expect(shapeRead(JSON.stringify({ ...shape, shape: 1 }))).toBeNull();
  });
});
