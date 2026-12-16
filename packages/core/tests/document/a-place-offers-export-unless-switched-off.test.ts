import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { kindListOf, type AnySchema, type GraviewApp } from "../../src/index.js";
import { checkApp, compileDocument, describeApp } from "../../src/check.js";
import { diffDocuments, editDocument, readDocument, toDocument } from "../../src/document/index.js";

/**
 * "EXPORT CSV" IS OFFERED ON A PLACE THAT LISTS RECORDS, UNLESS SWITCHED OFF
 * (Roadmap f-view-export-csv): "allow a dev/user to choose it to be hidden
 * or shown for a view." `export: false` on a lens, or on a kind's list
 * (its list item in `views.items`), offers it to nobody; `set-view-export`
 * switches it, said in words; `graview check` judges a switch that is not
 * true or false, and one on a lens with no records to write; the place
 * carries it to the page as `hidden` is carried; `toDocument` writes it
 * only when it is off; `graview describe` says it.
 */
const hall = readDocument(JSON.parse(readFileSync(new URL("./fixtures/every-lens.gdd.json", import.meta.url), "utf8"))).document!;
const appOf = (document: unknown) => {
  const compiled = compileDocument(document as never, { today: () => "2026-09-01" });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((one) => one.severity === "error")));
  return compiled.app as GraviewApp<AnySchema>;
};
type Item = { id?: string; title?: string; of?: string; draws?: string; export?: unknown };
const itemsOf = (document: { views?: unknown }) => ((document.views as { items?: Item[] } | undefined)?.items ?? []);
const shiftList = (document: { views?: unknown }) => itemsOf(document).find((item) => item.draws === "list" && item.of === "shift");

describe("a place that offers Export CSV unless switched off", () => {
  it("is switched on a lens by set-view-export, said in words, and switched back the same way, the key gone", () => {
    const off = editDocument(hall, [{ op: "set-view-export", title: "The month", export: false }]);
    if (!off.ok) throw new Error(JSON.stringify(off.findings));
    expect(off.said).toEqual(['The lens "The month" offers Export CSV to nobody.']);
    expect(itemsOf(off.document).find((item) => item.title === "The month")?.export).toBe(false);
    const on = editDocument(off.document, [{ op: "set-view-export", title: "the month", export: true }]);
    if (!on.ok) throw new Error(JSON.stringify(on.findings));
    expect(on.said).toEqual(['The lens "The month" offers Export CSV again.']);
    expect(itemsOf(on.document).find((item) => item.title === "The month")).not.toHaveProperty("export");
    expect(diffDocuments(hall, off.document).sentences).toContain('The lens "The month" offers Export CSV to nobody.');
  });

  it("is switched on a kind's list by its kind or plural, as its list item's export, and taken away when on again", () => {
    const off = editDocument(hall, [{ op: "set-view-export", title: "shifts", export: false }]);
    if (!off.ok) throw new Error(JSON.stringify(off.findings));
    expect(off.said[0]).toMatch(/^The list of shifts offers Export CSV to nobody\.$/i);
    expect(shiftList(off.document)?.export).toBe(false);
    expect(diffDocuments(hall, off.document).sentences).toContain("The shift list offers Export CSV to nobody.");
    const on = editDocument(off.document, [{ op: "set-view-export", title: "shift", export: true }]);
    if (!on.ok) throw new Error(JSON.stringify(on.findings));
    expect(shiftList(on.document)?.export).toBeUndefined();
    // The compiled app carries it where a page reads it.
    expect(kindListOf(appOf(off.document).viewItems, "shift")?.export).toBe(false);
  });

  it("refuses a lens that lists no records: a blocks place has nothing to export", () => {
    const outcome = editDocument(hall, [{ op: "set-view-export", title: "Who keeps the hall", export: false }]);
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.findings[0]?.message).toContain("lists no records");
  });

  it("is checked: export that is not true or false, and export on a lens that lists no records, are found", () => {
    // A TypeScript app's switch is judged by the checker, as a document's is by its schema.
    const app = appOf(hall);
    const items = (app.viewItems ?? []).map((item) => (item.title === "The week" ? { ...item, export: "yes" } : item.title === "The building" ? { ...item, export: false } : item));
    const ts = { ...app, viewItems: [...items, { id: "shifts", of: "shift", draws: "list", export: "no" }] as never } as GraviewApp<AnySchema>;
    const findings = checkApp(ts).findings;
    expect(findings.find((one) => one.code === "view-export-not-a-boolean" && one.message.includes("The week"))).toMatchObject({ severity: "warning", where: expect.stringMatching(/^views\.items\.\d+\.export$/) });
    expect(findings.find((one) => one.code === "view-export-lists-no-records")?.message).toContain('"The building" says export, but the plan lens lists no records');
    expect(findings.find((one) => one.code === "pages-list-export-not-a-boolean")).toMatchObject({ severity: "warning", where: `views.items.${items.length}.export` });
  });

  it("is written by toDocument only when it is off, and said by describe", () => {
    const app = appOf(hall);
    const items = (app.viewItems ?? []).map((item) => (item.title === "The month" ? { ...item, export: false } : item.title === "The week" ? { ...item, export: true } : item));
    const back = toDocument({ ...app, viewItems: items } as GraviewApp<AnySchema>).document;
    expect(itemsOf(back).find((item) => item.title === "The month")?.export).toBe(false);
    expect(itemsOf(back).find((item) => item.title === "The week")).not.toHaveProperty("export");
    const said = describeApp({ ...app, viewItems: [...items, { id: "shifts", of: "shift", draws: "list", export: false }] } as GraviewApp<AnySchema>);
    expect(said).toMatch(/"The month" \(the calendar over [^)]*; offers nobody Export CSV\)/);
    expect(said).toContain("Offers nobody Export CSV on the list of: shift.");
  });
});
