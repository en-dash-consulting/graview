import { describe, expect, it } from "vitest";
import type { Principal } from "@graview/core";
import { suggestions } from "@graview/core/tidying";
import { actInApp } from "../../src/runtime/far.js";
import { GRAVERSE_DOCUMENT, applyPlan, bookmarkRecord, keptIn, linkRecords, partKey, planChange, runSavedSearch, saveSearch, undoPlanPart, type KeptPlan } from "../../src/runtime/graverse.js";
import { graverseTools } from "../../src/runtime/graverse-tools.js";
import { isRefused, type AppAddress, type FarWrite, type Refused, type UniverseSeat } from "../../src/runtime/types.js";
import { held, host, seatOf, type HeldApp } from "../support/universe.js";

/*
 * A PLAN IS SAFE ON A HOST (Graview HQ feature:f-graverse-plans-safe-on-hosts).
 * Each part carries its own key, the same on every try, so a part whose
 * status the Graverse app did not keep, or whose app answered after the
 * deadline, lands once when the plan is applied again — and the batch it
 * made is found by that key. An answer that did not come in time is
 * unknown, never refused. A part is taken back only by what that plan's
 * part made, and a suggested part is withdrawn from its app's tray. A call
 * reads and changes only within the reach its host gives it, counting what
 * it left out, and is admitted once.
 */

const GRAVERSE: AppAddress = "@me/graverse";
const KITCHEN: AppAddress = "@home/kitchen";
const ROSTER: AppAddress = "@club/roster";

const one = (name: string, kind: string, fields: Record<string, unknown>) => ({
  format: "graview-document",
  formatVersion: 1,
  name,
  kinds: { [kind]: { label: "{name}", fields: { name: { type: "string", required: true }, ...fields } } },
  acts: { [`add-${kind}`]: { title: `Add a ${kind}`, creates: kind } },
});

type Hub = ReturnType<typeof host>;

function universe(options: { kitchen?: Partial<HeldApp>; perAppMs?: number } = {}) {
  const apply = { mayChange: () => "apply" as const };
  const graverse = held(GRAVERSE, GRAVERSE_DOCUMENT as Record<string, unknown>, { nodes: [], edges: [] }, apply);
  const kitchen = held(KITCHEN, one("Kitchen", "recipe", { course: { type: "string" } }), { nodes: [{ id: "pie", kind: "recipe", name: "Pumpkin pie", course: "dessert" }], edges: [] }, { ...apply, ...options.kitchen });
  const roster = held(ROSTER, one("Roster", "player", { team: { type: "string" } }), { nodes: [{ id: "ada", kind: "player", name: "Ada", team: "blue" }], edges: [] }, apply);
  const hub = host([graverse, kitchen, roster], { lookup: true, graverse: GRAVERSE, ...(options.perAppMs ? { limits: { perAppMs: options.perAppMs } } : {}) });
  return { hub, graverse, kitchen, roster };
}

/** The hub, its far door wrapped: `wrap` answers a write first, or hands it on (`undefined`). */
function wrapped(hub: Hub, wrap: (address: AppAddress, write: FarWrite, onward: () => ReturnType<NonNullable<Hub["act"]>>) => ReturnType<NonNullable<Hub["act"]>> | undefined): Hub {
  const act = hub.act!.bind(hub);
  return { ...hub, act: (seat: UniverseSeat, address: AppAddress, principal: Principal, write: FarWrite, signal: AbortSignal) => wrap(address, write, () => act(seat, address, principal, write, signal)) ?? act(seat, address, principal, write, signal) } as Hub;
}

const ok = <T>(value: T | Refused): T => {
  if (isRefused(value)) throw new Error(`refused: ${value.refused}`);
  return value;
};
const field = (app: HeldApp, id: string, key: string) => (app.store.graph.getNode(id) as unknown as Record<string, unknown> | undefined)?.[key];
const statuses = (plan: KeptPlan) => plan.parts.map((part) => [part.app, part.status]);
const opsBy = (app: HeldApp, plan: { id: string }) => app.store.log.all().filter((op) => op.author.id === `${plan.id}@graverse`);
const PIE = { title: "Pie for the fundraiser", parts: [{ app: KITCHEN, acts: [{ act: "edit-recipe", args: { id: "pie", course: "fundraiser" } }] }] };

