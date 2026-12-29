import { describe, expect, it } from "vitest";
// @ts-expect-error — a plain .mjs module, without types.
import { pinnedEdge, scrollsOutFrom } from "../scripts/lib/watch.mjs";

/**
 * THE WATCH JUDGES A COVER A PAGE CAN SCROLL OUT FROM (scripts/lib/watch.mjs,
 * `control-covered`). A bar pinned to an edge covers nothing a person can
 * scroll out from under it, and does cover what is already as far as it can
 * go. Which way is "out" is read from the edge the bar is stuck to: the one
 * face's bar, `position: fixed; top: 0`, reads `bottom: 852px` in Chromium at
 * 900 tall, and judged by middles, "Sort and filter why this is here" under
 * its lower edge at a page's end was said covered or not by where a slow
 * frame left the two (rooms, at 1440 wide, on a loaded runner).
 */
type Rect = { top: number; bottom: number };
const VIEWPORT = 900;
/* The one face's bar: 48 tall, fixed at the top. */
const BAR: Rect = { top: 0, bottom: 48 };
const fixedAtTop = { position: "fixed", top: "0px", bottom: `${VIEWPORT - BAR.bottom}px` };

describe("which edge a pinned bar is stuck to", () => {
  it("is the top for a fixed bar at the top whose bottom Chromium resolves to a length", () => {
    expect(pinnedEdge(fixedAtTop)).toBe("top");
  });

  it("is the top for the bar of a face in an embed's box, wherever the box stands in the window", () => {
    /* `contain: layout paint` pins it to the box: drawn at 600 to 648 of a 900-tall window, its insets still read against the box. */
    expect(pinnedEdge(fixedAtTop)).toBe("top");
    expect(scrollsOutFrom(pinnedEdge(fixedAtTop), { top: 610, bottom: 650 }, { top: 600, bottom: 648 }, [{ up: 800, down: 0 }])).toBe(true);
  });

  it("is the bottom for a fixed bar at the foot whose top resolves to a length", () => {
    expect(pinnedEdge({ position: "fixed", top: "840px", bottom: "0px" })).toBe("bottom");
  });

  it("is the one inset a sticky bar sets", () => {
    expect(pinnedEdge({ position: "sticky", top: "0px", bottom: "auto" })).toBe("top");
    expect(pinnedEdge({ position: "sticky", top: "auto", bottom: "0px" })).toBe("bottom");
  });

  it("is nothing for a bar as far from both edges, or one that sets neither", () => {
    expect(pinnedEdge({ position: "fixed", top: "0px", bottom: "0px" })).toBeNull();
    expect(pinnedEdge({ position: "sticky", top: "auto", bottom: "auto" })).toBeNull();
  });
});

describe("a control under a pinned bar", () => {
  /* A link mostly above the window's top, its lower part under the bar: its middle is above the bar's. */
  const link: Rect = { top: -10, bottom: 30 };

  it("is not covered at a page's end when the bar is at the top and the page scrolls back up (rooms, 1440 wide)", () => {
    const edge = pinnedEdge(fixedAtTop);
    expect(scrollsOutFrom(edge, link, BAR, [{ up: 1200, down: 0 }])).toBe(true);
  });

  it("was said covered there when the bar's edge was left to the two middles", () => {
    expect(scrollsOutFrom(null, link, BAR, [{ up: 1200, down: 0 }])).toBe(false);
  });

  it("is covered by a bar at the top when the page cannot scroll up any further", () => {
    const edge = pinnedEdge(fixedAtTop);
    expect(scrollsOutFrom(edge, { top: 10, bottom: 40 }, BAR, [{ up: 0, down: 3000 }])).toBe(false);
  });

  it("is covered by a bar at the top when the page scrolls up, but not far enough", () => {
    const edge = pinnedEdge(fixedAtTop);
    expect(scrollsOutFrom(edge, { top: 10, bottom: 40 }, BAR, [{ up: 20, down: 0 }])).toBe(false);
    expect(scrollsOutFrom(edge, { top: 10, bottom: 40 }, BAR, [{ up: 38, down: 0 }])).toBe(true);
  });

  it("is covered by a bar at the foot when the page is at its end, and not while it scrolls on", () => {
    const foot: Rect = { top: 840, bottom: 900 };
    const row: Rect = { top: 830, bottom: 870 };
    const edge = pinnedEdge({ position: "fixed", top: "840px", bottom: "0px" });
    expect(scrollsOutFrom(edge, row, foot, [{ up: 2000, down: 0 }])).toBe(false);
    expect(scrollsOutFrom(edge, row, foot, [{ up: 0, down: 400 }])).toBe(true);
  });

  it("is covered when no box it scrolls in holds the bar still", () => {
    expect(scrollsOutFrom("top", { top: 10, bottom: 40 }, BAR, [])).toBe(false);
  });
});

describe("a control a press reaches clear of a pinned handle", () => {
  /* A phone's sheet at 375 wide: its height handle, fixed, 28 tall, stands 14 pixels into the sheet's top at 295. */
  const HANDLE: Rect = { top: 281, bottom: 309 };
  const handle = { position: "fixed", top: "281px", bottom: "358px" };
  /* "+Add a feature", 28 tall, with the sheet scrolled 12 pixels down its list. */
  const scrolled: Rect = { top: 295, bottom: 323 };

  it("is not covered when the sheet scrolls back far enough to clear the points a press is judged at (focus-clear, Firefox)", () => {
    expect(scrollsOutFrom(pinnedEdge(handle), scrolled, HANDLE, [{ up: 12, down: 3000 }])).toBe(true);
  });

  it("is covered when the sheet cannot scroll far enough to clear those points", () => {
    expect(scrollsOutFrom(pinnedEdge(handle), scrolled, HANDLE, [{ up: 5, down: 3000 }])).toBe(false);
    /* Seven clears them; six leaves the upper quarter's row a pixel under the handle. */
    expect(scrollsOutFrom(pinnedEdge(handle), scrolled, HANDLE, [{ up: 7, down: 3000 }])).toBe(true);
    expect(scrollsOutFrom(pinnedEdge(handle), scrolled, HANDLE, [{ up: 6, down: 3000 }])).toBe(false);
  });
});
