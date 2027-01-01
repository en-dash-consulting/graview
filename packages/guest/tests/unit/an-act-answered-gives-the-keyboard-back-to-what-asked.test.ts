// @vitest-environment jsdom
import "@graview/core/serving";
import { afterEach, describe, expect, it } from "vitest";
import { Store, type Principal } from "@graview/core";
import { confirmActs } from "../../src/host/confirm-act.js";
import { fair, passerBy } from "./fair.js";

/*
 * AN ACT ANSWERED GIVES THE KEYBOARD BACK TO WHAT ASKED (Graview HQ
 * feature:f-place-lens-cancel-keeps-keyboard). The `present` harness's
 * watch saw Escape on Cancel in a place's lens leave the keyboard on the
 * page's body: the dialog went with the button that held it. Answered any
 * way, it goes back to the view's frame the person pressed in, and where
 * that has gone, to the nearest box around the view that takes it.
 */
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

afterEach(() => {
  (document.activeElement as HTMLElement | null)?.blur();
  document.body.replaceChildren();
});

function aView() {
  const lens = document.body.appendChild(document.createElement("div"));
  lens.tabIndex = 0;
  lens.setAttribute("data-testid", "place-lens");
  const holder = lens.appendChild(document.createElement("div"));
  const frame = holder.appendChild(document.createElement("iframe"));
  frame.tabIndex = 0;
  return { lens, holder, frame };
}
function ask(holder: HTMLElement, store: Store<never>, principal: Principal) {
  return confirmActs(holder, { store, principal, title: "Frame sheet", calls: [{ name: "say-coming", args: { label: "Ada", people: 2 } }], signal: new AbortController().signal });
}
const asked = () => document.querySelector<HTMLDialogElement>("dialog[data-graview-confirm-act]")!;

describe("an act answered gives the keyboard back to what asked", () => {
  it("is back on the frame after Escape on Cancel", async () => {
    const { holder, frame } = aView();
    frame.focus();
    const answer = ask(holder, fair() as never, passerBy);
    const cancel = asked().querySelector<HTMLElement>("[data-cancel]")!;
    expect(document.activeElement).toBe(cancel);
    asked().dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(await answer).toBe(false);
    expect(document.activeElement).toBe(frame);
  });

  it("is back on the frame after Cancel is pressed", async () => {
    const { holder, frame } = aView();
    frame.focus();
    const answer = ask(holder, fair() as never, passerBy);
    asked().querySelector<HTMLElement>("[data-cancel]")!.click();
    expect(await answer).toBe(false);
    expect(document.activeElement).toBe(frame);
  });

  it("goes to the box around the view where the frame that asked has gone", async () => {
    const { lens, holder, frame } = aView();
    frame.focus();
    const answer = ask(holder, fair() as never, passerBy);
    frame.remove();
    asked().dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(await answer).toBe(false);
    expect(document.activeElement).toBe(lens);
  });

  it("is left where something else took it", async () => {
    const { holder, frame } = aView();
    const elsewhere = document.body.appendChild(document.createElement("button"));
    frame.focus();
    const answer = ask(holder, fair() as never, passerBy);
    elsewhere.focus();
    asked().dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(await answer).toBe(false);
    expect(document.activeElement).toBe(elsewhere);
  });
});
