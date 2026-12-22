import { describe, expect, it } from "vitest";
import { MEASURE_PICTURED_PAGE } from "@graview/core/revisions";
import { coverageOf, OVERFLOW_PAST_THE_WINDOW, TALLEST_SHOT, wholePlace } from "../../src/shots.js";

/** A page whose place scrolls inside its box: `hidden` is what each measure says is still past the window's foot. */
function pageHiding(...hidden: number[]) {
  const sizes: { width: number; height: number }[] = [];
  const page = {
    async evaluate<T>(fn: string): Promise<T> {
      if (fn === OVERFLOW_PAST_THE_WINDOW) return (hidden.shift() ?? 0) as T;
      return undefined as T;
    },
    async setViewportSize(size: { width: number; height: number }) {
      sizes.push(size);
    },
  };
  return { page, sizes };
}

describe("a full-page shot grows the window to the whole place", () => {
  it("grows the window by what the place's scroller hides, so the picture is the whole place", async () => {
    const { page, sizes } = pageHiding(508, 0);
    expect(await wholePlace(page, 1280, 900)).toBe(1408);
    expect(sizes).toEqual([{ width: 1280, height: 1408 }]);
  });

  it("measures again when the place drew more once it had the room", async () => {
    const { page, sizes } = pageHiding(400, 300, 0);
    expect(await wholePlace(page, 390, 844)).toBe(1544);
    expect(sizes).toEqual([
      { width: 390, height: 1244 },
      { width: 390, height: 1544 },
    ]);
  });

  it("leaves a place that fits the window at the window", async () => {
    const { page, sizes } = pageHiding(0);
    expect(await wholePlace(page, 1280, 900)).toBe(900);
    expect(sizes).toEqual([]);
  });

  it("stops at the tallest picture a browser takes", async () => {
    const { page, sizes } = pageHiding(50_000, 50_000);
    expect(await wholePlace(page, 1280, 900)).toBe(TALLEST_SHOT);
    expect(sizes).toEqual([{ width: 1280, height: TALLEST_SHOT }]);
  });
});

describe("a shot says how much of the place it holds (Roadmap f-revisions-say-what-broke)", () => {
  const measured = (measure: unknown) => ({ evaluate: async <T>(fn: string) => (fn === MEASURE_PICTURED_PAGE ? measure : undefined) as T });

  it("says a place past the tallest picture is pictured only so far, and names the sections below", async () => {
    const coverage = await coverageOf(measured({ height: 20_000, top: 0, window: TALLEST_SHOT, sections: [{ name: "This week", as: "section", top: 900, bottom: 2_000 }, { name: "Archive", as: "section", top: 18_000, bottom: 19_000 }] }));
    expect(coverage?.whole).toBe(false);
    expect(coverage?.said).toBe("First screen only (16,000 of 20,000px); not shown: Archive.");
  });

  it("says a place grown to its whole height is whole", async () => {
    expect((await coverageOf(measured({ height: 1_408, top: 0, window: 1_408, sections: [] })))?.whole).toBe(true);
  });

  it("never stops a picture for a page it could not measure", async () => {
    expect(await coverageOf({ evaluate: async () => Promise.reject(new Error("gone")) })).toBeUndefined();
  });
});

describe("what the place runs past the window (HQ feature:f-preview-draws-the-one-face)", () => {
  /** The measure run over a page with no box that scrolls, whose document is `tall` in a window `window` high. */
  const pastTheWindow = (tall: number, window: number, boxes: { overflowY: string; scrollHeight: number; clientHeight: number }[] = []): number => {
    const document = {
      querySelector: () => null,
      querySelectorAll: () => boxes,
      scrollingElement: { scrollHeight: tall },
      documentElement: { scrollHeight: tall },
    };
    const getComputedStyle = (el: { overflowY: string }) => ({ overflowY: el.overflowY });
    return new Function("document", "getComputedStyle", "innerHeight", `return ${OVERFLOW_PAST_THE_WINDOW};`)(document, getComputedStyle, window) as number;
  };

  it("is what the document runs past the window when the window scrolls the place, as the one face's page does", () => {
    expect(pastTheWindow(1_347, 900)).toBe(447);
  });

  it("is nothing when the document fits the window", () => {
    expect(pastTheWindow(900, 900)).toBe(0);
    expect(pastTheWindow(600, 900)).toBe(0);
  });

  it("is what the place's own scroller hides when there is one, not the document's", () => {
    expect(pastTheWindow(900, 900, [{ overflowY: "auto", scrollHeight: 1_400, clientHeight: 860 }])).toBe(540);
  });
});
