/**
 * THE PERSON'S INDICATOR AS DRAWN (Graview HQ feature:f-indicator-shape-b,
 * the tile alone by feature:f-indicator-bigger-tile-no-dot, the logo's plane
 * by feature:f-indicator-is-the-logos-plane): the plane and nothing else,
 * filling the indicator, about 28px tall in a control a
 * tool's size whose hit area is at least 44 by 44. One reading, shared by
 * every harness that photographs it (the bar in `chrome`, the free-standing
 * one in `graverse`), so they judge the same drawing.
 */

/** The tile's points and stroke, as `personIndicator` (`@graview/core`) draws them. */
export const THE_TILE = Object.freeze({ points: "1,21 22,1 51,1 28,31", stroke: 2 });

/**
 * Read in the page (`page.evaluate(indicatorShape, selector)`): what the
 * indicator in the control `selector` names draws, how tall its tile stands
 * and how large the area that presses the control is (read with
 * `elementFromPoint` at the 44px square about its middle, not off its box,
 * which is a tool's size on the bar). Self-contained: it runs in the page.
 */
export function indicatorShape(selector) {
  const control = document.querySelector(selector);
  const svg = control?.querySelector("svg[data-graview-indicator]");
  if (!control || !svg) return null;
  const drawn = [...svg.querySelectorAll("*")].filter((el) => !el.closest("defs"));
  const tile = svg.querySelector('polygon[data-part="tile"]');
  const box = svg.getBoundingClientRect();
  const drawnBox = control.getBoundingClientRect();
  // The tile as drawn: its outline's geometry in the drawing's units (getBBox, which leaves the stroke out in every engine) and the stroke,
  // half of it outside on each side, scaled to the pixels the drawing stands in.
  const scale = box.height / (svg.viewBox?.baseVal?.height || box.height);
  const tileTall = tile ? Math.round((tile.getBBox().height + Number(tile.getAttribute("stroke-width") ?? 0)) * scale * 10) / 10 : 0;
  // The area that presses it, not the box it is drawn in: the control is a tool's size on the bar, and reaches 44 by 44 around its middle
  // (an invisible ::before). Each corner of the 44px square about its middle, and the middles of its edges, a hair inside, must land on the control.
  const middle = { x: (drawnBox.left + drawnBox.right) / 2, y: (drawnBox.top + drawnBox.bottom) / 2 };
  const reach = (dx, dy) => {
    const x = middle.x + dx;
    const y = middle.y + dy;
    const at = document.elementFromPoint(x, y);
    return { x: Math.round(x), y: Math.round(y), on: at !== null && control.contains(at) };
  };
  const half = 22 - 0.5;
  const points = [reach(-half, -half), reach(half, -half), reach(-half, half), reach(half, half), reach(0, -half), reach(0, half), reach(-half, 0), reach(half, 0)];
  const missed = points.filter((one) => !one.on);
  const hit = { width: missed.length === 0 ? 44 : 0, height: missed.length === 0 ? 44 : 0, ...(missed.length > 0 ? { missed: missed.map(({ x, y }) => `${x},${y}`) } : {}) };
  return {
    parts: drawn.map((el) => `${el.tagName.toLowerCase()}${el.getAttribute("data-part") ? `:${el.getAttribute("data-part")}` : ""}`),
    tile: tile?.getAttribute("points") ?? null,
    masked: [...svg.querySelectorAll("image, text")].every((el) => /^url\(#/.test(el.getAttribute("clip-path") ?? "")),
    tall: Math.round(box.height * 10) / 10,
    tileTall,
    drawnIn: `${Math.round(drawnBox.width)}x${Math.round(drawnBox.height)}`,
    controlTall: Math.round(drawnBox.height * 10) / 10,
    hit,
  };
}

/**
 * The tile alone: its fill, its outline and the person inside (a picture, initials, or neither), no dot or anything else;
 * the tile 24 to 28px tall and filling the drawing; the control a tool's size (28 to 32px tall); a hit area at least 44 by 44.
 */
export function isTheTileAlone(shape) {
  if (!shape) return false;
  const allowed = new Set(["polygon:fill", "polygon:tile", "text", "image"]);
  return (
    shape.tile === THE_TILE.points &&
    shape.parts.every((part) => allowed.has(part)) &&
    shape.parts.filter((part) => part === "polygon:tile").length === 1 &&
    shape.masked &&
    shape.tileTall >= 24 &&
    shape.tileTall <= 28 &&
    Math.abs(shape.tileTall - shape.tall) <= 1 &&
    shape.controlTall >= 28 &&
    shape.controlTall <= 32 &&
    shape.hit.width >= 44 &&
    shape.hit.height >= 44
  );
}