describe("a part lands once, however often it is applied", () => {
  it("carries its plan's and its part's key on every try, and never the key it was previewed under", async () => {
    const { hub } = universe();
    const { plan } = ok(await planChange(hub, seatOf(), PIE));
    ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    const kitchen = hub.recorded.writes.filter((one) => one.address === KITCHEN).map((one) => one.write);
    expect(kitchen.map((one) => one.as)).toEqual(["preview", "apply"]);
    expect(kitchen[1]!.key).toBe(partKey(plan, plan.parts[0]!));
    expect(kitchen[0]!.key).not.toBe(kitchen[1]!.key);
  });

  it("is found landed by its key when the Graverse app did not keep its status, keeping the batch it made", async () => {
    const { hub, kitchen } = universe();
    const { plan } = ok(await planChange(hub, seatOf(), PIE));
    let refuse = true;
    const flaky = wrapped(hub, (address, write) => (refuse && address === GRAVERSE && write.act === "edit-plan-part" ? Promise.resolve({ refused: "the Graverse app is busy" }) : undefined));
    const first = ok(await applyPlan(flaky, seatOf(), { plan: plan.id }));
    expect(first.said).toMatch(/could not be kept in the Graverse app just now/);
    expect(field(kitchen, "pie", "course")).toBe("fundraiser");
    expect(statuses(ok(await keptIn(hub, seatOf())).plans[0]!)).toEqual([[KITCHEN, "pending"]]);
    refuse = false;
    const again = ok(await applyPlan(flaky, seatOf(), { plan: plan.id }));
    expect(statuses(again.plan)).toEqual([[KITCHEN, "done"]]);
    expect(opsBy(kitchen, plan)).toHaveLength(1);
    expect(again.plan.parts[0]!.undo).toEqual([opsBy(kitchen, plan)[0]!.batch]);
    // And the batch it kept takes it back.
    ok(await undoPlanPart(hub, seatOf(), { plan: plan.id }));
    expect(field(kitchen, "pie", "course")).toBe("dessert");
  });

  it("is unknown, not failed, when its app answers after the deadline, and lands once when applied again", async () => {
    const { hub, kitchen } = universe({ perAppMs: 30 });
    const { plan } = ok(await planChange(hub, seatOf(), PIE));
    let late: Promise<unknown> | undefined;
    let slow = true;
    const lagging = wrapped(hub, (address, write, onward) => {
      if (!slow || address !== KITCHEN || write.as !== "apply") return undefined;
      late = new Promise((settle) => setTimeout(settle, 80)).then(onward);
      return late as never;
    });
    const first = ok(await applyPlan(lagging, seatOf(), { plan: plan.id }));
    expect(statuses(first.plan)).toEqual([[KITCHEN, "pending"]]);
    expect(first.plan.parts[0]!.said).toMatch(/did not answer in time/);
    expect(first.said).toMatch(/did not answer in time: it may yet land there, once at most/);
    await late;
    expect(field(kitchen, "pie", "course")).toBe("fundraiser");
    slow = false;
    const again = ok(await applyPlan(lagging, seatOf(), { plan: plan.id }));
    expect(statuses(again.plan)).toEqual([[KITCHEN, "done"]]);
    expect(opsBy(kitchen, plan)).toHaveLength(1);
  });
});

