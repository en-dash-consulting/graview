// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import type { PresenceDeck, Principal } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { registerDefaultViews } from "@graview/primitives";
import { createViews, GraviewProvider } from "@graview/react";
import { PresenceContext } from "@graview/react/provider";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { checkManifest } from "../../src/host/manifest.js";
import { Presenting, type DeckHears, type DeckLink, type RemoteDeck } from "../../src/host/present.js";
import { useDeckTogether, type DeckSpot, type DeckView } from "../../src/host/together.js";
import { openShowroom, schema, showroom, staff } from "./showroom.js";

/**
 * THOSE PRESENTING TOGETHER ARE TOLD A SLIDE BY A NAME THE VIEW LISTS. Where
 * the app's sight is not total, a slide's name is said to the others where it
 * is a record's id or one the view's manifest lists (`slides`), any other
 * slide by its number, and where somebody stands is said as they step.
 */
/* jsdom's dialog neither opens modal nor closes: as a browser's does, by its attribute. */
const dialogs = HTMLDialogElement.prototype as unknown as { showModal?: () => void; close?: () => void };
dialogs.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
};
dialogs.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute("open");
};
let root: Root | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.replaceChildren();
});

async function deck(store: ReturnType<typeof showroom>, drawn: DeckView, principal: Principal = staff) {
  const said: (PresenceDeck | null)[] = [];
  const steps = { current: 0 };
  let go: (spot: DeckSpot) => void = () => {};
  function Deck() {
    const [spot, setSpot] = useState<DeckSpot>({ slide: 0, build: 0 });
    go = setSpot;
    useDeckTogether({ view: "talk", presenting: true, spot, slideNamed: () => undefined, moveTo: () => {}, drawn, steps });
    return null;
  }
  const here = { who: new Map(), sharing: { participant: "me", name: "Rhian" }, sayDeck: (one: PresenceDeck | null) => void said.push(one) };
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <GraviewProvider store={store as never} views={registerDefaultViews(schema, createViews(schema)) as never} initialView={EMPTY_VIEW} principal={principal}>
        <PresenceContext.Provider value={here as never}>
          <Deck />
        </PresenceContext.Provider>
      </GraviewProvider>,
    ),
  );
  return {
    last: () => said.filter((one) => one !== null).at(-1)!,
    step: (spot: DeckSpot) => act(async () => { steps.current += 1; go(spot); }),
    alone: (spot: DeckSpot) => act(async () => go(spot)),
  };
}

describe("a slide's name, said to those presenting together", () => {
  it("is said as the view gives it where sight is total", async () => {
    const one = await deck(openShowroom(), { attach: "home" });
    await one.step({ slide: 2, build: 0, key: "The whole plan" });
    expect(one.last()).toMatchObject({ slide: 2, key: "The whole plan" });
  });

  it("is a listed name or the id of a record the seat sees where it is not, and the slide's number otherwise", async () => {
    const one = await deck(showroom(), { attach: "home", slides: ["intro"] });
    await one.step({ slide: 1, build: 0, key: "The whole plan" });
    expect(one.last()).toMatchObject({ slide: 1 });
    expect(one.last().key).toBeUndefined();
    await one.step({ slide: 2, build: 0, key: "intro" });
    expect(one.last()).toMatchObject({ slide: 2, key: "intro" });
    await one.step({ slide: 3, build: 0, key: "car:golf" });
    expect(one.last()).toMatchObject({ slide: 3, key: "car:golf" });
  });

  it("is said as the person steps, one place a step", async () => {
    const one = await deck(showroom(), { attach: "home" });
    await one.alone({ slide: 4, build: 0 });
    expect(one.last()).toMatchObject({ slide: 0 });
    await one.step({ slide: 1, build: 0 });
    await one.alone({ slide: 6, build: 0 });
    expect(one.last()).toMatchObject({ slide: 1 });
    await one.step({ slide: 2, build: 0 });
    expect(one.last()).toMatchObject({ slide: 2 });
  });
});

