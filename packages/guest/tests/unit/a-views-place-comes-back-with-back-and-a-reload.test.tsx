// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import type { AnySchema, Store } from "@graview/core";
import { PagesApp, VIEW_HERE } from "@graview/pages";
import { registerDefaultViews } from "@graview/primitives";
import { createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { WorkerViewManifest } from "../../src/host/manifest.js";
import { registerWorkerView } from "../../src/host/worker-react.js";
import { GUEST_PROTOCOL, type HostHello } from "../../src/protocol.js";
import { schema, showroom, staff } from "./showroom.js";

(Element.prototype as { scrollTo?: unknown }).scrollTo = () => {};
(Element.prototype as { scrollIntoView?: unknown }).scrollIntoView = () => {};
window.scrollTo = () => {};

/**
 * A VIEW'S PLACE COMES BACK WITH BACK AND A RELOAD. An app whose home is a
 * worker view (`registerWorkerView`, attached to the home) on the routed
 * face, the route in the fragment as a page shipped as one file has it
 * (`PagesApp`'s `hash`) and in the address bar: the view writes which tab
 * shows as a new entry, and Back hands it the tab before; a reload and a
 * copied link open on the same tab; a write in place adds no entry; and a
 * view that never asks leaves the address alone. Each half alone:
 * `a-worker-view-keeps-its-place-in-the-address` (the view's host) and
 * `@graview/pages`'s `the-address-keeps-a-views-own-place` (the face). In a
 * browser, where a person's own click on a jump within the view
 * (`<a href="#id">`) is a click the host follows: `verify-view-place`.
 */

/** A stand-in worker for the home's view: draws where it is, and says what the test has it say. */
class FakeWorker {
  static made: FakeWorker[] = [];
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  terminated = false;
  port: MessagePort | undefined;
  nonce = "";
  heres: (string | undefined)[] = [];
  constructor() {
    FakeWorker.made.push(this);
    setTimeout(() => !this.terminated && this.onmessage?.({ data: { graview: "guest-ready", protocol: GUEST_PROTOCOL } } as MessageEvent), 0);
  }
  postMessage(message: unknown, transfer: unknown[] = []) {
    const hello = message as HostHello;
    this.nonce = hello.nonce;
    this.port = transfer[0] as MessagePort;
    let drawn = 0;
    this.port.onmessage = ({ data }) => {
      if (data.type === "heartbeat") this.say({ type: "heartbeat", beat: data.beat });
      if (data.type !== "props") return;
      this.heres.push(data.props.here);
      const paragraph = { id: `p${data.push}`, type: 1, element: "p", attributes: {}, children: [{ id: `t${data.push}`, type: 3, data: `at ${data.props.here ?? "nowhere"}` }] };
      this.say({ type: "render", records: drawn === 0 ? [[0, "~", paragraph, 0]] : [[1, "~", 0], [0, "~", paragraph, 0]] });
      drawn += 1;
      this.say({ type: "pushed", push: data.push, ms: 1 });
    };
  }
  say(message: object) {
    this.port?.postMessage({ nonce: this.nonce, ...message });
  }
  terminate() {
    this.terminated = true;
    this.port?.close();
  }
}
Object.assign(window, { Worker: FakeWorker });
Object.assign(window.URL, { createObjectURL: () => "blob:https://host.example/1", revokeObjectURL: () => undefined });

const front: WorkerViewManifest = { name: "front", title: "The front", attach: "home", cardinality: "many", reads: { kinds: ["car"] } };
const open: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const done of open.splice(0)) await done();
  FakeWorker.made = [];
  window.history.replaceState(null, "", "/");
});
/* A loaded runner draws the app slower than a quiet one: the first draw and each place are waited for this long, and each case gets a minute. */
const ROOM = { timeout: 10_000 };
const later = (ms = 30) => act(async () => new Promise<void>((done) => setTimeout(done, ms)));

/** The app, opened at the address the window is at now: a reload is the page gone and opened again. */
async function opened(hash: boolean) {
  const store = showroom() as unknown as Store<AnySchema>;
  const views = registerWorkerView(registerDefaultViews(schema as never, createViews(schema as never)) as never, { manifest: front, worker: { script: "/* the view */" } });
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store, views: views as never, principal: staff }} {...(hash ? { hash: true } : {})} />));
  const region = () => host.querySelector("[data-worker-view]") as HTMLElement | null;
  await act(async () => void (await vi.waitFor(() => expect(host.querySelector("[data-worker-view-drawn]")).not.toBeNull(), ROOM)));
  const worker = FakeWorker.made.at(-1)!;
  const done = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  open.push(done);
  /* What it drew, once it has drawn it. */
  const shows = (said: string) => act(async () => void (await vi.waitFor(() => expect(region()?.shadowRoot?.querySelector("p")?.textContent).toBe(said), ROOM)));
  const says = async (message: object) => {
    await act(async () => worker.say(message));
    await later();
  };
  /* A person presses something the view drew, and the view asks for a new entry: a new entry follows something a person did. */
  const goes = async (value: string | null) => {
    await act(async () => void region()?.shadowRoot?.querySelector("p")?.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true })));
    await says({ type: "here", value });
  };
  const closed = async () => {
    open.splice(open.indexOf(done), 1);
    await done();
  };
  return { worker, region, shows, says, goes, closed };
}

