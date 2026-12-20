// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createKitRenderer } from "../../src/host/kit.js";
import { createOpenRenderer } from "../../src/host/open-render.js";

/**
 * A WORKER VIEW'S DRAWING KEEPS TO ITS SHARE of the page's time. A renderer that answers false has
 * its view stopped as slow (draw-budget.ts).
 */
const element = (id: string, name: string, more: object = {}) => ({ id, type: 1, element: name, attributes: {}, properties: {}, eventListeners: {}, children: [], ...more });
const insert = (node: unknown) => [0, "~", node, 0];

describe.each([
  ["the open kit", "div", (into: HTMLElement) => createOpenRenderer(into, { origin: "https://fair.example" })],
  ["the components", "gv-group", (into: HTMLElement) => createKitRenderer(into, { onEvent: () => undefined })],
] as const)("a worker view drawn in %s", (_kit, name, drawn) => {
  const render = () => {
    const into = document.createElement("div");
    return { into, renderer: drawn(into) };
  };

  it("is stopped where one batch brings more than a view may", () => {
    const children = Array.from({ length: 20_000 }, () => null);
    const names = Object.fromEntries(Array.from({ length: 20_000 }, (_, at) => [`x${at}`, "1"]));
    for (const shared of [{ children }, { attributes: names }, { properties: names }, { eventListeners: names }]) {
      const { renderer } = render();
      const began = performance.now();
      expect(renderer.apply([insert(element("all", name, { children: Array.from({ length: 600 }, (_, at) => element(`n${at}`, name, shared)) }))])).toBe(false);
      expect(performance.now() - began).toBeLessThan(3_000);
    }
  });

  it("asks within one node whether its time is spent", () => {
    const { renderer } = render();
    let asked = 0;
    expect(renderer.apply([insert(element("all", name, { children: Array.from({ length: 5_000 }, (_, at) => element(`n${at}`, name)) }))], () => (asked += 1) > 5)).toBe(false);
    expect(renderer.size).toBeLessThan(400);
  });

  it("draws nothing of what is no word", () => {
    let deep: unknown = "x";
    for (let at = 0; at < 30; at += 1) deep = [deep, deep];
    const { renderer, into } = render();
    expect(renderer.apply([insert({ id: "t", type: 3, data: deep }), insert(element("e", deep as string)), insert(element("b", name, { attributes: new Uint8Array(20_000_000), properties: new Uint8Array(20_000_000) })), [3, "b", deep, "x"], [2, "t", deep]])).toBe(true);
    expect(into.textContent).toBe("");
  });

  it("draws as many as a view may", () => {
    const { renderer } = render();
    expect(renderer.apply([insert(element("all", name, { children: Array.from({ length: 1_500 }, (_, at) => element(`n${at}`, name, { children: [{ id: `t${at}`, type: 3, data: "." }] })) }))])).toBe(true);
    expect(renderer.size).toBeGreaterThan(1_900);
  });
});
