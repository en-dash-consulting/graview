// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { Store, type AnySchema } from "@graview/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { sam, threatApp, threatSeed } from "../../../../scripts/fixtures/threat-app.js";
import { connectGuest, type Guest } from "../../src/guest.js";
import { mountGuestView, type GuestFrame } from "../../src/host/frame.js";
import { Presenting, type DeckLink, type RemoteDeck } from "../../src/host/present.js";
import { createGuestHost } from "../../src/host/session.js";
import { createViewRuntime } from "../../src/worker/view-global.js";
import { GUEST_PROTOCOL, type GuestDeck, type GuestProps, type HostHello } from "../../src/protocol.js";
import { bethan, showroom } from "./showroom.js";

/**
 * A PRESENTED VIEW KNOWS AND SETS ITS SLIDE (Graview HQ
 * feature:f-present-mode-view-control). A view that presents is told, on
 * every push, whether its deck is open and which slide shows of how many
 * (`props.deck`), so it can draw a thumbnail grid once left and speaker
 * notes that follow; and it asks for the deck (`graview.present(slide)`,
 * `guest.present(slide)`): open at a slide, go there, or leave. The deck's
 * control goes full screen where the browser can, by its button or F, and
 * offers no button where it cannot; Escape leaves full screen before it
 * leaves the deck. In a browser: `verify-present`.
 */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
/* jsdom's dialog neither opens modal nor closes: as a browser's does, by its attribute. */
const dialogs = HTMLDialogElement.prototype as unknown as { showModal?: () => void; close?: () => void };
dialogs.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
dialogs.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};
const ready = { graview: "guest-ready", protocol: GUEST_PROTOCOL };
let frame: GuestFrame | undefined;
let guest: Guest | undefined;
let root: Root | undefined;
let host: HTMLElement | undefined;
afterEach(async () => {
  guest?.close();
  frame?.dispose();
  frame = undefined;
  guest = undefined;
  if (root) await act(async () => root!.unmount());
  root = undefined;
  host?.remove();
  host = undefined;
  vi.restoreAllMocks();
});

describe("a worker view's runtime", () => {
  it("asks for its deck: open where it stood, at a slide, or left", () => {
    const sent: { type: string; [key: string]: unknown }[] = [];
    const { view } = createViewRuntime({
      send: (request) => sent.push(request as never),
      act: () => Promise.resolve({ type: "answer", id: 1, ok: true, intent: "" }),
      navigate: () => {},
      microtask: (task) => queueMicrotask(task),
      now: () => 0,
      threw: (error) => {
        throw error;
      },
      warn: () => {},
      hardening: () => ({ removed: [], stuck: [], sealed: false }),
    });
    view.present();
    view.present(2);
    view.present(false);
    expect(sent.filter((one) => one.type === "deck")).toEqual([
      { type: "deck", presenting: true },
      { type: "deck", presenting: true, slide: 2 },
      { type: "deck", presenting: false },
    ]);
  });
});

describe("the session", () => {
  const store = () => new Store<AnySchema>({ schema: threatApp.schema, mutations: (threatApp.mutations ?? []) as never, policy: threatApp.policy!, snapshot: structuredClone(threatSeed) as never });

  it("hands on what the view asks of its deck, a whole slide under the most a deck counts, and drops the rest", () => {
    const asked: [boolean, number | undefined][] = [];
    const session = createGuestHost({ store: store(), principal: sam, view: "deck", nonce: "n", send: () => {}, props: () => ({ view: "deck", edges: [], acts: [] }), onDeck: (presenting, slide) => asked.push([presenting, slide]) });
    session.receive({ type: "deck", nonce: "n", presenting: true, slide: 3 });
    session.receive({ type: "deck", nonce: "n", presenting: true });
    session.receive({ type: "deck", nonce: "n", presenting: false });
    session.receive({ type: "deck", nonce: "n", presenting: true, slide: 1.5 });
    session.receive({ type: "deck", nonce: "n", presenting: true, slide: -1 });
    session.receive({ type: "deck", nonce: "n", presenting: true, slide: 100_000 });
    session.receive({ type: "deck", nonce: "n", presenting: "yes" });
    session.receive({ type: "deck", nonce: "other", presenting: true });
    expect(asked).toEqual([
      [true, 3],
      [true, undefined],
      [false, undefined],
    ]);
  });

  it("puts where the deck stands on every push, and nothing where it is in none", () => {
    const pushed: GuestProps[] = [];
    let deck: GuestDeck | undefined = { presenting: true, slide: 1, slides: 4 };
    const session = createGuestHost({ store: store(), principal: sam, view: "deck", nonce: "n", send: (message) => (message.type === "props" ? pushed.push(message.props) : undefined), props: () => ({ view: "deck", edges: [], acts: [] }), deck: () => deck });
    session.push();
    deck = { presenting: false, slide: 1, slides: 4 };
    session.push();
    deck = undefined;
    session.push();
    expect(pushed.map((props) => props.deck)).toEqual([{ presenting: true, slide: 1, slides: 4 }, { presenting: false, slide: 1, slides: 4 }, undefined]);
  });
});

