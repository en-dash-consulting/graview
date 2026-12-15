import { describe, expect, it } from "vitest";
import { compileDocument } from "@graview/core/check";
import { findEverywhere } from "../../src/runtime/find.js";
import { GRAVERSE_DOCUMENT, GRAVERSE_KINDS, bookmarkRecord, forgetKept, keptIn, linkRecords, makeCollection, runSavedSearch, saveSearch } from "../../src/runtime/graverse.js";
import { graverseTools } from "../../src/runtime/graverse-tools.js";
import { universeTools } from "../../src/runtime/tools.js";
import { isRefused, type AppAddress, type Refused } from "../../src/runtime/types.js";
import { held, host, seatOf } from "../support/universe.js";

/*
 * THE GRAVERSE APP KEEPS BOOKMARKS, COLLECTIONS, SAVED SEARCHES AND LINKS
 * ACROSS APPS (Graview HQ feature:f-graverse-app-and-plans, FR-247). It is
 * an ordinary app — its declaration compiles and checks like any other — not
 * there until something is kept, and everything is read and written through
 * the host: a bookmark holds a record of another app by its whole name
 * (`@<address>/<kind>:<id>`) and is read there as the person, a saved search
 * is find_everywhere run again, and a link joins records of two apps while
 * neither app changes.
 */

const GRAVERSE: AppAddress = "@me/graverse";
const KITCHEN: AppAddress = "@home/kitchen";
const CLUB: AppAddress = "@club/roster";

const kitchenDoc = {
  format: "graview-document",
  formatVersion: 1,
  name: "Kitchen",
  kinds: { recipe: { label: "{title}", fields: { title: { type: "string", required: true }, course: { type: "string" } } } },
  acts: { "add-recipe": { title: "Add a recipe", creates: "recipe" } },
};
const clubDoc = {
  format: "graview-document",
  formatVersion: 1,
  name: "Roster",
  roles: ["coach", "parent"],
  policy: { grants: [{ roles: ["coach"], mutations: "*" }], sees: [{ roles: ["coach"], kinds: ["player", "secret"] }, { roles: ["parent"], kinds: ["player"] }] },
  kinds: { player: { label: "{name}", fields: { name: { type: "string", required: true } } }, secret: { label: "{name}", fields: { name: { type: "string", required: true } } } },
};

function universe(clubRole: "coach" | "parent" = "parent") {
  const graverse = held(GRAVERSE, GRAVERSE_DOCUMENT as Record<string, unknown>, { nodes: [], edges: [] }, { mayChange: () => "apply" });
  const kitchen = held(KITCHEN, kitchenDoc, { nodes: [{ id: "soup", kind: "recipe", title: "Pumpkin soup", course: "starter" }, { id: "pie", kind: "recipe", title: "Pumpkin pie", course: "dessert" }], edges: [] });
  const club = held(CLUB, clubDoc, { nodes: [{ id: "ada", kind: "player", name: "Ada Pumpkin" }, { id: "s1", kind: "secret", name: "Pumpkin passwords" }], edges: [] }, { seat: (person) => ({ ...person, roles: [clubRole] }) });
  const hub = host([graverse, kitchen, club], { lookup: true, graverse: GRAVERSE });
  return { hub, graverse, kitchen, club };
}

const ok = <T>(value: T | Refused): T => {
  if (isRefused(value)) throw new Error(`refused: ${value.refused}`);
  return value;
};

describe("the Graverse app", () => {
  it("is an ordinary app: its declaration compiles and checks with no error, with the six kinds", () => {
    const compiled = compileDocument(GRAVERSE_DOCUMENT, { today: () => "2026-12-15" });
    expect(compiled.findings.filter((one) => one.severity === "error")).toEqual([]);
    expect(compiled.ok).toBe(true);
    expect(Object.keys((GRAVERSE_DOCUMENT as { kinds: object }).kinds).sort()).toEqual([...GRAVERSE_KINDS].sort());
  });

  it("is not there until something is kept, and is made by the first thing kept", async () => {
    const { hub, graverse } = universe();
    expect(ok(await keptIn(hub, seatOf()))).toMatchObject({ address: null, bookmarks: [], said: expect.stringMatching(/^Nothing is kept across apps yet/) });
    expect(hub.recorded.made).toBe(0);
    ok(await bookmarkRecord(hub, seatOf(), { record: `${KITCHEN}/recipe:soup` }));
    expect(hub.recorded.made).toBe(1);
    expect(graverse.store.graph.nodesOfKind("bookmark" as never)).toHaveLength(1);
  });
});

