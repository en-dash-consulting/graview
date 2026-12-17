// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { usePopover } from "../../src/popover.js";

/**
 * A PANE OPENED FROM INSIDE THE ONE MENU GIVES THE KEYBOARD BACK TO THE
 * MENU'S CONTROL (Graview HQ feature:f-one-menu-as-drawn). Notifications is
 * an item of the menu now: pressed, the menu closes as the inbox opens, so
 * the inbox's trigger is inside a pane nobody can see, and focusing it lands
 * nowhere. Closed, the inbox gives the keyboard to the first place it can
 * land: the trigger where it can take it, else `returnTo` — the mark that
 * opened the menu — never <body>.
 */
function Inbox({ triggerTakesFocus }: { readonly triggerTakesFocus: boolean }) {
  const mark = useRef<HTMLButtonElement>(null);
  const popover = usePopover("inbox", { returnTo: () => mark.current });
  // A trigger that cannot take the keyboard: as one inside a menu that has closed.
  const Trigger = (triggerTakesFocus ? "button" : "span") as "button";
  return (
    <div>
      <button type="button" ref={mark} data-testid="app-menu-open">
        mark
      </button>
      <Trigger data-testid="inbox-button" {...popover.trigger} onClick={popover.toggle}>
        Notifications
      </Trigger>
      {popover.open ? (
        <div data-testid="inbox" {...popover.pane}>
          <button type="button" data-testid="inbox-first">
            first
          </button>
        </div>
      ) : null}
    </div>
  );
}

let root: Root | undefined;
let host: HTMLElement | undefined;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

async function escapeFrom(triggerTakesFocus: boolean): Promise<string | null | undefined> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<Inbox triggerTakesFocus={triggerTakesFocus} />));
  act(() => host!.querySelector<HTMLElement>('[data-testid="inbox-button"]')!.click());
  const first = host.querySelector<HTMLElement>('[data-testid="inbox-first"]')!;
  first.focus();
  expect(document.activeElement).toBe(first);
  act(() => void first.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  // Asked again a frame later where it was left nowhere.
  await act(async () => new Promise((done) => setTimeout(done, 50)));
  expect(host.querySelector('[data-testid="inbox"]')).toBeNull();
  return (document.activeElement as HTMLElement | null)?.dataset["testid"];
}

describe("a pane opened from inside the one menu, closed by Escape", () => {
  it("gives the keyboard back to its trigger where the trigger can take it", async () => {
    expect(await escapeFrom(true)).toBe("inbox-button");
  });

  it("gives it to the menu's control where the trigger cannot, never to the page's body", async () => {
    expect(await escapeFrom(false)).toBe("app-menu-open");
  });
});
