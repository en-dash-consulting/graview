import { describe, expect, it } from "vitest";
import { linkedKeyOf } from "@graview/core";
import { GRAVERSE_DOCUMENT, applyPlan, bookmarkRecord, keptIn, planBulkEdit, planMerge, planMove, undoPlanPart } from "../../src/runtime/graverse.js";
import { isRefused, type AppAddress, type Refused } from "../../src/runtime/types.js";
import { held, host, seatOf, type HeldApp } from "../support/universe.js";

/*
 * CLEANUP AND MOVES ACROSS APPS (Graview HQ feature:f-graverse-app-and-plans):
 * merging duplicates, editing many records at once, and moving records of a
 * kind from one app to another are each a plan, every change landing as an
 * ordinary act in the app that owns the record — core's derived acts
 * (`merge-<kind>`, `edit-<kind>`, `archive-<kind>`) and the app's own act
 * that makes the kind — so each is judged, logged and undone there like any
 * other. A move keeps each record's identity: the same kind and id in the
 * other app, set aside (never removed) where it was, and what the Graverse
 * keeps of it pointed at its new place.
 */

const GRAVERSE: AppAddress = "@me/graverse";
const KITCHEN: AppAddress = "@home/kitchen";
const COOKBOOK: AppAddress = "@home/cookbook";

const recipes = (name: string, extra: Record<string, unknown> = {}) => ({
  format: "graview-document",
  formatVersion: 1,
  name,
  kinds: {
    recipe: { label: "{title}", fields: { title: { type: "string", required: true }, course: { type: "string" }, ...extra }, edges: { uses: { to: ["ingredient"], cardinality: "many" } } },
    ingredient: { label: "{name}", fields: { name: { type: "string", required: true } } },
  },
  acts: { "add-recipe": { title: "Add a recipe", creates: "recipe" }, "add-ingredient": { title: "Add an ingredient", creates: "ingredient" } },
});

const SOUP = { id: "recipe:soup", kind: "recipe", title: "Pumpkin soup", course: "starter" };
const PIE = { id: "recipe:pie", kind: "recipe", title: "Pumpkin pie", course: "dessert" };
const PIE_AGAIN = { id: "recipe:pie-2", kind: "recipe", title: "Pumpkin pie", course: "dessert" };
const FLOUR = { id: "ingredient:flour", kind: "ingredient", name: "Flour" };

function universe() {
  const apply = { mayChange: () => "apply" as const };
  const graverse = held(GRAVERSE, GRAVERSE_DOCUMENT as Record<string, unknown>, { nodes: [], edges: [] }, apply);
  const kitchen = held(KITCHEN, recipes("Kitchen"), { nodes: [SOUP, PIE, PIE_AGAIN, FLOUR], edges: [{ kind: "uses", from: "recipe:pie-2", to: "ingredient:flour" }] }, apply);
  const cookbook = held(COOKBOOK, recipes("Cookbook", { serves: { type: "integer" } }), { nodes: [], edges: [] }, apply);
  const notes = held("@home/notes", { format: "graview-document", formatVersion: 1, name: "Notes", kinds: { note: { label: "{title}", fields: { title: { type: "string", required: true } } } } }, { nodes: [], edges: [] }, apply);
  return { hub: host([graverse, kitchen, cookbook, notes], { lookup: true, graverse: GRAVERSE }), graverse, kitchen, cookbook };
}

const ok = <T>(value: T | Refused): T => {
  if (isRefused(value)) throw new Error(`refused: ${value.refused}`);
  return value;
};
const node = (app: HeldApp, id: string) => app.store.graph.getNode(id) as unknown as Record<string, unknown> | undefined;

describe("duplicates are merged in the app that owns them", () => {
  it("merges each into the one kept, which takes their links, the duplicate archived there, never lost; and is taken back", async () => {
    const { hub, kitchen } = universe();
    const { plan } = ok(await planMerge(hub, seatOf(), { app: KITCHEN, kind: "recipe", keep: "recipe:pie", drop: ["recipe:pie-2"] }));
    expect(plan.parts.map((part) => part.acts)).toEqual([[{ act: "merge-recipe", args: { id: "recipe:pie-2", into: "recipe:pie" } }]]);
    ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    expect(kitchen.store.graph.isArchived("recipe:pie-2")).toBe(true);
    expect(kitchen.store.snapshot().edges.filter((edge) => edge.from === "recipe:pie")).toEqual([expect.objectContaining({ kind: "uses", to: "ingredient:flour" })]);
    ok(await undoPlanPart(hub, seatOf(), { plan: plan.id, part: KITCHEN }));
    expect(kitchen.store.graph.isArchived("recipe:pie-2")).toBe(false);
  });
});

