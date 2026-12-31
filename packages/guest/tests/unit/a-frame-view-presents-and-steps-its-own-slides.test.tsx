// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { Store, type AnySchema } from "@graview/core";
import { PagesApp } from "@graview/pages";
import { registerDefaultViews } from "@graview/primitives";
import { createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { lin, offersApp, offersSeed } from "../../../../scripts/fixtures/offers-app.js";
import { connectGuest, type Guest } from "../../src/guest.js";
import { mountGuestView, type GuestFrame } from "../../src/host/frame.js";
import { registerFrameView } from "../../src/host/index.js";
import { checkFrameView, type FrameViewManifest } from "../../src/host/manifest-checks.js";
// The deck a frame view opens in is fetched from `views.js` (react.tsx's deckChunk): loaded here up front, so the first draw waits on no cold module graph.
import "../../src/host/views.js";
import { GUEST_PROTOCOL, type HostHello } from "../../src/protocol.js";
import { bethan, showroom } from "./showroom.js";

/**
 * A FRAME VIEW PRESENTS, AND STEPS ITS OWN SLIDES (Graview HQ
 * feature:f-frame-view-present). A script view could say `present: true`
 * and open its place as a deck, a `data-slide` at a time; a frame view could
 * not, because its slides live in the frame's own document, which the host
 * cannot reach. Its manifest now takes `present`, judged as a script
 * view's is; the host tells the frame the deck is open and which way to
 * step, the frame's client shows one slide at a time and says which it is
 * on, a key pressed in the frame steps it too, and Escape there leaves.
 * Stepped in a browser by `verify-present`.
 */
const ready = { graview: "guest-ready", protocol: GUEST_PROTOCOL };
let frame: GuestFrame | undefined;
let guest: Guest | undefined;
let done: (() => Promise<void>) | undefined;
afterEach(async () => {
  guest?.close();
  frame?.dispose();
  frame = undefined;
  guest = undefined;
  await done?.();
  done = undefined;
});

const deckManifest: FrameViewManifest = { name: "deck", title: "The deck", attach: "signal", cardinality: "many", present: true };
const store = () => new Store({ schema: offersApp.schema, mutations: offersApp.mutations ?? [], policy: offersApp.policy!, snapshot: structuredClone(offersSeed) as never }) as unknown as Store<AnySchema>;

/** A frame whose guest is the client in a document of its own, with three slides, the second drawn as a flex box by the guest. */
function presenting() {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const said: [number, number][] = [];
  const left = vi.fn();
  frame = mountGuestView(element, { url: "https://decks.example/deck.html", view: "deck", store: showroom(), principal: bethan, onSlide: (at, count) => said.push([at, count]), onLeave: left });
  const posted = vi.spyOn(frame.iframe.contentWindow!, "postMessage");
  window.dispatchEvent(new MessageEvent("message", { data: ready, origin: "null", source: frame.iframe.contentWindow }));
  const [hello, , [port]] = posted.mock.calls.at(-1) as unknown as [HostHello, string, MessagePort[]];
  const own = document.implementation.createHTMLDocument("deck");
  own.body.innerHTML = `<section data-slide>One</section><section data-slide style="display: flex">Two</section><section data-slide>Three</section>`;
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
  const press = (key: string) => {
    const event = new KeyboardEvent("keydown", { key, cancelable: true });
    for (const listener of [...on("keydown")]) listener(event);
    return event.defaultPrevented;
  };
  const shown = () => [...own.querySelectorAll<HTMLElement>("[data-slide]")].map((slide) => slide.style.display !== "none");
  return { own, said, left, press, shown, frame, listening: () => on("keydown").size };
}

describe("a frame view's present", () => {
  it("is judged as a script view's is: true on a place, or left out", () => {
    expect(checkFrameView(deckManifest, store())).toEqual([]);
    expect(checkFrameView({ ...deckManifest, present: "yes" } as unknown as FrameViewManifest, store())).toEqual([expect.stringContaining('present is "yes"')]);
    expect(checkFrameView({ ...deckManifest, title: undefined }, store())).toEqual([expect.stringContaining("present true needs a title and cardinality many")]);
    expect(checkFrameView({ name: "front", attach: "home", cardinality: "many", title: "Front", present: true }, store())).toEqual([expect.stringContaining("present true needs a title and cardinality many")]);
  });
});

describe("a frame that presents", () => {
  it("shows one slide at a time as the host steps it, and says which it is on", async () => {
    const { said, shown, frame } = presenting();
    expect(shown()).toEqual([true, true, true]);
    frame.present(true);
    await vi.waitFor(() => expect(said.at(-1)).toEqual([0, 3]));
    expect(shown()).toEqual([true, false, false]);
    frame.step("next");
    await vi.waitFor(() => expect(said.at(-1)).toEqual([1, 3]));
    expect(shown()).toEqual([false, true, false]);
    frame.step("last");
    await vi.waitFor(() => expect(said.at(-1)).toEqual([2, 3]));
    frame.step("next");
    frame.step("first");
    await vi.waitFor(() => expect(said.at(-1)).toEqual([0, 3]));
    expect(said.filter(([at]) => at === 2)).toHaveLength(1);
  });

  it("steps on a key pressed in the frame, leaves on Escape there, and hears no keys once left", async () => {
    const { said, left, press, shown, frame, listening } = presenting();
    frame.present(true);
    await vi.waitFor(() => expect(said.at(-1)).toEqual([0, 3]));
    expect(press("ArrowRight")).toBe(true);
    await vi.waitFor(() => expect(said.at(-1)).toEqual([1, 3]));
    press("End");
    await vi.waitFor(() => expect(said.at(-1)).toEqual([2, 3]));
    press("Escape");
    await vi.waitFor(() => expect(left).toHaveBeenCalledTimes(1));
    frame.present(false);
    await vi.waitFor(() => expect(shown()).toEqual([true, true, true]));
    expect(listening()).toBe(0);
    expect(press("ArrowRight")).toBe(false);
  });

  it("gives each slide back the display its guest gave it, and opens again where it stood", async () => {
    const { own, said, shown, frame } = presenting();
    frame.present(true);
    frame.step("next");
    frame.step("next");
    await vi.waitFor(() => expect(said.at(-1)).toEqual([2, 3]));
    frame.present(false);
    await vi.waitFor(() => expect(shown()).toEqual([true, true, true]));
    const slides = [...own.querySelectorAll<HTMLElement>("[data-slide]")];
    expect(slides.map((slide) => slide.getAttribute("style"))).toEqual([null, "display: flex;", null]);
    frame.present(true);
    await vi.waitFor(() => expect(shown()).toEqual([false, false, true]));
  });

  it("keeps a slide hidden that the guest styles again, and gives back the display it gave last", async () => {
    const { own, said, shown, frame } = presenting();
    frame.present(true);
    await vi.waitFor(() => expect(said.at(-1)).toEqual([0, 3]));
    const second = own.querySelectorAll<HTMLElement>("[data-slide]")[1]!;
    second.setAttribute("style", "display: grid");
    await vi.waitFor(() => expect(shown()).toEqual([true, false, false]));
    frame.present(false);
    await vi.waitFor(() => expect(shown()).toEqual([true, true, true]));
    expect(second.getAttribute("style")).toBe("display: grid;");
  });

  it("says where it stands again each time it is opened, as a kept frame woken into a new deck is", async () => {
    const { said, frame } = presenting();
    frame.present(true);
    frame.step("next");
    await vi.waitFor(() => expect(said.at(-1)).toEqual([1, 3]));
    const before = said.length;
    frame.present(false);
    frame.present(true);
    await vi.waitFor(() => expect(said.length).toBe(before + 1));
    expect(said.at(-1)).toEqual([1, 3]);
  });

  it("marks a slide the guest draws anew while the deck is open", async () => {
    const { own, said, shown, frame } = presenting();
    frame.present(true);
    await vi.waitFor(() => expect(said.at(-1)).toEqual([0, 3]));
    own.body.insertAdjacentHTML("beforeend", "<section data-slide>Four</section>");
    await vi.waitFor(() => expect(said.at(-1)).toEqual([0, 4]));
    expect(shown()).toEqual([true, false, false, false]);
  });

  it("is told nothing of a slide or a leave while its deck is closed, nor of a slide past its count", async () => {
    const element = document.createElement("div");
    document.body.appendChild(element);
    const said = vi.fn();
    const left = vi.fn();
    frame = mountGuestView(element, { url: "https://decks.example/deck.html", view: "deck", store: showroom(), principal: bethan, onSlide: said, onLeave: left });
    const posted = vi.spyOn(frame.iframe.contentWindow!, "postMessage");
    window.dispatchEvent(new MessageEvent("message", { data: ready, origin: "null", source: frame.iframe.contentWindow }));
    const [hello, , [port]] = posted.mock.calls.at(-1) as unknown as [HostHello, string, MessagePort[]];
    port!.postMessage({ type: "slide", nonce: hello.nonce, at: 0, count: 3 });
    port!.postMessage({ type: "leave", nonce: hello.nonce });
    await new Promise((wait) => setTimeout(wait, 20));
    expect(said).not.toHaveBeenCalled();
    expect(left).not.toHaveBeenCalled();
    frame.present(true);
    port!.postMessage({ type: "slide", nonce: hello.nonce, at: 3, count: 3 });
    port!.postMessage({ type: "slide", nonce: hello.nonce, at: 1.5, count: 3 });
    port!.postMessage({ type: "slide", nonce: hello.nonce, at: 0, count: 100_000 });
    port!.postMessage({ type: "slide", nonce: hello.nonce, at: 1, count: 3 });
    await vi.waitFor(() => expect(said).toHaveBeenCalledTimes(1));
    expect(said).toHaveBeenCalledWith(1, 3);
  });
});

describe("a frame view whose manifest says present", () => {
  async function drawn(manifest: FrameViewManifest, path: string) {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const views = registerFrameView(registerDefaultViews(offersApp.schema as AnySchema, createViews(offersApp.schema as AnySchema)), { url: "https://decks.example/deck.html", manifest });
    await act(async () => root.render(<PagesApp context={{ store: store(), views: views as never, principal: lin }} initialPath={path} />));
    await act(async () => new Promise((wait) => setTimeout(wait, 20)));
    done = async () => {
      await act(async () => root.unmount());
      host.remove();
    };
    return host;
  }
  it("opens its place as a deck, the frame inside it", async () => {
    const host = await drawn(deckManifest, "/places/the-deck");
    await act(async () => vi.waitFor(() => expect(host.querySelector("dialog[data-graview-present]")).not.toBeNull()));
    const dialog = host.querySelector("dialog[data-graview-present]");
    expect(dialog?.hasAttribute("open")).toBe(true);
    expect(dialog?.getAttribute("aria-label")).toBe("The deck");
    expect(dialog?.querySelector('[data-guest="deck"]')).not.toBeNull();
  });
  it("draws its place as any is where it says nothing of present", async () => {
    const host = await drawn({ ...deckManifest, present: undefined }, "/places/the-deck");
    expect(host.querySelector("dialog[data-graview-present]")).toBeNull();
    expect(host.querySelector('[data-guest="deck"]')).not.toBeNull();
  });
});
