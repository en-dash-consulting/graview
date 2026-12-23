import { cameraLimit, type CityFrame } from "@graview/layout";
import { describe, expect, it } from "vitest";
import { reachInto, seenInBox, zoomPoint } from "../../src/scene-seen-part.js";

/*
 * THE SCENE REACHES AND ZOOMS INTO THE PART A READER SEES (Graview HQ
 * feature:f-nearby-names-every-district-in-view). At Nearby the one face's
 * page stands over the right of a 1440×900 window, leaving the city the part
 * under the bar and left of the page. The pan already reached into that part;
 * the reach the ground says (`data-graview-reach`) and a zoom with no pointer
 * still read the whole window: the reach as if nothing stood over the city,
 * and the zoom about the window's middle, which is under the page.
 */
const win = { width: 1440, height: 900 };
// A city closer than it fits: past the window on every side. The reach reads only its extent.
const laid = { ...win, city: { extent: { x: -300, y: -200, width: 2200, height: 1400 } } as unknown as CityFrame };
// The part the page leaves, in the window's terms: under the bar (48), left of the page (636), above the window's foot.
const part = { x: 0, y: 48, width: 636, height: 852 };
// The Scene's own box stands at the window's corner.
const box = { left: 0, top: 0 };

describe("the scene reaches and zooms into the part a reader sees", () => {
  it("says the part in its own box's terms, and none for an empty one", () => {
    expect(seenInBox(part, { left: 10, top: 20 })).toEqual({ x: -10, y: 28, width: 636, height: 852 });
    expect(seenInBox({ ...part, width: 0 }, box)).toBeNull();
    expect(seenInBox(null, box)).toBeNull();
  });

  it("reaches every edge of the city into that part, further than the whole window reaches", () => {
    const seen = seenInBox(part, box);
    const into = reachInto(laid, seen);
    const whole = reachInto(laid, null);
    expect(whole).toEqual(cameraLimit(laid));
    // The city's right edge, at 1900, brought to the page's edge at 636: further than to the window's at 1440.
    expect(into.x).toBeCloseTo(1900 - 636 + 24, 6);
    expect(into.x).toBeGreaterThan(whole.x);
    // Up and down, reckoned from the part under the bar: its top edge, at -200, brought to 48, its foot to 900, or the part's own slack.
    expect(into.y).toBeCloseTo(Math.max(852 * 0.45, 1200 - (48 + 852) + 24, 48 + 200 + 24), 6);
  });

  it("zooms with no pointer about the middle of that part, never the window's, which the page stands over", () => {
    const seen = seenInBox(part, box);
    const middle = zoomPoint(null, seen, { x: win.width / 2, y: win.height / 2 });
    expect(middle).toEqual({ x: 318, y: 474 });
    expect(middle.x).toBeLessThan(part.x + part.width);
  });

  it("zooms about the pointer where there is one, and about the middle the layout zooms about where no part is said", () => {
    expect(zoomPoint({ x: 200, y: 300 }, seenInBox(part, box), { x: 720, y: 450 })).toEqual({ x: 200, y: 300 });
    expect(zoomPoint(null, null, { x: 720, y: 450 })).toEqual({ x: 720, y: 450 });
  });
});
