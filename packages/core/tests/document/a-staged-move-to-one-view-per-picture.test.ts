import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { upgradeDocument } from "../../src/document/upgrade.js";

/**
 * A HOST MOVES ITS APPS TO ONE VIEW PER PICTURE ONE APP AT A TIME
 * (docs/pages-and-lenses-are-one.md).
 *
 * An app's document as it was, in format 1, still compiles and draws: reading
 * it upgrades it in memory to format 2, where a blocks lens that only lists
 * one kind's records is that kind's list, so the check has no duplicate view
 * to say. A host stores the upgraded document for one app when it chooses,
 * and leaves the next app as it was — both run side by side. Reading a
 * document upgrades it in memory only, and reading it again changes nothing.
 */
const review = JSON.parse(readFileSync(new URL("./fixtures/review.gdd.json", import.meta.url), "utf8"));
/** The same app as it was stored before format 2: two blocks lenses that each list one kind's records. */
const { views: { items: _items, ...views }, pages: _pages, ...rest } = review;
const unmoved = {
  ...rest,
  formatVersion: 1,
  views,
  lenses: [
    { name: "blocks", title: "Root causes", on: "root-cause", options: { blocks: [{ list: "all('root-cause')", as: "row" }] } },
    { name: "blocks", title: "This week", on: "week", options: { blocks: [{ list: "all('week')", as: "row" }] } },
  ],
  pages: { first: "This week" },
};
const compile = (document: unknown) => compileDocument(document, { today: () => "2026-10-15" });
const duplicates = (document: unknown) => compile(document).findings.filter((finding) => finding.code === "check:view-duplicates-another");

describe("a staged move to one view per picture", () => {
  it("compiles an app not yet moved, its lists already one view each, with no duplicate to say", () => {
    const compiled = compile(unmoved);
    expect(compiled.ok).toBe(true);
    expect(duplicates(unmoved)).toEqual([]);
    expect(upgradeDocument(unmoved).document).toMatchObject({ formatVersion: 2, views: { items: review.views.items }, pages: review.pages });
  });

  it("runs a moved app and an unmoved one side by side, both compiling", () => {
    expect(compile(structuredClone(unmoved)).ok).toBe(true);
    expect(compile(structuredClone(review)).ok).toBe(true);
    expect(duplicates(review)).toEqual([]);
  });

  it("upgrades a document in memory the same way however often it is read, and leaves the one handed untouched", () => {
    const handed = structuredClone(unmoved);
    const once = upgradeDocument(handed).document;
    const twice = upgradeDocument(once).document;
    expect(twice).toEqual(once);
    expect(handed).toEqual(unmoved);
  });
});
