// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import type { PresenceDeck, Principal } from "@graview/core";
import { EMPTY_VIEW } from "@graview/layout";
import { registerDefaultViews } from "@graview/primitives";
import { createViews, GraviewProvider } from "@graview/react";
import { PresenceContext } from "@graview/react/provider";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { checkManifest } from "../../src/host/manifest.js";
import { useDeckTogether, type DeckSpot, type DeckView } from "../../src/host/together.js";
import { openShowroom, schema, showroom, staff } from "./showroom.js";

/**
 * THOSE PRESENTING TOGETHER ARE TOLD A SLIDE BY A NAME THE VIEW LISTS. Where
 * the app's sight is not total, a slide's name is said to the others where it
 * is a record's id or one the view's manifest lists (`slides`), any other
 * slide by its number, and where somebody stands is said as they step.
 */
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
    await one.step({ slide: 1, build: 0 });
    await one.alone({ slide: 6, build: 0 });
    expect(one.last()).toMatchObject({ slide: 1 });
    await one.step({ slide: 2, build: 0 });
    expect(one.last()).toMatchObject({ slide: 2 });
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
