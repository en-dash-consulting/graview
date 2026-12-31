// @vitest-environment jsdom
import { createSchema, defineNode, imageField, Store, z, type AnySchema, type Principal } from "@graview/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { connectGuest } from "../../src/index.js";
import { createGuestHost, mountGuestView, type GuestFrame } from "../../src/host/frame.js";
import { checkFrameView, type FrameViewManifest } from "../../src/host/manifest-checks.js";
import { frameViewCheck } from "../../src/frame-check.js";
import { watchWebgl } from "../../src/webgl-asked.js";
import { GUEST_PROTOCOL, type HostHello } from "../../src/protocol.js";

/**
 * A FRAME THAT ASKS FOR WEBGL WHERE THERE IS NONE IS SAID, AND DRAWN AS ITS
 * POSTER (Graview HQ feature:f-frame-view-poster-for-pictures). The browser
 * that pictures a place has no WebGL: a frame view that draws a globe got
 * `null` from `getContext("webgl2")`, its picture was a blank, and nothing
 * said why. The frame's client says once that a WebGL context it asked for
 * was not given; its host says so (`webgl-not-drawn`), wears it on the
 * frame, and draws the still the manifest names (`poster`) in its place.
 */
const globe = defineNode("globe", { fields: z.object({ label: z.string(), cover: imageField().optional(), notes: z.string().optional() }), plural: "Globes" });
const schema = createSchema([globe]);
const COVER = { href: "/graview/files/7c1d.jpg", name: "earth.jpg", type: "image/jpeg", bytes: 48_000 };
const atlas = (policy?: { readonly sees: readonly object[] }) => new Store({ schema, ...(policy ? { policy: { grants: [], ...policy } as never } : {}), snapshot: { nodes: [{ id: "globe:earth", kind: "globe", label: "Earth", cover: COVER }], edges: [] } as never }) as unknown as Store<AnySchema>;
const reader: Principal = { kind: "human", id: "u:ada", roles: ["owner"] };

/** A window whose canvases are given no WebGL, as a browser that pictures a page; `handsWebgl1`, a browser with WebGL 1 alone. */
function canvasWindow(options: { handsWebgl1?: boolean } = {}) {
  class Canvas {
    getContext(type: string): unknown {
      if (type === "2d") return { canvas: this };
      if (type === "webgl" && options.handsWebgl1) return { gl: 1 };
      return null;
    }
  }
  const listeners = new Set<(event: MessageEvent) => void>();
  const parent = { postMessage: () => undefined };
  return {
    parent,
    HTMLCanvasElement: Canvas,
    setTimeout: (run: () => void, ms: number) => setTimeout(run, ms),
    addEventListener: (_: "message", listener: (event: MessageEvent) => void) => listeners.add(listener),
    removeEventListener: (_: "message", listener: (event: MessageEvent) => void) => listeners.delete(listener),
    deliver: (event: Partial<MessageEvent>) => {
      for (const listener of [...listeners]) listener({ ports: [], origin: "https://host.example", ...event } as MessageEvent);
    },
    canvas: () => new Canvas(),
  };
}

const turn = () => new Promise((resolve) => setTimeout(resolve, 5));
let frame: GuestFrame | undefined;
afterEach(() => {
  frame?.dispose();
  frame = undefined;
});

describe("a frame's client", () => {
  it("says once, over its port, that a WebGL context its page asked for was not given", async () => {
    const at = canvasWindow();
    const notDrawn = vi.fn();
    const channel = new MessageChannel();
    const host = createGuestHost({ store: atlas() as unknown as Store<AnySchema>, principal: reader, view: "globe", nonce: "c0de", send: (message) => channel.port1.postMessage(message), input: () => ({ node: { id: "globe:earth" } }), onNotDrawn: notDrawn });
    channel.port1.onmessage = (event) => host.receive(event.data);
    const guest = connectGuest({ window: at });
    // Asked before the hello, and again after: said once, with the nonce, once the port is there.
    at.canvas().getContext("webgl2");
    const hello: HostHello = { graview: "host-hello", protocol: GUEST_PROTOCOL, nonce: "c0de", view: "globe" };
    at.deliver({ source: at.parent as never, data: hello, ports: [channel.port2] });
    at.canvas().getContext("webgl");
    await vi.waitFor(() => expect(notDrawn).toHaveBeenCalledWith(["webgl"]));
    await turn();
    expect(notDrawn).toHaveBeenCalledTimes(1);
    guest.close();
    channel.port1.close();
  });

  it("says nothing where WebGL was given in the same turn, or asked of a canvas that holds another context", async () => {
    const fallsBack = canvasWindow({ handsWebgl1: true });
    const heard = vi.fn();
    watchWebgl(fallsBack, heard);
    const canvas = fallsBack.canvas();
    expect(canvas.getContext("webgl2") ?? canvas.getContext("webgl")).toEqual({ gl: 1 });
    const drawsFlat = canvasWindow();
    watchWebgl(drawsFlat, heard);
    const flat = drawsFlat.canvas();
    flat.getContext("2d");
    expect(flat.getContext("webgl")).toBeNull();
    await turn();
    expect(heard).not.toHaveBeenCalled();
  });

  it("hands the page the very context it would have been handed", () => {
    const at = canvasWindow({ handsWebgl1: true });
    watchWebgl(at);
    expect(at.canvas().getContext("webgl")).toEqual({ gl: 1 });
    expect(at.canvas().getContext("webgl2")).toBeNull();
  });
});

