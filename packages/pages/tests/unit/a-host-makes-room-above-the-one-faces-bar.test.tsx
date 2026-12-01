// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineNode, Store } from "@graview/core";
import { registerDefaultViews } from "@graview/primitives";
import { createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp, type PageContext } from "../../src/index.js";
import { aimAt, belowTheStrip, cityArea, CITY, faceView, PAGE, pageBox, PANEL, panelBox, panelRange } from "../../src/one-place-geometry.js";
import { theOneFaceHasCome } from "./on-the-one-face.js";

/**
 * A HOST CAN MAKE ROOM ABOVE THE ONE FACE'S BAR (Graview HQ
 * feature:f-host-top-inset). Graview Cloud keeps a strip of its own at the
 * window's top (its staff announcements); the one face sized everything from
 * the window and read no offset, so the strip covered the bar. A host says
 * how tall its strip stands (`--graview-host-top`, or the mount's `hostTop`,
 * which writes it): the bar stands at its foot, and the page, the panel, the
 * Map and the level control are laid out under the bar, in the window's
 * height that is left. With none the face is as it was. The browser harness
 * (`pnpm verify embed-one-face`) holds that nothing is drawn under the strip
 * at 390 and 1280.
 */
const HOST = 48;
const BAR = 56;
const desk = { width: 1280, height: 800 };
const phone = { width: 390, height: 844 };

describe("the one face laid out under a host's strip", () => {
  it("puts the bar's foot under the strip, and counts both as the window's top", () => {
    const view = faceView(desk, { host: HOST, bar: BAR });
    expect(view.host).toBe(HOST);
    expect(view.top).toBe(HOST + BAR);
    expect(view.height).toBe(desk.height);
  });

  it("is the face it always was with no strip, or with a strip that is no length", () => {
    expect(faceView(desk, { bar: BAR })).toEqual({ ...desk, host: 0, top: BAR });
    expect(faceView(desk, { host: Number.NaN, bar: BAR })).toEqual({ ...desk, host: 0, top: BAR });
    expect(faceView(desk, { host: -20, bar: BAR })).toEqual({ ...desk, host: 0, top: BAR });
    const none = faceView(desk, { host: 0, bar: BAR });
    const before = { ...desk, top: BAR };
    for (const level of [PAGE, 0.5, PANEL, 1.5, CITY]) expect(pageBox(level, none)).toEqual(pageBox(level, before));
    expect(panelBox(none)).toEqual(panelBox(before));
  });

  it("cuts what rides past the bar while a level moves at the strip's foot, and nothing with no strip", () => {
    expect(belowTheStrip(0)).toEqual({});
    expect(belowTheStrip(Number.NaN)).toEqual({});
    const cut = belowTheStrip(HOST).clipPath!;
    // A shape in the layer's own corner, which is the window's: from the strip's foot down, as wide as anything.
    expect(cut).toMatch(/^polygon\(/);
    const corners = [...cut.matchAll(/(-?\d+)px (-?\d+)px/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
    expect(Math.min(...corners.map(({ y }) => y))).toBe(HOST);
    expect(Math.min(...corners.map(({ x }) => x))).toBeLessThan(-10_000);
    expect(Math.max(...corners.map(({ x }) => x))).toBeGreaterThan(10_000);
  });

  for (const [name, window] of [["a desk", desk], ["a phone", phone]] as const) {
    it(`lays out the page, the panel and the Map under the bar on ${name}, from the height left`, () => {
      const view = faceView(window, { host: HOST, bar: BAR });
      const left = window.height - HOST - BAR;
      // The page at every level, from the full page to the panel.
      for (const level of [PAGE, 0.25, 0.5, 0.75, PANEL, CITY]) {
        const box = pageBox(level, view);
        expect(box.y).toBeGreaterThanOrEqual(HOST + BAR);
        expect(box.y + box.height).toBeLessThanOrEqual(window.height);
      }
      // A full page is the height left, all of it.
      expect(pageBox(PAGE, view)).toEqual({ x: 0, y: HOST + BAR, width: window.width, height: left });
      // The panel under the bar, its height from what is left.
      const panel = panelBox(view);
      expect(panel.y).toBeGreaterThanOrEqual(HOST + BAR);
      if (name === "a desk") expect(panel.height).toBe(left - 24);
      else expect(panel.y).toBe(Math.round(HOST + BAR + left * panelRange(view).default));
      // The Map's part of the window, and where it aims, under the bar.
      const area = cityArea(panel, view, null, name === "a phone");
      expect(area.y).toBeGreaterThanOrEqual(HOST + BAR);
      for (const level of [PAGE, PANEL, CITY]) expect(aimAt(level, view).y).toBeGreaterThan(HOST + BAR);
      // The same aim as a window that ends at the strip's foot, moved down by it.
      const shorter = { width: window.width, height: window.height - HOST, top: BAR };
      expect(aimAt(CITY, view).y).toBeCloseTo(aimAt(CITY, shorter).y + HOST, 6);
    });
  }
});

describe("the one face reads the host's strip", () => {
  const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks" });
  const schema = createSchema([task]);
  const original = HTMLElement.prototype.getBoundingClientRect;
  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = original;
    document.documentElement.style.removeProperty("--graview-host-top");
    document.body.innerHTML = "";
  });

  async function drawn(extra: Partial<PageContext<typeof schema>>) {
    // A browser sizes the face's probe by `--graview-host-top`; jsdom lays nothing out, so the probe answers as a browser would.
    HTMLElement.prototype.getBoundingClientRect = function () {
      const tall = this.hasAttribute("data-graview-host-top") ? Number.parseFloat(document.documentElement.style.getPropertyValue("--graview-host-top")) || 0 : 0;
      return { left: 0, top: 0, x: 0, y: 0, right: 0, bottom: tall, width: 0, height: tall, toJSON: () => ({}) } as DOMRect;
    };
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const store = new Store({ schema, mutations: [], snapshot: { nodes: [{ id: "t1", kind: "task", label: "Book the van" }] as never, edges: [] } });
    await act(async () => root.render(<PagesApp context={{ store, views: registerDefaultViews(schema, createViews(schema)), ...extra } as PageContext<typeof schema>} initialPath="/tasks" />));
    await theOneFaceHasCome(host);
    const bar = document.querySelector<HTMLElement>("[data-graview-one-face-bar]")!;
    const page = document.querySelector<HTMLElement>("[data-graview-one-place]")!;
    const read = { barTop: bar.style.top, room: page.style.getPropertyValue("--graview-one-face-bar") };
    await act(async () => root.unmount());
    return read;
  }

  it("stands the bar at the strip's foot, and keeps the page's room for both", async () => {
    document.documentElement.style.setProperty("--graview-host-top", `${HOST}px`);
    const read = await drawn({});
    expect(read.barTop).toBe(`${HOST}px`);
    // jsdom draws the bar no height: the room is the strip's.
    expect(read.room).toBe(`${HOST}px`);
  });

  it("stands the bar at the window's top with none", async () => {
    const read = await drawn({});
    expect(read.barTop).toBe("0px");
    expect(read.room).toBe("0px");
  });

  it("keeps none in a box, which is wherever its host put it", async () => {
    document.documentElement.style.setProperty("--graview-host-top", `${HOST}px`);
    const read = await drawn({ embedded: true, inBox: true });
    expect(read.barTop).toBe("0px");
  });
});
