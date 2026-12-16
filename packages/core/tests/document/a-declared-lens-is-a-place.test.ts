import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { checkApp } from "../../src/cli/check.js";
import { describeApp } from "../../src/cli/describe.js";
import { declaredLenses, PAGES_TITLE, SCENE_TITLE, SHIPPED_LENS_NAMES, type GraviewApp } from "../../src/index.js";
import { placesOf } from "../../src/seat.js";

/**
 * A DECLARED LENS IS A PLACE (FR-79), AND THE ARRANGEMENT IS HONORED (FR-80).
 *
 * Before, a document's `lenses` were accepted and drew nothing, and `pages`
 * was accepted and never compiled: a chat could write a lens and nobody
 * would ever see it. Now one list (`declaredLenses`) says which lenses draw
 * and why the rest do not, and `check`, `describe` and `placesOf` all read
 * it — so they cannot disagree about what a person will see.
 */
const document = JSON.parse(readFileSync(new URL("./fixtures/every-lens.gdd.json", import.meta.url), "utf8"));

function compiled(doc: unknown = document): GraviewApp {
  const result = compileDocument(doc, { today: () => "2026-09-01" });
  if (!result.ok) throw new Error(`the document compiles: ${JSON.stringify(result.findings.filter((f) => f.severity === "error"))}`);
  return result.app;
}

describe("a document declaring one lens of each shipped type", () => {
  it("draws every one of them, by its title, over the kind it binds", () => {
    const { drawn, undrawn } = declaredLenses(compiled());
    expect(undrawn).toEqual([]);
    expect(drawn.map((lens) => [lens.lens, lens.title, lens.kinds])).toEqual([
      ["timeline", "The week", ["shift"]],
      ["calendar", "The month", ["shift"]],
      ["coverage", "Who covers what", ["shift"]],
      ["board", "The floor", ["seat"]],
      ["plan", "The building", ["room"]],
      ["reach", "Who may do what", ["member"]],
      ["blocks", "Who keeps the hall", ["member"]],
      ["columns", "By day", ["shift"]],
      ["map", "Where they are", ["shift"]],
    ]);
    expect(new Set(drawn.map((lens) => lens.lens))).toEqual(new Set(SHIPPED_LENS_NAMES));
  });

  it("resolves each factory's options from the bindings, and derives a timeline's columns from its column field", () => {
    const byTitle = Object.fromEntries(declaredLenses(compiled()).drawn.map((lens) => [lens.title, lens]));
    expect(byTitle["The week"]?.options["columns"]).toEqual(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => ({ id: day, label: day.toUpperCase() })));
    expect(byTitle["The week"]?.options["extent"]).toBe(1440);
    expect(byTitle["The month"]?.options).toMatchObject({ range: "month", today: "2026-09-01", bindings: { shift: { start: "on" } } });
    expect(byTitle["Who covers what"]?.options).toMatchObject({ rows: "shift", columns: "volunteer", link: "covered-by" });
    expect(byTitle["Who covers what"]?.across).toBe("volunteer");
    expect(byTitle["The floor"]?.options).toMatchObject({ slots: "seat", x: "x", y: "y", fill: "taken-by" });
    expect(byTitle["The building"]?.options).toMatchObject({ regions: "room", outline: "outline" });
  });

  it("checks clean of lens and arrangement findings, and describes every place that draws", () => {
    const app = compiled();
    const result = checkApp(app);
    expect(result.findings.filter((f) => f.code.startsWith("lens-") || f.code.startsWith("pages-"))).toEqual([]);
    const said = describeApp(app);
    for (const lens of declaredLenses(app).drawn) expect(said).toContain(`"${lens.title}" (the ${lens.lens} over`);
    expect(said).toContain('It opens on "The floor" (/places/the-floor).');
    expect(said).toContain("Left off the home, and still at their own addresses and in search: room.");
  });

  it("puts plan among the lenses the framework ships, in check and describe alike", () => {
    const planned = compiled({ ...document, lenses: [{ name: "plan", bindings: { regions: { kind: "room" }, outline: { field: "outline", on: "regions" } } }] });
    expect(checkApp(planned).findings.some((f) => f.code === "lens-authored-here")).toBe(false);
    expect(describeApp(planned)).not.toContain("Lenses this app wrote");
  });
});