/** A frame whose guest is the client in a document of its own, with four slides. */
function framed(options: { onDeck?: (presenting: boolean, slide?: number) => void; onFullScreen?: () => void; deck?: () => GuestDeck | undefined } = {}) {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const said: [number, number][] = [];
  frame = mountGuestView(element, { url: "https://decks.example/deck.html", view: "deck", store: showroom(), principal: bethan, onSlide: (at, count) => said.push([at, count]), ...options });
  const posted = vi.spyOn(frame.iframe.contentWindow!, "postMessage");
  window.dispatchEvent(new MessageEvent("message", { data: ready, origin: "null", source: frame.iframe.contentWindow }));
  const [hello, , [port]] = posted.mock.calls.at(-1) as unknown as [HostHello, string, MessagePort[]];
  const own = document.implementation.createHTMLDocument("deck");
  own.body.innerHTML = `<section data-slide>One</section><section data-slide>Two</section><section data-slide>Three</section><section data-slide><input></section>`;
  const parent = { postMessage: () => undefined };
  const listeners = new Map<string, Set<(event: Event) => void>>();
  const on = (type: string) => listeners.get(type) ?? listeners.set(type, new Set()).get(type)!;
  const fake = {
    parent,
    document: own,
    MutationObserver,
    scrollTo: () => undefined,
    addEventListener: (type: string, listener: (event: Event) => void) => on(type).add(listener),
    removeEventListener: (type: string, listener: (event: Event) => void) => on(type).delete(listener),
  };
  guest = connectGuest({ window: fake as never });
  for (const listener of [...on("message")]) listener({ data: hello, source: parent, origin: "https://host.example", ports: [port] } as unknown as MessageEvent);
  const press = (key: string, target?: Element) => {
    const event = new KeyboardEvent("keydown", { key, cancelable: true });
    if (target) Object.defineProperty(event, "target", { value: target });
    for (const listener of [...on("keydown")]) listener(event);
    return event.defaultPrevented;
  };
  return { own, said, press, frame, guest };
}

describe("a frame that presents", () => {
  it("goes to a slide by its place, and is told where its deck stands on every push", async () => {
    let state: GuestDeck = { presenting: true, slide: 0, slides: 4 };
    const { said, frame, guest } = framed({ deck: () => state });
    frame.present(true);
    frame.step(2);
    await vi.waitFor(() => expect(said.at(-1)).toEqual([2, 4]));
    frame.step(9);
    await vi.waitFor(() => expect(said.at(-1)).toEqual([3, 4]));
    state = { presenting: true, slide: 3, slides: 4 };
    frame.update();
    await vi.waitFor(() => expect(guest.props?.deck).toEqual({ presenting: true, slide: 3, slides: 4 }));
  });

  it("asks for its deck, open or not, and asks for full screen by F only while it is open and not typed in a field", async () => {
    const asked: [boolean, number | undefined][] = [];
    const full = vi.fn();
    const { own, press, frame, guest } = framed({ onDeck: (presenting, slide) => asked.push([presenting, slide]), onFullScreen: full });
    guest.present(1);
    await vi.waitFor(() => expect(asked).toEqual([[true, 1]]));
    guest.present(false);
    await vi.waitFor(() => expect(asked.at(-1)).toEqual([false, undefined]));
    frame.present(true);
    await settle();
    expect(press("f")).toBe(true);
    await vi.waitFor(() => expect(full).toHaveBeenCalledTimes(1));
    expect(press("F", own.querySelector("input")!)).toBe(false);
    frame.present(false);
    await settle();
    expect(press("f")).toBe(false);
    await settle();
    expect(full).toHaveBeenCalledTimes(1);
  });
});

