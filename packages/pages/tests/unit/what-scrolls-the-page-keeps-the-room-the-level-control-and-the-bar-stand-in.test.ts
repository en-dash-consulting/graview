import { describe, expect, it } from "vitest";
import { FOCUS_AIR, scrollRoom } from "../../src/focus-clear.js";

/* The window at a phone's width, the control at its bottom left, the bar at its top. */
const WINDOW = { left: 0, top: 0, right: 375, bottom: 667 };
const CONTROL = { left: 16, top: 603, right: 312, bottom: 651 };
const BAR = { left: 0, top: 0, right: 375, bottom: 56 };

describe("what scrolls the page keeps the room the level control and the bar stand in", () => {
  it("keeps at its foot the control's height above the window's bottom, with air", () => {
    expect(scrollRoom(WINDOW, [CONTROL], null)).toEqual({ top: 0, bottom: 667 - 603 + FOCUS_AIR });
  });

  it("keeps at its top the bar's height, with air", () => {
    expect(scrollRoom(WINDOW, [CONTROL], BAR).top).toBe(56 + FOCUS_AIR);
  });

  it("follows the control where it is lifted, as a safe area or a sheet below lifts it", () => {
    const lifted = { ...CONTROL, top: CONTROL.top - 34, bottom: CONTROL.bottom - 34 };
    expect(scrollRoom(WINDOW, [lifted], null).bottom).toBe(667 - 569 + FOCUS_AIR);
  });

  it("takes the highest of the control's parts, the timeline over the levels where the window is narrow", () => {
    const timeline = { left: 16, top: 560, right: 359, bottom: 596 };
    expect(scrollRoom(WINDOW, [CONTROL, timeline], null).bottom).toBe(667 - 560 + FOCUS_AIR);
  });

  it("keeps none where the control stands beside what scrolls, as a phone's sheet at Nearby below it", () => {
    const sheet = { left: 0, top: 660, right: 375, bottom: 667 + 300 };
    const above = { left: 16, top: 600, right: 312, bottom: 648 };
    expect(scrollRoom(sheet, [above], null).bottom).toBe(0);
  });

  it("keeps none at the top of a panel the bar stands above", () => {
    const panel = { left: 0, top: 56, right: 700, bottom: 800 };
    expect(scrollRoom(panel, [], BAR)).toEqual({ top: 0, bottom: 0 });
  });

  it("keeps none where no control is drawn", () => {
    expect(scrollRoom(WINDOW, [], null)).toEqual({ top: 0, bottom: 0 });
  });
});
