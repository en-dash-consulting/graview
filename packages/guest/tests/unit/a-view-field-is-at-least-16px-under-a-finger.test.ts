import { describe, expect, it } from "vitest";
import { REGION_CSS } from "../../src/host/open-draw.js";

/**
 * A FIELD A WORKER VIEW DRAWS IS AT LEAST 16PX UNDER A FINGER (Graview HQ
 * feature:f-inputs-16px-on-ios), as every field the framework draws is:
 * iOS Safari zooms the page in on a smaller one as it takes the keyboard.
 */
describe("a field a worker view draws", () => {
  it("is held to 16px under a coarse pointer by the region's own sheet, and nowhere else", () => {
    expect(REGION_CSS).toMatch(/@media \(pointer: coarse\) \{ \[data-graview-view-root\] :is\(input[^{]*select, textarea\) \{ font-size: max\(16px, 1em\) !important; \} \}/);
    expect(REGION_CSS.match(/max\(16px/g)).toHaveLength(1);
  });
});
