import { Store, type AnySchema } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { formFields } from "@graview/core/forms";
import { mutationToolSchema } from "@graview/core/json-schema";
import { describe, expect, it } from "vitest";
import { deriveAffordances } from "../../src/index.js";

/*
 * A QUICK ADD ASKS NO LINK IT MAY MAKE (Graview HQ
 * feature:f-add-acts-take-links). An act that makes a record takes each
 * to-one relation of its kind as an optional argument, so one act can add a
 * vendor and file it. Asked of a person, that was a step more on every
 * quick add from a menu or the bar ("Add a task in Doing" stopped to ask who
 * does it, with a Skip). The affordance asks only what the act needs; the
 * full form and an agent's tool still take the link.
 */
const compiled = compileDocument({
  format: "graview-document",
  formatVersion: 2,
  name: "Wedding vendors",
  kinds: {
    category: { noun: "category", plural: "categories", fields: { name: { type: "string", required: true } } },
    vendor: {
      noun: "vendor",
      plural: "vendors",
      fields: { name: { type: "string", required: true } },
      edges: { category: { to: ["category"], cardinality: "one", description: "The category it is in" } },
    },
  },
  acts: {
    "add-category": { title: "Add a category", creates: "category" },
    "add-vendor": { title: "Add a vendor", creates: "vendor" },
  },
});
if (!compiled.ok) throw new Error(compiled.findings.map((one) => one.message).join("; "));
const app = compiled.app;
const add = app.mutations!.find((one) => one.name === "add-vendor")!;

describe("an add act that may link what it makes", () => {
  it("is offered on its kind asking its name, and not the category it may be linked to", () => {
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, snapshot: { nodes: [{ id: "c1", kind: "category", name: "Flowers" }], edges: [] } as never });
    const offered = deriveAffordances(store, [], { kindSelection: ["vendor"] }).affordances.find((one) => one.mutation === "add-vendor");
    expect(offered).toBeDefined();
    expect(offered!.open.map((parameter) => parameter.name)).not.toContain("category");
  });

  it("still takes the category in its full form and in an agent's tool", () => {
    expect(formFields(add.input).map((field) => field.name)).toContain("category");
    expect(Object.keys(mutationToolSchema(add as never).inputSchema.properties as object)).toContain("category");
  });
});
