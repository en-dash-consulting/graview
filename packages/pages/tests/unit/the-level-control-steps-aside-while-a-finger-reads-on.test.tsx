// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act, useRef } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { useStepsAside } from "../../src/steps-aside.js";

/**
 * THE LEVEL CONTROL STEPS ASIDE WHILE A FINGER READS ON (feature:f-derived-home-gallery-unframed).
 * On a phone the control stood over a row or two at every moment of a
 * scroll. A finger's scroll toward the end puts it below the window; the
 * first scroll back, the end of the page, or the keyboard reaching it
 * brings it back. A scroll no finger made leaves it where it is.
 */
function Control({ on, phone }: { readonly on: boolean; readonly phone: number }) {
  const box = useRef<HTMLDivElement>(null);
  const aside = useStepsAside(box, on, phone);
  return (
    <div ref={box} data-aside={aside ? "yes" : "no"}>
      <button type="button">Page</button>
    </div>
  );
}

/** A box that scrolls, its height and scroll set by hand: jsdom lays nothing out. */
function scroller(): HTMLElement & { to(top: number): void } {
  const box = document.createElement("div") as unknown as HTMLElement & { to(top: number): void };
  let top = 0;
  Object.defineProperty(box, "scrollTop", { get: () => top });
  Object.defineProperty(box, "scrollHeight", { get: () => 4000 });
  Object.defineProperty(box, "clientHeight", { get: () => 800 });
  box.to = (next: number) => {
    top = next;
    box.dispatchEvent(new Event("scroll"));
  };
  document.body.appendChild(box);
  return box;
}

async function mounted(on: boolean, phone: number, run: (control: HTMLElement, page: ReturnType<typeof scroller>) => Promise<void>) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const page = scroller();
  const root = createRoot(host);
  await act(async () => root.render(<Control on={on} phone={phone} />));
  try {
    await run(host.firstElementChild as HTMLElement, page);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    page.remove();
  }
}

const finger = () => window.dispatchEvent(new Event("touchstart"));

describe("the level control on a phone", () => {
  it("steps below the window while a finger scrolls on, and comes back on the first scroll back", async () => {
    await mounted(true, 4000, async (control, page) => {
      await act(async () => page.to(100));
      finger();
      await act(async () => page.to(400));
      expect(control.dataset["aside"]).toBe("yes");
      await act(async () => page.to(380));
      expect(control.dataset["aside"]).toBe("no");
    });
  });

  it("comes back at the end of the page, where the room under the last row is", async () => {
    await mounted(true, 4000, async (control, page) => {
      await act(async () => page.to(100));
      finger();
      await act(async () => page.to(1500));
      expect(control.dataset["aside"]).toBe("yes");
      await act(async () => page.to(3200));
      expect(control.dataset["aside"]).toBe("no");
    });
  });

  it("comes back when the window turns or widens", async () => {
    await mounted(true, 4000, async (control, page) => {
      await act(async () => page.to(100));
      finger();
      await act(async () => page.to(900));
      expect(control.dataset["aside"]).toBe("yes");
      await act(async () => window.dispatchEvent(new Event("resize")));
      expect(control.dataset["aside"]).toBe("no");
    });
  });

  it("comes back when the keyboard reaches it", async () => {
    await mounted(true, 4000, async (control, page) => {
      await act(async () => page.to(100));
      finger();
      await act(async () => page.to(900));
      expect(control.dataset["aside"]).toBe("yes");
      await act(async () => control.querySelector("button")!.focus());
      expect(control.dataset["aside"]).toBe("no");
    });
  });

  it("stays where it is for a scroll no finger made, wider than a phone, and off the page's level", async () => {
    await mounted(true, 4000, async (control, page) => {
      await act(async () => page.to(100));
      await act(async () => page.to(900));
      expect(control.dataset["aside"]).toBe("no");
    });
    await mounted(true, 320, async (control, page) => {
      await act(async () => page.to(100));
      finger();
      await act(async () => page.to(900));
      expect(control.dataset["aside"]).toBe("no");
    });
    await mounted(false, 4000, async (control, page) => {
      await act(async () => page.to(100));
      finger();
      await act(async () => page.to(900));
      expect(control.dataset["aside"]).toBe("no");
    });
  });
});