describe("many records are edited at once in their app", () => {
  it("sets the same fields on each, as one change there", async () => {
    const { hub, kitchen } = universe();
    const { plan } = ok(await planBulkEdit(hub, seatOf(), { app: KITCHEN, kind: "recipe", records: ["recipe:soup", "recipe:pie"], set: { course: "autumn" } }));
    const applied = ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    expect([node(kitchen, "recipe:soup")!["course"], node(kitchen, "recipe:pie")!["course"]]).toEqual(["autumn", "autumn"]);
    expect(applied.plan.parts[0]!.undo).toHaveLength(1);
  });
});

describe("records move to another app keeping their identity", () => {
  it("makes each in the other app under the same kind and id, sets it aside where it was, and points the Graverse's bookmarks at its new place", async () => {
    const { hub, kitchen, cookbook } = universe();
    const from = linkedKeyOf({ address: KITCHEN, kind: "recipe", id: "recipe:soup" });
    ok(await bookmarkRecord(hub, seatOf(), { record: from }));
    const planned = ok(await planMove(hub, seatOf(), { from: KITCHEN, to: COOKBOOK, kind: "recipe", records: ["recipe:soup"] }));
    expect(planned.plan.title).toBe("Move 1 recipe from Kitchen to Cookbook");
    expect(planned.plan.parts.map((part) => [part.app, part.title])).toEqual([
      [COOKBOOK, "Make 1 recipe in Cookbook"],
      [KITCHEN, "Set 1 recipe aside in Kitchen"],
      [GRAVERSE, "Point 1 bookmark or link at Cookbook"],
    ]);
    const applied = ok(await applyPlan(hub, seatOf(), { plan: planned.plan.id }));
    expect(applied.plan.status).toBe("done");
    expect(node(cookbook, "recipe:soup")).toMatchObject({ id: "recipe:soup", kind: "recipe", title: "Pumpkin soup", course: "starter" });
    expect(kitchen.store.graph.isArchived("recipe:soup")).toBe(true);
    const kept = ok(await keptIn(hub, seatOf()));
    expect(kept.bookmarks[0]!.record).toMatchObject({ ref: linkedKeyOf({ address: COOKBOOK, kind: "recipe", id: "recipe:soup" }), state: "there", app: "Cookbook" });
  });

  it("moves every record of the kind the person sees when none is named, and each app's part is taken back alone", async () => {
    const { hub, kitchen, cookbook } = universe();
    const { plan } = ok(await planMove(hub, seatOf(), { from: KITCHEN, to: COOKBOOK, kind: "recipe" }));
    ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    expect(cookbook.store.graph.nodesOfKind("recipe" as never).map((one: { id: string }) => one.id).sort()).toEqual(["recipe:pie", "recipe:pie-2", "recipe:soup"]);
    ok(await undoPlanPart(hub, seatOf(), { plan: plan.id, part: KITCHEN }));
    expect(["recipe:soup", "recipe:pie"].map((id) => kitchen.store.graph.isArchived(id))).toEqual([false, false]);
    expect(cookbook.store.graph.nodesOfKind("recipe" as never)).toHaveLength(3);
  });

  it("is refused for a kind the other app does not declare, or a record the person cannot see, before anything is planned", async () => {
    const { hub, graverse } = universe();
    expect(await planMove(hub, seatOf(), { from: KITCHEN, to: "@home/notes", kind: "recipe" })).toEqual({ refused: "Notes keeps no recipe: add the kind to its declaration first (propose_change, or the studio), then move its records." });
    expect(await planMove(hub, seatOf(), { from: KITCHEN, to: COOKBOOK, kind: "recipe", records: ["recipe:nope"] })).toEqual({ refused: "There is no recipe recipe:nope in Kitchen that you can see." });
    expect(graverse.store.graph.nodesOfKind("plan" as never)).toHaveLength(0);
  });
});