/** The deck, drawn around a stand-in for a frame, with what it says of itself. */
async function deckOf(remote: RemoteDeck | null = null) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const links: DeckLink[] = [];
  const heard = { current: null as import("../../src/host/present.js").DeckHears | null };
  await act(async () =>
    root!.render(
      <Presenting title="The deck" remote={remote} heard={heard} onDeck={(link) => links.push(link)}>
        <p>Slides</p>
      </Presenting>,
    ),
  );
  const dialog = host.querySelector("dialog")!;
  return { dialog, links, heard, last: () => links.at(-1)! };
}

/** A browser that can go full screen, as jsdom cannot: the page's element goes, and says so. */
function fullScreenable() {
  let element: Element | null = null;
  const changed = () => document.dispatchEvent(new Event("fullscreenchange"));
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => true });
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => element });
  const request = vi.fn(async () => {
    element = document.documentElement;
    changed();
  });
  const exit = vi.fn(async () => {
    element = null;
    changed();
  });
  Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: request });
  Object.defineProperty(document, "exitFullscreen", { configurable: true, value: exit });
  return {
    request,
    exit,
    undo: () => {
      for (const name of ["fullscreenEnabled", "fullscreenElement", "exitFullscreen"]) delete (document as unknown as Record<string, unknown>)[name];
      delete (document.documentElement as unknown as Record<string, unknown>).requestFullscreen;
    },
  };
}

