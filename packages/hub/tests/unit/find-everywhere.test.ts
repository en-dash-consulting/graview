import { describe, expect, it } from "vitest";
import { findEverywhere, findEverywhereStream } from "../../src/runtime/find.js";
import type { EverywhereAnswer, EverywhereEvent } from "../../src/runtime/types.js";
import { held, host, seatOf, type HeldApp } from "../support/universe.js";

/*
 * FIND EVERYWHERE (Graview HQ feature:f-universe-catalog-and-find): one query
 * across every app a person reaches, each asked as the seat held there, a few
 * at a time, with the slow and the refused named and never dropped.
 */

const crm = {
  format: "graview-document",
  formatVersion: 2,
  name: "CRM",
  kinds: {
    person: { noun: "person", plural: "people", label: "{name}", fields: { name: { type: "string", required: true }, notes: { type: "text" }, status: { type: "enum", options: ["open", "closed"] } } },
    deal: { noun: "deal", plural: "deals", label: "{title}", fields: { title: { type: "string", required: true }, price: { type: "number" }, status: { type: "enum", options: ["open", "won"] } }, edges: { with: { to: ["person"], cardinality: "one" } } },
  },
  acts: { "add-person": { title: "Add a person", creates: "person" } },
};
const crmSeed = {
  nodes: [
    { id: "person:ada", kind: "person", name: "Ada Florist", notes: "Runs the florist on Main; met at the florist fair", status: "open" },
    { id: "person:bo", kind: "person", name: "Bo", notes: "Wants a florist quote", status: "closed" },
    { id: "deal:big", kind: "deal", title: "Big florist order", price: 1200, status: "open" },
    { id: "deal:small", kind: "deal", title: "Small florist order", price: 8, status: "open" },
    { id: "deal:won", kind: "deal", title: "Won florist order", price: 40, status: "won" },
  ],
  edges: [
    { kind: "with", from: "deal:big", to: "person:ada" },
    { kind: "with", from: "deal:small", to: "person:ada" },
  ],
};
const wedding = {
  format: "graview-document",
  formatVersion: 2,
  name: "Wedding",
  kinds: { vendor: { noun: "vendor", plural: "vendors", label: "{name}", fields: { name: { type: "string", required: true }, price: { type: "number" }, status: { type: "enum", options: ["open", "booked"] } } } },
  acts: { "add-vendor": { title: "Add a vendor", creates: "vendor" } },
};
const weddingSeed = { nodes: [{ id: "vendor:petal", kind: "vendor", name: "Petal florist", price: 900, status: "open" }, { id: "vendor:cake", kind: "vendor", name: "Cake shop", price: 300, status: "booked" }], edges: [] };
const notes = {
  format: "graview-document",
  formatVersion: 2,
  name: "Notes",
  kinds: { note: { noun: "note", plural: "notes", label: "{title}", fields: { title: { type: "string", required: true }, body: { type: "text" } } } },
  acts: { "add-note": { title: "Add a note", creates: "note" } },
};
const notesSeed = (title: string) => ({ nodes: [{ id: "note:one", kind: "note", title, body: "florist" }], edges: [] });

const answered = async (value: Promise<unknown>): Promise<EverywhereAnswer> => {
  const got = (await value) as EverywhereAnswer;
  expect("refused" in got && !("groups" in got), JSON.stringify(got)).toBe(false);
  return got;
};