describe("a declared lens that cannot draw says why, at its path", () => {
  const findingsOf = (items: unknown[], lenses?: unknown[]) => {
    const { pages: _arranged, ...unarranged } = document;
    const result = compileDocument({ ...unarranged, views: { ...document.views, items }, ...(lenses ? { lenses } : {}) }, { today: () => "2026-09-01" });
    return result.findings.map((f) => ({ ...f, code: f.code.replace(/^check:/, "") })).filter((f) => f.code.startsWith("lens-") || f.code.startsWith("pages-"));
  };

  it("names an option the lens does not take", () => {
    expect(findingsOf([{ id: "the-month", title: "The month", draws: "calendar", bindings: { shift: { start: "on" } }, options: { color: "red" } }])).toEqual([
      expect.objectContaining({ code: "lens-option-unknown", path: "views.items.0.options.color", severity: "warning" }),
    ]);
  });

  it("names a calendar range it cannot open at, and does not draw it", () => {
    const app = compiled({ ...document, views: { ...document.views, items: [{ id: "the-month", title: "The month", draws: "calendar", bindings: { shift: { start: "on" } }, options: { range: "fortnight" } }] } });
    expect(declaredLenses(app).drawn).toEqual([]);
    expect(declaredLenses(app).undrawn[0]?.why).toContain('"fortnight"');
    expect(describeApp(app)).toContain('"The month" does not draw:');
  });

  it("names a timeline with nowhere to put a span", () => {
    expect(findingsOf([{ id: "the-day", title: "The day", draws: "timeline", bindings: { shift: { start: "from", end: "until" } } }])).toEqual([
      expect.objectContaining({ code: "lens-cannot-draw", path: "views.items.0.options.columns" }),
    ]);
  });

  it("names two views on one kind that share a title: two places, at two addresses, under one name", () => {
    expect(findingsOf([
      { id: "shifts", title: "Shifts", draws: "calendar", bindings: { shift: { start: "on" } } },
      { id: "shifts-2", title: "Shifts", draws: "calendar", bindings: { shift: { start: "on" } }, options: { range: "week" } },
    ])).toEqual([
      expect.objectContaining({ code: "lens-title-repeated", path: "views.items.1.title" }),
      // And a place titled as the shifts' list is, each of them: the bar names the place, and the list is "All shifts".
      expect.objectContaining({ code: "pages-place-named-as-a-list" }),
      expect.objectContaining({ code: "pages-place-named-as-a-list" }),
    ]);
  });

  it("names a kind it stands on that is not there", () => {
    expect(findingsOf([{ id: "who-may-do-what", title: "Who may do what", of: "people", draws: "reach" }])).toEqual([
      expect.objectContaining({ code: "lens-cannot-draw", path: "views.items.0.of" }),
    ]);
  });

  it("keeps a lens without a title as bindings the checker holds, with no finding", () => {
    const app = compiled({ ...document, views: { ...document.views, items: [] }, lenses: [{ name: "calendar", bindings: { shift: { start: "on" } } }] });
    expect(declaredLenses(app).drawn).toEqual([]);
    expect(findingsOf([], [{ name: "calendar", bindings: { shift: { start: "on" } } }])).toEqual([]);
  });
});

describe("pages is a real arrangement", () => {
  it("is compiled onto the app and given back by toDocument's round trip", () => {
    expect(compiled().pages).toEqual({ order: ["volunteer", "seat", "shift"], hide: ["room"], first: "the-floor" });
  });

  it("names kinds and a first place that are not there, as warnings at their paths", () => {
    const result = compileDocument({ ...document, pages: { order: ["volunteer", "ghost"], hide: ["nobody"], first: "The attic" } }, { today: () => "2026-09-01" });
    expect(result.ok).toBe(true);
    expect(result.findings.filter((f) => f.code.startsWith("check:pages-")).map((f) => [f.code.replace("check:", ""), f.path, f.severity])).toEqual([
      ["pages-kind-unknown", "pages.order.1", "warning"],
      ["pages-kind-unknown", "pages.hide.0", "warning"],
      ["pages-first-unknown", "pages.first", "warning"],
    ]);
  });

  it("still parses a document whose pages carried something else before FR-80", () => {
    expect(compileDocument({ ...document, pages: { layout: "grid" } }, { today: () => "2026-09-01" }).ok).toBe(true);
  });
});

