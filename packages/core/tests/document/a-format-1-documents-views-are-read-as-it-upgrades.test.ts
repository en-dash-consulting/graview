import { describe, expect, it } from "vitest";
import * as main from "../../src/index.js";
import * as documentEntry from "../../src/document/index.js";
import { lensViewsOfDocument, viewsOfDocument } from "../../src/index.js";
import { upgradeDocument } from "../../src/document/index.js";

/*
 * A HOST READS A FORMAT-1 DOCUMENT'S VIEWS WITHOUT A READER OF ITS OWN
 * (Graview Cloud's shape asks on the 0.3.0 preview). `viewsOfDocument` and
 * `lensViewsOfDocument` read a document of an older format as it upgrades,
 * in memory, leaving the one handed as it was, without `upgradeDocument`.
 * That stays on `@graview/core/document`: re-exported from the main entry,
 * which a hosted page imports up front, it rode into the page's first
 * chunk, as every lazy part that upgrades shares it
 * (`tests/a-hosted-page-keeps-to-its-budget.test.ts` names it a module
 * only compiling needs).
 */

const format1 = {
  format: "graview-document",
  formatVersion: 1,
  name: "Shifts",
  kinds: { shift: { fields: { name: { type: "string" }, on: { type: "date" } } } },
  pages: { lists: { shift: { export: false } } },
  lenses: [{ name: "calendar", title: "The month", bindings: { shift: { start: "on" } } }],
};

describe("a format-1 document's views", () => {
  it("are read by viewsOfDocument as the document upgrades: its kind's list and its titled lens", () => {
    expect(viewsOfDocument(format1).map((item) => [item["id"], item["draws"], item["of"]])).toEqual([["shifts", "list", "shift"], ["the-month", "calendar", "shift"]]);
  });

  it("are read by lensViewsOfDocument as the pictures alone", () => {
    expect(lensViewsOfDocument(format1).map((item) => item["title"])).toEqual(["The month"]);
  });

  it("leave the document handed as it was", () => {
    const before = JSON.stringify(format1);
    viewsOfDocument(format1);
    expect(JSON.stringify(format1)).toBe(before);
  });

  it("are read the same from a format-2 document as from the format-1 one it upgraded from", () => {
    expect(viewsOfDocument(upgradeDocument(format1).document)).toEqual(viewsOfDocument(format1));
  });
});

describe("upgradeDocument", () => {
  it("is @graview/core/document's, and not the main entry's, which a hosted page carries up front", () => {
    expect(typeof documentEntry.upgradeDocument).toBe("function");
    expect("upgradeDocument" in main).toBe(false);
  });
});
