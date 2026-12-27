import { describe, expect, it } from "vitest";
import { isoShade, SCHEMES, SHAPE, shapeOf, stackOf, TYPOGRAPHY, typographyOf } from "../../src/index.js";

/*
 * FR-73. A host reads Graview's shape, type and block lighting from core,
 * beside the palettes, as plain frozen data — `themeCss` reads the same
 * values, and `the-theme-reads-the-look-from-core.test.ts` in primitives
 * holds the sheet to them.
 */
describe("the look is data a host can read", () => {
  it("is the framework's own shape and type", () => {
    expect(SHAPE).toMatchObject({ radius: 8, density: 1, pad: 15, padSmall: 10, gap: 7 });
    expect(TYPOGRAPHY.body).toBe('"Montserrat", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif');
    expect(TYPOGRAPHY.mono).toBe('ui-monospace, SFMono-Regular, "SF Mono", Menlo, monospace');
  });

  it("is frozen all the way down, so nobody restyles the framework by assigning to it", () => {
    expect(Object.isFrozen(SHAPE)).toBe(true);
    expect(Object.isFrozen(TYPOGRAPHY)).toBe(true);
    for (const scheme of ["light", "dark"] as const) {
      const shade = isoShade(scheme);
      expect(Object.isFrozen(shade)).toBe(true);
      for (const face of [shade.roof, shade.right, shade.left, shade.plot, shade.plotEdge]) expect(Object.isFrozen(face)).toBe(true);
    }
  });

  it("is plain data: it survives JSON unchanged, so a worker can be handed it", () => {
    for (const value of [SHAPE, TYPOGRAPHY, isoShade("light"), isoShade("dark")]) expect(JSON.parse(JSON.stringify(value))).toEqual(value);
  });

  it("lights a block brighter toward the sky in both schemes, and not as one lighting inverted", () => {
    for (const scheme of ["light", "dark"] as const) {
      const { roof, right, left } = isoShade(scheme);
      expect(roof.lightness).toBeGreaterThan(right.lightness);
      expect(right.lightness).toBeGreaterThan(left.lightness);
    }
    expect(isoShade("light").roof).toEqual({ saturation: 48, lightness: 82 });
    expect(isoShade("dark").roof).toEqual({ saturation: 42, lightness: 32 });
    expect(isoShade("light").roofEdge).not.toBe(isoShade("dark").roofEdge);
  });

  it("resolves a brand that says nothing to the framework's own pixels", () => {
    expect(shapeOf({})).toEqual({ radius: 8, radiusSmall: 6, pad: 15, padSmall: 10, gap: 7 });
    expect(shapeOf()).toEqual(shapeOf({}));
    expect(typographyOf({})).toEqual({ body: TYPOGRAPHY.body, display: TYPOGRAPHY.body, mono: TYPOGRAPHY.mono, weights: { display: 550, body: 450, label: 600 } });
  });

  it("lets a brand move its radius and density, and every pixel of spacing moves with the one number", () => {
    const square = shapeOf({ shape: { radius: 2, density: 0.8 } });
    expect(square).toEqual({ radius: 2, radiusSmall: 2, pad: 12, padSmall: 8, gap: 6 });
    expect(shapeOf({ shape: { density: 1.4 } })).toMatchObject({ radius: 8, pad: 21 });
  });

  it("gives a brand's display face to the body when it names only one, and its own when it names two", () => {
    expect(typographyOf({ typography: { body: "Inter, sans-serif" } })).toEqual({ body: "Inter, sans-serif", display: "Inter, sans-serif", mono: TYPOGRAPHY.mono, weights: { display: 600, body: 400, label: 600 } });
    expect(typographyOf({ typography: { body: "Inter, sans-serif", display: "Fraunces, serif" } }).display).toBe("Fraunces, serif");
  });

  it("gives a stack that names no generic family one to fall back to, and leaves one that names it as it is (HQ feature:f-brand-stack-generic-fallback)", () => {
    // A brand of only Montserrat draws in the reader's sans while the face loads, not in the browser's default serif.
    expect(typographyOf({ typography: { body: "Montserrat" } })).toMatchObject({ body: "Montserrat, sans-serif", display: "Montserrat, sans-serif" });
    expect(typographyOf({ typography: { body: "Montserrat", display: '"Playfair Display"', mono: "Fira Code" } })).toMatchObject({ body: "Montserrat, sans-serif", display: '"Playfair Display", serif', mono: "Fira Code, monospace" });
    // The display takes the body's generic family where the body names one and the display names no face known here.
    expect(typographyOf({ typography: { body: "Lora, serif", display: "Fraunces" } }).display).toBe("Fraunces, serif");
    expect(typographyOf({ typography: { body: "Inter, system-ui", display: "Montserrat" } }).display).toBe("Montserrat, system-ui");
    // A known face falls back to its own kind, whatever the body names.
    expect(typographyOf({ typography: { body: "Inter, system-ui", display: "Fraunces" } }).display).toBe("Fraunces, serif");
    // A stack that already names one is unchanged; a quoted name is a face's, never a generic one.
    for (const stack of ["Inter, sans-serif", "Fraunces, Georgia, serif", "Inter, system-ui", TYPOGRAPHY.body]) expect(typographyOf({ typography: { body: stack } }).body).toBe(stack);
    expect(typographyOf({ typography: { mono: TYPOGRAPHY.mono } }).mono).toBe(TYPOGRAPHY.mono);
    expect(typographyOf({ typography: { body: '"serif"' } }).body).toBe('"serif", sans-serif');
    // A ui- family only Safari draws is no fallback elsewhere: the generic one still comes after it.
    expect(typographyOf({ typography: { body: "Montserrat, ui-sans-serif" } }).body).toBe("Montserrat, ui-sans-serif, sans-serif");
    expect(typographyOf({ typography: { mono: "ui-monospace, Menlo" } }).mono).toBe("ui-monospace, Menlo, monospace");
    expect(typographyOf({ typography: { body: "Lora, ui-serif" } }).body).toBe("Lora, ui-serif, serif");
    // The framework's own face keeps its own weights.
    expect(typographyOf({}).weights).toEqual({ display: 550, body: 450, label: 600 });
    // The brand it was handed is never rewritten.
    const brand = Object.freeze({ typography: Object.freeze({ body: "Montserrat" }) });
    typographyOf(brand);
    expect(brand.typography.body).toBe("Montserrat");
  });

  it("falls a known face back to the generic family it is drawn like, as a document's stack does", () => {
    // Lora alone falls back to the reader's serif, not their sans; a face of even width to monospace; one not known here to the sans.
    expect(typographyOf({ typography: { body: "Lora" } })).toMatchObject({ body: "Lora, serif", display: "Lora, serif" });
    expect(typographyOf({ typography: { body: "Inter", display: '"EB Garamond"', mono: "JetBrains Mono" } })).toMatchObject({ body: "Inter, sans-serif", display: '"EB Garamond", serif', mono: "JetBrains Mono, monospace" });
    expect(typographyOf({ typography: { body: "Montserrat" } }).body).toBe("Montserrat, sans-serif");
    // The same generic family the document's path picks for the same stack.
    for (const stack of ["Lora", "Merriweather", '"Source Serif 4"', "Georgia", "Fira Code", "Montserrat", "Lora, Fira Code"]) expect(typographyOf({ typography: { body: stack } }).body.split(", ").at(-1)).toBe(stackOf(stack).split(", ").at(-1));
  });

  it("sits beside the palettes it is drawn with: one lighting per scheme the framework ships", () => {
    expect(Object.keys(SCHEMES).sort()).toEqual(["dark", "light"]);
    for (const scheme of Object.keys(SCHEMES) as ("light" | "dark")[]) expect(isoShade(scheme)).toBeDefined();
  });
});
