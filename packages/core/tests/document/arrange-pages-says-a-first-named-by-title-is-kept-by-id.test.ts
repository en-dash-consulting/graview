import { describe, expect, it } from "vitest";
import { editDocument, upgradeDocument } from "../../src/document/index.js";

/*
 * WHERE THE APP OPENS, NAMED BY A TITLE AND KEPT BY AN ID (Graview Cloud's
 * shape asks on the 0.3.0 preview). `arrange-pages` takes a view's title
 * or its id for `first` — people and models say titles — and keeps the id,
 * which a retitle leaves standing; where it was handed a title, `said`
 * says the id it kept, so a host reading `pages.first` back is not
 * surprised by a word it never wrote.
 */

const document = upgradeDocument({
  format: "graview-document",
  formatVersion: 1,
  name: "Tasks",
  kinds: { task: { fields: { name: { type: "string" }, due: { type: "date" } } } },
  lenses: [{ name: "calendar", title: "The week", bindings: { task: { start: "due" } } }],
}).document as never;

describe("arrange-pages first", () => {
  it("named by a title, keeps the view's id and says so", () => {
    const outcome = editDocument(document, [{ op: "arrange-pages", first: "The week" }]);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.document.pages?.first).toBe("the-week");
    expect(outcome.said.join(" ")).toContain('The app opens on "The week" (kept as its id, "the-week", which a retitle leaves standing)');
  });

  it("named by its id, keeps it and says only the title", () => {
    const outcome = editDocument(document, [{ op: "arrange-pages", first: "the-week" }]);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.document.pages?.first).toBe("the-week");
    expect(outcome.said.join(" ")).toContain('The app opens on "The week"');
    expect(outcome.said.join(" ")).not.toContain("kept as its id");
  });
});
