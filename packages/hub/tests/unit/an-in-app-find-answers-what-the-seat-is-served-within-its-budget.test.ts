import "@graview/core/publishing";
import { PUBLISH, Store, type AnySchema, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { findEverywhere } from "../../src/runtime/find.js";
import { answerInApp } from "../../src/runtime/in-app.js";
import type { EverywhereAnswer } from "../../src/runtime/types.js";
import { compiled, held, host, seatOf } from "../support/universe.js";

/*
 * AN IN-APP FIND ANSWERS WHAT THE SEAT IS SERVED, WITHIN ITS BUDGET, AND
 * HOLDS TO THE KIND ASKED (Graview HQ feature:f-find-everywhere-in-app-sound).
 * Every host asks `answerInApp`, so each holds here: the records, labels and
 * counts are those the seat's own page would show; the question's records
 * and time are kept to as each record is read, and what was cut is said;
 * and `kind:` narrows an app whose shape the host does not keep yet as it
 * narrows one whose shape it does.
 */

const chores = {
  format: "graview-document",
  formatVersion: 2,
  name: "Chores",
  roles: ["editor", "reader"],
  publishing: { mode: "on-publish", working: ["editor"] },
  kinds: { task: { noun: "task", plural: "tasks", label: "{label}", fields: { label: { type: "string", required: true } } } },
  acts: { "add-task": { title: "Add a task", creates: "task" } },
  policy: { grants: [{ roles: ["editor"], mutations: "*" }] },
};

const editor: Principal = { kind: "human", id: "eve", roles: ["editor"] };
const reader: Principal = { kind: "human", id: "rae", roles: ["reader"] };
const budget = { ms: 10_000, records: 500_000 };
const find = (words: string) => ({ q: "find" as const, words, conditions: [], limit: 25, budget });

describe("an in-app find answers what the seat is served", () => {
  const app = compiled(chores);
  const storeOf = () => {
    const store = new Store<AnySchema>({
      schema: app.schema,
      mutations: (app.mutations ?? []) as never,
      ...(app.policy ? { policy: app.policy } : {}),
      ...(app.publishing ? { publishing: app.publishing } : {}),
      snapshot: { nodes: [{ id: "task:milk", kind: "task", label: "Buy milk" }], edges: [] } as never,
    });
    store.apply({ name: PUBLISH, args: {} } as never, { author: editor });
    return store;
  };

  it("finds for a reader only what was published: no label, hit or count from a change not yet published", () => {
    const store = storeOf();
    // Two changes not yet published: one record renamed, one added.
    store.applyPrimitives(
      [
        { op: "patch-node", id: "task:milk", before: { label: "Buy milk" }, after: { label: "Buy oat milk" } },
        { op: "add-node", node: { id: "task:plan", kind: "task", label: "Plan the surprise" } },
      ] as never,
      { author: editor },
    );

    const milk = answerInApp(store, app, reader, find("milk"));
    expect(milk.hits.map((hit) => [hit.id, hit.label])).toEqual([["task:milk", "Buy milk"]]);
    expect(milk.byKind).toEqual({ task: 1 });
    for (const words of ["oat", "surprise"]) {
      const none = answerInApp(store, app, reader, find(words));
      expect(none.total, words).toBe(0);
      expect(none.hits, words).toEqual([]);
    }

    // A collaborator is served the head, and finds it there.
    expect(answerInApp(store, app, editor, find("oat")).hits.map((hit) => hit.label)).toEqual(["Buy oat milk"]);
    expect(answerInApp(store, app, editor, find("surprise")).total).toBe(1);

    // Once published, the reader finds it too.
    store.apply({ name: PUBLISH, args: {} } as never, { author: editor });
    expect(answerInApp(store, app, reader, find("oat")).hits.map((hit) => hit.label)).toEqual(["Buy oat milk"]);
  });
});

const roster = {
  format: "graview-document",
  formatVersion: 2,
  name: "Roster",
  kinds: {
    player: { noun: "player", plural: "players", label: "{name}", fields: { name: { type: "string", required: true } } },
    team: { noun: "team", plural: "teams", label: "{name}", fields: { name: { type: "string", required: true } } },
  },
  acts: { "add-player": { title: "Add a player", creates: "player" } },
};
const system = { kind: "system" } as const;

describe("an in-app find keeps to its budget inside a kind", () => {
  const big = held("@club/roster", roster, {
    nodes: [...Array.from({ length: 60_000 }, (_, i) => ({ id: `player:${i}`, kind: "player", name: `Player ${i}` })), { id: "team:players", kind: "team", name: "Players United" }],
    edges: [],
  });

  it("reads no more records of a single large kind than its budget allows, and says the kind was read in part", () => {
    const found = answerInApp(big.store, big.app, system, { ...find("player"), budget: { ms: 1_500, records: 20_000 } });
    expect(found.total).toBe(20_000);
    expect(found.byKind).toEqual({ player: 20_000 });
    expect(found.more?.partly).toEqual(["player"]);
    expect(found.more?.kinds).toEqual(["team"]);
    expect(found.more?.said).toMatch(/^Stopped at its budget: 1 kind of records not looked through; player read only in part/);
  });

  it("stops on time inside the kind, looking at the clock as it reads", () => {
    // Each look at the clock is ten milliseconds later: a hundred is spent after ten looks.
    let looks = 0;
    const found = answerInApp(big.store, big.app, system, { ...find("player"), budget: { ms: 100 } }, { now: () => 10 * looks++ });
    expect(found.total).toBeLessThan(20);
    expect(found.more?.partly).toEqual(["player"]);
    expect(looks).toBeLessThan(30);
  });

  it("says nothing was cut when the whole app fits", () => {
    const small = held("@club/small", roster, { nodes: [{ id: "player:1", kind: "player", name: "Player one" }], edges: [] });
    const found = answerInApp(small.store, small.app, system, find("player"));
    expect(found.total).toBe(1);
    expect(found.more).toBeUndefined();
  });
});

const crm = {
  format: "graview-document",
  formatVersion: 2,
  name: "CRM",
  kinds: {
    person: { noun: "person", plural: "people", label: "{name}", fields: { name: { type: "string", required: true } } },
    deal: { noun: "deal", plural: "deals", label: "{title}", fields: { title: { type: "string", required: true } } },
  },
  acts: { "add-person": { title: "Add a person", creates: "person" } },
};
const crmSeed = {
  nodes: [
    { id: "person:aster", kind: "person", name: "Aster Florist" },
    { id: "deal:aster", kind: "deal", title: "Aster order" },
  ],
  edges: [],
};
const wedding = {
  format: "graview-document",
  formatVersion: 2,
  name: "Wedding",
  kinds: {
    vendor: { noun: "vendor", plural: "vendors", label: "{name}", fields: { name: { type: "string", required: true } } },
    guest: { noun: "guest", plural: "guests", label: "{name}", fields: { name: { type: "string", required: true } } },
  },
  acts: { "add-vendor": { title: "Add a vendor", creates: "vendor" } },
};
const weddingSeed = {
  nodes: [
    { id: "vendor:aster", kind: "vendor", name: "Aster blooms" },
    { id: "vendor:cake", kind: "vendor", name: "Cake shop" },
    { id: "guest:aster", kind: "guest", name: "Aster Lee" },
  ],
  edges: [],
};

const ids = (r: EverywhereAnswer) => r.groups.flatMap((group) => group.hits.map((hit) => hit.id)).sort();
const answered = async (value: Promise<unknown>): Promise<EverywhereAnswer> => {
  const got = (await value) as EverywhereAnswer;
  expect("groups" in got, JSON.stringify(got)).toBe(true);
  return got;
};

describe("kind: narrows every app, whether its shape is kept or not", () => {
  for (const noShape of [true, false]) {
    const universe = () => host([held("@neumo/crm", crm, crmSeed, { noShape }), held("@nick/wedding", wedding, weddingSeed, { noShape })]);

    it(`finds only the kind named with words${noShape ? ", in apps whose shape is not kept yet" : ""}`, async () => {
      expect(ids(await answered(findEverywhere(universe(), seatOf(), "aster kind:vendor")))).toEqual(["vendor:aster"]);
      expect(ids(await answered(findEverywhere(universe(), seatOf(), "aster kind:people")))).toEqual(["person:aster"]);
    });

    it(`finds every record of the kind named alone${noShape ? ", in apps whose shape is not kept yet" : ""}`, async () => {
      const r = await answered(findEverywhere(universe(), seatOf(), "kind:vendor"));
      expect(ids(r)).toEqual(["vendor:aster", "vendor:cake"]);
      expect(r.groups.find((group) => group.app.address === "@nick/wedding")?.byKind).toEqual({ vendor: 2 });
    });
  }

  it("reads a kind by its noun and its plural where they are not its name, kept shape or not", async () => {
    const suppliers = {
      format: "graview-document",
      formatVersion: 2,
      name: "Suppliers",
      kinds: { supplier: { noun: "vendor", label: "{name}", fields: { name: { type: "string", required: true } } }, note: { noun: "note", plural: "notes", label: "{name}", fields: { name: { type: "string", required: true } } } },
      acts: { "add-supplier": { title: "Add a vendor", creates: "supplier" } },
    };
    const seed = { nodes: [{ id: "supplier:aster", kind: "supplier", name: "Aster blooms" }, { id: "note:aster", kind: "note", name: "Aster notes" }], edges: [] };
    for (const noShape of [true, false]) {
      const universe = host([held("@nick/suppliers", suppliers, seed, { noShape })]);
      for (const query of ["aster kind:vendor", "aster kind:vendors", "aster kind:supplier", "kind:vendors"]) expect(ids(await answered(findEverywhere(universe, seatOf(), query))), `${query} ${noShape}`).toEqual(["supplier:aster"]);
    }
  });

  it("asks an app whose shape is kept by the kinds it resolved, by name, so an in-app end of any version reads them", async () => {
    const universe = host([held("@nick/wedding", wedding, weddingSeed)]);
    await answered(findEverywhere(universe, seatOf(), "aster kind:vendors"));
    const asked = universe.recorded.questions.find((question) => question.q === "find");
    expect(asked && "conditions" in asked ? asked.conditions : undefined).toEqual([{ key: "kind", value: "vendor" }]);
  });

  it("is judged in the app when the question carries it: its name, plural or noun, and a kind it does not keep finds nothing", () => {
    const one = held("@nick/wedding", wedding, weddingSeed);
    const asked = (value: string, words = "aster") => answerInApp(one.store, one.app, seatOf().person, { q: "find", words, conditions: [{ key: "kind", value }], limit: 25, budget });
    for (const value of ["vendor", "vendors", "Vendors"]) expect(asked(value).hits.map((hit) => hit.id), value).toEqual(["vendor:aster"]);
    expect(asked("deal").total).toBe(0);
    expect(asked("guest", "").hits.map((hit) => hit.id)).toEqual(["guest:aster"]);
  });
});
