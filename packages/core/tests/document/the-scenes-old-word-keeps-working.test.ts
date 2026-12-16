import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compileDocument } from "../../src/check.js";
import { editDocument, type GraviewDocument } from "../../src/document/index.js";

/**
 * FR-134 AND FR-137, IN FORMAT 2: THE SCENE'S OLD WORDS ARE READ, AND LET GO.
 *
 * 0.1.15 and 0.1.16 wrote what the scene is called as `pages.overview`, and
 * 0.1.17 as `pages.scene`, beside `pages.pages` for the other half of the
 * switch. Format 2 has one face and no switch, so a stored document that
 * says those words still compiles and is given back without them, an edit
 * that says them is refused by its name, and a format-2 document that says
 * them is told where they went.
 */
const document = JSON.parse(readFileSync(new URL("./fixtures/every-lens.gdd.json", import.meta.url), "utf8")) as GraviewDocument;
const older = { ...document, formatVersion: 1, pages: { ...document.pages, overview: "The hall", scene: "The floor", pages: "Lists" } } as unknown as GraviewDocument;

describe("a format-1 document that names the switch", () => {
  it("compiles, and the switch's words are gone from what it reads", () => {
    const compiled = compileDocument(older, { today: () => "2026-09-01" });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((finding) => finding.severity === "error")));
    for (const word of ["overview", "scene", "pages"]) expect(compiled.app.pages).not.toHaveProperty(word);
  });

  it("is given back in format 2 by an edit list that changes nothing, without the words, and the stored one is untouched", () => {
    const edited = editDocument(older, []);
    if (!edited.ok) throw new Error(JSON.stringify(edited.findings));
    expect(edited.document.formatVersion).toBe(2);
    for (const word of ["overview", "scene", "pages"]) expect(edited.document.pages).not.toHaveProperty(word);
    expect(edited.said[0]).toMatch(/format 2 now \(it was in format 1\)/);
    expect(older.pages).toHaveProperty("overview", "The hall");
  });
});

describe("arrange-pages from a chat or a tool written before format 2", () => {
  it("refuses overview, scene and pages by name, since there is no switch to name", () => {
    for (const word of ["overview", "scene", "pages"]) {
      const edited = editDocument(document, [{ op: "arrange-pages", [word]: "The hall" } as never]);
      expect(edited.ok).toBe(false);
      expect(edited.ok ? [] : edited.findings.map((finding) => finding.message)).toEqual([`"${word}" is not part of arrange-pages`]);
    }
  });
});

describe("a format-2 document that still names the switch", () => {
  it("is refused at each word's path, with where it went", () => {
    const compiled = compileDocument({ ...document, pages: { ...document.pages, scene: "The hall", pages: "Lists" } } as GraviewDocument, { today: () => "2026-09-01" });
    expect(compiled.ok).toBe(false);
    const gone = compiled.findings.filter((finding) => finding.code === "pages-switch-gone");
    expect(gone.map((finding) => [finding.path, finding.severity])).toEqual([
      ["pages.scene", "error"],
      ["pages.pages", "error"],
    ]);
  });
});
