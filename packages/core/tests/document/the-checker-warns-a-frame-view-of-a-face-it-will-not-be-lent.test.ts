import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createViewRegistry, type AnySchema, type GraviewApp, type HostView } from "../../src/index.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { instantiateTemplate, templateFindings } from "../../src/document/instantiate-template.js";
import type { GraviewDocument } from "../../src/document/index.js";

/**
 * THE CHECKER WARNS A FRAME VIEW OF A FACE IT WILL NOT BE LENT (HQ
 * f-view-served-font-weights-and-frames). A frame view is another document,
 * handed only the faces the app lends with their file; one lent by its
 * family alone, a web font the page loads, never reaches it, and its host
 * said so only at runtime (`face-not-lent`) while `graview check` said
 * nothing. Now the checker warns, naming the frame views and the fix: of a
 * host's frame views (`CheckOptions.views`, `frame`), of a frame a pictures
 * module registers (`registerFrameView` marks it), and of a template's
 * frame views. A face with its file, or an app with no frame, is not warned.
 */
const enDash = JSON.parse(readFileSync(new URL("./fixtures/en-dash.gdd.json", import.meta.url), "utf8")) as GraviewDocument;
const BALOO = { family: "Baloo 2", src: `/graview/assets/${"a".repeat(64)}.woff2` };
const lending = (fonts: unknown): GraviewDocument => ({ ...enDash, brand: { ...enDash.brand, views: { fonts } } as GraviewDocument["brand"] });
const appOf = (document: GraviewDocument) => {
  const compiled = compileDocument(document, { today: () => "2026-12-09" });
  if (!compiled.ok) throw new Error(compiled.findings.map((f) => f.message).join("; "));
  return compiled.app as GraviewApp<AnySchema>;
};
const POSTER: HostView = { name: "poster", title: "Poster", attach: "workshop", cardinality: "one", frame: true };
const DESK: HostView = { name: "desk", title: "Desk", attach: "workshop", cardinality: "many" };
const warned = (app: GraviewApp<AnySchema>, views?: readonly HostView[]) => checkApp(app, { ...(views ? { views } : {}), design: false }).findings.filter((f) => f.code === "frame-face-not-lent");

describe("graview check, of a face a frame view will not be lent", () => {
  it("warns a host's frame view of each face the brand lends by its family alone, with the fix", () => {
    const found = warned(appOf(lending([BALOO, { family: "Merriweather" }, { family: "Merriweather", style: "italic" }])), [POSTER, DESK]);
    expect(found.map((f) => [f.severity, f.where])).toEqual([["warning", "brand.views.fonts.1"]]);
    expect(found[0]!.message).toContain('"Merriweather"');
    expect(found[0]!.message).toContain('the frame view "Poster" is drawn without it');
    expect(found[0]!.message, "a worker view is lent it, and is not named").not.toContain("Desk");
    expect(found[0]!.fix).toContain('"src": "/graview/assets/<sha256>.woff2"');
    // Where it is lent by family alone, whatever case it is written in, not where the same family has its file.
    expect(warned(appOf(lending([{ ...BALOO, family: "Lora" }, { family: "lora" }])), [POSTER]).map((f) => f.where)).toEqual(["brand.views.fonts.1"]);
  });

  it("says nothing where every face has its file, or no view is a frame", () => {
    expect(warned(appOf(lending([BALOO])), [POSTER])).toEqual([]);
    expect(warned(appOf(lending([{ family: "Merriweather" }])), [DESK])).toEqual([]);
    expect(warned(appOf(lending([{ family: "Merriweather" }])))).toEqual([]);
  });

  it("warns a frame a pictures module registers, by the mark its view carries", () => {
    const app = appOf(lending([{ family: "Lora" }]));
    const views = createViewRegistry<AnySchema>(app.schema as AnySchema);
    const frame = Object.assign(() => null, { frame: true });
    views.register("workshop" as never, { cardinality: "many", fidelity: "full" }, frame, { title: "Wall" });
    views.register("person" as never, { cardinality: "many", fidelity: "full" }, () => null, { title: "People" });
    const found = warned({ ...app, views } as GraviewApp<AnySchema>);
    expect(found.map((f) => f.where)).toEqual(["brand.views.fonts.0"]);
    expect(found[0]!.message).toContain('"Wall"');
    expect(found[0]!.message).not.toContain('"People"');
    // A home a role is given, though another role's home is the last; and not one a later home every one of its seats sees takes the place of.
    const homes = createViewRegistry<AnySchema>(app.schema as AnySchema);
    homes.home!(frame, { name: "front", roles: ["guest"] });
    homes.home!(() => null, { name: "plain", roles: ["owner"] });
    expect(warned({ ...app, views: homes } as GraviewApp<AnySchema>)[0]!.message).toContain('"front"');
    homes.home!(() => null, { name: "everyone" });
    expect(warned({ ...app, views: homes } as GraviewApp<AnySchema>)).toEqual([]);
  });

  it("warns a template whose frame views the brand lends a face by family alone, and still installs it", () => {
    const template = {
      format: "graview-template",
      formatVersion: 1,
      id: "workshops",
      version: 1,
      title: "Workshops",
      pitch: "Workshops and who runs them.",
      useCases: [],
      document: lending([{ family: "Lora" }]),
      frameViews: [{ name: "poster", kind: "workshop", cardinality: "one", title: "Poster" }],
      questions: [],
      setup: [],
      readme: "Workshops.",
      screenshots: [],
      author: { workspace: "w", name: "A" },
      remixedFrom: null,
      license: "MIT",
    };
    const found = templateFindings(template).filter((f) => f.code === "frame-face-not-lent");
    expect(found.map((f) => [f.severity, f.path])).toEqual([["warning", "document.brand.views.fonts.0"]]);
    expect(instantiateTemplate(template).ok).toBe(true);
    expect(templateFindings({ ...template, frameViews: [] }).filter((f) => f.code === "frame-face-not-lent")).toEqual([]);
  });
});