describe("a bookmark holds any record in any app", () => {
  it("is titled by the record's label there, kept by its whole name, and read there as the person", async () => {
    const { hub, graverse } = universe();
    const made = ok(await bookmarkRecord(hub, seatOf(), { record: `${KITCHEN}/recipe:soup`, collection: "Autumn" }));
    expect(made.said).toBe("Bookmarked Pumpkin soup from Kitchen in Autumn.");
    const node = graverse.store.graph.nodesOfKind("bookmark" as never)[0] as unknown as Record<string, unknown>;
    expect(node).toMatchObject({ title: "Pumpkin soup", record: "@home/kitchen/recipe:soup" });
    const kept = ok(await keptIn(hub, seatOf()));
    expect(kept.bookmarks).toEqual([expect.objectContaining({ title: "Pumpkin soup", record: expect.objectContaining({ ref: "@home/kitchen/recipe:soup", state: "there", label: "Pumpkin soup", app: "Kitchen", href: "/@home/kitchen/recipes/soup" }) })]);
    expect(kept.collections).toEqual([expect.objectContaining({ name: "Autumn", bookmarks: [kept.bookmarks[0]!.id] })]);
    expect(kept.bookmarks[0]!.collections).toEqual([kept.collections[0]!.id]);
  });

  it("is refused for a record the person may not see, in words, and keeps nothing", async () => {
    const { hub, graverse } = universe("parent");
    expect(await bookmarkRecord(hub, seatOf(), { record: `${CLUB}/secret:s1` })).toEqual({ refused: "There is no secret s1 in @club/roster that you can see." });
    expect(await bookmarkRecord(hub, seatOf(), { record: "recipe:soup" })).toMatchObject({ refused: expect.stringMatching(/names no record/) });
    expect(graverse.store.graph.nodesOfKind("bookmark" as never)).toHaveLength(0);
  });

  it("is kept once: bookmarked again into another collection, it is in both", async () => {
    const { hub } = universe();
    ok(await bookmarkRecord(hub, seatOf(), { record: `${KITCHEN}/recipe:pie`, collection: "Autumn" }));
    expect(ok(await bookmarkRecord(hub, seatOf(), { record: `${KITCHEN}/recipe:pie`, collection: "Desserts" })).said).toBe("Pumpkin pie is now in Desserts too.");
    const kept = ok(await keptIn(hub, seatOf()));
    expect(kept.bookmarks).toHaveLength(1);
    expect(kept.bookmarks[0]!.collections).toHaveLength(2);
    expect(ok(await makeCollection(hub, seatOf(), { name: "autumn" })).said).toBe("Autumn is already a collection.");
  });

  it("says a kept record gone once its app no longer has it for the person", async () => {
    const { hub, kitchen } = universe();
    ok(await bookmarkRecord(hub, seatOf(), { record: `${KITCHEN}/recipe:pie` }));
    kitchen.store.apply({ name: "remove-recipe", args: { id: "pie" } });
    const kept = ok(await keptIn(hub, seatOf()));
    expect(kept.bookmarks[0]!.record).toMatchObject({ state: "gone", ref: "@home/kitchen/recipe:pie" });
    expect(kept.said).toMatch(/1 record kept here is not there for you now/);
  });
});

describe("a saved search is a find across every app, run again", () => {
  it("is saved once, run with find_everywhere as the person, and keeps when it ran and what it found", async () => {
    const { hub } = universe("parent");
    const saved = ok(await saveSearch(hub, seatOf(), { query: "pumpkin", name: "Pumpkins" }));
    expect(ok(await saveSearch(hub, seatOf(), { query: "pumpkin" })).said).toBe("“pumpkin” is already saved as Pumpkins.");
    const ran = ok(await runSavedSearch(hub, seatOf(), { search: "Pumpkins", now: "2026-12-15T09:00:00.000Z" }));
    const groups = Object.fromEntries(ran.answer.groups.map((group) => [group.app.address, group.total]));
    // Two recipes and the one player the parent sees: never the secret their sight keeps.
    expect(groups).toMatchObject({ [KITCHEN]: 2, [CLUB]: 1 });
    expect(ran.search).toMatchObject({ id: saved.id, ran: "2026-12-15T09:00:00.000Z", found: 3 });
    expect(ok(await keptIn(hub, seatOf())).searches).toEqual([{ id: saved.id, name: "Pumpkins", query: "pumpkin", ran: "2026-12-15T09:00:00.000Z", found: 3 }]);
  });
});

