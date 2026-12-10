/**
 * TAKING THE KEYBOARD OFF, SAID TO THE WATCH FIRST.
 *
 * A harness blurs the focused control so the keys that follow are the
 * page's (the level keys, a Tab walk from the top, a "/" for Find). The watch
 * judges the press before it a second or two later; when the next step was
 * slow it found the keyboard on <body> and charged that press with the
 * harness's own blur as keyboard-lands-nowhere. `leave()` (watch.mjs) tells
 * it the keyboard was taken off on purpose, so the press before is not
 * charged; one that had already dropped the keyboard still is.
 *
 * Every harness blurs through this, never `document.activeElement.blur()`
 * alone. A page the watch is not on blurs all the same.
 */

/** Off any control, the watch told first. `on` is a Playwright page or frame. */
export const takeKeyboardOff = (on) =>
  on.evaluate(() => {
    window.__graviewWatch?.leave?.();
    // An SVG element takes the keyboard too, and blurs the same way.
    const active = document.activeElement;
    if (active instanceof HTMLElement || active instanceof SVGElement) active.blur();
  });
