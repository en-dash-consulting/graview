import { describe, expect, it } from "vitest";
import { suggestions } from "@graview/core/tidying";
import { GRAVERSE_DOCUMENT, applyPlan, keptIn, planChange, undoPlanPart, type KeptPlan } from "../../src/runtime/graverse.js";
import { isRefused, type AppAddress, type Refused } from "../../src/runtime/types.js";
import { held, host, seatOf, type HeldApp } from "../support/universe.js";

/*
 * A PLAN CHANGES SEVERAL APPS AS ONE PIECE OF WORK, APP BY APP (Graview HQ
 * feature:f-graverse-app-and-plans). It cannot be all or nothing — each app
 * is its own store — so it is kept as a plan record in the Graverse app, its
 * parts previewed first (nothing changes), then applied in order, each app's
 * part one change there as an ordinary act said as the plan. A part refused
 * stops it, marked failed in that app's words, the parts after it pending;
 * applied again it resumes there and never runs a done part twice. Each
 * done part keeps the batch it made, so one app's part is taken back alone,
 * and a part a later change there rests on is refused in that app's words.
 */

const GRAVERSE: AppAddress = "@me/graverse";
const KITCHEN: AppAddress = "@home/kitchen";
const ROSTER: AppAddress = "@club/roster";
const PANTRY: AppAddress = "@home/pantry";

const one = (name: string, kind: string, fields: Record<string, unknown>) => ({
  format: "graview-document",
  formatVersion: 1,
  name,
  kinds: { [kind]: { label: "{name}", fields: { name: { type: "string", required: true }, ...fields } } },
  acts: { [`add-${kind}`]: { title: `Add a ${kind}`, creates: kind } },
});

function universe(extra: { pantry?: Partial<HeldApp> } = {}) {
  const apply = { mayChange: () => "apply" as const };
  const graverse = held(GRAVERSE, GRAVERSE_DOCUMENT as Record<string, unknown>, { nodes: [], edges: [] }, apply);
  const kitchen = held(KITCHEN, one("Kitchen", "recipe", { course: { type: "string" } }), { nodes: [{ id: "pie", kind: "recipe", name: "Pumpkin pie", course: "dessert" }], edges: [] }, apply);
  const roster = held(ROSTER, one("Roster", "player", { team: { type: "string" } }), { nodes: [{ id: "ada", kind: "player", name: "Ada", team: "blue" }], edges: [] }, apply);
  const pantry = held(PANTRY, one("Pantry", "item", { stock: { type: "integer" } }), { nodes: [{ id: "flour", kind: "item", name: "Flour", stock: 1 }], edges: [] }, { ...apply, ...extra.pantry });
  return { hub: host([graverse, kitchen, roster, pantry], { lookup: true, graverse: GRAVERSE }), graverse, kitchen, roster, pantry };
}

const ok = <T>(value: T | Refused): T => {
  if (isRefused(value)) throw new Error(`refused: ${value.refused}`);
  return value;
};
const field = (app: HeldApp, id: string, key: string) => (app.store.graph.getNode(id) as unknown as Record<string, unknown> | undefined)?.[key];
const statuses = (plan: KeptPlan) => plan.parts.map((part) => [part.app, part.status]);

/** A bake sale: the pie a fundraiser, Ada's team the bakers, the pantry's flour stocked — one change in each of three apps. */
const BAKE_SALE = {
  title: "Get ready for the bake sale",
  parts: [
    { app: KITCHEN, acts: [{ act: "edit-recipe", args: { id: "pie", course: "fundraiser" } }] },
    { app: ROSTER, acts: [{ act: "edit-player", args: { id: "ada", team: "bakers" } }, { act: "edit-player", args: { id: "zed", team: "bakers" } }] },
    { app: PANTRY, acts: [{ act: "edit-item", args: { id: "flour", stock: 5 } }] },
  ],
};