describe("a plan takes back only its own", () => {
  it("takes back nothing but what its own part made there", async () => {
    const { hub, kitchen, graverse } = universe();
    const { plan } = ok(await planChange(hub, seatOf(), PIE));
    ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    const theirs = kitchen.store.apply({ name: "add-recipe", args: { name: "Soup" } });
    const other = ok(await planChange(hub, seatOf(), { title: "Another", parts: [{ app: KITCHEN, acts: [{ act: "add-recipe", args: { name: "Stew" } }] }] }));
    ok(await applyPlan(hub, seatOf(), { plan: other.plan.id }));
    const otherBatch = opsBy(kitchen, other.plan)[0]!.batch;
    for (const batch of [theirs.batch, otherBatch]) {
      graverse.store.apply({ name: "edit-plan-part", args: { id: plan.parts[0]!.id, undo: JSON.stringify([batch]) } });
      const tried = ok(await undoPlanPart(hub, seatOf(), { plan: plan.id }));
      expect(tried.said).toMatch(/could not be taken back: Only what this change itself made here is taken back by it\./);
    }
    expect(kitchen.store.graph.nodesOfKind("recipe" as never)).toHaveLength(3);
  });

  it("is taken back at the app's door only by the author that made it, for the same person", async () => {
    const { kitchen } = universe();
    const person = { kind: "human", id: "person:ada", roles: ["owner"] } as Principal;
    const made = await actInApp(kitchen.store, person, { key: "plan:a.plan-part:a", act: "add-recipe", args: { name: "Tart" }, as: "apply", author: { id: "plan:a@graverse", name: "Plan A" }, lineage: { basis: "A" }, via: "plan:a" });
    const batch = (made as { batch: string }).batch;
    const undo = (author: string, seat: Principal = person) => actInApp(kitchen.store, seat, { key: "u", act: "undo", args: {}, as: "apply", author: { id: author, name: "Plan" }, lineage: { basis: "B" }, via: "plan:b", undo: [batch] });
    expect(await undo("plan:b@graverse")).toMatchObject({ as: "refused" });
    expect(await undo("plan:a@graverse", { ...person, id: "person:zed" })).toMatchObject({ as: "refused" });
    expect(kitchen.store.graph.nodesOfKind("recipe" as never)).toHaveLength(2);
    expect(await undo("plan:a@graverse")).toMatchObject({ as: "applied" });
    expect(kitchen.store.graph.nodesOfKind("recipe" as never)).toHaveLength(1);
  });

  it("is taken back once when an undo that landed did not answer in time, and asked again says it is taken back", async () => {
    const { hub, kitchen } = universe({ perAppMs: 30 });
    const { plan } = ok(await planChange(hub, seatOf(), PIE));
    ok(await applyPlan(hub, seatOf(), { plan: plan.id }));
    let late: Promise<unknown> | undefined;
    let slow = true;
    const lagging = wrapped(hub, (address, write, onward) => {
      if (!slow || address !== KITCHEN || write.undo === undefined) return undefined;
      late = new Promise((settle) => setTimeout(settle, 80)).then(onward);
      return late as never;
    });
    expect(ok(await undoPlanPart(lagging, seatOf(), { plan: plan.id, part: KITCHEN })).said).toMatch(/did not answer in time/);
    await late;
    expect(field(kitchen, "pie", "course")).toBe("dessert");
    slow = false;
    expect(statuses(ok(await undoPlanPart(lagging, seatOf(), { plan: plan.id, part: KITCHEN })).plan)).toEqual([[KITCHEN, "undone"]]);
    expect(field(kitchen, "pie", "course")).toBe("dessert");
  });

  it("withdraws a suggested part from its app's Suggested tray", async () => {
    const { hub, kitchen } = universe({ kitchen: { mayChange: () => "suggest" } });
    const { plan } = ok(await planChange(hub, seatOf(), PIE));
    expect(statuses(ok(await applyPlan(hub, seatOf(), { plan: plan.id })).plan)).toEqual([[KITCHEN, "suggested"]]);
    expect(suggestions(kitchen.store)).toHaveLength(1);
    const undone = ok(await undoPlanPart(hub, seatOf(), { plan: plan.id }));
    expect(statuses(undone.plan)).toEqual([[KITCHEN, "undone"]]);
    expect(undone.plan.parts[0]!.said).toBe("withdrawn from its app's Suggested tray");
    expect(suggestions(kitchen.store)).toHaveLength(0);
    expect(field(kitchen, "pie", "course")).toBe("dessert");
  });
});

