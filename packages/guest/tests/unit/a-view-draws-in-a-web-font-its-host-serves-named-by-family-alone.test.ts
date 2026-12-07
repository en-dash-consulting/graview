// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { frameFonts, loadViewFonts, viewFontAddress } from "../../src/host/fonts.js";

/**
 * A VIEW DRAWS IN A WEB FONT ITS HOST SERVES, NAMED BY FAMILY ALONE
 * (Graview HQ feature:f-view-brand-fonts). `brand.views.fonts: [{ family:
 * "Merriweather" }]` is a web font the page loads as it loads the brand's
 * own faces (the embed's `fontsLink`), so the view's host fetches no file
 * for it and says nothing of it: a view's stylesheet names it as any face in
 * the document. A frame, whose document is not the page's and which is
 * handed only a face's bytes, is told it is not lent. A file the app
 * uploaded (`/graview/assets/<sha>.woff2`) beside it is lent as before.
 */
const SHA = "c".repeat(64);
const HELD = { family: "Mill Serif", src: `/graview/assets/${SHA}.woff2` };
const asset = (path: string) => `https://app.example${path}`;

let made: string[];
class FakeFontFace {
  readonly status = "unloaded";
  constructor(readonly family: string) {
    made.push(family);
  }
  load() {
    return Promise.resolve(this);
  }
}
const backs: (() => void)[] = [];
beforeEach(() => {
  made = [];
  Object.assign(window, { FontFace: FakeFontFace, fetch: () => Promise.resolve(new Response(new Uint8Array(64), { headers: { "content-type": "font/woff2" } })) });
  Object.defineProperty(document, "fonts", { value: { add: () => undefined, delete: () => undefined }, configurable: true });
});
afterEach(() => {
  for (const back of backs.splice(0)) back();
});

describe("a face lent by its family alone", () => {
  it("is the page's: no address, and nothing refused", () => {
    expect(viewFontAddress({ family: "Merriweather" }, {})).toEqual({ page: true });
    expect(viewFontAddress({ family: "Montserrat", weight: "400 700" }, { asset })).toEqual({ page: true });
  });

  it("loads no file and says nothing, while a file the app uploaded beside it is lent", async () => {
    const said: string[] = [];
    backs.push(loadViewFonts(document, [{ family: "Merriweather" }, HELD], { asset }, (one) => said.push(one)));
    await new Promise((done) => setTimeout(done, 20));
    expect(made).toEqual(["Mill Serif"]);
    expect(said).toEqual([]);
  });

  it("is still held to a plain family name", () => {
    expect(viewFontAddress({ family: 'Merri"; } body {' } as never, {})).toEqual({ refused: expect.stringContaining("letters, digits and hyphens") });
  });

  it("is said not lent to a frame, which is handed only a face's file", async () => {
    const said: string[] = [];
    const codes: string[] = [];
    const lent = await frameFonts([{ family: "Merriweather" }, HELD], { asset, fetch: window.fetch }, (one, problem) => (said.push(one), codes.push(problem.code)));
    expect(lent.map((one) => one.family)).toEqual(["Mill Serif"]);
    expect(said).toEqual([expect.stringContaining('The app\'s face "Merriweather" for its views is not lent to a frame')]);
    expect(codes).toEqual(["face-not-lent"]);
  });
});