function mounted(poster?: string, more: { readonly file?: (href: string) => string | undefined; readonly store?: Store<AnySchema> } = {}) {
  const element = document.createElement("div");
  document.body.appendChild(element);
  const problems: [string, string][] = [];
  frame = mountGuestView(element, {
    url: "https://views.example/globe.html",
    view: "globe",
    title: "The globe",
    store: more.store ?? atlas(),
    principal: reader,
    input: () => ({ node: { id: "globe:earth" } }),
    file: more.file ?? ((href) => `https://files.example${href}`),
    asset: (path) => `https://assets.example${path}`,
    onProblem: (said, problem) => problems.push([problem.code, said]),
    ...(poster ? { poster } : {}),
  });
  const posted = vi.spyOn(frame.iframe.contentWindow!, "postMessage");
  window.dispatchEvent(new MessageEvent("message", { data: { graview: "guest-ready", protocol: GUEST_PROTOCOL }, origin: "null", source: frame.iframe.contentWindow }));
  const [hello, , [port]] = posted.mock.calls.at(-1) as unknown as [HostHello, string, MessagePort[]];
  port!.start();
  const say = (data: object) => port!.postMessage({ nonce: hello.nonce, ...data });
  return { element, iframe: frame.iframe, problems, say };
}

describe("a frame whose page was given no WebGL", () => {
  it("is drawn as the record's picture its manifest names, once the still has loaded", async () => {
    const { element, iframe, problems, say } = mounted("cover");
    say({ type: "size", height: 300 });
    await vi.waitFor(() => expect(iframe.hasAttribute("data-guest-view-drawn")).toBe(true));
    say({ type: "not-drawn", asked: ["webgl"] });
    await vi.waitFor(() => expect(element.querySelector("img[data-guest-view-poster]")).not.toBeNull());
    const still = element.querySelector<HTMLImageElement>("img[data-guest-view-poster]")!;
    expect(still.getAttribute("src")).toBe("https://files.example/graview/files/7c1d.jpg");
    expect(still.alt).toBe("The globe, as a still");
    expect(iframe.style.display).toBe("none");
    expect(iframe.getAttribute("data-guest-view-not-drawn")).toBe("webgl");
    expect(frame!.notDrawn).toEqual(["webgl"]);
    // Not said drawn until the still is there to be pictured.
    expect(iframe.hasAttribute("data-guest-view-drawn")).toBe(false);
    still.dispatchEvent(new Event("load"));
    expect(iframe.hasAttribute("data-guest-view-drawn")).toBe(true);
    expect(problems).toEqual([["webgl-not-drawn", 'The view "The globe" asked for WebGL, which this browser can\'t draw, so the still its manifest names (poster) is drawn in its place.']]);
  });

  it("is drawn as a picture the app holds, where the manifest names one", async () => {
    const { element, say } = mounted("/graview/assets/9f2e.png");
    say({ type: "not-drawn", asked: ["webgl"] });
    await vi.waitFor(() => expect(element.querySelector("img[data-guest-view-poster]")?.getAttribute("src")).toBe("https://assets.example/graview/assets/9f2e.png"));
  });

  it("is said, and left as it drew, where it names no still", async () => {
    const { element, iframe, problems, say } = mounted();
    say({ type: "not-drawn", asked: ["webgl"] });
    await vi.waitFor(() => expect(problems.map(([code]) => code)).toEqual(["webgl-not-drawn"]));
    expect(problems[0]![1]).toContain('name a still for it in its manifest ("poster"');
    expect(element.querySelector("img")).toBeNull();
    expect(iframe.style.display).toBe("block");
    expect(iframe.getAttribute("data-guest-view-not-drawn")).toBe("webgl");
  });

  it("stands as the still's words where it does not load, the frame still hidden, and says it drew", async () => {
    const { element, iframe, say } = mounted("cover");
    say({ type: "not-drawn", asked: ["webgl"] });
    await vi.waitFor(() => expect(element.querySelector("img[data-guest-view-poster]")).not.toBeNull());
    element.querySelector("img")!.dispatchEvent(new Event("error"));
    expect(element.querySelector("img")?.alt).toBe("The globe, as a still");
    expect(iframe.style.display).toBe("none");
    expect(iframe.hasAttribute("data-guest-view-poster-failed")).toBe(true);
    expect(iframe.hasAttribute("data-guest-view-drawn")).toBe(true);
  });

  it("draws no still the host serves nowhere, or of a record the viewer may not see", async () => {
    const refused = mounted("cover", { file: () => undefined });
    refused.say({ type: "not-drawn", asked: ["webgl"] });
    await vi.waitFor(() => expect(refused.problems.map(([code]) => code)).toEqual(["webgl-not-drawn"]));
    expect(refused.element.querySelector("img")).toBeNull();
    frame!.dispose();
    const unseen = mounted("cover", { store: atlas({ sees: [{ roles: ["staff"], kinds: ["globe"] }] }) });
    unseen.say({ type: "not-drawn", asked: ["webgl"] });
    await vi.waitFor(() => expect(unseen.problems.map(([code]) => code)).toEqual(["webgl-not-drawn"]));
    expect(unseen.element.querySelector("img")).toBeNull();
    expect(unseen.iframe.style.display).toBe("block");
  });

  it("takes nothing else it says of what it could not draw", async () => {
    const { iframe, problems, say } = mounted("cover");
    say({ type: "not-drawn", asked: ["webgpu"] });
    say({ type: "not-drawn", asked: "webgl" });
    await turn();
    expect(problems).toEqual([]);
    expect(iframe.hasAttribute("data-guest-view-not-drawn")).toBe(false);
  });
});

