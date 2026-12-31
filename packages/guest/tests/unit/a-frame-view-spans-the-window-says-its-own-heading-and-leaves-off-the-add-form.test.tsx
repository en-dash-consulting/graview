// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { Store, type AnySchema } from "@graview/core";
import { PagesApp } from "@graview/pages";
import { registerDefaultViews } from "@graview/primitives";
import { bleeds, bleedsFull, createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { lin, offersApp, offersSeed } from "../../../../scripts/fixtures/offers-app.js";
import { guestView, registerFrameView } from "../../src/host/index.js";
import { checkFrameView, checkManifest, type FrameViewManifest, type WorkerViewManifest } from "../../src/host/manifest-checks.js";
import { registerWorkerView } from "../../src/host/worker-react.js";

/**
 * A FRAME VIEW SPANS THE WINDOW, SAYS ITS OWN HEADING AND LEAVES OFF THE
 * ADD FORM (HQ feature:f-frame-view-bleed-and-own-heading). A draggable map
 * drawn in a sandboxed frame could only stand in the page's column, under
 * the place's title, count and list link, and over the kind's add form,
 * though a script view could say `bleed: "full"` and `heading: "own"`. A
 * frame view's manifest says the same, through the same marks; and either
 * kind of view may say `create: false`, so its place ends with no add form.
 * Measured in a browser by `verify-address`.
 */
URL.createObjectURL ??= () => "blob:test";
URL.revokeObjectURL ??= () => {};
(globalThis as { Worker?: unknown }).Worker ??= class {
  onmessage = null;
  onerror = null;
  postMessage() {}
  terminate() {}
  addEventListener() {}
  removeEventListener() {}
};
const store = () => new Store({ schema: offersApp.schema, mutations: offersApp.mutations ?? [], policy: offersApp.policy!, snapshot: structuredClone(offersSeed) as never }) as unknown as Store<AnySchema>;
const base = () => registerDefaultViews(offersApp.schema as AnySchema, createViews(offersApp.schema as AnySchema));
const URL_OF = "https://maps.example/map.html";
const map: FrameViewManifest = { name: "the-map", title: "The map", attach: "signal", cardinality: "many" };

let done: (() => Promise<void>) | undefined;
afterEach(async () => {
  await done?.();
  done = undefined;
});
async function drawn(views: unknown, path: string) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store: store(), views: views as never, principal: lin }} initialPath={path} />));
  await act(async () => new Promise((wait) => setTimeout(wait, 20)));
  done = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return host;
}
/** Drawn for the eye: not inside a box clipped to nothing. */
const shown = (element: Element | null) => element !== null && (element as HTMLElement).style.clip === "";

describe("a frame view's manifest", () => {
  it("is judged by the same sentences as a script view's", () => {
    expect(checkFrameView({ ...map, bleed: "full", heading: "own", create: false }, store())).toEqual([]);
    expect(checkFrameView({ ...map, bleed: "wide" } as unknown as FrameViewManifest, store())).toEqual([expect.stringContaining('bleed is "wide"')]);
    expect(checkFrameView({ ...map, title: undefined, heading: "own" }, store())).toEqual([expect.stringContaining('heading is "own"')]);
    expect(checkFrameView({ ...map, title: undefined, create: false }, store())).toEqual([expect.stringContaining("create false needs a title and cardinality many")]);
    expect(checkFrameView({ ...map, create: true } as unknown as FrameViewManifest, store())).toEqual([expect.stringContaining("create is true")]);
    expect(checkFrameView({ ...map, attach: "nothing" }, store())).toEqual([expect.stringContaining('"nothing", which is no kind')]);
    expect(checkFrameView({ name: "front", attach: "home", cardinality: "one" }, store())).toEqual([expect.stringContaining("cardinality is many")]);
  });
  it("marks the frame view it registers as a script view's manifest does", () => {
    const view = registerFrameView(base(), { url: URL_OF, manifest: { ...map, bleed: "full", heading: "own", create: false } }).lookup("signal", { cardinality: "many", fidelity: "full" });
    expect([bleeds(view), bleedsFull(view)]).toEqual([true, true]);
    expect([(view as { ownHeading?: boolean }).ownHeading, (view as { creates?: boolean }).creates, (view as { flows?: boolean }).flows]).toEqual([true, false, true]);
    const plain = guestView({ url: URL_OF, name: "plain" });
    expect([bleeds(plain), (plain as { ownHeading?: boolean }).ownHeading, (plain as { creates?: boolean }).creates]).toEqual([false, undefined, undefined]);
  });
});