describe("a deck drawn in the page", () => {
  const drawn = async (store: ReturnType<typeof showroom>) => {
    const said: (PresenceDeck | null)[] = [];
    const heard = { current: null as DeckHears | null };
    let link: DeckLink | undefined;
    const here = { who: new Map(), sharing: { participant: "me", name: "Rhian" }, sayDeck: (one: PresenceDeck | null) => void said.push(one) };
    const remote: RemoteDeck = { present: () => {}, step: () => {} };
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () =>
      root!.render(
        <GraviewProvider store={store as never} views={registerDefaultViews(schema, createViews(schema)) as never} initialView={EMPTY_VIEW} principal={staff}>
          <PresenceContext.Provider value={here as never}>
            <Presenting title="Talk" name="talk" remote={remote} heard={heard} onDeck={(one) => (link = one)} drawn={{ attach: "home" }}>
              <p>Slides</p>
            </Presenting>
          </PresenceContext.Provider>
        </GraviewProvider>,
      ),
    );
    return { host, heard, go: (...args: Parameters<DeckLink["go"]>) => act(async () => link!.go(...args)), last: () => said.filter((one) => one !== null).at(-1)! };
  };

  const key = (one: Awaited<ReturnType<typeof drawn>>, name: string) => act(async () => void one.host.querySelector("dialog")!.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true })));

  it("says where a person's own step took it", async () => {
    const one = await drawn(showroom());
    await act(async () => one.heard.current!.slide(0, 9));
    await key(one, "ArrowRight");
    await act(async () => one.heard.current!.slide(1, 9));
    expect(one.last()).toMatchObject({ slide: 1 });
    /* The view moves the deck itself: what is said stays the person's own place. */
    await one.go(true, 5, true);
    await act(async () => one.heard.current!.slide(5, 9));
    expect(one.last()).toMatchObject({ slide: 1 });
    await act(async () => void one.host.querySelector("dialog")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
    await key(one, "ArrowRight");
    await act(async () => one.heard.current!.slide(6, 9));
    expect(one.last()).toMatchObject({ slide: 1 });
    /* The frame moves itself: the same. */
    await act(async () => one.heard.current!.slide(3, 9));
    await key(one, "ArrowLeft");
    expect(one.last()).toMatchObject({ slide: 1 });
    /* A step that names its end is the person's own again. */
    await key(one, "End");
    await act(async () => one.heard.current!.slide(8, 9));
    expect(one.last()).toMatchObject({ slide: 8 });
    await key(one, "ArrowLeft");
    expect(one.last()).toMatchObject({ slide: 7 });
  });

  it("steps on from its own last place", async () => {
    const one = await drawn(showroom());
    await act(async () => one.heard.current!.slide(0, 9));
    await key(one, "ArrowRight");
    /* Said at once after the step, where an echo of it would be. */
    await act(async () => one.heard.current!.slide(6, 9));
    await key(one, "ArrowRight");
    expect(one.last()).toMatchObject({ slide: 2 });
  });

  it("says a step once its count has moved only where the step names its end", async () => {
    /* Steps in one moment, as a quick hand makes them. */
    vi.useFakeTimers({ toFake: ["Date"] });
    onTestFinished(() => void vi.useRealTimers());
    const one = await drawn(showroom());
    await act(async () => one.heard.current!.slide(0, 9));
    await key(one, "ArrowRight");
    expect(one.last()).toMatchObject({ slide: 1 });
    await act(async () => one.heard.current!.slide(1, 4));
    await key(one, "ArrowRight");
    expect(one.last()).toMatchObject({ slide: 1 });
    await key(one, "Home");
    expect(one.last()).toMatchObject({ slide: 0 });
  });

  it("says each move as it is made where everybody sees every record", async () => {
    const one = await drawn(openShowroom());
    await act(async () => one.heard.current!.slide(1, 9));
    expect(one.last()).toMatchObject({ slide: 1 });
  });
});

