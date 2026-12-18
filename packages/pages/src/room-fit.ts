/**
 * HOW TALL A ROOM STANDS ON A PAGE THE WINDOW SCROLLS, in the page's own
 * coordinates: from its top to where what is seen ends, never past the
 * window's foot, and never too short to write in.
 *
 * A phone's keyboard shrinks only what is seen, and WebKit scrolls the page
 * to bring the focused field into sight. Measured as if the page stood at
 * its top, the room shrank by that scroll a second time, and the message box
 * jumped up with a blank gap left above the keyboard. Measured where what is
 * seen ends on the page as it is scrolled, the room ends at the keyboard.
 * The window's foot caps it, so scrolling down to what stands below the room
 * never makes it longer.
 */
export function roomHeightOnThePage(at: {
  /** The room's top, from the page's top. */
  readonly top: number;
  /** The window's height, the keyboard not counted (the layout viewport's). */
  readonly window: number;
  /** Where what is seen begins, from the page's top (`visualViewport.pageTop`). */
  readonly seenTop: number;
  /** How tall what is seen is (`visualViewport.height`). */
  readonly seen: number;
}): number {
  return Math.max(320, Math.round(Math.min(at.window, at.seenTop + at.seen) - at.top));
}
