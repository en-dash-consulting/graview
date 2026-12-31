import { createSchema, defineNode, imageField, z } from "@graview/core";
import { describe, expect, it } from "vitest";
import { frameViewCheck } from "../../src/frame-check.js";
import { checkFrameView, checkFrameViewAlone, FRAME_VIEW_OPTIONS, type FrameViewManifest } from "../../src/host/manifest-checks.js";

/**
 * A FRAME VIEW'S MANIFEST HAS ONE LIST OF OPTIONS (HQ
 * feature:f-frame-view-delivered-whole). Graview Cloud's settings form kept a
 * list of its own, which had no home and no bleed. The checker is now the
 * list read in order, so a form drawn from it offers what the checker takes.
 */
const villa = defineNode("villa", { fields: z.object({ label: z.string(), photo: imageField().optional() }), plural: "Villas", edges: { near: { to: ["villa"] } } });
const schema = createSchema([villa]);
const app = { schema, policy: { roles: ["agent"], grants: [{ roles: "*", mutations: "*" }] } } as never;
const front: FrameViewManifest = { name: "front", title: "The front", attach: "home", cardinality: "many" };
/* Each option said wrongly, on a view that is otherwise whole. */
const wrong: Record<string, unknown> = { name: "The Front", title: " ", attach: "castle", cardinality: "some", bleed: "wide", heading: "none", flows: "yes", create: true, roles: ["pilot"], present: "yes", reads: { kinds: ["castle"] }, pictures: ["castle"], height: "tall", files: ["villa.label"], forms: "rsvp", visitorActs: ["sell"], poster: "label" };

describe("the options of a frame view's manifest", () => {
  it("are each judged by the checker, and by nothing but the list", () => {
    expect(FRAME_VIEW_OPTIONS.map((option) => option.name).sort()).toEqual(Object.keys(wrong).sort());
    for (const option of FRAME_VIEW_OPTIONS) {
      const manifest = { ...front, [option.name]: wrong[option.name] } as FrameViewManifest;
      expect(checkFrameView(manifest, app), option.name).not.toEqual([]);
      expect(checkFrameView(manifest, app), option.name).toEqual(FRAME_VIEW_OPTIONS.flatMap((one) => one.wrong(manifest, app)));
    }
  });

  it("offer only values the checker takes, each with words a form can show", () => {
    const ofKind: FrameViewManifest = { ...front, name: "near", attach: "villa" };
    for (const option of FRAME_VIEW_OPTIONS) {
      expect(option.title && option.says, option.name).toBeTruthy();
      if (option.takes.type !== "choice") continue;
      for (const { value, title } of option.takes.choices) {
        expect(title).toBeTruthy();
        const manifest = { ...ofKind, [option.name]: value };
        expect(checkFrameView(manifest as FrameViewManifest, app), `${option.name}: ${String(value)}`).toEqual([]);
      }
    }
  });

  it("take the home's view, full bleed, with its roles, what it reads and its pictures", () => {
    const whole: FrameViewManifest = { name: "front", attach: "home", cardinality: "many", bleed: "full", roles: ["agent", "visitor"], reads: { kinds: ["villa"], edges: ["near"] }, pictures: { villa: "photo", width: 900 } };
    expect(checkFrameView(whole, app)).toEqual([]);
    expect(checkFrameView({ ...whole, pictures: { villa: "label" } }, app)[0]).toContain("holds no picture");
  });

  it("answer anything that is no manifest in a sentence, never by throwing", () => {
    for (const said of [null, 5, "x", [], {}, { ...front, reads: 5 }, { ...front, reads: { kinds: 5 } }, { ...front, reads: { kinds: 5 }, pictures: ["villa"] }, { ...front, attach: 5 }, { ...front, name: 7 }]) {
      expect(checkFrameView(said as never, app).length, JSON.stringify(said)).toBeGreaterThan(0);
    }
  });

  it("are judged with no app only for what needs none", () => {
    expect(checkFrameViewAlone({ ...front, attach: "castle", roles: ["pilot"], reads: { kinds: ["castle"] } })).toEqual([]);
    for (const name of ["name", "title", "cardinality", "bleed", "heading", "flows", "create", "present"]) expect(checkFrameViewAlone({ ...front, [name]: wrong[name] } as never), name).not.toEqual([]);
    expect(checkFrameViewAlone({ ...front, roles: "agent" } as never)).not.toEqual([]);
  });

  it("warn of a key that is none of them, and still keep the view", () => {
    const said = frameViewCheck({ ...front, blead: "full" } as never, app, undefined);
    expect(said.problems).toEqual([]);
    expect(said.warnings.map((one) => [one.code, one.option])).toEqual([["frame-option-unknown", "blead"]]);
    expect(said.warnings[0]!.fix).toContain("bleed");
  });
});
