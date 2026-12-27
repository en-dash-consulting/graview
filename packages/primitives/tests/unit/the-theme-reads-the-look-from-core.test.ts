import { brandFromAccent, SCHEMES, SHAPE, shapeOf, TYPOGRAPHY, typographyOf, type Brand } from "@graview/core";
import { describe, expect, it } from "vitest";
import { GRAVIEW_BRAND, themeCss } from "../../src/index.js";

/*
 * FR-73. The sheet's shape, type and block lighting are @graview/core's
 * `SHAPE`, `TYPOGRAPHY` and `isoShade` — so a host that dresses its pages
 * from core emits exactly what this sheet does, for every brand.
 */
const accent = brandFromAccent({ accent: "#c2577a", base: SCHEMES as never });
if (!accent.ok) throw new Error(accent.why);
const BRANDS: Record<string, Brand> = {
  "the framework's": GRAVIEW_BRAND,
  "an accent-derived": { name: "Accent", schemes: accent.schemes },
  "a square, tight, set-in-Inter": { name: "Square", schemes: SCHEMES, shape: { radius: 4, density: 0.8 }, typography: { body: "Inter, sans-serif", display: "Fraunces, serif" } },
};
const flat = (css: string) => css.replace(/\s+/g, " ");

describe("themeCss reads the look from core", () => {
  it("names the framework's faces as its own brand's", () => {
    expect(GRAVIEW_BRAND.typography).toEqual({ body: TYPOGRAPHY.body, mono: TYPOGRAPHY.mono });
  });

  for (const [name, brand] of Object.entries(BRANDS)) {
    for (const scheme of ["light", "dark"] as const) {
      it(`emits core's shape, type and lighting for ${name} brand in ${scheme}`, () => {
        const css = flat(themeCss(scheme, brand));
        const shape = shapeOf(brand);
        const type = typographyOf(brand);
        expect(css).toContain(`--graview-radius: ${shape.radius}px;`);
        expect(css).toContain(`--graview-radius-sm: ${shape.radiusSmall}px;`);
        expect(css).toContain(`--graview-pad: ${shape.pad}px;`);
        expect(css).toContain(`--graview-pad-sm: ${shape.padSmall}px;`);
        expect(css).toContain(`--graview-gap: ${shape.gap}px;`);
        expect(css).toContain(`--graview-font-body: ${type.body};`);
        expect(css).toContain(`--graview-font-display: ${type.display};`);
        expect(css).toContain(`--graview-font-mono: ${type.mono};`);
        // The city's ground is drawn in the ground's own ink by state, not in a kind's lit hue: its rules came off this sheet with the ground (Roadmap f-map-shows-state).
        expect(css).not.toContain(".graview-iso-roof");
      });
    }
  }

  it("draws the framework's own numbers for a brand that declares no shape — the values a host mirrored by hand", () => {
    const css = themeCss("light");
    expect(css).toContain(`--graview-radius: ${SHAPE.radius}px;`);
    expect(css).toContain("--graview-radius: 8px;");
    expect(css).toContain("--graview-pad: 15px;");
  });

  it("writes a brand's face named alone with a generic family to fall back to while it loads (HQ feature:f-brand-stack-generic-fallback)", () => {
    const brand = { ...GRAVIEW_BRAND, typography: { body: "Montserrat", mono: "Fira Code" } } as Brand;
    const css = themeCss("light", brand);
    expect(css).toContain("--graview-font-body: Montserrat, sans-serif;");
    expect(css).toContain("--graview-font-display: Montserrat, sans-serif;");
    expect(css).toContain("--graview-font-mono: Fira Code, monospace;");
  });
});