describe("a frame view's place on Pages", () => {
  it("says the title, the count, the list link and the add form over and under a frame that says none of it, as it was", async () => {
    const host = await drawn(registerFrameView(base(), { url: URL_OF, manifest: map }), "/places/the-map");
    expect(shown(host.querySelector("[data-graview-page-title]"))).toBe(true);
    expect(host.querySelector('[data-testid="place-lede"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="place-as-list"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="place-creators"]')).not.toBeNull();
    expect(host.querySelector("[data-graview-bleed]")).toBeNull();
  });
  it("spans the page from under the bar, its title said to a screen reader only, with no count, list link or add form", async () => {
    const host = await drawn(registerFrameView(base(), { url: URL_OF, manifest: { ...map, bleed: "full", heading: "own", create: false } }), "/places/the-map");
    const title = host.querySelector<HTMLElement>("[data-graview-page-title]");
    expect(title?.textContent).toBe("The map");
    expect(shown(title)).toBe(false);
    expect(host.querySelector('[data-testid="place-lede"]')).toBeNull();
    expect(host.querySelector('[data-testid="place-as-list"]')).toBeNull();
    expect(host.querySelector('[data-testid="place-creators"]')).toBeNull();
    const slot = host.querySelector('[data-guest="the-map"]')?.closest("[data-graview-bleed]");
    expect(slot?.getAttribute("data-graview-bleed")).toBe("full");
    const main = host.querySelector("[data-graview-page-main]");
    expect(main?.parentElement?.hasAttribute("data-graview-page-spans")).toBe(true);
    expect(main?.getAttribute("data-graview-bleed-top")).toBe("full");
  });
  it("is the home's body, spanning the page, where its manifest attaches it to the home", async () => {
    const views = registerFrameView(base(), { url: URL_OF, manifest: { name: "front", attach: "home", cardinality: "many", bleed: "full" } });
    expect(bleedsFull(views.homeView?.())).toBe(true);
    const host = await drawn(views, "/");
    expect(host.querySelector('[data-guest="front"]')?.closest("[data-graview-bleed]")?.getAttribute("data-graview-bleed")).toBe("full");
  });
});

describe("a script view's create", () => {
  const board: WorkerViewManifest = { name: "board", title: "The board", attach: "signal", cardinality: "many" };
  it("is false on a view that is a place, or left out", () => {
    expect(checkManifest({ ...board, create: false }, store())).toEqual([]);
    expect(checkManifest({ ...board, title: undefined, create: false }, store())).toEqual([expect.stringContaining("create false needs a title and cardinality many")]);
    expect(checkManifest({ ...board, create: "no" } as unknown as WorkerViewManifest, store())).toEqual([expect.stringContaining('create is "no"')]);
  });
  it("leaves the kind's add form off its place, and keeps it where it is left out", async () => {
    const source = "graview.onProps(() => graview.render('drawn'));";
    const kept = await drawn(registerWorkerView(base(), { manifest: board, worker: { source } }), "/places/the-board");
    expect(kept.querySelector('[data-testid="place-creators"]')).not.toBeNull();
    await done?.();
    done = undefined;
    const off = await drawn(registerWorkerView(base(), { manifest: { ...board, create: false }, worker: { source } }), "/places/the-board");
    expect(off.querySelector('[data-testid="place-creators"]')).toBeNull();
    expect(off.querySelector('[data-worker-view-place="board"]')).not.toBeNull();
  });
});
