/*
 * A WORKER VIEW'S RUNTIME (FR-90): `@graview/guest/worker/view`.
 *
 * The open kit's half in the worker. Like the kit's guest entry
 * (worker/index.ts) it keeps how to hear the host, boots Remote DOM's
 * polyfill and hardens the worker before a line of the view runs; unlike
 * it, it defines no components. A view draws plain HTML and SVG, and gives
 * stylesheets, and the host draws what the open kit allows of them
 * (open-kit.ts, host/open-render.ts, host/css.ts).
 *
 * What a view is handed is one global, `graview`, kept through hardening
 * and frozen with the rest (view-global.ts says what it holds):
 *
 *   graview.props            what the host last pushed: the viewer's sight
 *   graview.onProps(fn)      called with every push (and at once, if there is one)
 *   graview.render(markup)   draw: a string of HTML, `graview.html`…`` or nodes
 *   graview.style(css)       add a stylesheet after the ones before it
 *   graview.on(type, selector, fn)   hear the viewer: click, input, change, keydown, toggle;
 *                            and acted, what became of an act a press or a field's save asked for;
 *                            wheel, drag and pinch, where the manifest says gestures: true
 *   graview.act(name, args)  ask for an act; resolves with the host's answer
 *   graview.navigate(to)     go to a record (its id), else a place by that slug, or a place or a kind's list
 *                            ({ place: slug, where: { stage: "building" }, section: "shipping-soon" })
 *   graview.present(slide)   a view that presents: open its deck at a slide (from 0) or where it stood, go there, or leave (false);
 *                            props.deck says whether it is presented, the slide shown, and of how many
 *   graview.here(value)      keep where in itself it is (a tab, an open record, a search) in the address, a new entry in history,
 *                            or in place ({ replace: true }); props.here hands it back on first load, after Back and a reload
 *   graview.html``           markup, with every value put in it escaped
 *   graview.part(name, draw) one part's markup, which falls back alone where draw throws or takes too long
 *   graview.mine.get(key), graview.mine.set(key, value | null)   what it keeps for whoever is looking: its own strings of at most 4 KB
 *   graview.more(cursor?)    where props.cut and props.more say records are left, the next page, read as its seat sees them
 *
 * The same global, over a transcript rather than a port, is what a
 * headless run hands a view (headless/runtime.ts, FR-95).
 */
import { natives } from "./natives.js";
import "@remote-dom/core/polyfill";
import { openGuest } from "../channel.js";
import type { HostMessage } from "../protocol.js";
import { harden, type Hardening } from "./harden.js";
import { createViewRuntime } from "./view-global.js";

let hardened: Hardening = { removed: [], stuck: [], sealed: false, worker: false };

const opened = openGuest(
  {
    listen(hear) {
      natives.listen(hear);
      return () => natives.unlisten(hear);
    },
    /* A dedicated worker hears only its owner: whoever posts to it is the host that started it. */
    fromHost: () => true,
    ready: (message) => natives.post(message),
  },
  { onMessage: (message: HostMessage) => runtime.hear(message) },
);

const runtime = createViewRuntime({
  send: (request) => opened.send(request),
  act: (name, args) => opened.guest.act(name, args),
  navigate: (to) => opened.guest.navigate(to),
  microtask: natives.microtask,
  now: natives.now,
  threw: (error) => console.error(error),
  warn: (text) => console.warn(text),
  hardening: () => hardened,
});
const view = runtime.view;

Object.defineProperty(globalThis, "graview", { value: view, enumerable: true, configurable: true, writable: false });

/**
 * WHAT HARDENING TOOK (FR-70), with `graview` kept. As for the kit's guest:
 * a name that will not go stops the runtime before the view runs, and in a
 * test of the runtime outside a worker nothing is hardened.
 */
export const hardening: Hardening = "WorkerGlobalScope" in globalThis ? harden(globalThis, ["graview"]) : hardened;
hardened = hardening;
if (hardening.stuck.length > 0) throw new Error(`The view's worker could not be hardened: ${hardening.stuck.join(", ")} would not go.`);

export { view as graview };
export { VIEW_ROOT } from "./view-global.js";
export type { Drawable, GraviewView, Html, PartDrawn, PartElement, ViewEvent } from "./view-global.js";
export type { GuestAnswer, GuestPressed, GuestProps, GuestTheme } from "../protocol.js";
