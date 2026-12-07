import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { viewFaceRefusedWords } from "../packages/core/src/css/faces-words.js";

/**
 * A HOST THAT DRAWS NO VIEW FACE SAYS WHAT THE SKILL SAYS (Graview HQ
 * feature:f-view-brand-fonts). A view's own `data:` face, within its 50 KB,
 * is loaded by default (f-view-font-face-data); a host may draw none
 * (`ownFaces: false`), and then each is refused as `view-font-face-host`.
 * An author read the skill's promise and met the refusal with nothing to
 * tie them: now the skill names the host's choice and that it is said,
 * and the refusal names the choice and the two ways to lend the face that
 * the skill teaches — a file the app uploaded, or a served web font by its
 * family alone.
 */
const skill = readFileSync(new URL("../packages/skills/skills/graview-view-drawing/SKILL.md", import.meta.url), "utf8").replace(/\s+/g, " ");
const refusal = viewFaceRefusedWords({ reason: "font-face", name: "host", family: "Shout" } as never);

describe("a view's own face, on a host that draws none", () => {
  it("is taught by the skill as the host's choice, by the refusal's code, and lent instead", () => {
    expect(skill).toContain("`ownFaces: false`");
    expect(skill).toContain("`ownFaces: false`) and says so: lend it instead");
    expect(skill).toContain('`views.fonts: [{ family: "Merriweather" }]`');
    expect(skill).toContain("/graview/assets/<sha256>.woff2");
  });

  it("is refused in the words the skill teaches: the host's choice, and both ways to lend it", () => {
    expect(refusal).toContain("ownFaces: false");
    expect(refusal).toContain("a data: font included");
    expect(refusal).toContain("brand.views.fonts");
    expect(refusal).toContain('"src": "/graview/assets/<sha256>.woff2"');
    expect(refusal).toContain('{ "family": "Merriweather" }');
    expect(refusal).toMatch(/\(view-font-face-host\)\.$/);
  });
});
