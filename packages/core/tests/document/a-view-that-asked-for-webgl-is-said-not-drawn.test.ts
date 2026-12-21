import { describe, expect, it } from "vitest";
import { describePlace, WEBGL_NOT_DRAWN, type DescribedHostView } from "../../src/describe.js";
import { Store, type AnySchema, type Principal } from "../../src/index.js";
import { compileDocumentWithoutCheck, type GraviewDocument } from "../../src/document/index.js";

/*
 * A VIEW THAT ASKED FOR WEBGL IS SAID NOT DRAWN (Graview HQ
 * feature:f-frame-view-poster-for-pictures). A frame view that draws a
 * globe in WebGL was pictured on a browser with none, and describe_place
 * said the view as if it had drawn. Told what the view asked for that the
 * picture could not draw, its part carries it and says the sentence, and
 * where the view names a still, that the still stands in its place.
 */
const document = {
  format: "graview-document",
  formatVersion: 2,
  name: "Field Notes",
  kinds: { site: { fields: { name: { type: "string", required: true } } } },
} as unknown as GraviewDocument;

const owner: Principal = { kind: "human", id: "u:owner", roles: ["owner"] };
const compiled = compileDocumentWithoutCheck(document);
if (!compiled.ok) throw new Error("does not compile");
const app = compiled.app;
const store = new Store<AnySchema>({ schema: app.schema as AnySchema, mutations: app.mutations ?? [], snapshot: { nodes: [{ id: "s1", kind: "site", name: "North ridge" }], edges: [] } as never });

function said(id: string, views: readonly DescribedHostView[]) {
  const described = describePlace(store, owner, id, { app, today: "2026-12-21", ...(views ? { views } : {}) });
  if (!described.ok) throw new Error(described.error);
  return described.description;
}

describe("a view a picture could not draw", () => {
  it("is said with the sentence, not as a view that drew, where it asked for WebGL", () => {
    const page = said("s1", [{ name: "globe", attach: "site", cardinality: "one", replaces: "page", asked: ["webgl"] }]);
    expect(page.parts).toEqual([{ t: "view", name: "globe", replaces: true, asked: ["webgl"], notDrawn: WEBGL_NOT_DRAWN }]);
    expect(WEBGL_NOT_DRAWN).toBe("this view asked for WebGL, which pictures can't draw");
    expect(page.text).toContain(`[the view "globe", in place of the page]\n  (${WEBGL_NOT_DRAWN})`);
  });

  it("says its poster stands in its place where it names one", () => {
    const page = said("s1", [{ name: "globe", attach: "site", cardinality: "one", replaces: "page", asked: ["webgl"], poster: "cover" }]);
    expect(page.parts[0]).toMatchObject({ asked: ["webgl"], poster: true });
    expect(page.text).toContain("; its poster is drawn in its place)");
  });

  it("is said as before where the picture drew everything it asked for", () => {
    const page = said("s1", [{ name: "globe", attach: "site", cardinality: "one", replaces: "page", poster: "cover" }]);
    expect(page.parts).toEqual([{ t: "view", name: "globe", replaces: true }]);
    expect(page.text).not.toContain("WebGL");
  });
});
