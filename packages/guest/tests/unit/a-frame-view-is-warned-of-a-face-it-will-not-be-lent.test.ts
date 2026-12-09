// @vitest-environment jsdom
import { DARK, LIGHT, Store, type AnySchema } from "@graview/core";
import { checkApp } from "@graview/core/check";
import { registerDefaultViews } from "@graview/primitives";
import { createViews } from "@graview/react";
import { describe, expect, it } from "vitest";
import { offersApp, offersSeed } from "../../../../scripts/fixtures/offers-app.js";
import { frameViewCheck } from "../../src/frame-check.js";
import { guestView, registerFrameView } from "../../src/host/index.js";
import type { FrameViewManifest } from "../../src/host/views.js";

/**
 * A FRAME VIEW IS WARNED OF A FACE IT WILL NOT BE LENT (HQ
 * f-view-served-font-weights-and-frames). A face the brand lends by its
 * family alone is a web font the page loads, and a frame is handed only a
 * face's file, so the frame's host says `face-not-lent` at runtime. Now
 * `graview check` says it first, of a frame `registerFrameView` registers
 * (its view is marked a frame; a worker view is not), and `graview view
 * check <page.html>` judges a frame view's manifest and warns of each such
 * face, with the fix.
 */
const store = () => new Store({ schema: offersApp.schema, mutations: offersApp.mutations ?? [], policy: offersApp.policy!, snapshot: structuredClone(offersSeed) as never }) as unknown as Store<AnySchema>;
const map: FrameViewManifest = { name: "the-map", title: "The map", attach: "signal", cardinality: "many" };
const LORA = { family: "Lora" };
const HELD = { family: "Mill Serif", src: `/graview/assets/${"c".repeat(64)}.woff2` };

describe("a frame view and the faces it is not lent", () => {
  it("is marked a frame where it draws a page, and a worker guest is not", () => {
    expect((guestView({ name: "map", url: "https://maps.example/map.html" }) as { frame?: boolean }).frame).toBe(true);
    expect((guestView({ name: "list", worker: { url: "blob:list" } as never }) as { frame?: boolean }).frame).toBeUndefined();
  });

  it("is warned by graview check where the app registers it and the brand lends a face by family alone", () => {
    const views = registerFrameView(registerDefaultViews(offersApp.schema as AnySchema, createViews(offersApp.schema as AnySchema)), { url: "https://maps.example/map.html", manifest: map });
    const brand = { name: "Offers", schemes: { dark: DARK, light: LIGHT }, views: { fonts: [HELD, LORA] } };
    const found = checkApp({ ...offersApp, brand, views } as never, { design: false }).findings.filter((f) => f.code === "frame-face-not-lent");
    expect(found.map((f) => [f.severity, f.where])).toEqual([["warning", "brand.views.fonts.1"]]);
    expect(found[0]!.message).toContain('"The map"');
  });

  it("is judged by graview view check: its manifest's problems, and a warning a face with the fix", () => {
    const said = frameViewCheck(map, store(), [HELD, LORA]);
    expect(said.problems).toEqual([]);
    expect(said.warnings.map((one) => [one.code, one.family])).toEqual([["frame-face-not-lent", "Lora"]]);
    expect(said.warnings[0]!.fix).toContain('{ "family": "Lora", "src": "/graview/assets/<sha256>.woff2" }');
    expect(frameViewCheck(map, store(), [HELD]).warnings).toEqual([]);
    expect(frameViewCheck({ ...map, attach: "nothing" }, store(), []).problems).toEqual(['The view attaches to "nothing", which is no kind of this app.']);
  });
});