describe("placesOf lists every place an app has", () => {
  it("lists the home, the overview, each lens and each kind, in the arrangement's order, saying which opens first and which the home leaves off", () => {
    const places = placesOf(compiled());
    expect(places.map((place) => [place.slug, place.kind, place.address])).toEqual([
      ["home", null, "/"],
      // The scene is a place like the others, at its own address (FR-132).
      ["overview", null, "/places/overview"],
      ["the-floor", "seat", "/places/the-floor"],
      ["the-week", "shift", "/places/the-week"],
      ["the-month", "shift", "/places/the-month"],
      ["who-covers-what", "shift", "/places/who-covers-what"],
      ["by-day", "shift", "/places/by-day"],
      ["where-they-are", "shift", "/places/where-they-are"],
      ["the-building", "room", "/places/the-building"],
      ["who-may-do-what", "member", "/places/who-may-do-what"],
      ["who-keeps-the-hall", "member", "/places/who-keeps-the-hall"],
      ["volunteers", "volunteer", "/volunteers"],
      ["seats", "seat", "/seats"],
      ["shifts", "shift", "/shifts"],
      ["rooms", "room", "/rooms"],
      ["members", "member", "/members"],
    ]);
    expect(places.filter((place) => place.first).map((place) => place.title)).toEqual(["The floor"]);
    expect(places.filter((place) => place.hidden).map((place) => place.slug)).toEqual(["rooms"]);
    expect(places.find((place) => place.slug === "the-floor")).toMatchObject({ title: "The floor", cardinality: "many", stop: "#view=the-floor", lens: "board" });
    expect(places.find((place) => place.slug === "shifts")?.stop).toBe("#focus=aggregate:shift");
    expect(places.find((place) => place.slug === "overview")).toMatchObject({ title: "Scene", stop: "#" });
  });

  it("calls the scene Scene, at the address it keeps (FR-132): the one face has no switch to name it otherwise", () => {
    expect(placesOf(compiled()).find((place) => place.slug === "overview")).toMatchObject({ title: "Scene", address: "/places/overview" });
    expect([SCENE_TITLE, PAGES_TITLE]).toEqual(["Scene", "Pages"]);
  });

  it("reads a format-1 document an older build wrote with the switch's word, the word let go as it is upgraded (FR-137, format 2)", () => {
    const old = compileDocument({ ...document, formatVersion: 1, views: (({ items: _items, ...rest }) => rest)(document.views), lenses: [], pages: { ...document.pages, overview: "The hall" } }, { today: () => "2026-09-01" });
    expect(old.ok).toBe(true);
    if (old.ok) expect(old.app.pages).not.toHaveProperty("scene");
    if (old.ok) expect(placesOf(old.app).find((place) => place.slug === "overview")?.title).toBe("Scene");
  });

  it("warns of a place at the overview's address, with a fix that clears it: retitling the place, since renaming the overview keeps the address (FR-132)", () => {
    const lens = { id: "overview", title: "Overview", draws: "calendar", bindings: { shift: { start: "on" } } };
    const found = compileDocument({ ...document, views: { ...document.views, items: [...document.views.items, lens] } }, { today: () => "2026-09-01" }).findings.filter((f) => f.code === "check:pages-overview-taken");
    expect(found.map((f) => [f.path, f.severity])).toEqual([["pages", "warning"]]);
    expect(found[0]!.fix).toMatch(/^Give "Overview" another title/);
    expect(found[0]!.fix).not.toMatch(/call the overview something else/);
  });
});
