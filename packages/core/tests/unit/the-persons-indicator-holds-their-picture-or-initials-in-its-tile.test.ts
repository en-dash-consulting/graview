// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { INDICATOR_VIEWBOX, personIndicator } from "../../src/index.js";

/**
 * THE PERSON'S INDICATOR (Graview HQ feature:f-one-menu-as-drawn): the
 * Graview symbol, shortened, at the top right of every page, its top tile a
 * mask that holds the person — their picture, else their initials, else
 * nothing for somebody not signed in — and the one opener of their menu.
 */
const drawn = (markup: string): SVGSVGElement => {
  const at = document.createElement("div");
  at.innerHTML = markup;
  return at.querySelector("svg")!;
};

describe("personIndicator", () => {
  it("draws the picture in the tile, clipped by the tile's own mask named by the id given", () => {
    const svg = drawn(personIndicator({ picture: "/people/ada.jpg", initials: "AO", id: "ada-tile" }));
    const image = svg.querySelector("image")!;
    expect(image.getAttribute("href")).toBe("/people/ada.jpg");
    expect(image.getAttribute("clip-path")).toBe("url(#ada-tile)");
    expect(svg.querySelector("clipPath")!.id).toBe("ada-tile");
    // The picture over the initials: where it loads it covers them, where it is refused they still say the person.
    expect(svg.querySelector("text")!.textContent).toBe("A");
    expect(svg.querySelector("text")!.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(svg.getAttribute("viewBox")).toBe(INDICATOR_VIEWBOX);
  });

  it("draws the initials where there is no picture, at most two, in capitals, and one, larger, at a bar's size", () => {
    const large = drawn(personIndicator({ initials: "ada", size: 48 }));
    expect(large.querySelector("image")).toBeNull();
    expect(large.querySelector("text")!.textContent).toBe("AD");
    const small = drawn(personIndicator({ initials: "ada", size: 28 }));
    expect(small.querySelector("text")!.textContent).toBe("A");
    expect(Number(small.querySelector("text")!.getAttribute("font-size"))).toBeGreaterThan(Number(large.querySelector("text")!.getAttribute("font-size")));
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

  it("is as tall as asked, its width in the shortened symbol's proportion", () => {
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
