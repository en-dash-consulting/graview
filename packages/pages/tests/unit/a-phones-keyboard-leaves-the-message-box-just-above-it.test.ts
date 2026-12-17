import { describe, expect, it } from "vitest";
import { roomHeightOnThePage } from "../../src/room-fit.js";

/**
 * A PHONE'S KEYBOARD LEAVES THE MESSAGE BOX JUST ABOVE IT (Graview HQ
 * feature:f-room-keyboard-jump-on-phone). On a phone the keyboard shrinks
 * only what is seen, and WebKit scrolls the page to bring the focused field
 * into sight. The room used to size itself to the height seen as if the page
 * stood at its top, so once WebKit had scrolled it the room shrank by that
 * much again: the box jumped to the top and a blank gap stood above the
 * keyboard until typing began. The room now ends where what is seen ends,
 * on the page as it is scrolled, and never runs longer than the window.
 * The browser harness (`pnpm verify rooms`) holds it at 390 in WebKit.
 */
const WINDOW = 844;
const KEYBOARD = 313;
const TOP = 70;

describe("a room's height on a page the window scrolls", () => {
  it("fills the window below its top where nothing is in the way", () => {
    expect(roomHeightOnThePage({ top: TOP, window: WINDOW, seenTop: 0, seen: WINDOW })).toBe(WINDOW - TOP);
  });

  it("ends where what is seen ends once WebKit has scrolled the page for the keyboard, so the box stays just above it", () => {
    expect(roomHeightOnThePage({ top: TOP, window: WINDOW, seenTop: KEYBOARD, seen: WINDOW - KEYBOARD })).toBe(WINDOW - TOP);
    expect(roomHeightOnThePage({ top: TOP, window: WINDOW, seenTop: 215, seen: WINDOW - KEYBOARD })).toBe(215 + WINDOW - KEYBOARD - TOP);
  });

  it("shrinks above the keyboard where the page was not scrolled for it", () => {
    expect(roomHeightOnThePage({ top: TOP, window: WINDOW, seenTop: 0, seen: WINDOW - KEYBOARD })).toBe(WINDOW - KEYBOARD - TOP);
  });

  it("never grows past the window as the page is scrolled down to what stands below the room", () => {
    expect(roomHeightOnThePage({ top: TOP, window: WINDOW, seenTop: 176, seen: WINDOW })).toBe(WINDOW - TOP);
  });

  it("keeps a room a phone can still write in on a window too short for one", () => {
    expect(roomHeightOnThePage({ top: TOP, window: 300, seenTop: 0, seen: 300 })).toBe(320);
  });
});
