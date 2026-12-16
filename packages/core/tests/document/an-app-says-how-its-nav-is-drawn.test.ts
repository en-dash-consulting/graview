import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { navOf, NAV_PARTS, type AnySchema, type GraviewApp } from "../../src/index.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { diffDocuments, editDocument, readDocument, toDocument } from "../../src/document/index.js";

/**
 * AN APP SAYS HOW ITS NAV IS DRAWN (Graview HQ feature:f-nav-styles-declared):
 * `pages.nav` — a full-width bar, a pill or a side nav, and the parts it
 * leaves out — declared once, carried to the compiled app every face reads,
 * refused by graview check where it names something the nav does not draw,
 * changed by one edit an agent can make (`set-nav`) and said by a diff.
 * The faces are held by `the-nav-is-drawn-as-the-app-says` in primitives.
 */
const hall = readDocument(JSON.parse(readFileSync(new URL("./fixtures/every-lens.gdd.json", import.meta.url), "utf8"))).document!;
type Pages = { nav?: unknown } & Record<string, unknown>;
const withNav = (nav: unknown) => ({ ...hall, pages: { ...((hall.pages ?? {}) as Pages), nav } });
const compile = (document: unknown) => compileDocument(document as never, { today: () => "2026-09-01" });
const appOf = (document: unknown) => {
  const compiled = compile(document);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((one) => one.severity === "error")));
  return compiled.app as GraviewApp<AnySchema>;
};
const codes = (app: GraviewApp<AnySchema>) => checkApp(app).findings.filter((one) => one.code.startsWith("nav-"));

describe("an app's nav, declared", () => {
  it("is carried from a document to the compiled app, and read as the bar with every part when unsaid", () => {
    expect(appOf(withNav({ style: "side", omit: ["people"] })).pages?.nav).toEqual({ style: "side", omit: ["people"] });
    const unsaid = navOf(appOf(hall).pages);
    expect(unsaid.style).toBe("bar");
    expect([...unsaid.omit]).toEqual([]);
  });

  it("names the parts a nav may leave out: the places, the people, the inbox and Talk, never the menu", () => {
    expect([...NAV_PARTS]).toEqual(["places", "people", "inbox", "talk"]);
    expect(navOf({ nav: { style: "pill", omit: ["inbox", "menu"] } })).toEqual({ style: "pill", omit: new Set(["inbox"]) });
  });

  it("is refused by graview check where it names a style or a part the nav does not have", () => {
    const refused = (nav: unknown) => {
      const compiled = compile(withNav(nav));
      return compiled.ok ? [] : compiled.findings.filter((one) => one.code.startsWith("check:nav-"));
    };
    expect(refused({ style: "floating" })).toEqual([expect.objectContaining({ severity: "error", code: "check:nav-style-unknown", path: "pages.nav.style" })]);
    const omitted = refused({ style: "pill", omit: ["people", "sidebar"] });
    expect(omitted).toEqual([expect.objectContaining({ severity: "error", code: "check:nav-omit-unknown", path: "pages.nav.omit.1" })]);
    expect(omitted[0]!.message).toContain('"sidebar"');
    expect(omitted[0]!.fix).toContain('"inbox"');
    expect(refused({ style: "side", omit: ["places"] })).toEqual([expect.objectContaining({ code: "check:nav-side-omits-places" })]);
    expect(codes(appOf(withNav({ style: "side", omit: ["people", "inbox", "talk"] })))).toEqual([]);
  });

  it("is refused in a TypeScript app as in a document", () => {
    const app = appOf(hall);
    expect(codes({ ...app, pages: { ...app.pages, nav: { omit: ["search"] as never } } } as GraviewApp<AnySchema>).map((one) => one.code)).toEqual(["nav-omit-unknown"]);
  });

  it("is switched by one edit, set-nav, which says what it did and refuses what check refuses", () => {
    const side = editDocument(hall, [{ op: "set-nav", style: "side", omit: ["people"] }]);
    expect(side.ok).toBe(true);
    if (!side.ok) return;
    expect((side.document.pages as Pages).nav).toEqual({ style: "side", omit: ["people"] });
    expect(side.said).toEqual(["The nav is drawn as a side nav listing the app's views; on a phone it is the pill.", "The nav leaves out people."]);
    const pill = editDocument(side.document, [{ op: "set-nav", style: "pill" }]);
    expect(pill.ok && (pill.document.pages as Pages).nav).toEqual({ style: "pill", omit: ["people"] });
    const back = editDocument(side.document, [{ op: "set-nav", style: null, omit: null }]);
    expect(back.ok && (back.document.pages as Pages).nav).toBeUndefined();
    const refused = editDocument(hall, [{ op: "set-nav", omit: ["sidebar"] }]);
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.findings[0]).toMatchObject({ code: "edit", path: "edits.0.omit.0" });
    expect(editDocument(hall, [{ op: "set-nav", style: "side", omit: ["places"] }]).ok).toBe(false);
  });

  it("is written back by toDocument and said by a diff", () => {
    const side = withNav({ style: "side" });
    expect((toDocument(appOf(side)).document.pages as Pages).nav).toEqual({ style: "side" });
    expect(diffDocuments(hall, side as never).sentences).toContain("The nav is drawn as a side nav listing the app's views; on a phone it is the pill.");
    expect(diffDocuments(side as never, hall).sentences).toContain("The nav is drawn as the full-width bar; on a phone it is the pill.");
  });
});