describe("a plan is kept, and previewed in each app before anything changes", () => {
  it("keeps a plan record with one part per app, says what each would do or why it would be refused, and changes no app", async () => {
    const { hub, kitchen, roster, pantry, graverse } = universe();
    const logs = [kitchen, roster, pantry].map((app) => app.store.log.length);
    const planned = ok(await planChange(hub, seatOf(), BAKE_SALE));
    expect(planned.plan.status).toBe("draft");
    expect(planned.plan.parts.map((part) => [part.app, part.status, part.said])).toEqual([
      [KITCHEN, "pending", "would change 1 record"],
      [ROSTER, "pending", "would be refused: “Change the player” names a record that is not there."],
      [PANTRY, "pending", "would change 1 record"],
    ]);
    expect(planned.said).toMatch(/^Planned “Get ready for the bake sale”: 3 parts, one per app, applied in order\..* 1 part would not run as it stands\. Nothing has changed yet: apply_plan applies it\.$/);
    expect([kitchen, roster, pantry].map((app) => app.store.log.length)).toEqual(logs);
    expect(graverse.store.graph.nodesOfKind("plan-part" as never)).toHaveLength(3);
    expect(ok(await keptIn(hub, seatOf())).plans).toEqual([expect.objectContaining({ id: planned.plan.id, status: "draft", parts: expect.arrayContaining([expect.objectContaining({ app: ROSTER, acts: BAKE_SALE.parts[1]!.acts })]) })]);
  });
});

describe("a plan is applied app by app", () => {
  it("stops at the part an app refuses, marked failed in that app's words, what landed before it kept and the rest pending", async () => {
    const { hub, kitchen, roster, pantry } = universe();
    const { plan } = ok(await planChange(hub, seatOf(), BAKE_SALE));
    const applied = ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    expect(statuses(applied.plan)).toEqual([[KITCHEN, "done"], [ROSTER, "failed"], [PANTRY, "pending"]]);
    expect(applied.plan.status).toBe("partly");
    expect(applied.plan.parts[1]!.said).toBe("“Change the player” names a record that is not there.");
    expect(field(kitchen, "pie", "course")).toBe("fundraiser");
    // The roster's part is one change there, all or none: Ada's team is not changed without Zed's.
    expect(field(roster, "ada", "team")).toBe("blue");
    expect(field(pantry, "flour", "stock")).toBe(1);
    expect(applied.said).toMatch(/^“Get ready for the bake sale” is partly applied: 1 part done \(1 act in Kitchen\); 2 acts in Roster failed: .*; 1 part still to apply\.$/);
    // Kept in the Graverse app as it stands, so a reading later says the same.
    expect(statuses(ok(await keptIn(hub, seatOf())).plans[0]!)).toEqual(statuses(applied.plan));
  });

  it("lands each part as an ordinary act of its app, said as the plan on behalf of the person, in one batch kept as its undo", async () => {
    const { hub, kitchen } = universe();
    const { plan } = ok(await planChange(hub, seatOf(), BAKE_SALE));
    const applied = ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    const op = kitchen.store.log.all().at(-1)!;
    expect(op.author).toMatchObject({ kind: "system", id: `${plan.id}@graverse`, name: "Plan “Get ready for the bake sale” in the Graverse", onBehalfOf: { id: "person:ada" } });
    expect(op.lineage).toMatchObject({ basis: "Plan “Get ready for the bake sale”", run: plan.id });
    expect(applied.plan.parts[0]!.undo).toEqual([op.batch]);
  });

  it("resumes at the part that failed once its cause is gone, never running a done part twice", async () => {
    const { hub, kitchen, roster, pantry } = universe();
    const { plan } = ok(await planChange(hub, seatOf(), BAKE_SALE));
    ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    const kitchenOps = kitchen.store.log.length;
    roster.store.applyPrimitives([{ op: "add-node", node: { id: "zed", kind: "player", name: "Zed" } } as never]);
    const resumed = ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    expect(statuses(resumed.plan)).toEqual([[KITCHEN, "done"], [ROSTER, "done"], [PANTRY, "done"]]);
    expect(resumed.plan.status).toBe("done");
    expect([field(roster, "ada", "team"), field(roster, "zed", "team"), field(pantry, "flour", "stock")]).toEqual(["bakers", "bakers", 5]);
    expect(kitchen.store.log.length).toBe(kitchenOps);
    expect(ok(await applyPlan(hub, seatOf(), { plan: "get ready for the bake sale" })).said).toMatch(/Nothing is left to apply\.$/);
  });

  it("puts a part the person may only suggest in that app's Suggested tray, marked suggested", async () => {
    const { hub, pantry } = universe({ pantry: { mayChange: () => "suggest" } });
    const { plan } = ok(await planChange(hub, seatOf(), { title: "Stock up", parts: [{ app: PANTRY, acts: [{ act: "edit-item", args: { id: "flour", stock: 9 } }] }] }));
    const applied = ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    expect(statuses(applied.plan)).toEqual([[PANTRY, "suggested"]]);
    expect(field(pantry, "flour", "stock")).toBe(1);
    expect(suggestions(pantry.store)).toHaveLength(1);
  });
});

