// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppBar } from "../../src/index.js";

/**
 * THE BAR KEEPS THE KEYBOARD (FR-131). The bar's Find is put away until
 * it is asked for — Search in the one menu (Graview HQ
 * feature:f-one-menu-as-drawn) — and opens its box over the bar's row; put
 * away by Escape, the box gave the keyboard to the page's body — the
 * scene's Find takes Escape for itself and lets go of the keys on an empty
 * box — and a reader on a keyboard had to start again from the top of the
 * page. It goes back to the menu's control it was opened from.
 */
const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

/** A box that behaves as the scene's does: Escape clears the words, and on an empty box lets go of the keys. */
function SceneLikeBox() {
  const [words, setWords] = useState("");
  return (
    <input
      aria-label="Find"
      value={words}
      onChange={(event) => setWords(event.target.value)}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        if (words) setWords("");
        else event.currentTarget.blur();
      }}
    />
  );
}

let host: HTMLDivElement | undefined;
afterEach(() => {
  host?.remove();
  host = undefined;
});

describe("the bar's Find, opened from the one menu", () => {
  it("gives the keyboard back to the menu's control when Escape puts the box away, after the words are cleared first", async () => {
    host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<AppBar brand={undefined} name="Errands" home={{ go: () => undefined, current: true }} places={[]} current={null} reach={{}} tools={null} findBox={<SceneLikeBox />} />);
    });
    const opener = host.querySelector<HTMLButtonElement>('[data-testid="app-menu-open"]')!;
    opener.focus();
    act(() => opener.click());
    for (const end = Date.now() + 4000; !host.querySelector('[data-testid="app-menu-search-open"]'); ) {
      if (Date.now() > end) throw new Error("Search was never drawn in the menu");
      await act(async () => {
        await vi.dynamicImportSettled();
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
    await act(async () => {
      host!.querySelector<HTMLButtonElement>('[data-testid="app-menu-search-open"]')!.click();
      await frame();
      await frame();
    });
    const box = host.querySelector<HTMLInputElement>('[data-testid="app-find"] input')!;
    expect(document.activeElement).toBe(box);
    const escape = () =>
      act(async () => {
        box.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
        await frame();
      });
    // Words in the box: Escape clears them, and the box stays out with the keyboard in it.
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      set.call(box, "stamps");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await escape();
    expect(box.value).toBe("");
    expect(document.activeElement).toBe(box);
    // The empty box: put away, and the keyboard is on the menu's control, not the body.
    await escape();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(opener);
    await act(async () => root.unmount());
  });
});