describe("the deck", () => {
  it("says where it stands, and opens, goes to a slide and leaves as it is asked", async () => {
    const steps: unknown[] = [];
    const remote: RemoteDeck = { present: (on) => steps.push(on ? "open" : "left"), step: (to) => steps.push(to) };
    const { dialog, heard, last } = await deckOf(remote);
    await act(async () => heard.current!.slide(0, 5));
    expect(last().state).toEqual({ presenting: true, slide: 0, slides: 5 });
    await act(async () => last().go(true, 3));
    expect(steps.at(-1)).toBe(3);
    await act(async () => heard.current!.slide(3, 5));
    await act(async () => last().go(false));
    expect(dialog.open).toBe(false);
    expect(last().state).toEqual({ presenting: false, slide: 3, slides: 5 });
    // A thumbnail drawn while it is left opens it on its slide: the frame is told it is open, then sent there.
    steps.length = 0;
    await act(async () => last().go(true, 1));
    expect(dialog.open).toBe(true);
    expect(steps).toEqual(["open", 1]);
    expect(last().state.presenting).toBe(true);
  });

  it("is not opened again by the view alone once a person left it, only after they press in it", async () => {
    const { dialog, last } = await deckOf();
    await act(async () => dialog.querySelector<HTMLButtonElement>('[data-testid="present-leave"]')!.click());
    expect(dialog.open).toBe(false);
    await act(async () => last().go(true, 1, true));
    expect(dialog.open).toBe(false);
    await act(async () => dialog.querySelector("p")!.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })));
    await act(async () => last().go(true, 1, true));
    expect(dialog.open).toBe(true);
    expect(last().state.slide).toBe(1);
  });

  it("lets the page scroll again and leaves full screen when it is put away while open", async () => {
    const browser = fullScreenable();
    try {
      const { dialog } = await deckOf();
      expect(document.documentElement.hasAttribute("data-graview-deck-open")).toBe(true);
      await act(async () => dialog.querySelector<HTMLButtonElement>('[data-testid="present-full-screen"]')!.click());
      await act(async () => root!.unmount());
      root = undefined;
      expect(document.documentElement.hasAttribute("data-graview-deck-open")).toBe(false);
      expect(browser.exit).toHaveBeenCalledTimes(1);
    } finally {
      browser.undo();
    }
  });

  it("is not full screen when something else on a slide is, a video say", async () => {
    let element: Element | null = null;
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => true });
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => element });
    Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: async () => undefined });
    try {
      const { dialog } = await deckOf();
      const video = document.createElement("iframe");
      dialog.querySelector("p")!.appendChild(video);
      element = video;
      await act(async () => document.dispatchEvent(new Event("fullscreenchange")));
      expect(dialog.querySelector('[data-testid="present-full-screen"]')!.getAttribute("aria-pressed")).toBe("false");
      expect(dialog.querySelector("iframe")).toBe(video);
    } finally {
      for (const name of ["fullscreenEnabled", "fullscreenElement"]) delete (document as unknown as Record<string, unknown>)[name];
      delete (document.documentElement as unknown as Record<string, unknown>).requestFullscreen;
    }
  });

  it("offers no full screen where the browser has none", async () => {
    const { dialog } = await deckOf();
    expect(dialog.querySelector('[data-testid="present-full-screen"]')).toBeNull();
    expect(dialog.querySelector('[data-testid="present-leave"]')).not.toBeNull();
  });

  it("goes full screen by its button and by F, not by F typed in a field, and Escape leaves full screen before the deck", async () => {
    const browser = fullScreenable();
    try {
      const { dialog, heard } = await deckOf();
      const button = dialog.querySelector<HTMLButtonElement>('[data-testid="present-full-screen"]')!;
      expect(button.getAttribute("aria-pressed")).toBe("false");
      await act(async () => button.click());
      expect(browser.request).toHaveBeenCalledTimes(1);
      expect(button.getAttribute("aria-pressed")).toBe("true");
      // Escape while full screen: out of full screen, the deck still open.
      await act(async () => dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })));
      expect(browser.exit).toHaveBeenCalledTimes(1);
      expect(dialog.open).toBe(true);
      // The browser ends full screen on its own Escape, and hands the page that Escape just after: it leaves nothing.
      await act(async () => button.click());
      expect(browser.request).toHaveBeenCalledTimes(2);
      await act(async () => browser.exit());
      await act(async () => heard.current!.leave());
      expect(dialog.open).toBe(true);
      const field = document.createElement("input");
      dialog.querySelector("p")!.appendChild(field);
      await act(async () => field.dispatchEvent(new KeyboardEvent("keydown", { key: "f", bubbles: true, cancelable: true })));
      expect(browser.request).toHaveBeenCalledTimes(2);
      await act(async () => dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "f", bubbles: true, cancelable: true })));
      expect(browser.request).toHaveBeenCalledTimes(3);
      // Leave leaves full screen with the deck.
      await act(async () => dialog.querySelector<HTMLButtonElement>('[data-testid="present-leave"]')!.click());
      expect(browser.exit).toHaveBeenCalledTimes(3);
      expect(dialog.open).toBe(false);
    } finally {
      browser.undo();
    }
  });

  it("shows its control as the mouse comes near and on a touch, and fades it again", async () => {
    const { dialog } = await deckOf();
    const controls = dialog.querySelector<HTMLElement>("[data-graview-present-controls]")!;
    vi.spyOn(controls, "getBoundingClientRect").mockReturnValue({ left: 900, right: 1100, top: 700, bottom: 740, x: 900, y: 700, width: 200, height: 40, toJSON: () => ({}) });
    const pointer = (type: string, init: { clientX?: number; clientY?: number; pointerType?: string }) => {
      const event = new MouseEvent(type, { bubbles: true, clientX: init.clientX ?? 0, clientY: init.clientY ?? 0 });
      Object.defineProperty(event, "pointerType", { value: init.pointerType ?? "mouse" });
      dialog.dispatchEvent(event);
    };
    expect(controls.hasAttribute("data-near")).toBe(false);
    await act(async () => pointer("pointermove", { clientX: 100, clientY: 100 }));
    expect(controls.hasAttribute("data-near")).toBe(false);
    await act(async () => pointer("pointermove", { clientX: 1000, clientY: 650 }));
    expect(controls.hasAttribute("data-near")).toBe(true);
    await act(async () => pointer("pointermove", { clientX: 100, clientY: 100 }));
    expect(controls.hasAttribute("data-near")).toBe(false);
    vi.useFakeTimers();
    try {
      await act(async () => pointer("pointerdown", { clientX: 100, clientY: 100, pointerType: "touch" }));
      expect(controls.hasAttribute("data-near")).toBe(true);
      await act(async () => vi.advanceTimersByTime(3_100));
      expect(controls.hasAttribute("data-near")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