async function step(by: "back" | "forward") {
  await act(async () => {
    const popped = new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
    window.history[by]();
    await popped;
  });
  await later();
}

describe.each([
  { routing: "the route in the fragment, as a page shipped as one file has it", hash: true, start: "/app.html", said: () => new URLSearchParams(window.location.hash.split("?")[1] ?? "").get(VIEW_HERE) },
  { routing: "the address bar", hash: false, start: "/", said: () => new URLSearchParams(window.location.search).get(VIEW_HERE) },
])("a home drawn by a worker view, under $routing", ({ hash, start, said }) => {
  it("opens with no place, and a view that never asks leaves the address and the history as they were", async () => {
    window.history.replaceState(null, "", start);
    const href = window.location.href;
    const entries = window.history.length;
    const { worker, shows } = await opened(hash);
    await shows("at nowhere");
    await later(100);
    expect(worker.heres.every((one) => one === undefined)).toBe(true);
    expect(window.location.href).toBe(href);
    expect(window.history.length).toBe(entries);
  }, 60_000);

  it("writes its tab as a new entry, and Back and Forward hand it the tab that entry stood for", async () => {
    window.history.replaceState(null, "", start);
    const { worker, shows, goes } = await opened(hash);
    const entries = window.history.length;
    await goes("members");
    expect(said()).toBe("~members");
    await shows("at members");
    await goes("detail:car:golf");
    expect(said()).toBe("~detail:car:golf");
    await shows("at detail:car:golf");
    expect(window.history.length).toBe(entries + 2);
    await step("back");
    expect(said()).toBe("~members");
    await shows("at members");
    expect(worker.heres.at(-1)).toBe("members");
    await step("back");
    expect(said()).toBeNull();
    await shows("at nowhere");
    await step("forward");
    await shows("at members");
    // One view, one worker, through all of it: its place moved, it was never drawn anew.
    expect(FakeWorker.made).toHaveLength(1);
  }, 60_000);

  it("adds no entry for a place asked for with nothing a person did: a view cannot fill a person's history", async () => {
    window.history.replaceState(null, "", start);
    const { shows, says, goes } = await opened(hash);
    // A first entry of its own, so the window stands at the end of its history: one more is one longer.
    await goes("zero");
    const entries = window.history.length;
    for (const value of ["one", "two", "three"]) await says({ type: "here", value });
    expect(said()).toBe("~three");
    await shows("at three");
    expect(window.history.length).toBe(entries);
    // And Back still leaves, to what was open before the app: one press made one entry.
    await goes("members");
    await says({ type: "here", value: "fees" });
    expect(said()).toBe("~fees");
    expect(window.history.length).toBe(entries + 1);
  }, 60_000);

  it("writes what a person types in place, with no entry added", async () => {
    window.history.replaceState(null, "", start);
    const { shows, says, goes } = await opened(hash);
    await goes("members");
    const entries = window.history.length;
    await says({ type: "here", value: "members q=go", replace: true });
    await says({ type: "here", value: "members q=golf", replace: true });
    expect(said()).toBe("~members q=golf");
    await shows("at members q=golf");
    expect(window.history.length).toBe(entries);
  }, 60_000);

  it("opens on the same tab after a reload, and from a link somebody copied", async () => {
    window.history.replaceState(null, "", start);
    const first = await opened(hash);
    await first.goes("detail:car:golf");
    await first.shows("at detail:car:golf");
    const address = window.location.href;
    await first.closed();
    // A reload: a new page, a new worker, at the address the last one left.
    const again = await opened(hash);
    expect(window.location.href).toBe(address);
    expect(again.worker).not.toBe(first.worker);
    expect(again.worker.heres[0]).toBe("detail:car:golf");
    await again.shows("at detail:car:golf");
    await again.closed();
    // A copied link, opened somewhere that has never seen the app.
    window.history.replaceState(null, "", start);
    window.history.replaceState(null, "", address);
    const copied = await opened(hash);
    expect(copied.worker.heres[0]).toBe("detail:car:golf");
  }, 60_000);
});
