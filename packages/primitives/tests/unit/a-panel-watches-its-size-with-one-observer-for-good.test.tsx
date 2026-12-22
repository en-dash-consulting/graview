// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Panel } from "../../src/index.js";

/**
 * A PANEL WATCHES ITS SIZE WITH ONE OBSERVER FOR GOOD (Graview HQ
 * feature:f-long-board-scrolls-with-headroom-on-a-phone). Whether a panel
 * has more than it shows was asked after every render, with a new
 * observer each time and a measure there and then: each card a long board
 * drew as it scrolled forced a layout in the step that drew it. The
 * observer is made once, and the panel is measured only when it answers —
 * once the browser has laid the page out.
 */
let made = 0;
let measured = 0;
class Counted {
  constructor(private readonly ran: () => void) {
    made++;
  }
  observe() {
    this.ran();
  }
  disconnect() {}
}

let host: HTMLDivElement;
let restore: (() => void) | undefined;
beforeEach(() => {
  made = 0;
  measured = 0;
  host = document.createElement("div");
  document.body.append(host);
  const had = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
  const tall = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollHeight");
  Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, writable: true, value: Counted });
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get() {
      measured++;
      return 0;
    },
  });
  restore = () => {
    if (had) Object.defineProperty(globalThis, "ResizeObserver", had);
    else delete (globalThis as unknown as Record<string, unknown>)["ResizeObserver"];
    if (tall) Object.defineProperty(HTMLElement.prototype, "scrollHeight", tall);
  };
});
afterEach(() => {
  restore?.();
  host.remove();
});

describe("a panel drawn again and again", () => {
  it("keeps the one observer it was given, and is measured only when that observer answers", async () => {
    /*
     * Frames are held until the draws are done: changed words are read the
     * frame after, and jsdom's frame is a 16 ms timer, so on a loaded machine
     * one fell between two draws and counted as a measure in the middle of
     * them. Held, the draws are judged alone, and the frame after reads once
     * for all four.
     */
    const frames: FrameRequestCallback[] = [];
    const raf = Object.getOwnPropertyDescriptor(globalThis, "requestAnimationFrame");
    const caf = Object.getOwnPropertyDescriptor(globalThis, "cancelAnimationFrame");
    Object.defineProperty(globalThis, "requestAnimationFrame", { configurable: true, writable: true, value: (frame: FrameRequestCallback) => frames.push(frame) });
    Object.defineProperty(globalThis, "cancelAnimationFrame", { configurable: true, writable: true, value: (id: number) => frames.splice(id - 1, 1, () => undefined) });
    try {
      const root = createRoot(host);
      for (const words of ["One", "Two", "Three", "Four"]) {
        await act(async () => {
          root.render(
            <Panel title="The week">
              <p>{words}</p>
            </Panel>,
          );
        });
      }
      expect(made).toBe(1);
      // The observer answers as it is given each thing to watch (the scroller and its child), and nothing else measures.
      expect(measured).toBeLessThanOrEqual(2);
      // The words that changed are read once, the frame after, however many draws changed them.
      const drawn = measured;
      await act(async () => {
        for (const frame of frames.splice(0)) frame(0);
      });
      expect(measured).toBe(drawn + 1);
      await act(async () => root.unmount());
    } finally {
      for (const [name, had] of [["requestAnimationFrame", raf], ["cancelAnimationFrame", caf]] as const) {
        if (had) Object.defineProperty(globalThis, name, had);
        else delete (globalThis as unknown as Record<string, unknown>)[name];
      }
    }
  });
});

describe("a panel whose words grow where no box does", () => {
  it("becomes a stop once its bare words outgrow it", async () => {
    let tall = 0;
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get: () => tall });
    const root = createRoot(host);
    await act(async () => {
      root.render(<Panel title="The week">A few words.</Panel>);
    });
    expect(host.querySelector(".graview-scroll")?.getAttribute("tabindex")).toBeNull();
    tall = 4000;
    await act(async () => {
      root.render(<Panel title="The week">{"Many more words. ".repeat(400)}</Panel>);
    });
    await act(async () => {
      await new Promise((done) => setTimeout(done, 50));
    });
    expect(host.querySelector(".graview-scroll")?.getAttribute("tabindex")).toBe("0");
    await act(async () => root.unmount());
  });
});