describe("a deck whose slides the page draws", () => {
  /* The view's slides, drawn where the host draws a worker view: its region's shadow root. */
  const drawnHere = async (store: ReturnType<typeof showroom>, slides: string) => {
    const said: (PresenceDeck | null)[] = [];
    const here = { who: new Map(), sharing: { participant: "me", name: "Rhian" }, sayDeck: (one: PresenceDeck | null) => void said.push(one) };
    let shadow: ShadowRoot | undefined;
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () =>
      root!.render(
        <GraviewProvider store={store as never} views={registerDefaultViews(schema, createViews(schema)) as never} initialView={EMPTY_VIEW} principal={staff}>
          <PresenceContext.Provider value={here as never}>
            <Presenting title="Talk" name="talk" drawn={{ attach: "home" }}>
              <div
                data-worker-view="talk"
                ref={(element) => {
                  if (!element || element.shadowRoot) return;
                  shadow = element.attachShadow({ mode: "open" });
                  shadow.innerHTML = slides;
                }}
              />
            </Presenting>
          </PresenceContext.Provider>
        </GraviewProvider>,
      ),
    );
    await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
    const key = (name: string) => act(async () => void host.querySelector("dialog")!.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true })));
    return { shadow: () => shadow!, key, last: () => said.filter((one) => one !== null).at(-1)! };
  };

  it("says each slide as the person steps to it, whatever the view draws on it", async () => {
    const one = await drawnHere(showroom(), `<section data-slide>A</section><section data-slide>B</section><section data-slide>C</section>`);
    await one.key("ArrowRight");
    await one.key("ArrowRight");
    expect(one.last()).toMatchObject({ slide: 2, build: 0 });
    one.shadow().querySelector("section")!.nextElementSibling!.innerHTML = "<i data-build></i>".repeat(1234);
    await one.key("ArrowLeft");
    expect(one.last()).toMatchObject({ slide: 1, build: 0 });
    await one.key("End");
    expect(one.last()).toMatchObject({ slide: 2, build: 0 });
  });

  it("says a step once the view has drawn another count of slides only where the step names its end", async () => {
    const one = await drawnHere(showroom(), `<section data-slide>A</section><section data-slide>B</section><section data-slide>C</section><section data-slide>D</section>`);
    await one.key("ArrowRight");
    expect(one.last()).toMatchObject({ slide: 1, build: 0 });
    await act(async () => void one.shadow().lastElementChild!.remove());
    await one.key("ArrowRight");
    expect(one.last()).toMatchObject({ slide: 1, build: 0 });
    await one.key("End");
    expect(one.last()).toMatchObject({ slide: 2, build: 0 });
  });

  it("shows each slide whole and moves on a slide with each step forward", async () => {
    const one = await drawnHere(showroom(), `<section data-slide><i data-build>1</i><i data-build>2</i></section><section data-slide>B</section><section data-slide>C</section>`);
    const first = one.shadow().querySelector("section")!;
    expect([...first.querySelectorAll("[data-build]")].every((step) => step.hasAttribute("data-graview-built"))).toBe(true);
    await one.key("ArrowRight");
    expect(one.last()).toMatchObject({ slide: 1, build: 0 });
    expect(first.nextElementSibling!.hasAttribute("data-graview-slide-on")).toBe(true);
    await one.key("ArrowRight");
    expect(one.last()).toMatchObject({ slide: 2, build: 0 });
  });
});

describe("the names a manifest lists", () => {
  const view = { name: "talk", title: "The talk", attach: "car", cardinality: "many", present: true } as const;
  it("are short: lower-case letters, digits and hyphens", () => {
    const check = (slides: unknown) => checkManifest({ ...view, slides } as never, showroom() as never).join(" ");
    expect(check(["intro", "q-and-a"])).toBe("");
    expect(check(["The whole plan"])).toMatch(/is no name for one/);
    expect(check("intro")).toMatch(/is a list/);
  });
});
