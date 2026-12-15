// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createOpenDrawing, REGION_CSS } from "../../src/host/open-draw.js";

/**
 * A VIEW'S LONG LIST IS DRAWN NEAR THE SCREEN (Graview HQ
 * feature:f-long-list-draws-near-the-screen).
 *
 * HQ's Changelog, a worker view of every release, lagged: three hundred
 * releases' notes laid out and painted however far they were scrolled
 * past. A view marks the element that holds its rows `data-window`, and
 * the host keeps every row in the page — the list's count and its order
 * are the whole list's — but only the rows within a screen of the window
 * hold what the view drew; every other stands empty, as tall as it was.
 * What the view changes in a far row is kept, and drawn when it comes
 * near; the keyboard's row and two either side are always drawn; Find and
 * printing draw every row.
 *
 * jsdom has no IntersectionObserver: the one here says what the test tells
 * it to, as the window would.
 */
const INSERT = 0;
const TEXT = 2;

type Entry = { target: Element; isIntersecting: boolean };
let watchers: { callback: (entries: Entry[]) => void; watched: Set<Element> }[] = [];
class Watcher {
  readonly watched = new Set<Element>();
  constructor(readonly callback: (entries: Entry[]) => void) {
    watchers.push(this);
  }
  observe(target: Element) {
    this.watched.add(target);
  }
  unobserve(target: Element) {
    this.watched.delete(target);
  }
  disconnect() {
    this.watched.clear();
  }
}
const real = globalThis.IntersectionObserver;
beforeEach(() => {
  watchers = [];
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = Watcher;
});
afterEach(() => {
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = real;
});
/** The window, saying which rows are within a screen of it. */
const say = (rows: readonly Element[], near: (row: Element, at: number) => boolean) => watchers[0]!.callback(rows.map((target, at) => ({ target, isIntersecting: near(target, at) })));

let ids = 0;
const element = (name: string, attributes: Record<string, string> = {}, children: unknown[] = []) => ({ id: `n${(ids += 1)}`, type: 1, element: name, attributes, children });
const text = (data: string) => ({ id: `n${(ids += 1)}`, type: 3, data });

async function drawList(count: number, attributes: Record<string, string> = { "data-window": "" }) {
  const host = document.createElement("div");
  document.body.append(host);
  const shadow = host.attachShadow({ mode: "open" });
  const drawing = createOpenDrawing(shadow, { origin: "https://app.example", send: () => undefined });
  const texts: string[] = [];
  const rows = Array.from({ length: count }, (_, at) => {
    const said = text(`Release ${at}`);
    texts.push(said.id);
    return element("li", { "data-key": `r${at}` }, [element("h3", {}, [element("a", { "data-record": `release:${at}` }, [said])]), element("p", {}, [text(`What ${at} brought.`)]), element("button", {}, [text("Notes")])]);
  });
  const list = element("ol", attributes, rows);
  drawing.apply([[INSERT, "~", list, 0]]);
  // The rows the view added are seen as the batch ends.
  await Promise.resolve();
  const ol = shadow.querySelector("ol")!;
  return { host, shadow, drawing, ol, rows: () => [...ol.children], filled: () => [...ol.children].filter((row) => row.childElementCount > 0).length, texts, ids: rows.map((row) => row.id) };
}

describe("a view's long list", () => {
  it("keeps every row in the page, and fills only the first before the window is asked", async () => {
    const { rows, filled, drawing } = await drawList(300);
    expect(rows()).toHaveLength(300);
    expect(filled()).toBeLessThanOrEqual(30);
    expect(rows()[299]!.hasAttribute("data-graview-far")).toBe(true);
    drawing.dispose();
  });

  it("fills the rows the window reaches, and empties the rows it leaves to their height", async () => {
    const { rows, filled, drawing } = await drawList(300);
    Object.defineProperty(rows()[0]!, "offsetHeight", { value: 120 });
    say(rows(), (_, at) => at >= 140 && at < 170);
    expect(filled()).toBe(30);
    expect(rows()[150]!.querySelector("a")?.textContent).toBe("Release 150");
    expect(rows()[0]!.childElementCount).toBe(0);
    expect((rows()[0] as HTMLElement).style.getPropertyValue("--graview-far-height")).toBe("120px");
    drawing.dispose();
  });

  it("holds a far row to its height, whatever the view's own rules say", () => {
    expect(REGION_CSS).toMatch(/\[data-graview-far\][^}]*height: var\(--graview-far-height[^}]*!important/);
  });

  it("keeps what the view changes in a far row, and draws it when the row comes near", async () => {
    const { rows, drawing, texts, ids } = await drawList(300);
    expect(rows()[200]!.childElementCount).toBe(0);
    drawing.apply([[TEXT, texts[200], "Release 200, renamed"]]);
    drawing.apply([[INSERT, ids[200], element("p", {}, [text("A note added far away.")]), 2]]);
    say(rows(), (_, at) => at === 200);
    expect(rows()[200]!.textContent).toContain("Release 200, renamed");
    expect(rows()[200]!.textContent).toContain("A note added far away.");
    drawing.dispose();
  });

  it("keeps the row the keyboard is in, and two either side, drawn as the window leaves them", async () => {
    const { rows, drawing } = await drawList(300);
    say(rows(), (_, at) => at < 30);
    rows()[10]!.querySelector("button")!.focus();
    say(rows(), (_, at) => at >= 200 && at < 230);
    for (const at of [8, 9, 10, 11, 12]) expect(rows()[at]!.childElementCount).toBeGreaterThan(0);
    expect(rows()[7]!.childElementCount).toBe(0);
    expect(rows()[13]!.childElementCount).toBe(0);
    drawing.dispose();
  });

  it("fills the rows either side of a row the keyboard comes to", async () => {
    const { rows, drawing, shadow } = await drawList(300);
    say(rows(), (_, at) => at < 30);
    // The keyboard comes to row 40, as Tab would from a row of the view.
    rows()[40]!.setAttribute("tabindex", "-1");
    (rows()[40] as HTMLElement).focus();
    expect(shadow.activeElement).toBe(rows()[40]);
    for (const at of [38, 39, 41, 42]) expect(rows()[at]!.childElementCount).toBeGreaterThan(0);
    drawing.dispose();
  });

  it("fills every row for Find, and near the window again after a press", async () => {
    const { rows, filled, drawing } = await drawList(300);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "f", ctrlKey: true }));
    expect(filled()).toBe(300);
    window.dispatchEvent(new Event("pointerdown"));
    // Asked again where every row is: the window says, and the far ones empty.
    expect(watchers[0]!.watched.size).toBe(300);
    say(rows(), (_, at) => at < 30);
    expect(filled()).toBe(30);
    drawing.dispose();
  });

  it("fills every row to be printed, and near the window again once printed", async () => {
    const { rows, filled, drawing } = await drawList(300);
    window.dispatchEvent(new Event("beforeprint"));
    expect(filled()).toBe(300);
    window.dispatchEvent(new Event("afterprint"));
    say(rows(), (_, at) => at < 30);
    expect(filled()).toBe(30);
    drawing.dispose();
  });

  it("draws a short list, or one not marked, as it is", async () => {
    const short = await drawList(40);
    expect(short.filled()).toBe(40);
    short.drawing.dispose();
    const plain = await drawList(300, {});
    expect(plain.filled()).toBe(300);
    plain.drawing.dispose();
  });
});