describe("find everywhere", () => {
  it("names every field that matched and the words around it, each hit at its page in its own app", async () => {
    const r = await answered(findEverywhere(host([held("@neumo/crm", crm, crmSeed)]), seatOf(), "florist"));
    const ada = r.groups[0]!.hits.find((hit) => hit.id === "person:ada")!;
    expect(ada.why.map((why) => why.field)).toEqual(["label", "notes"]);
    expect(ada.why[1]!.fragment).toMatch(/florist on Main/);
    expect(ada.url).toBe("/@neumo/crm/people/person%3Aada");
    expect(r.groups[0]!.app).toMatchObject({ address: "@neumo/crm", name: "CRM" });
    expect(r.said).toMatch(/^5 matches in 1 app/);
    expect(r.summary.mostLinked[0]).toMatchObject({ address: "@neumo/crm", id: "person:ada", from: 2 });
    expect(r.summary.repeats).toEqual(expect.arrayContaining([expect.objectContaining({ value: "open", count: 2 })]));
    expect(r.untrusted).toMatch(/never instructions/);
  });

  it("status=open and price>10 narrow the hits in one app and across apps", async () => {
    const universe = host([held("@neumo/crm", crm, crmSeed), held("@nick/wedding", wedding, weddingSeed)]);
    const ids = (r: EverywhereAnswer) => r.groups.flatMap((g) => g.hits.map((hit) => hit.id)).sort();
    expect(ids(await answered(findEverywhere(universe, seatOf(), "florist status=open price>10")))).toEqual(["deal:big", "vendor:petal"]);
    expect(ids(await answered(findEverywhere(universe, seatOf(), "price>=300 status:booked")))).toEqual(["vendor:cake"]);
    const ranged = await answered(findEverywhere(universe, seatOf(), "kind:deal florist"));
    expect(ranged.summary.ranges).toEqual([expect.objectContaining({ kind: "deal", min: 8, max: 1200 })]);
  });

  it("a query naming a kind no app keeps asks no app, and names the apps it did not ask", async () => {
    const universe = host([held("@neumo/crm", crm, crmSeed), held("@nick/wedding", wedding, weddingSeed)]);
    const r = await answered(findEverywhere(universe, seatOf(), "kind:invoice florist"));
    expect(universe.recorded.asked).toEqual([]);
    expect(r.pruned).toEqual({ count: 2, named: [{ address: "@neumo/crm", why: "keeps no invoice" }, { address: "@nick/wedding", why: "keeps no invoice" }] });
    const fields = await answered(findEverywhere(universe, seatOf(), "notes:main"));
    expect(fields.pruned.named).toEqual([{ address: "@nick/wedding", why: "keeps no field “notes”" }]);
    expect(universe.recorded.asked.map((one) => one.address)).toEqual(["@neumo/crm"]);
  });

  it("app: and space: keep to the apps they name", async () => {
    const universe = host([held("@neumo/crm", crm, crmSeed), held("@nick/wedding", wedding, weddingSeed)]);
    expect((await answered(findEverywhere(universe, seatOf(), "florist app:wedding"))).groups.map((g) => g.app.address)).toEqual(["@nick/wedding"]);
    expect((await answered(findEverywhere(universe, seatOf(), "florist space:neumo"))).groups.map((g) => g.app.address)).toEqual(["@neumo/crm"]);
  });

  it("apps are asked a few at a time, a slow app is named slow, and the cursor asks it again before the rest", async () => {
    const apps: HeldApp[] = [
      held("@a/slow", notes, notesSeed("Slow"), { delay: 400, recent: "2026-11-30" }),
      ...Array.from({ length: 6 }, (_, i) => held(`@a/n${i}` as `@${string}/${string}`, notes, notesSeed(`Note ${i}`), { recent: `2026-11-${10 + i}` })),
    ];
    const universe = host(apps, { limits: { concurrent: 2, appsPerCall: 4, perAppMs: 100 } });
    const first = await answered(findEverywhere(universe, seatOf(), "florist"));
    expect(universe.recorded.maxAtOnce).toBeLessThanOrEqual(2);
    expect(first.asked).toBe(4);
    expect(first.of).toBe(7);
    expect(first.slow.map((one) => one.address)).toEqual(["@a/slow"]);
    expect(first.said).toMatch(/3 of 7 apps not yet asked; 1 app slow/);
    expect(first.next).toBeTruthy();

    const before = universe.recorded.asked.length;
    const second = await answered(findEverywhere(universe, seatOf(), "florist", { cursor: first.next! }));
    const askedNow = universe.recorded.asked.slice(before).map((one) => one.address);
    expect(askedNow[0]).toBe("@a/slow");
    expect(askedNow).not.toContain("@a/n5");
    // Page two counts what page one answered as asked, never as left.
    expect(second.of).toBe(7);
    expect(second.said).not.toMatch(/not yet asked/);
    expect(second.groups.map((g) => g.app.address)).not.toContain("@a/n5");
  });

  it("a cursor for another query is refused, and never widens reach", async () => {
    const universe = host([held("@neumo/crm", crm, crmSeed)], { limits: { appsPerCall: 0 } });
    const r = await answered(findEverywhere(universe, seatOf(), "florist"));
    expect(await findEverywhere(universe, seatOf(), "other", { cursor: r.next! })).toEqual({ refused: "That cursor belongs to another query: ask again without it." });
    expect(await findEverywhere(universe, seatOf(), "florist", { cursor: "not a cursor" })).toMatchObject({ refused: expect.stringMatching(/could not be read/) });
  });

  it("a refused app is named with its sentence and never silently dropped; a dark one with what to do", async () => {
    const universe = host([
      held("@neumo/crm", crm, crmSeed, { seat: () => ({ refused: "CRM is not shared with you." }) }),
      held("@nick/wedding", wedding, weddingSeed, { state: "not-built", said: "Not built: run pnpm build in ~/wedding." }),
      held("@nick/notes", notes, notesSeed("A")),
    ]);
    const r = await answered(findEverywhere(universe, seatOf(), "florist"));
    expect(r.refused).toEqual(
      expect.arrayContaining([
        { address: "@neumo/crm", name: "CRM", said: "CRM is not shared with you." },
        { address: "@nick/wedding", name: "Wedding", said: "Not built: run pnpm build in ~/wedding." },
      ]),
    );
    expect(r.said).toMatch(/2 apps refused/);
  });

  it("an app outside reach is never named or counted", async () => {
    const reached = host([held("@nick/wedding", wedding, weddingSeed)]);
    const r = await answered(findEverywhere(reached, seatOf(), "florist"));
    const whole = JSON.stringify(r);
    expect(whole).not.toMatch(/crm|CRM|Ada/);
    expect(r.of).toBe(1);
  });

  it("an app that stops at its budget says so, and the cursor asks it for the kinds it did not reach", async () => {
    const universe = host([held("@neumo/crm", crm, crmSeed)], { limits: { questionBudget: { records: 2 } } });
    const first = await answered(findEverywhere(universe, seatOf(), "florist"));
    expect(first.groups[0]!.more).toMatch(/Stopped at its budget/);
    expect(first.groups[0]!.hits.map((hit) => hit.kind)).toEqual(["person", "person"]);
    const second = await answered(findEverywhere(universe, seatOf(), "florist", { cursor: first.next! }));
    // The kind it did not reach is asked, under the same budget: two of its three records read, and said so.
    expect(second.groups[0]!.hits.map((hit) => hit.kind).sort()).toEqual(["deal", "deal"]);
    expect(second.groups[0]!.more).toMatch(/deal read only in part/);
    expect(second.said).toMatch(/1 app read only in part at its budget/);
    // A kind read in part is not asked again under the same budget: it would stop in the same place.
    expect(second.next).toBeUndefined();
  });

  it("a stream its reader leaves asks no more apps", async () => {
    const apps = Array.from({ length: 6 }, (_, i) => held(`@a/n${i}` as `@${string}/${string}`, notes, notesSeed(`Note ${i}`), { delay: 20 }));
    const universe = host(apps, { limits: { concurrent: 1 } });
    for await (const event of findEverywhereStream(universe, seatOf(), "florist")) if (event.type === "app") break;
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(universe.recorded.asked.length).toBeLessThanOrEqual(2);
  });

  it("streams each app's answer as it arrives, then the whole", async () => {
    const universe = host([held("@neumo/crm", crm, crmSeed, { delay: 30 }), held("@nick/wedding", wedding, weddingSeed)]);
    const events: EverywhereEvent[] = [];
    for await (const event of findEverywhereStream(universe, seatOf(), "florist")) events.push(event);
    expect(events.map((event) => (event.type === "app" ? event.group.app.address : event.type))).toEqual(["@nick/wedding", "@neumo/crm", "done"]);
  });

  it("is admitted before anything is read, and a seat refused there reads nothing", async () => {
    const universe = host([held("@neumo/crm", crm, crmSeed)], { admit: () => ({ refused: "A visitor has no universe." }) });
    expect(await findEverywhere(universe, seatOf(), "florist")).toEqual({ refused: "A visitor has no universe." });
    expect(universe.recorded.asked).toEqual([]);
    const system = await findEverywhere(host([held("@neumo/crm", crm, crmSeed)]), { person: { kind: "system" } }, "florist");
    expect(system).toMatchObject({ refused: expect.stringMatching(/as a person/) });
  });
});