describe("a frame view's poster", () => {
  const app = { schema } as never;
  const one: FrameViewManifest = { name: "globe", attach: "globe", cardinality: "one" };
  it("is an image field of its kind, on a view of one, or a picture the app holds", () => {
    expect(checkFrameView({ ...one, poster: "cover" }, app)).toEqual([]);
    expect(checkFrameView({ ...one, poster: "/graview/assets/9f2e.png" }, app)).toEqual([]);
    expect(checkFrameView({ name: "front", attach: "home", cardinality: "many", poster: "/graview/assets/9f2e.webp" }, app)).toEqual([]);
  });

  it("is refused where it is no image field", () => {
    expect(checkFrameView({ ...one, poster: "notes" }, app)).toEqual(['The view\'s poster names "notes", which holds no picture: name an image field of globe, or a picture the app holds.']);
    expect(checkFrameView({ ...one, poster: "photo" }, app)).toEqual(['The view\'s poster names "photo", which is no field of globe: name its image field, or a picture the app holds.']);
    expect(checkFrameView({ ...one, poster: "https://cdn.example/still.png" }, app)[0]).toContain("is no picture the app holds");
    expect(checkFrameView({ ...one, cardinality: "many", poster: "cover" }, app)[0]).toContain("drawn over no one record");
    expect(checkFrameView({ ...one, poster: 5 } as never, app)[0]).toContain("The view's poster is the still");
  });

  it("is asked for by the check, where the page draws WebGL and names none", () => {
    const page = '<canvas></canvas><script>const gl = document.querySelector("canvas").getContext("webgl2");</script>';
    const warned = frameViewCheck(one, app, undefined, page).warnings;
    expect(warned.map((warning) => warning.code)).toEqual(["frame-webgl-no-poster"]);
    expect(warned[0]!.message).toContain("asks for WebGL, which pictures can't draw");
    expect(frameViewCheck({ ...one, poster: "cover" }, app, undefined, page).warnings).toEqual([]);
    expect(frameViewCheck(one, app, undefined, '<canvas></canvas><script>c.getContext("2d")</script>').warnings).toEqual([]);
  });
});