describe("one app's part of a plan is taken back alone", () => {
  it("undoes that app's part by the batch it made there, and leaves the other apps' parts standing", async () => {
    const { hub, kitchen, roster, pantry } = universe();
    roster.store.applyPrimitives([{ op: "add-node", node: { id: "zed", kind: "player", name: "Zed" } } as never]);
    const { plan } = ok(await planChange(hub, seatOf(), BAKE_SALE));
    ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    const undone = ok(await undoPlanPart(hub, seatOf(), { plan: plan.id, part: ROSTER }));
    expect(statuses(undone.plan)).toEqual([[KITCHEN, "done"], [ROSTER, "undone"], [PANTRY, "done"]]);
    expect(undone.plan.status).toBe("partly");
    expect([field(roster, "ada", "team"), field(roster, "zed", "team")]).toEqual(["blue", undefined]);
    expect([field(kitchen, "pie", "course"), field(pantry, "flour", "stock")]).toEqual(["fundraiser", 5]);
    expect(roster.store.log.all().at(-1)!.author).toMatchObject({ name: "Plan “Get ready for the bake sale” in the Graverse" });
    // A part taken back on purpose stays taken back: applying the plan again does not put it back.
    expect(statuses(ok(await applyPlan(hub, seatOf(), { plan: plan.id })).plan)).toEqual(statuses(undone.plan));
  });

  it("refuses, in that app's words, a part a later change there rests on, and keeps it done", async () => {
    const { hub, pantry } = universe();
    const { plan } = ok(await planChange(hub, seatOf(), { title: "Stock up", parts: [{ app: PANTRY, acts: [{ act: "edit-item", args: { id: "flour", stock: 9 } }] }] }));
    ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    pantry.store.apply({ name: "edit-item", args: { id: "flour", stock: 3 } });
    const tried = ok(await undoPlanPart(hub, seatOf(), { plan: plan.id, part: PANTRY }));
    expect(statuses(tried.plan)).toEqual([[PANTRY, "done"]]);
    expect(tried.said).toMatch(/1 act in Pantry could not be taken back: /);
    expect(field(pantry, "flour", "stock")).toBe(3);
  });

  it("takes back every part that landed, the last first, when no part is named", async () => {
    const { hub, kitchen, roster, pantry } = universe();
    roster.store.applyPrimitives([{ op: "add-node", node: { id: "zed", kind: "player", name: "Zed" } } as never]);
    const { plan } = ok(await planChange(hub, seatOf(), BAKE_SALE));
    ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    const undone = ok(await undoPlanPart(hub, seatOf(), { plan: plan.id }));
    expect(undone.plan.status).toBe("undone");
    expect([field(kitchen, "pie", "course"), field(roster, "ada", "team"), field(pantry, "flour", "stock")]).toEqual(["dessert", "blue", 1]);
  });
});
