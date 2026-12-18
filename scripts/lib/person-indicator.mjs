/**
 * THE PERSON'S INDICATOR AS DRAWN (Graview HQ feature:f-indicator-shape-b):
 * shape B, a tile and a dot under it and nothing else, drawn about 30px tall
 * in a control at least 44 by 44. One reading, shared by every harness that
 * photographs it (the bar in `chrome`, the free-standing one in `graverse`),
 * so they judge the same drawing.
 */

/** The tile's points and the dot, as `personIndicator` (`@graview/core`) draws them. */
export const SHAPE_B = Object.freeze({ tile: "8,28 26,8 58,8 40,28", dot: "35,37,3.2" });

/**
 * Read in the page (`page.evaluate(indicatorShape, selector)`): what the
 * indicator in the control `selector` names draws, how tall it stands and
 * how large the control is to press. Self-contained: it runs in the page.
 */
export function indicatorShape(selector) {
  const control = document.querySelector(selector);
  const svg = control?.querySelector("svg[data-graview-indicator]");
  if (!control || !svg) return null;
  const drawn = [...svg.querySelectorAll("*")].filter((el) => !el.closest("defs"));
  const tile = svg.querySelector('polygon[data-part="tile"]');
  const dot = svg.querySelector("circle");
  const box = svg.getBoundingClientRect();
  const hit = control.getBoundingClientRect();
  return {
    parts: drawn.map((el) => `${el.tagName.toLowerCase()}${el.getAttribute("data-part") ? `:${el.getAttribute("data-part")}` : ""}`),
    tile: tile?.getAttribute("points") ?? null,
    dot: dot ? ["cx", "cy", "r"].map((name) => dot.getAttribute(name)).join(",") : null,
    masked: [...svg.querySelectorAll("image, text")].every((el) => /^url\(#/.test(el.getAttribute("clip-path") ?? "")),
    tall: Math.round(box.height * 10) / 10,
    hit: { width: Math.round(hit.width), height: Math.round(hit.height) },
  };
}

/** Shape B and nothing else: the tile, its fill, the dot, and the person inside (a picture, initials, or neither); about 30px tall; a hit area at least 44 by 44. */
export function isShapeB(shape) {
  if (!shape) return false;
  const allowed = new Set(["polygon:fill", "polygon:tile", "circle", "text", "image"]);
  return (
    shape.tile === SHAPE_B.tile &&
    shape.dot === SHAPE_B.dot &&
    shape.parts.every((part) => allowed.has(part)) &&
    shape.parts.filter((part) => part === "circle").length === 1 &&
    shape.parts.filter((part) => part === "polygon:tile").length === 1 &&
    shape.masked &&
    shape.tall >= 28 &&
    shape.tall <= 32 &&
    shape.hit.width >= 44 &&
    shape.hit.height >= 44
  );
}
