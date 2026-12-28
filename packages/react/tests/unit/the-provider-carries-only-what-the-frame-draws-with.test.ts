import { describe, expect, it } from "vitest";
import * as drawing from "../../src/drawing.js";
import * as main from "../../src/index.js";
import * as provider from "../../src/provider.js";
import * as windowed from "../../src/windowed.js";

/*
 * THE PROVIDER CARRIES ONLY WHAT THE FRAME DRAWS WITH. Every face's frame
 * imports `@graview/react/provider` before anything is drawn, and a bundler
 * places a whole file in the first chunk when the first chunk can reach it
 * and any chunk uses it — so a hook only a drawn view calls, re-exported
 * there, rides in every hosted page's first chunk. What only a drawn view
 * uses is `@graview/react/drawing`'s, and this list keeps it there.
 */
const DRAWN_ONLY = [
  "anchorOf",
  "AUDIENCE_ROW",
  "kitConnector",
  // A face's own sections of the context menu: drawn only once a menu is.
  "MenuSections",
  // A host's own rows of the context menu, given around a face (Roadmap f-host-context-menu-items).
  "HostMenuItems",
  "NOTHING_FOUND",
  "alsoWhenSectionsArrive",
  "placeOthers",
  // A section of a view under the cursor, and what the view's place lends its revision: read once a menu is opened in a drawn view.
  "sectionsArrive",
  // Whether a right-click on a page's own parts waits for "Make … better" (Roadmap f-make-any-page-better).
  "partsWanted",
  "sectionsWanted",
  "sectionUnderNow",
  // The record a view drew under a press, and the element a face reads in its place (Graview HQ feature:f-view-menu-suggests-under-pointer).
  "recordBoxesOnPage",
  "recordInView",
  "outOfViews",
  "setViewPlace",
  "viewPlaceOf",
  "useActivity",
  "useAttention",
  "useDrawnSize",
  "useEditableFields",
  "useFlagged",
  "useImplicated",
  "useKit",
  "useMarqueeRoom",
  "useMenuPrepare",
  "useMenuSections",
  "useReached",
  "useTextMeasure",
  "ViewBoundary",
];

describe("@graview/react/provider", () => {
  it("leaves what only a drawn view uses to @graview/react/drawing", () => {
    expect(Object.keys(drawing).sort()).toEqual([...DRAWN_ONLY].sort());
    expect(DRAWN_ONLY.filter((name) => name in provider)).toEqual([]);
  });

  it("exports nothing @graview/react does not: both narrow entries are parts of the whole", () => {
    expect(Object.keys(provider).filter((name) => !(name in main))).toEqual([]);
    expect(Object.keys(drawing).filter((name) => !(name in main))).toEqual([]);
  });

  /*
   * A worker view's host, fetched with the view, answers `graview.kind` with
   * the readers `useKind` reads through: a module a lazy part uses and the
   * first chunk reaches is placed in the first chunk, so no entry a page
   * imports first re-exports them, nor `@graview/react`, which the studio
   * and the scene carry.
   */
  it("leaves the paged reads to @graview/react/windowed alone", () => {
    const names = Object.keys(windowed);
    expect(names).toContain("useKind");
    expect(names.filter((name) => name in provider || name in drawing || name in main)).toEqual([]);
  });

  it("still hands the frame where a caught error is told", () => {
    expect(provider.ErrorReportContext).toBe(main.ErrorReportContext);
  });
});
