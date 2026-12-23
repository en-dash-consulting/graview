import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Box } from "../../src/one-place-geometry.js";
import { diamondReach, groundGap, placeSigns, placeSignsOnce } from "../../src/one-place-signs.js";

/*
 * EVERY DISTRICT IN SIGHT BESIDE A PAGE SAYS ITS NAME (Graview HQ
 * feature:f-nearby-names-every-district-in-view). What the one face asked at
 * Nearby on Deep Time's Solnhofen, as Nearby frames it, at three sizes: on
 * each the Species district stood in the city's side and said no name. At
 * 1440 its name was clear of the district's "+26" by twelve pixels and put
 * away as "over records", the "+26" taken for a building with a roof over
 * it; at 1100 the room beside it was taken by the views' boards, which stand
 * first; on a phone, by the Dig map's.
 */
const sizes = ["1440", "1100", "390"] as const;
const askedAt = (size: (typeof sizes)[number]) => {
  const asked = JSON.parse(readFileSync(new URL(`./fixtures/deep-time-formation-nearby-${size}.json`, import.meta.url), "utf8"));
  return { ...asked, tiles: new Map<string, Box>(asked.tiles), names: new Map<string, { width: number; height: number }>(asked.names) };
};
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
const VIEWS = ["place:period:timeline", "place:species:tree-of-life", "place:site:dig-map", "place:event:extinctions"];

describe("beside a page, every district in sight says its name, beside its own district", () => {
  for (const size of sizes) {
    describe(`Deep Time's Solnhofen at Nearby, ${size} wide`, () => {
      const asked = askedAt(size);
      const placed = placeSigns(asked);
      const bounds: Box = asked.bounds;
      // In sight as the placing judges it: a sixth of its box or more inside what the camera shows beside the page (on a phone Species stands half under the bar).
      const inSight = [...asked.tiles].filter(([, tile]) => overlap(tile, bounds) >= tile.width * tile.height * 0.15).map(([kind]) => kind);

      it("names every district in sight, Species among them", () => {
        expect(inSight).toContain("species");
        expect(inSight.filter((kind) => !placed.names.has(kind))).toEqual([]);
      });

      it("stands each name whole inside what is shown, beside its own district, on no other name, no other district's ground and nothing kept clear", () => {
        const names = [...placed.names];
        for (const [kind, box] of names) {
          expect(overlap(box, bounds), `${kind} inside`).toBeCloseTo(box.width * box.height, 0);
          expect(groundGap(box, asked.tiles.get(kind)!), `${kind} beside its district`).toBeLessThanOrEqual(asked.nameReach);
          for (const [other, theirs] of names) if (other !== kind) expect(overlap(box, theirs), `${kind} × ${other}`).toBe(0);
          for (const [other, ground] of asked.tiles) if (other !== kind) expect(diamondReach(box, ground), `${kind} on ${other}`).toBeGreaterThanOrEqual(1);
          for (const kept of asked.reserved) expect(overlap(box, kept), `${kind} under the control`).toBe(0);
        }
      });

      it("stands no name on a view's or a list's board, nor across its post", () => {
        const { width, height } = asked.board;
        for (const [key, foot] of placed.feet) {
          if (key.startsWith("record:")) continue;
          const scale = placed.scales.get(key) ?? 1;
          const card = { x: foot.x - (width * scale) / 2, y: foot.y - height * scale, width: width * scale, height: height * scale };
          const post = { x: foot.x - 1, y: foot.y, width: 2, height: placed.posts.get(key) ?? 0 };
          for (const [kind, box] of placed.names) {
            expect(overlap(box, card), `${kind} on ${key}`).toBe(0);
            expect(overlap(box, post), `${kind} across ${key}'s post`).toBe(0);
          }
        }
      });

      if (size !== "390") {
        it("keeps every view's board that stood before, where a view is owed one", () => {
          const before = placeSigns({ ...asked, tiles: new Map([...asked.tiles].filter(([kind]) => kind !== "species")) });
          const owed = VIEWS.filter((key) => key !== "place:species:tree-of-life" && before.feet.has(key));
          expect(owed.filter((key) => !placed.feet.has(key))).toEqual([]);
          expect(placed.feet.has("place:species:tree-of-life")).toBe(true);
        });
      }
    });
  }

  it("names Species at 1440 in the first placing, where its name stands clear of the district's \"+26\"", () => {
    // The "+26" is words: kept clear as a name is, never given a building's roof of air over it, which put the one clear place by Species away.
    const asked = askedAt("1440");
    expect(placeSignsOnce(asked).names.has("species")).toBe(true);
  });
});