describe("a find across every app", () => {
  it("leaves the Graverse app out, so a bookmark is not found beside its record, unless app: names it", async () => {
    const { hub } = universe();
    ok(await bookmarkRecord(hub, seatOf(), { record: `${KITCHEN}/recipe:soup` }));
    const everywhere = ok(await findEverywhere(hub, seatOf(), "pumpkin soup"));
    expect(everywhere.groups.filter((group) => group.total > 0).map((group) => group.app.address)).toEqual([KITCHEN]);
    const named = ok(await findEverywhere(hub, seatOf(), "pumpkin soup app:graverse"));
    expect(named.groups.filter((group) => group.total > 0).map((group) => group.app.address)).toEqual([GRAVERSE]);
  });
});

describe("a link joins records of two apps", () => {
  it("names both whole, says why, and changes neither app", async () => {
    const { hub, kitchen, club } = universe();
    const [kitchenOps, clubOps] = [kitchen.store.log.length, club.store.log.length];
    const made = ok(await linkRecords(hub, seatOf(), { from: `${KITCHEN}/recipe:pie`, to: `${CLUB}/player:ada`, says: "Ada bakes it" }));
    expect(made.said).toBe("Linked Pumpkin pie (Kitchen) and Ada Pumpkin (Roster): Ada bakes it.");
    const kept = ok(await keptIn(hub, seatOf()));
    expect(kept.links).toEqual([{ id: made.id, says: "Ada bakes it", from: expect.objectContaining({ ref: "@home/kitchen/recipe:pie", state: "there" }), to: expect.objectContaining({ ref: "@club/roster/player:ada", label: "Ada Pumpkin" }) }]);
    expect([kitchen.store.log.length, club.store.log.length]).toEqual([kitchenOps, clubOps]);
    expect(await linkRecords(hub, seatOf(), { from: `${KITCHEN}/recipe:pie`, to: `${KITCHEN}/recipe:pie` })).toEqual({ refused: "A record is not linked to itself." });
  });

  it("is forgotten by its id, and what it named is untouched", async () => {
    const { hub } = universe();
    const made = ok(await linkRecords(hub, seatOf(), { from: `${KITCHEN}/recipe:pie`, to: `${CLUB}/player:ada` }));
    expect(ok(await forgetKept(hub, seatOf(), { id: made.id })).said).toBe("Pumpkin pie and Ada Pumpkin is no longer kept.");
    expect(ok(await keptIn(hub, seatOf())).links).toEqual([]);
  });
});

describe("an agent reaches it through the hub's tools", () => {
  it("offers the Graverse's tools after the universe's three when asked, and none when not", () => {
    const { hub } = universe();
    expect(universeTools(hub, () => seatOf()).map((tool) => tool.name)).toEqual(["describe_universe", "find_everywhere", "route"]);
    const names = universeTools(hub, () => seatOf(), { graverse: true }).map((tool) => tool.name);
    expect(names.slice(0, 3)).toEqual(["describe_universe", "find_everywhere", "route"]);
    expect(names.slice(3)).toEqual(["graverse_kept", "bookmark_record", "make_collection", "save_search", "run_saved_search", "link_records", "forget_kept", "plan_change", "plan_merge", "plan_bulk_edit", "plan_move", "apply_plan", "undo_plan_part"]);
    expect(graverseTools(hub, () => seatOf()).filter((tool) => tool.readOnly).map((tool) => tool.name)).toEqual(["graverse_kept"]);
  });

  it("bookmarks, then reads what is kept, with the tools alone", async () => {
    const { hub } = universe();
    const tools = graverseTools(hub, () => seatOf());
    const run = (name: string, args: Record<string, unknown>) => tools.find((tool) => tool.name === name)!.run(args, undefined);
    expect((await run("bookmark_record", { record: `${KITCHEN}/recipe:soup`, note: "for Sunday" })).text).toBe("Bookmarked Pumpkin soup from Kitchen.");
    const read = await run("graverse_kept", {});
    expect(read.text).toBe("Kept in @me/graverse: 1 bookmark, 0 collections, 0 saved searches, 0 links, 0 plans.");
    expect(read.structured["bookmarks"]).toEqual([expect.objectContaining({ title: "Pumpkin soup", note: "for Sunday" })]);
    expect((await run("bookmark_record", { record: "nothing" })).isError).toBe(true);
  });
});
