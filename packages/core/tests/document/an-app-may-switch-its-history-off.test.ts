import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { AnySchema, GraviewApp } from "../../src/index.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { diffDocuments, readDocument, toDocument } from "../../src/document/index.js";

/**
 * AN APP MAY SWITCH ITS HISTORY OFF. An app whose graph is its seed alone
 * has nothing to look back on, and its timeline only says "No changes
 * yet". `pages: { history: false }` offers History nowhere (the faces are
 * held by `an-app-that-switches-its-history-off-offers-it-nowhere` in
 * embed). Here, the declaration: a document carries it to the compiled
 * app where every face reads it, refuses a value that is not true or
 * false, `graview check` judges a TypeScript app's switch as the schema
 * judges a document's, `toDocument` writes it back, and a diff says it.
 */
const hall = readDocument(JSON.parse(readFileSync(new URL("./fixtures/every-lens.gdd.json", import.meta.url), "utf8"))).document!;
type Pages = { history?: unknown } & Record<string, unknown>;
const withHistory = (history: unknown) => ({ ...hall, pages: { ...((hall.pages ?? {}) as Pages), history } });
const appOf = (document: unknown) => {
  const compiled = compileDocument(document as never, { today: () => "2026-09-01" });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((one) => one.severity === "error")));
  return compiled.app as GraviewApp<AnySchema>;
};

describe("an app that switches its History off", () => {
  it("is carried from a document to the compiled app, where every face reads it, and History is on when unsaid", () => {
    expect(appOf(withHistory(false)).pages?.history).toBe(false);
    expect(appOf(hall).pages?.history).toBeUndefined();
  });

  it("is refused in a document when it is not true or false", () => {
    const compiled = compileDocument(withHistory("no") as never, { today: () => "2026-09-01" });
    expect(compiled.ok).toBe(false);
    if (compiled.ok) return;
    expect(JSON.stringify(compiled.findings)).toContain("history");
  });

  it("is judged by graview check in a TypeScript app, as the schema judges a document's", () => {
    const app = appOf(hall);
    const findings = checkApp({ ...app, pages: { ...app.pages, history: "no" as never } } as GraviewApp<AnySchema>).findings;
    expect(findings.find((one) => one.code === "pages-history-not-a-boolean")).toMatchObject({ severity: "warning", where: "pages.history" });
    expect(checkApp({ ...app, pages: { ...app.pages, history: false } } as GraviewApp<AnySchema>).findings.find((one) => one.code === "pages-history-not-a-boolean")).toBeUndefined();
  });

  it("is written back by toDocument", () => {
    const app = appOf(withHistory(false));
    expect((toDocument(app).document.pages as Pages).history).toBe(false);
  });

  it("is said by a diff, off and on again", () => {
    const off = withHistory(false);
    expect(diffDocuments(hall, off as never).sentences).toContain("The app offers no History.");
    expect(diffDocuments(off as never, hall).sentences).toContain("The app offers History again.");
  });
});
