// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { stuckOver } from "../../src/host/stuck.js";
import { watchViewport, type WatchedViewport } from "../../src/host/viewport.js";
import type { GuestViewport } from "../../src/protocol.js";

/**
 * A FRAME IN NEARBY'S SIDE PANEL IS TOLD THE PANEL'S HEIGHT (Graview HQ
 * feature:f-frame-told-its-panels-height). At Nearby the city stands
 * behind the panel, fixed to the window as the one bar is: what is drawn
 * beneath the frame holds none of its top, so a frame that sizes itself
 * to the window it is told of fills the panel and holds still. In a real
 * browser: `scripts/lib/guest-asks-suite.mjs`.
 */
let watched: WatchedViewport | undefined;
afterEach(() => {
  watched?.dispose();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const rect = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 1_280, width: 1_280, height: bottom - top, x: 0, y: top }) as DOMRect;

/** The bar over the window's top, the city behind, and the panel beside it holding the frame (under a heading `above` pixels tall): each fixed, drawn in that order from the top. */
function nearby(top = 60, above = 0) {
  const bar = document.body.appendChild(document.createElement("header"));
  bar.style.position = "fixed";
  const city = document.body.appendChild(document.createElement("div"));
  city.style.position = "fixed";
  const panel = document.body.appendChild(document.createElement("div"));
  panel.style.position = "fixed";
  /* It scrolls what it holds once that is taller than its 828 pixels: a frame sized to what it was told fits, and does not overflow it. */
  panel.style.overflowY = "auto";
  const heading = panel.appendChild(document.createElement("h2"));
  const iframe = panel.appendChild(document.createElement("iframe"));
  const at = top + above;
  vi.spyOn(bar, "getBoundingClientRect").mockReturnValue(rect(0, 48));
  vi.spyOn(city, "getBoundingClientRect").mockReturnValue(rect(0, 900));
  vi.spyOn(panel, "getBoundingClientRect").mockReturnValue(rect(top, 888));
  vi.spyOn(heading, "getBoundingClientRect").mockReturnValue(rect(top, at));
  vi.spyOn(iframe, "getBoundingClientRect").mockReturnValue(rect(at, at + 378));
  Object.defineProperty(panel, "clientHeight", { value: 888 - top });
  Object.defineProperty(panel, "scrollHeight", { get: () => Number.parseFloat(iframe.style.height) || 378 });
  Object.defineProperty(iframe, "offsetWidth", { value: 1_280 });
  Object.defineProperty(window, "innerHeight", { value: 900, configurable: true });
  Object.defineProperty(document.documentElement, "clientWidth", { value: 1_280, configurable: true });
  /* And, as a browser does, nothing that takes no pointer, as it is given from above: the panel while it moves, and what it holds with it. */
  const takes = (one: Element): boolean => window.getComputedStyle(one).pointerEvents !== "none";
  /* What is drawn at a point, topmost first, as a browser says it: the bar only over its own height, and the city everywhere, under the panel. */
  (document as { elementsFromPoint?: (x: number, y: number) => Element[] }).elementsFromPoint = (_x, y) =>
    [...(y <= 48 ? [bar] : []), ...(y >= top && y < at ? [heading] : []), ...(y >= at && y <= at + 378 ? [iframe] : []), ...(y >= top && y <= 888 ? [panel] : []), city, document.body, document.documentElement].filter(takes);
  return { iframe, panel, city, heading };
}

describe("a frame in Nearby's side panel", () => {
  it("is held under nothing the page draws beneath it: the city behind the panel covers none of the frame's top", () => {
    const { iframe } = nearby();
    expect(stuckOver(window, iframe, 60)).toBe(60);
  });

  it("holds still once it fits while the panel still takes no pointer: the city beneath is not read as over its top", () => {
    const { iframe, panel } = nearby();
    /* Nearby's panel takes no pointer while it moves into place, and the frame in it none with it. */
    panel.style.pointerEvents = "none";
    expect(stuckOver(window, iframe, 60, { throughNoPointer: true })).toBe(60);
    /* And all is put back as it stood. */
    expect(panel.style.pointerEvents).toBe("none");
    expect(iframe.hasAttribute("style")).toBe(false);
  });

  it("holds still with the panel's own heading over the frame's top while the panel takes no pointer", () => {
    const { iframe, panel } = nearby(60, 40);
    panel.style.setProperty("pointer-events", "none", "important");
    expect(stuckOver(window, iframe, 60, { throughNoPointer: true })).toBe(60);
    expect(panel.style.getPropertyValue("pointer-events")).toBe("none");
    expect(panel.style.getPropertyPriority("pointer-events")).toBe("important");
  });

  it("writes once and stops when what takes no pointer cannot be given it: a write that moves nothing is not written again", () => {
    const { iframe, panel } = nearby();
    /* As an `inert` panel, or one whose own stylesheet says `none !important` where a write cannot reach: it computes none whatever is written. */
    const computed = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((one, pseudo) => (one === panel || one === iframe ? ({ ...computed(one, pseudo), pointerEvents: "none" } as CSSStyleDeclaration) : computed(one, pseudo)));
    const writes = vi.spyOn(panel.style, "setProperty");
    stuckOver(window, iframe, 60, { throughNoPointer: true });
    expect(writes.mock.calls.filter(([name, value]) => name === "pointer-events" && value === "auto")).toHaveLength(1);
    expect(panel.style.getPropertyValue("pointer-events")).toBe("");
  });

  it("leaves a region that takes no pointer on purpose as a browser reads it, unless asked: a view's sections do not ask", () => {
    const { iframe, panel } = nearby();
    panel.style.pointerEvents = "none";
    expect(stuckOver(window, iframe, 60)).toBe(510);
  });

  it("is told what is seen of the panel, so a frame that sizes itself to it fills it", () => {
    const { iframe } = nearby();
    const drawn: (() => void)[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((run) => drawn.push(() => run(0)));
    const told: GuestViewport[] = [];
    watched = watchViewport(window as never, { iframe, fits: false, tell: () => (one) => told.push(one) });
    drawn.splice(0).forEach((run) => run());
    expect(told.at(-1)).toEqual({ top: 0, height: 888 - 60, width: 1_280 });
    /* And put back as it stood once what scrolls it was looked for. */
    expect(iframe.style.height).toBe("");
  });

  it("still keeps what stays put over it, drawn above it: the one bar", () => {
    const { iframe } = nearby(48);
    expect(stuckOver(window, iframe, 0)).toBe(48);
  });
});
