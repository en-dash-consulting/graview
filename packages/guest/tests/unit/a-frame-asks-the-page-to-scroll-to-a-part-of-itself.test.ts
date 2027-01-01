// @vitest-environment jsdom
import "@graview/core/serving";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openGuest } from "../../src/channel.js";
import { mountGuestView, type MountGuestViewOptions } from "../../src/host/frame.js";
import { bringIntoView } from "../../src/host/viewport.js";
import { GUEST_PROTOCOL } from "../../src/protocol.js";
import { fair, passerBy } from "./fair.js";

/**
 * A FRAME ASKS THE PAGE TO SCROLL TO ONE OF ITS OWN PARTS (Graview HQ
 * feature:f-guest-scroll-host-window): an in-page link or a tour's step in
 * a frame moves the page around it, from a person's press and only then,
 * and only to a part of the frame's own box. In a real browser, at Page,
 * at Nearby and embedded: `scripts/lib/guest-asks-suite.mjs`.
 */
const realNow = Date.now.bind(Date);
let active = false;
Object.defineProperty(navigator, "userActivation", { configurable: true, get: () => ({ isActive: active }) });
const standing: { dispose(): void }[] = [];
afterEach(() => {
  for (const one of standing.splice(0)) one.dispose();
  active = false;
  (document.activeElement as HTMLElement | null)?.blur();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

/** A frame 7,000 pixels tall, 300 below the top of a window the page scrolls. */
function mounted(more: Partial<MountGuestViewOptions<ReturnType<typeof fair>["schema"]>> = {}, asks?: readonly string[]) {
  vi.spyOn(Date, "now").mockImplementation(() => realNow() + 60_000);
  const store = fair();
  const element = document.body.appendChild(document.createElement("div"));
  const frame = mountGuestView(element, { url: "https://views.example/home.html", view: "home", store: store as never, principal: passerBy, ...more });
  standing.push(frame);
  vi.spyOn(frame.iframe, "getBoundingClientRect").mockReturnValue({ top: 300, bottom: 7_300, left: 0, right: 1_024, width: 1_024, height: 7_000, x: 0, y: 300 } as DOMRect);
  Object.defineProperty(frame.iframe, "offsetWidth", { value: 1_024 });
  Object.defineProperty(frame.iframe, "offsetHeight", { value: 7_000 });
  const scrolled = vi.fn();
  window.scrollBy = scrolled as never;
  let hear: ((event: MessageEvent) => void) | undefined;
  const { guest } = openGuest({ listen: (heard) => ((hear = heard), () => undefined), fromHost: () => true, ready: () => undefined }, {});
  vi.spyOn(frame.iframe.contentWindow!, "postMessage").mockImplementation(((data: { asks?: unknown }, _to: string, ports: MessagePort[]) => hear!({ data: asks ? { ...data, asks } : data, ports } as unknown as MessageEvent)) as never);
  window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame.iframe.contentWindow }));
  const press = () => {
    active = true;
    frame.iframe.tabIndex = 0;
    frame.iframe.focus();
  };
  return { frame, guest, press, scrolled };
}

describe("guest.scrollTo", () => {
  it("scrolls nothing with nothing pressed, and asks nobody", async () => {
    const { guest, scrolled } = mounted();
    expect(await guest.scrollTo({ top: 2_000 })).toMatchObject({ ok: false, reason: "no-press" });
    expect(scrolled).not.toHaveBeenCalled();
    expect(document.querySelector("dialog")).toBeNull();
  });

  it("from a press, brings that part of the frame to the top of what is seen", async () => {
    const { guest, press, scrolled } = mounted();
    press();
    expect(await guest.scrollTo({ top: 2_000 })).toEqual({ ok: true });
    expect(scrolled).toHaveBeenCalledWith({ top: 300 + 2_000, behavior: "auto" });
  });

  it("goes no further than leaves the frame filling what is seen", async () => {
    const { guest, press, scrolled } = mounted();
    press();
    await guest.scrollTo({ top: 1e6 });
    /* A second later: a press the page cannot place for sure scrolls once a second. */
    vi.spyOn(Date, "now").mockImplementation(() => realNow() + 62_000);
    press();
    await guest.scrollTo({ top: -5_000 });
    expect(scrolled.mock.calls.map(([to]) => to.top)).toEqual([300 + 7_000 - window.innerHeight, 300]);
  });

  it("moves the page once a second at most on presses it cannot place for sure", async () => {
    /* Just come to the view: the page cannot say the press was this frame's alone. */
    const { guest, press, scrolled } = mounted();
    press();
    expect(await guest.scrollTo({ top: 100 })).toEqual({ ok: true });
    press();
    expect(await guest.scrollTo({ top: 200 })).toMatchObject({ ok: false, reason: "rate-limited" });
    expect(scrolled).toHaveBeenCalledTimes(1);
    vi.spyOn(Date, "now").mockImplementation(() => realNow() + 61_500);
    press();
    expect(await guest.scrollTo({ top: 300 })).toEqual({ ok: true });
    expect(scrolled).toHaveBeenCalledTimes(2);
  });

  it("does nothing for a frame as tall as the window, which scrolls itself", async () => {
    const { guest, press, scrolled } = mounted({ height: "window" });
    press();
    expect(await guest.scrollTo({ top: 2_000 })).toEqual({ ok: true });
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("is refused a distance that is no number, and answered at once by a host that does not scroll", async () => {
    const { guest, press } = mounted();
    press();
    expect(await guest.scrollTo({ top: Number.NaN })).toMatchObject({ ok: false, reason: "malformed" });
    const older = mounted({}, ["open", "open-form", "submit-form", "file", "viewport"]);
    expect(await older.guest.scrollTo({ top: 10 })).toMatchObject({ ok: false, reason: "unsupported" });
  });
});

describe("what scrolls a frame, scrolled to a part of it", () => {
  it("is the box it stands in at Nearby, under what stays put over that box", () => {
    const panel = document.body.appendChild(document.createElement("div"));
    panel.style.overflowY = "auto";
    const iframe = panel.appendChild(document.createElement("iframe"));
    Object.defineProperty(panel, "clientHeight", { value: 800 });
    Object.defineProperty(panel, "scrollHeight", { get: () => Number.parseFloat(iframe.style.height) || 3_000 });
    vi.spyOn(panel, "getBoundingClientRect").mockReturnValue({ top: 60, bottom: 860, left: 0, right: 600, width: 600, height: 800 } as DOMRect);
    vi.spyOn(iframe, "getBoundingClientRect").mockReturnValue({ top: 100, bottom: 3_100, left: 0, right: 600, width: 600, height: 3_000 } as DOMRect);
    Object.defineProperty(iframe, "offsetWidth", { value: 600 });
    Object.defineProperty(iframe, "offsetHeight", { value: 3_000 });
    const scrolled = vi.fn();
    panel.scrollBy = scrolled as never;
    window.scrollBy = vi.fn() as never;
    expect(bringIntoView(window as never, iframe, 1_000, false)).toBe(true);
    expect(scrolled).toHaveBeenCalledWith({ top: 100 + 1_000 - 60, behavior: "auto" });
    expect(window.scrollBy).not.toHaveBeenCalled();
  });
});
