// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { INDICATOR_VIEWBOX, personIndicator } from "../../src/index.js";

/**
 * THE PERSON'S INDICATOR (Graview HQ feature:f-one-menu-as-drawn, drawn as
 * the tile alone by feature:f-indicator-bigger-tile-no-dot, the logo's plane
 * by feature:f-indicator-is-the-logos-plane): at the top right of every page, a
 * tile — the logo's upper plane, drawn taller — that is a mask holding the
 * person (their picture, else their initials, else nothing for somebody not
 * signed in), filling the indicator's box. Nothing else: no dot, no stem, no
 * lower tile.
 */
const drawn = (markup: string): SVGSVGElement => {
  const at = document.createElement("div");
  at.innerHTML = markup;
  return at.querySelector("svg")!;
};

describe("personIndicator", () => {
  it("is the tile alone, its box the tile and half its stroke, and nothing else drawn", () => {
    const svg = drawn(personIndicator({ initials: "NB" }));
    expect(INDICATOR_VIEWBOX).toBe("0 0 52 32");
    expect(svg.getAttribute("viewBox")).toBe("0 0 52 32");
    const outline = svg.querySelector('polygon[data-part="tile"]')!;
    // The logo's upper plane, 1.8 times as tall: its left corner low, its back edge level, its front corner lowest.
    expect(outline.getAttribute("points")).toBe("1,21 22,1 51,1 28,31");
    expect(outline.getAttribute("stroke")).toBe("currentColor");
    const stroke = Number(outline.getAttribute("stroke-width"));
    expect(stroke).toBe(2);
    expect(outline.getAttribute("stroke-linejoin")).toBe("round");
    expect(outline.getAttribute("fill")).toBe("none");
    // The box is the tile's extent and half the stroke on every side, so the tile fills it.
    const xs = [1, 22, 51, 28];
    const ys = [21, 1, 1, 31];
    expect(Math.min(...xs) - stroke / 2).toBe(0);
    expect(Math.min(...ys) - stroke / 2).toBe(0);
    expect(Math.max(...xs) + stroke / 2).toBe(52);
    expect(Math.max(...ys) + stroke / 2).toBe(32);
    // The mask is the same tile.
    expect(svg.querySelector("clipPath polygon")!.getAttribute("points")).toBe("1,21 22,1 51,1 28,31");
    // No dot, no stem, no lower tile: no circle, path or line anywhere, and the only polygons are the tile (its fill, its outline, its mask).
    expect(svg.querySelectorAll("circle, ellipse, path, line, polyline, rect").length).toBe(0);
    for (const polygon of svg.querySelectorAll("polygon")) expect(polygon.getAttribute("points")).toBe("1,21 22,1 51,1 28,31");
  });

  it("holds the initials centered in the tile, bold, on a faint fill of the ink", () => {
    const svg = drawn(personIndicator({ initials: "NB", size: 30 }));
    const text = svg.querySelector("text")!;
    expect(text.textContent).toBe("NB");
    expect(text.getAttribute("font-weight")).toBe("700");
    expect(text.getAttribute("text-anchor")).toBe("middle");
    // Halfway between its slanted sides at 14 down, where the tile has most room for its height.
    expect([text.getAttribute("x"), text.getAttribute("y")]).toEqual(["25", "14"]);
    // Two capitals stand inside the tile with room: under half the tile's 30 units.
    expect(Number(text.getAttribute("font-size"))).toBeLessThanOrEqual(14);
    expect(text.getAttribute("clip-path")).toBe(`url(#${svg.querySelector("clipPath")!.id})`);
    const fill = svg.querySelector('polygon[data-part="fill"]')!;
    expect(fill.getAttribute("style")).toContain("currentColor 14%");
  });

  it("covers the tile with the picture, cut to the tile's shape", () => {
    const svg = drawn(personIndicator({ picture: "/people/nb.jpg", initials: "NB", id: "nb" }));
    const image = svg.querySelector("image")!;
    expect(image.getAttribute("preserveAspectRatio")).toBe("xMidYMid slice");
    expect([image.getAttribute("x"), image.getAttribute("y"), image.getAttribute("width"), image.getAttribute("height")]).toEqual(["1", "1", "50", "30"]);
    expect(image.getAttribute("clip-path")).toBe("url(#nb)");
    // The outline over the picture, so the picture never covers the tile's edge.
    const outline = svg.querySelector('polygon[data-part="tile"]')!;
    expect(image.compareDocumentPosition(outline) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("draws the picture in the tile, clipped by the tile's own mask named by the id given", () => {
    const svg = drawn(personIndicator({ picture: "/people/ada.jpg", initials: "AO", id: "ada-tile" }));
    const image = svg.querySelector("image")!;
    expect(image.getAttribute("href")).toBe("/people/ada.jpg");
    expect(image.getAttribute("clip-path")).toBe("url(#ada-tile)");
    expect(svg.querySelector("clipPath")!.id).toBe("ada-tile");
    // The picture over the initials: where it loads it covers them, where it is refused they still say the person.
    expect(svg.querySelector("text")!.textContent).toBe("AO");
    expect(svg.querySelector("text")!.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(svg.getAttribute("viewBox")).toBe(INDICATOR_VIEWBOX);
  });

  it("draws the initials where there is no picture, at most two, in capitals, at any size, and one letter larger", () => {
    const large = drawn(personIndicator({ initials: "ada", size: 48 }));
    expect(large.querySelector("image")).toBeNull();
    expect(large.querySelector("text")!.textContent).toBe("AD");
    const small = drawn(personIndicator({ initials: "ada", size: 30 }));
    expect(small.querySelector("text")!.textContent).toBe("AD");
    const one = drawn(personIndicator({ initials: "a", size: 30 }));
    expect(Number(one.querySelector("text")!.getAttribute("font-size"))).toBeGreaterThan(Number(small.querySelector("text")!.getAttribute("font-size")));
  });

  it("leaves the tile empty for nobody in particular", () => {
    const svg = drawn(personIndicator());
    expect(svg.querySelector("image")).toBeNull();
    expect(svg.querySelector("text")).toBeNull();
    expect(svg.querySelector("clipPath")).not.toBeNull();
  });

  it("is decorative unless it is named, and an image of what it is named when it is", () => {
    expect(drawn(personIndicator({ initials: "AO" })).getAttribute("aria-hidden")).toBe("true");
    const named = drawn(personIndicator({ initials: "AO", title: "Ada Okafor" }));
    expect(named.getAttribute("role")).toBe("img");
    expect(named.getAttribute("aria-label")).toBe("Ada Okafor");
    expect(named.hasAttribute("aria-hidden")).toBe(false);
  });

  it("escapes what it is handed, so a name or an address cannot write markup", () => {
    const svg = drawn(personIndicator({ picture: '/a.jpg"/><script>', title: '<b>"x"</b>' }));
    expect(svg.querySelector("script")).toBeNull();
    expect(svg.querySelector("image")!.getAttribute("href")).toBe('/a.jpg"/><script>');
    expect(svg.getAttribute("aria-label")).toBe('<b>"x"</b>');
  });

  it("is 28 pixels tall unless asked, its width in the tile's box's proportion", () => {
    expect(Number(drawn(personIndicator()).getAttribute("height"))).toBe(28);
    const svg = drawn(personIndicator({ size: 63 }));
    const [, , w, h] = INDICATOR_VIEWBOX.split(" ").map(Number) as [number, number, number, number];
    expect(Number(svg.getAttribute("height"))).toBe(63);
    expect(Number(svg.getAttribute("width"))).toBeCloseTo((63 * w) / h, 1);
  });
});

describe("a host's support chat is named in the one menu as the host says it", () => {
  it("is the host's label where given, else Chat with support", async () => {
    const { supportItemLabel } = await import("../../src/index.js");
    expect(supportItemLabel({ title: "Graview", label: "Chat" })).toBe("Chat");
    expect(supportItemLabel({ title: "Graview" })).toBe("Chat with support");
    expect(supportItemLabel({ title: "Graview", label: "  " })).toBe("Chat with support");
  });

  it("stands at the foot of the host's part unless the host puts it among the app's items", async () => {
    const { supportItemAt } = await import("../../src/index.js");
    expect(supportItemAt({ title: "Graview" })).toBe("host");
    expect(supportItemAt({ title: "Graview", at: "app" })).toBe("app");
  });
});
