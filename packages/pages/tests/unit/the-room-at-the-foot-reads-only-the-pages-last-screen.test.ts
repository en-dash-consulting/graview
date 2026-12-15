// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { lowestSaidPart } from "../../src/foot-room.js";

/**
 * THE ROOM AT THE PAGE'S FOOT READS ONLY THE PAGE'S LAST SCREEN (Graview HQ
 * feature:f-status-board-quick-on-a-phone).
 *
 * The room the page keeps under the level control was measured by reading
 * every element of the page, its box and its style, on every change: on
 * HQ's stage board, two thousand cards and ninety-seven thousand pixels,
 * three to four hundred milliseconds on a phone, again with each card a
 * scroll drew. Only what ends in the scroll's last screen can stand under
 * the control there, so a box that ends above it is passed over whole.
 *
 * jsdom lays nothing out: each block here is 100 pixels, one under another,
 * its words in a paragraph as tall as it is, and each box read is counted.
 */
const real = Element.prototype.getBoundingClientRect;
afterEach(() => {
  Element.prototype.getBoundingClientRect = real;
  document.body.innerHTML = "";
});

function page(blocks: number) {
  const plane = document.createElement("div");
  for (let at = 0; at < blocks; at++) {
    const block = document.createElement("section");
    block.dataset["at"] = String(at);
    const words = document.createElement("p");
    words.textContent = `Card ${at}`;
    block.append(words);
    plane.append(block);
  }
  const spacer = document.createElement("div");
  plane.append(spacer);
  document.body.append(plane);
  let read = 0;
  Element.prototype.getBoundingClientRect = function (this: Element) {
    read += 1;
    const block = this.closest<HTMLElement>("[data-at]");
    const top = block ? Number(block.dataset["at"]) * 100 : 0;
    const height = block ? 100 : 0;
    return { top, bottom: top + height, height, left: 0, right: 390, width: block ? 390 : 0, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
  };
  return { plane, spacer, read: () => read };
}

describe("the room at the page's foot", () => {
  it("is measured against the lowest words in the control's column", () => {
    const { plane, spacer } = page(20);
    expect(lowestSaidPart(plane, spacer, { from: 1500, columns: [{ left: 300, right: 380 }], top0: 0, scrollY: 0 })).toBe(2000);
  });

  it("reads only the boxes that end in the last screen, however long the page", () => {
    const { plane, spacer, read } = page(2000);
    const lowest = lowestSaidPart(plane, spacer, { from: 2000 * 100 - 800, columns: [{ left: 300, right: 380 }], top0: 0, scrollY: 0 });
    expect(lowest).toBe(200_000);
    // The last eight blocks and their words, and a look at each block above them: never every element twice over.
    expect(read()).toBeLessThan(2000 + 40);
    expect(read()).toBeLessThan(plane.querySelectorAll("*").length);
  });

  it("says there is nothing when nothing stands in the control's column", () => {
    const { plane, spacer } = page(20);
    expect(lowestSaidPart(plane, spacer, { from: 1500, columns: [{ left: 500, right: 560 }], top0: 0, scrollY: 0 })).toBe(-Infinity);
  });
});