describe("a call within a narrowed reach", () => {
  it("reads only what is kept of the apps it reaches, counts what it left out, and reads no other app", async () => {
    const { hub } = universe();
    ok(await bookmarkRecord(hub, seatOf(), { record: `${KITCHEN}/recipe:pie` }));
    ok(await bookmarkRecord(hub, seatOf(), { record: `${ROSTER}/player:ada` }));
    ok(await linkRecords(hub, seatOf(), { from: `${KITCHEN}/recipe:pie`, to: `${ROSTER}/player:ada` }));
    ok(await planChange(hub, seatOf(), { title: "Ada bakes", parts: [{ app: ROSTER, acts: [{ act: "edit-player", args: { id: "ada", team: "bakers" } }] }] }));
    ok(await planChange(hub, seatOf(), PIE));
    const asked = hub.recorded.questions.length;
    const kept = ok(await keptIn(hub, seatOf(), { within: [KITCHEN] }));
    expect(kept.bookmarks.map((one) => one.record?.address)).toEqual([KITCHEN]);
    expect(kept.links).toEqual([]);
    expect(kept.plans.map((one) => one.title)).toEqual(["Pie for the fundraiser"]);
    expect(kept.left).toBe(3);
    expect(kept.said).toMatch(/3 more things kept here name apps this conversation does not reach, and are left out\.$/);
    expect(hub.recorded.questions.slice(asked).filter((question) => question.q === "linked" && question.address === ROSTER)).toEqual([]);
    expect(ok(await keptIn(hub, seatOf())).left).toBeUndefined();
  });

  it("runs a saved search again only in the apps it reaches", async () => {
    const { hub } = universe();
    ok(await saveSearch(hub, seatOf(), { query: "a" }));
    const asked = hub.recorded.asked.length;
    const ran = ok(await runSavedSearch(hub, seatOf(), { search: "a" }, { within: [KITCHEN] }));
    expect(ran.answer.groups.map((group) => group.app.address)).not.toContain(ROSTER);
    expect(hub.recorded.asked.slice(asked).map((one) => one.address)).not.toContain(ROSTER);
  });

  it("changes no app outside it", async () => {
    const { hub } = universe();
    expect(await planChange(hub, seatOf(), { title: "Ada bakes", parts: [{ app: ROSTER, acts: [{ act: "edit-player", args: { id: "ada", team: "bakers" } }] }] }, { within: [KITCHEN] })).toEqual({ refused: `${ROSTER} is not among the apps this conversation reaches.` });
    expect(await bookmarkRecord(hub, seatOf(), { record: `${ROSTER}/player:ada` }, { within: [KITCHEN] })).toEqual({ refused: `${ROSTER} is not among the apps this conversation reaches.` });
  });
});

describe("a Graverse tool call", () => {
  it("is admitted once, whatever it reads and changes", async () => {
    const { hub } = universe();
    const tools = new Map<string, ReturnType<typeof graverseTools>[number]>(graverseTools(hub, () => seatOf(), { within: () => [KITCHEN, ROSTER] }).map((tool) => [tool.name, tool]));
    const admitted = async (name: string, args: Record<string, unknown>) => {
      const before = hub.recorded.admitted.length;
      await tools.get(name)!.run(args, undefined);
      return hub.recorded.admitted.slice(before);
    };
    expect(await admitted("bookmark_record", { record: `${KITCHEN}/recipe:pie`, collection: "Bakes" })).toEqual(["graverse"]);
    expect(await admitted("save_search", { query: "pie" })).toEqual(["graverse"]);
    expect(await admitted("run_saved_search", { search: "pie" })).toEqual(["graverse"]);
    expect(await admitted("graverse_kept", {})).toEqual(["graverse"]);
    // Refused (the roster keeps no recipe) after reading both apps' acts: still one admission.
    expect(await admitted("plan_move", { from: KITCHEN, to: ROSTER, kind: "recipe" })).toEqual(["graverse"]);
    const planned = ok(await planChange(hub, seatOf(), PIE));
    expect(await admitted("apply_plan", { plan: planned.plan.id })).toEqual(["graverse"]);
    expect(await admitted("undo_plan_part", { plan: planned.plan.id })).toEqual(["graverse"]);
  });
});
