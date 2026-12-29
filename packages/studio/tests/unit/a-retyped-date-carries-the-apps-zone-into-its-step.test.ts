import { createSchema, defineApp, defineNode } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { declarationToGraph, migrationBetween, migrationSteps, sourceChanges } from "../../src/index.js";

/*
 * A FIELD THE STUDIO RETYPES INTO A DATE CARRIES THE APP'S ZONE INTO ITS
 * STEP. The step is what runs when a stored graph opens on the new
 * declaration, wherever that is; carrying `brand.timeZone`, it reads a
 * value written with no zone on the app's wall, as `planMigration` did
 * when the change was previewed.
 */
const event = defineNode("event", { fields: z.object({ label: z.string(), at: z.string().optional() }) });
const app = (timeZone?: string) => defineApp({ name: "dinners", schema: createSchema([event]), mutations: [], version: 1, ...(timeZone ? { brand: { name: "Dinners", timeZone } as never } : {}) });

const retyped = (base: ReturnType<typeof app>, type: string) => {
  const seed = declarationToGraph(base);
  return { seed, after: { ...seed, nodes: seed.nodes.map((node) => (node.id === "field:event.at" ? { ...node, type } : node)) } };
};

describe("a retyped date carries the app's zone into its step", () => {
  it("a field made a date and time carries the zone the app declares", () => {
    const base = app("Pacific/Auckland");
    const { seed, after } = retyped(base, "datetime");
    const step = { what: "coerce-field", kind: "event", field: "at", from: "string", to: { type: "datetime" }, timeZone: "Pacific/Auckland" };
    expect(migrationSteps(seed, after, { timeZone: "Pacific/Auckland" })).toEqual([step]);
    const migration = migrationBetween(base, after);
    expect(migration!.apply({ nodes: [{ id: "event:a", kind: "event", label: "Dinner", at: "2026-12-28 10:00" }], edges: [] } as never)).toContainEqual(
      expect.objectContaining({ op: "patch-node", after: { at: "2026-12-27T21:00:00.000Z" } }),
    );
    expect(JSON.stringify(sourceChanges(seed, after, base))).toContain('timeZone: \\"Pacific/Auckland\\"');
  });

  it("an app that declares no zone, or a field made no date, carries none", () => {
    const { seed, after } = retyped(app(), "datetime");
    expect(migrationSteps(seed, after)).toEqual([{ what: "coerce-field", kind: "event", field: "at", from: "string", to: { type: "datetime" } }]);
    const number = retyped(app("Pacific/Auckland"), "number");
    expect(migrationSteps(number.seed, number.after, { timeZone: "Pacific/Auckland" })[0]).not.toHaveProperty("timeZone");
  });
});
