import { describe, expect, it } from "vitest";
import { themeBaseCss } from "../../src/theme.js";

/**
 * A FIELD IS AT LEAST 16PX UNDER A FINGER (Graview HQ
 * feature:f-inputs-16px-on-ios). iOS Safari zooms the page in on a field
 * whose text is smaller as it takes the keyboard. The theme's sheet holds
 * every field a person types into to 16px under a coarse pointer, and
 * nothing else: not under a mouse, not a checkbox or a button, and in an
 * embed not a field of the host's own page. A worker view's region holds
 * the fields it draws to the same floor (guest's
 * a-view-field-is-at-least-16px-under-a-finger). That a phone computes it is the
 * viewport harness's `aFieldUnderAFingerIsNeverUnder16px`.
 */
const floor = /@media \(pointer: coarse\) \{ ([^{]+) \{ font-size: max\(16px, 1em\) !important; \} \}/;

describe("the floor under a field", () => {
  it("is in the page's sheet, under a coarse pointer alone, for what a person types into", () => {
    const rule = floor.exec(themeBaseCss("light"));
    expect(rule).not.toBeNull();
    expect(rule![1]!).toContain("textarea");
    expect(rule![1]!).toContain("select");
    for (const left of ["checkbox", "radio", "range", "button", "submit", "file"]) expect(rule![1]!).toContain(`:not([type="${left}"])`);
  });

  it("stays inside an embed's box, never reaching a field of the host's page", () => {
    const rule = floor.exec(themeBaseCss("light", undefined, { scope: ".gv-box" }));
    expect(rule).not.toBeNull();
    const selectors = rule![1]!.split(/,\s*(?![^(]*\))/);
    expect(selectors.length).toBe(3);
    for (const selector of selectors) expect(selector.startsWith(":where(.gv-box) ")).toBe(true);
  });

});
