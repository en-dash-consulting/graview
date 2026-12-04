import { colorsIn, composite, contrast, type Rgba } from "@graview/core";
import { describe, expect, it } from "vitest";
import { discographyBrand, PAPER } from "../src/domain/brand.js";

/** `color-mix(in srgb, ground, tint share)`, as the page mixes its paper. */
function paperOf(ground: Rgba): Rgba {
  const tint = colorsIn(PAPER.tint)[0]!;
  const mix = (a: number, b: number) => a * (1 - PAPER.share) + b * PAPER.share;
  return { r: mix(ground.r, tint.r), g: mix(ground.g, tint.g), b: mix(ground.b, tint.b), a: 1 };
}

describe("the liner notes' paper", () => {
  for (const scheme of ["dark", "light"] as const) {
    it(`keeps the accent, the inks and the warning at 4.5:1 on it in ${scheme}`, () => {
      const tokens = discographyBrand.schemes![scheme];
      const paper = paperOf(colorsIn(tokens.ground)[0]!);
      const ratios = (["accent", "ink", "inkMuted", "inkFaint", "warn"] as const).map((role) => ({ role, ratio: Number(contrast(composite(colorsIn(tokens[role])[0]!, paper), paper).toFixed(2)) }));
      expect(ratios.filter((one) => one.ratio < 4.5)).toEqual([]);
    });
  }
});
