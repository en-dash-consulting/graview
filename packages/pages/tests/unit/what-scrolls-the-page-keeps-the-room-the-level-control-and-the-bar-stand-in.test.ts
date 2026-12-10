import { describe, expect, it } from "vitest";
import { BAR_ROOM_PROPERTY, FOCUS_AIR, barRoom, clearOfBar, clearOfControl } from "../../src/focus-clear.js";
import { ROWS_CSS } from "../../src/page-typography.js";

/* The window at a phone's width, the control at its bottom left, the bar at its top. */
const WINDOW = { left: 0, top: 0, right: 375, bottom: 667 };
const CONTROL = { left: 16, top: 603, right: 312, bottom: 651 };
const BAR = { left: 0, top: 0, right: 375, bottom: 56 };
const link = (top: number, left = 20, right = 355) => ({ left, top, right, bottom: top + 24 });

describe("what scrolls the page keeps the room the level control and the bar stand in", () => {
  it("keeps at its top the bar's height, with air", () => {
    expect(barRoom(WINDOW, BAR)).toBe(56 + FOCUS_AIR);
  });

  it("keeps none at the top of a panel the bar stands above, nor where no bar is drawn", () => {
    expect(barRoom({ left: 0, top: 56, right: 700, bottom: 800 }, BAR)).toBe(0);
    expect(barRoom(WINDOW, null)).toBe(0);
  });

  it("moves a link the control stands over up clear of it, with air", () => {
    expect(clearOfControl(link(631), [CONTROL], 56)).toBe(631 + 24 - 603 + FOCUS_AIR);
  });

  it("follows the control where it is lifted, as a safe area or a sheet below lifts it", () => {
    const lifted = { ...CONTROL, top: CONTROL.top - 34, bottom: CONTROL.bottom - 34 };
    expect(clearOfControl(link(580), [lifted], 56)).toBe(580 + 24 - 569 + FOCUS_AIR);
  });

  it("clears the highest of the control's parts over it, the timeline over the levels where the window is narrow", () => {
    const timeline = { left: 16, top: 560, right: 359, bottom: 596 };
    expect(clearOfControl(link(590), [CONTROL, timeline], 56)).toBe(590 + 24 - 560 + FOCUS_AIR);
  });

  it("moves nothing that stands beside the control, as a room's composer at the window's foot does", () => {
    expect(clearOfControl(link(631, 360, 1080), [CONTROL], 56)).toBe(0);
  });

  it("never moves a thing taller than the room so far its top goes under the bar", () => {
    const tall = { left: 20, top: 120, right: 355, bottom: 660 };
    expect(clearOfControl(tall, [CONTROL], 56)).toBe(120 - 56 - FOCUS_AIR);
  });

  it("moves a link the bar stands over back down clear of it, and nothing below the bar", () => {
    expect(clearOfBar(link(36), BAR)).toBe(36 - 56 - FOCUS_AIR);
    expect(clearOfBar(link(120), BAR)).toBe(0);
    expect(clearOfBar(link(36), null)).toBe(0);
  });

  it("moves nothing where no control is drawn", () => {
    expect(clearOfControl(link(631), [], 56)).toBe(0);
  });

  it("lets a group's heading jumped to count only the room the scroll padding does not already keep for the bar", () => {
    const rule = ROWS_CSS.match(/\.graview-group-head\{[^}]*\}/)?.[0] ?? "";
    expect(rule).toContain(`scroll-margin-top:max(.5rem,calc(4rem - var(${BAR_ROOM_PROPERTY},0px)))`);
  });
});
