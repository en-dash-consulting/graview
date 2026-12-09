import "@remote-dom/core/polyfill";
// @ts-expect-error — jsdom is the workspace's, and carries no types of its own.
import { JSDOM } from "jsdom";
import { createSchema, defineNode, Store, z, type AnySchema, type FileValue, type Principal } from "@graview/core";
import { afterEach, describe, expect, it } from "vitest";
import { runWorkerViewHeadless } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import { EMBED_LIST_MOST, embedAsks, embedHeard, embedSrc, namedEmbeds } from "../../src/host/embeds.js";
import { createGuestMedia } from "../../src/host/media.js";
import { createOpenDrawing } from "../../src/host/open-draw.js";
import type { GuestProps } from "../../src/protocol.js";
import { createViewRuntime } from "../../src/worker/view-global.js";

/**
 * A VIEW'S VIDEO PLAYS ON ITS OWN, SAYS WHEN IT ENDED, AND PLAYS A LIST IN
 * TURN (HQ f-view-video-autoplay-playlist).
 *
 * A home banner plays one highlight and moves on to the next when it ends,
 * pressed by nobody: `<graview-video autoplay muted loop>` naming several
 * videos — records' files, or YouTube and Vimeo videos — plays them in turn
 * in one player, muted, where the browser allows and never where the person
 * asked for less motion, always with a Pause and Play button the keyboard
 * reaches. The view hears `ended` as each ends. A provider's video is heard
 * through the provider's own player API, spoken by the host to the frame:
 * no script of the provider's is loaded, and one whose owner lets it play on
 * no other site is passed over, or stands as its link.
 */
const A = "dQw4w9WgXcQ";
const B = "aqz-KE-bpKQ";
const YOUTUBE = "https://www.youtube-nocookie.com";
const VIMEO = "https://player.vimeo.com";
const read = (attributes: Record<string, string>) => namedEmbeds((name) => attributes[name] ?? null);

describe("the videos a view names on a provider", () => {
  it("are several, apart by spaces, played in the order named, of either provider", () => {
    const list = read({ "data-watch": ` https://youtu.be/${A}?t=10  https://vimeo.com/76979871\nhttps://www.youtube.com/shorts/${B} ` });
    if ("why" in list) throw new Error(list.why);
    expect(list.embeds.map((one) => [one.provider, one.id, one.start, one.shape])).toEqual([
      ["youtube", A, 10, "16:9"],
      ["vimeo", "76979871", undefined, "16:9"],
      ["youtube", B, undefined, "16:9"],
    ]);
    const ids = read({ "data-provider": "youtube", "data-video": `${A} ${B}` });
    expect("embeds" in ids && ids.embeds.map((one) => one.id)).toEqual([A, B]);
  });

  it("are refused whole for one that is no video, or for more than a list holds", () => {
    expect(read({ "data-watch": `https://youtu.be/${A} https://example.com/clip` })).toHaveProperty("why", expect.stringContaining('names the address "https://example.com/clip"'));
    expect(read({ "data-provider": "youtube", "data-video": `${A} nope` })).toHaveProperty("why", expect.stringContaining('the YouTube video "nope"'));
    expect(read({ "data-watch": Array.from({ length: EMBED_LIST_MOST + 1 }, () => `https://youtu.be/${A}`).join(" ") })).toHaveProperty("why", expect.stringContaining(`at most ${EMBED_LIST_MOST}`));
    expect(read({ "data-watch": "   " })).toHaveProperty("why");
  });

  it("are asked for muted, and with the player API told this page's origin and nothing else", () => {
    const [youtube, vimeo] = (read({ "data-watch": `https://youtu.be/${A} https://vimeo.com/76979871` }) as { embeds: Parameters<typeof embedSrc>[0][] }).embeds;
    expect(embedSrc(youtube!, { muted: true, origin: "https://app.example" })).toBe(`${YOUTUBE}/embed/${A}?autoplay=1&playsinline=1&rel=0&mute=1&enablejsapi=1&origin=https%3A%2F%2Fapp.example`);
    expect(embedSrc(vimeo!, { muted: true, origin: "https://app.example" })).toBe(`${VIMEO}/video/76979871?autoplay=1&dnt=1&autopause=0&muted=1`);
    for (const origin of ["null", "https://app.example/path", "https://app.example&autoplay=0", "javascript:x", "https://a b"]) expect(embedSrc(youtube!, { origin }), origin).not.toContain("enablejsapi");
  });
});

describe("what a provider's player says, as the host reads it", () => {
  it("is YouTube's widget messages and Vimeo's player.js events, and nothing else", () => {
    expect(embedHeard("youtube", JSON.stringify({ event: "onStateChange", info: 0 }))).toBe("ended");
    expect(embedHeard("youtube", JSON.stringify({ event: "onStateChange", info: 1 }))).toBe("playing");
    expect(embedHeard("youtube", JSON.stringify({ event: "onStateChange", info: 2 }))).toBe("paused");
    expect(embedHeard("youtube", JSON.stringify({ event: "onError", info: 150 }))).toBe("unavailable");
    /* A bad request or a playback fault is no refusal of the video. */
    expect([embedHeard("youtube", JSON.stringify({ event: "onError", info: 2 })), embedHeard("youtube", JSON.stringify({ event: "onError", info: 5 }))]).toEqual([undefined, undefined]);
    expect(embedHeard("youtube", JSON.stringify({ event: "infoDelivery", info: { playerState: 0 } }))).toBeUndefined();
    expect(embedHeard("vimeo", JSON.stringify({ event: "ended", data: {} }))).toBe("ended");
    expect(embedHeard("vimeo", { event: "pause" })).toBe("paused");
    expect(embedHeard("vimeo", { event: "error", data: { name: "PrivacyError" } })).toBe("unavailable");
    /* A command of the host's that failed, a play the browser held back, is no refusal of the video. */
    expect(embedHeard("vimeo", JSON.stringify({ event: "error", data: { method: "play", name: "NotAllowedError" } }))).toBeUndefined();
    for (const junk of [null, 3, "not json", "{", JSON.stringify(null), JSON.stringify([1]), "x".repeat(30_000), { event: { toString: () => "ended" } }]) {
      expect(embedHeard("youtube", junk)).toBeUndefined();
      expect(embedHeard("vimeo", junk)).toBeUndefined();
    }
  });

  it("is asked for by the provider's own commands", () => {
    expect(embedAsks("youtube", "pause").map((one) => JSON.parse(one))).toEqual([{ event: "command", func: "pauseVideo", args: [], id: 1, channel: "widget" }]);
    expect(embedAsks("youtube", "listen").map((one) => JSON.parse(one).event)).toEqual(["listening", "command", "command", "command"]);
    expect(embedAsks("vimeo", "play").map((one) => JSON.parse(one))).toEqual([{ method: "play" }]);
    expect(embedAsks("vimeo", "listen").map((one) => JSON.parse(one).value)).toEqual(["ended", "play", "pause", "error"]);
  });
});

const live: { dispose(): void }[] = [];
afterEach(() => {
  for (const one of live.splice(0)) one.dispose();
});

const dusk: FileValue = { href: "/graview/files/dusk.mp4", name: "dusk.mp4", type: "video/mp4", bytes: 1, width: 1920, height: 1080, duration: 12, poster: "/graview/files/dusk.jpg", caption: "Dusk" };
const dawn: FileValue = { href: "/graview/files/dawn.mp4", name: "dawn.mp4", type: "video/mp4", bytes: 1, width: 1080, height: 1920, duration: 9, caption: "Dawn" };
const shown = { nodes: [{ id: "moment:dusk", kind: "moment", label: "Dusk", clip: dusk }, { id: "moment:dawn", kind: "moment", label: "Dawn", clip: dawn }, { id: "moment:both", kind: "moment", label: "Both", clips: [dusk, dawn] }] } as unknown as GuestProps;

/** A page whose `prefers-reduced-motion` the test sets; each `ended` the view would hear, kept. */
function page(lessMotion = false) {
  const dom = new JSDOM("<!doctype html><body><main></main></body>", { url: "https://app.example/a/moments/" });
  const window = dom.window as Window & typeof globalThis;
  const listeners = new Set<() => void>();
  const query = { matches: lessMotion, addEventListener: (_: string, on: () => void) => listeners.add(on), removeEventListener: (_: string, on: () => void) => listeners.delete(on) };
  (window as { matchMedia?: unknown }).matchMedia = () => query;
  const setLessMotion = (less: boolean) => {
    query.matches = less;
    for (const on of listeners) on();
  };
  window.Element.prototype.getClientRects = function (this: Element) {
    return (this.isConnected ? [{}] : []) as unknown as DOMRectList;
  };
  /* jsdom gives a frame no window of its own: each is handed one that keeps what the host posts it. */
  const windows = new WeakMap<HTMLIFrameElement, Window>();
  Object.defineProperty(window.HTMLIFrameElement.prototype, "contentWindow", {
    configurable: true,
    get(this: HTMLIFrameElement) {
      if (!this.isConnected) return null;
      if (!windows.has(this)) windows.set(this, { postMessage: () => {} } as unknown as Window);
      return windows.get(this)!;
    },
  });
  const asked: string[] = [];
  window.HTMLMediaElement.prototype.play = function () {
    asked.push("play");
    return Promise.resolve();
  };
  window.HTMLMediaElement.prototype.pause = function () {
    asked.push("pause");
  };
  const region = window.document.querySelector("main")!;
  const ended: { index: number; last: boolean }[] = [];
  const problems: { said: string; code: string }[] = [];
  const media = createGuestMedia(window, { view: '"Home"', pictures: true, shown: () => shown, onProblem: (said, problem) => problems.push({ said, code: problem.code }), onEnded: (_, one) => ended.push(one) });
  live.push(media);
  const place = (attributes: Record<string, string>) => {
    const element = window.document.createElement("graview-video");
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    region.appendChild(element);
    media.refresh(region);
    return element;
  };
  const at = <E extends Element>(element: Element, selector: string) => element.shadowRoot!.querySelector(selector) as E | null;
  /* What each frame was posted, by the host; and a message as the frame would post it. */
  const posted = new Map<Window, { message: unknown; origin: string }[]>();
  const listen = (frame: HTMLIFrameElement) => {
    const into = frame.contentWindow!;
    const held: { message: unknown; origin: string }[] = [];
    posted.set(into, held);
    into.postMessage = ((message: unknown, origin: string) => void held.push({ message, origin })) as typeof into.postMessage;
    return held;
  };
  const say = (frame: HTMLIFrameElement, data: unknown, origin: string, source: Window | null = frame.contentWindow) => window.dispatchEvent(new window.MessageEvent("message", { data, origin, source: source as never }));
  /* The frame loads what it was given: its player is heard from then on. */
  const loaded = (frame: HTMLIFrameElement) => frame.dispatchEvent(new window.Event("load"));
  /* The player says it plays this video, as it does once it loads. */
  const playing = (frame: HTMLIFrameElement) => (loaded(frame), say(frame, frame.getAttribute("data-graview-embed") === "vimeo" ? JSON.stringify({ event: "play" }) : JSON.stringify({ event: "onStateChange", info: 1 }), frame.getAttribute("data-graview-embed") === "vimeo" ? VIMEO : YOUTUBE));
  /* It plays, and then ends. */
  const end = (frame: HTMLIFrameElement) => {
    playing(frame);
    say(frame, frame.getAttribute("data-graview-embed") === "vimeo" ? JSON.stringify({ event: "ended" }) : JSON.stringify({ event: "onStateChange", info: 0 }), frame.getAttribute("data-graview-embed") === "vimeo" ? VIMEO : YOUTUBE);
  };
  return { window, region, media, place, at, asked, ended, problems, listen, say, loaded, playing, end, setLessMotion };
}

describe("a provider's video that plays on its own", () => {
  it("starts at once, muted, leaving the keyboard where it was, with a Pause button the keyboard reaches", () => {
    const { place, at, window } = page();
    const element = place({ autoplay: "", muted: "", "data-provider": "youtube", "data-video": A, title: "Highlights" });
    const frame = at<HTMLIFrameElement>(element, "iframe")!;
    expect(frame.getAttribute("src")).toBe(`${YOUTUBE}/embed/${A}?autoplay=1&playsinline=1&rel=0&mute=1&enablejsapi=1&origin=https%3A%2F%2Fapp.example`);
    expect(element.shadowRoot!.activeElement).toBeNull();
    expect(window.document.activeElement).toBe(window.document.body);
    const toggle = at<HTMLButtonElement>(element, "[data-graview-video-toggle]")!;
    expect([toggle.localName, toggle.type, toggle.textContent, toggle.getAttribute("aria-label"), toggle.tabIndex]).toEqual(["button", "button", "Pause", "Pause: Highlights", 0]);
  });

  it("pauses and plays by the provider's own API, posted to its frame on its origin alone", () => {
    const { place, at, listen, say, playing } = page();
    const element = place({ autoplay: "", muted: "", "data-provider": "youtube", "data-video": A, title: "Highlights" });
    const frame = at<HTMLIFrameElement>(element, "iframe")!;
    const held = listen(frame);
    playing(frame);
    /* Past what the host asked as the frame loaded: that it speak. */
    expect(held.map((one) => JSON.parse(one.message as string).event)).toContain("listening");
    held.length = 0;
    const toggle = at<HTMLButtonElement>(element, "[data-graview-video-toggle]")!;
    toggle.click();
    expect(held.map((one) => [JSON.parse(one.message as string).func, one.origin])).toEqual([["pauseVideo", YOUTUBE]]);
    expect(toggle.textContent).toBe("Play");
    toggle.click();
    expect(JSON.parse(held.at(-1)!.message as string).func).toBe("playVideo");
    /* What the player says it did is what the button says. */
    say(frame, JSON.stringify({ event: "onStateChange", info: 2 }), YOUTUBE);
    expect(toggle.getAttribute("aria-label")).toBe("Play: Highlights");
  });

  it("goes back to its poster on Pause where its player does not answer, and a person's pause holds across a redraw", () => {
    const { place, at, media, region } = page();
    const element = place({ autoplay: "", muted: "", "data-provider": "youtube", "data-video": A, title: "Highlights" });
    at<HTMLButtonElement>(element, "[data-graview-video-toggle]")!.click();
    expect([at(element, "iframe"), at(element, "[data-graview-embed-play]") !== null, at(element, "[data-graview-video-toggle]")!.textContent]).toEqual([null, true, "Play"]);
    media.refresh(region);
    expect(at(element, "iframe")).toBeNull();
  });

  it("never starts where the person asked for less motion: its poster, its Play, and its button stand", () => {
    const { place, at } = page(true);
    const element = place({ autoplay: "", muted: "", "data-provider": "youtube", "data-video": A, title: "Highlights" });
    expect(at(element, "iframe")).toBeNull();
    expect(at(element, "[data-graview-embed-play]")).not.toBeNull();
    const toggle = at<HTMLButtonElement>(element, "[data-graview-video-toggle]")!;
    expect(toggle.textContent).toBe("Play");
    /* The person's own Play is theirs to make. */
    toggle.click();
    expect(at(element, "iframe")).not.toBeNull();
  });

  it("is paused when the person comes to ask for less motion", () => {
    const { place, at, listen, playing, setLessMotion } = page();
    const element = place({ autoplay: "", muted: "", "data-provider": "vimeo", "data-video": "76979871", title: "Highlights" });
    const frame = at<HTMLIFrameElement>(element, "iframe")!;
    const held = listen(frame);
    playing(frame);
    held.length = 0;
    setLessMotion(true);
    expect(held.map((one) => [JSON.parse(one.message as string), one.origin])).toEqual([[{ method: "pause" }, VIMEO]]);
  });

  it("does not start in the Scene's card, nor stop a video a person is watching", () => {
    const { place, at, region } = page();
    const watched = place({ "data-provider": "youtube", "data-video": B, title: "Watched" });
    at<HTMLButtonElement>(watched, "[data-graview-embed-play]")!.click();
    place({ autoplay: "", muted: "", "data-provider": "youtube", "data-video": A, title: "Banner" });
    expect(at(watched, "iframe")).not.toBeNull();
    region.setAttribute("data-graview-preview", "home");
    const pictured = place({ autoplay: "", "data-provider": "youtube", "data-video": A, title: "Pictured" });
    expect([at(pictured, "iframe"), at(pictured, "[data-graview-video-toggle]")]).toEqual([null, null]);
  });
});

describe("a list of a provider's videos", () => {
  it("plays each in turn in the one frame as the last ends, telling the view which ended", () => {
    const { place, at, say, end, ended } = page();
    const element = place({ autoplay: "", muted: "", "data-watch": `https://youtu.be/${A} https://vimeo.com/76979871`, title: "Highlights" });
    const frame = at<HTMLIFrameElement>(element, "iframe")!;
    end(frame);
    /* Said again, late: the same video ends once. */
    say(frame, JSON.stringify({ event: "onStateChange", info: 0 }), YOUTUBE);
    expect(ended).toEqual([{ index: 0, last: false }]);
    expect(at(element, "iframe")).toBe(frame);
    expect([frame.getAttribute("data-graview-embed"), frame.getAttribute("src")]).toEqual(["vimeo", `${VIMEO}/video/76979871?autoplay=1&dnt=1&autopause=0&muted=1`]);
    expect(at<HTMLAnchorElement>(element, "a")!.getAttribute("href")).toBe("https://vimeo.com/76979871");
    /* Now Vimeo's frame: YouTube's word is no longer heard from it. */
    say(frame, JSON.stringify({ event: "onStateChange", info: 0 }), YOUTUBE);
    /* Nor is anything heard before Vimeo's frame has loaded. */
    say(frame, JSON.stringify({ event: "ended" }), VIMEO);
    expect(ended).toHaveLength(1);
    end(frame);
    expect(ended).toEqual([{ index: 0, last: false }, { index: 1, last: true }]);
    /* No loop: it stays where it ended. */
    expect(frame.getAttribute("data-graview-embed")).toBe("vimeo");
  });

  it("moves on when a video that was playing before the host listened ends, and hears nothing before its frame loaded", () => {
    const { place, at, say, loaded, ended } = page();
    const element = place({ autoplay: "", muted: "", "data-provider": "youtube", "data-video": `${A} ${B}`, title: "Highlights" });
    const frame = at<HTMLIFrameElement>(element, "iframe")!;
    const over = JSON.stringify({ event: "onStateChange", info: 0 });
    say(frame, over, YOUTUBE);
    expect(ended).toEqual([]);
    loaded(frame);
    say(frame, over, YOUTUBE);
    expect(ended).toEqual([{ index: 0, last: false }]);
    /* The next is in the frame and not loaded yet: the last word of the one before is not heard as its end. */
    say(frame, over, YOUTUBE);
    expect(ended).toHaveLength(1);
  });

  it("passes over one video once, however often its player says it cannot play", () => {
    const { place, at, say, loaded, problems } = page();
    const element = place({ autoplay: "", muted: "", "data-provider": "youtube", "data-video": `${A} ${B} ${A}`, title: "Highlights" });
    const frame = at<HTMLIFrameElement>(element, "iframe")!;
    loaded(frame);
    const refused = JSON.stringify({ event: "onError", info: 150 });
    say(frame, refused, YOUTUBE);
    expect(frame.getAttribute("src")).toContain(`/embed/${B}?`);
    say(frame, refused, YOUTUBE);
    expect([frame.getAttribute("src")?.includes(`/embed/${B}?`), problems.length]).toEqual([true, 1]);
  });

  it("starts again from the first with loop", () => {
    const { place, at, end, ended } = page();
    const element = place({ autoplay: "", muted: "", loop: "", "data-provider": "youtube", "data-video": `${A} ${B}`, title: "Highlights" });
    const frame = at<HTMLIFrameElement>(element, "iframe")!;
    end(frame);
    end(frame);
    expect(ended).toEqual([{ index: 0, last: false }, { index: 1, last: true }]);
    expect(frame.getAttribute("src")).toContain(`/embed/${A}?`);
  });

  it("hears nothing from another origin or another frame", () => {
    const { place, at, say, playing, ended, window } = page();
    const element = place({ autoplay: "", muted: "", "data-provider": "youtube", "data-video": `${A} ${B}`, title: "Highlights" });
    const frame = at<HTMLIFrameElement>(element, "iframe")!;
    playing(frame);
    say(frame, JSON.stringify({ event: "onStateChange", info: 0 }), "https://evil.example");
    say(frame, JSON.stringify({ event: "onStateChange", info: 0 }), YOUTUBE, window);
    expect(ended).toEqual([]);
  });

  it("passes over a video whose owner lets it play on no other site, and a last one stands as its link", () => {
    const { place, at, say, loaded, problems } = page();
    const element = place({ autoplay: "", muted: "", "data-provider": "youtube", "data-video": `${A} ${B}`, title: "Highlights" });
    const frame = at<HTMLIFrameElement>(element, "iframe")!;
    loaded(frame);
    say(frame, JSON.stringify({ event: "onError", info: 150 }), YOUTUBE);
    expect(frame.getAttribute("src")).toContain(`/embed/${B}?`);
    loaded(frame);
    say(frame, JSON.stringify({ event: "onError", info: 101 }), YOUTUBE);
    expect(at(element, "iframe")).toBeNull();
    expect(at(element, "[role=status]")!.textContent).toBe("This YouTube video does not play on other sites. The link below opens it.");
    expect(at<HTMLAnchorElement>(element, "a")!.getAttribute("href")).toBe(`https://www.youtube.com/watch?v=${B}`);
    expect(problems.map((one) => one.code)).toEqual(["embed-not-allowed", "embed-not-allowed"]);
  });

  it("says a last one stands as its link, and only that, when the one before it played", () => {
    const { place, at, say, end, loaded, problems } = page();
    const element = place({ autoplay: "", muted: "", "data-provider": "youtube", "data-video": `${A} ${B}`, title: "Highlights" });
    const frame = at<HTMLIFrameElement>(element, "iframe")!;
    end(frame);
    loaded(frame);
    say(frame, JSON.stringify({ event: "onError", info: 150 }), YOUTUBE);
    expect(at(element, "iframe")).toBeNull();
    expect(problems.map((one) => one.said)).toEqual([expect.stringContaining("its link stands alone")]);
  });
});

describe("a list of records' videos", () => {
  it("plays each in the one player as the last ends, telling the view which ended, and stops at the last", () => {
    const { place, at, ended, asked } = page();
    const element = place({ autoplay: "", muted: "", "data-record": "moment:dusk moment:dawn", "data-field": "clip" });
    const video = at<HTMLVideoElement>(element, "video")!;
    expect([video.getAttribute("src"), video.hasAttribute("loop"), video.muted, video.getAttribute("aria-label")]).toEqual(["/graview/files/dusk.mp4", false, true, "Dusk, a 12-second video"]);
    video.dispatchEvent(new video.ownerDocument.defaultView!.Event("ended"));
    expect(ended).toEqual([{ index: 0, last: false }]);
    expect(at(element, "video")).toBe(video);
    expect([video.getAttribute("src"), video.hasAttribute("poster"), video.getAttribute("aria-label")]).toEqual(["/graview/files/dawn.mp4", false, "Dawn, a 9-second video"]);
    expect(asked).toContain("play");
    video.dispatchEvent(new video.ownerDocument.defaultView!.Event("ended"));
    expect(ended).toEqual([{ index: 0, last: false }, { index: 1, last: true }]);
    expect(video.getAttribute("src")).toBe("/graview/files/dawn.mp4");
  });

  it("plays one record's several files by index, and from the first again with loop", () => {
    const { place, at, ended } = page();
    const element = place({ autoplay: "", loop: "", "data-record": "moment:both", "data-field": "clips", "data-index": "1 0" });
    const video = at<HTMLVideoElement>(element, "video")!;
    expect(video.getAttribute("src")).toBe("/graview/files/dawn.mp4");
    for (let i = 0; i < 2; i += 1) video.dispatchEvent(new video.ownerDocument.defaultView!.Event("ended"));
    expect(ended).toEqual([{ index: 0, last: false }, { index: 1, last: true }]);
    expect(video.getAttribute("src")).toBe("/graview/files/dawn.mp4");
  });

  it("tells the view a single clip ended, and loops one alone with autoplay as a background does", () => {
    const { place, at, ended } = page();
    const once = at<HTMLVideoElement>(place({ "data-record": "moment:dusk", "data-field": "clip" }), "video")!;
    once.dispatchEvent(new once.ownerDocument.defaultView!.Event("ended"));
    expect(ended).toEqual([{ index: 0, last: true }]);
    expect(at<HTMLVideoElement>(place({ autoplay: "", "data-record": "moment:dusk", "data-field": "clip" }), "video")!.hasAttribute("loop")).toBe(true);
  });

  it("is refused whole for one that is not shown, or for several records and several files at once", () => {
    const { place, at, problems } = page();
    expect(at(place({ "data-record": "moment:dusk moment:gone", "data-field": "clip" }), "video")).toBeNull();
    expect(at(place({ "data-record": "moment:dusk moment:dawn", "data-field": "clip", "data-index": "0 1" }), "video")).toBeNull();
    expect(problems.map((one) => one.said)).toEqual([expect.stringContaining('names a record it was not shown ("moment:gone")'), expect.stringContaining("names several records and several files of each")]);
  });

  it("carries a Pause button the keyboard reaches, whose press is the player's and a person's pause holds", () => {
    const { place, at, asked, setLessMotion, window } = page();
    const element = place({ autoplay: "", cover: "", "data-record": "moment:dusk", "data-field": "clip" });
    const video = at<HTMLVideoElement>(element, "video")!;
    let paused = false;
    Object.defineProperty(video, "paused", { configurable: true, get: () => paused });
    window.HTMLMediaElement.prototype.pause = function () {
      paused = true;
      asked.push("pause");
    };
    let heard = 0;
    element.addEventListener("click", () => (heard += 1));
    const toggle = at<HTMLButtonElement>(element, "[data-graview-video-toggle]")!;
    expect([toggle.type, toggle.tabIndex, video.hasAttribute("controls")]).toEqual(["button", 0, false]);
    video.dispatchEvent(new video.ownerDocument.defaultView!.Event("play"));
    expect(toggle.getAttribute("aria-label")).toBe("Pause: Dusk, a 12-second video");
    toggle.click();
    expect([asked.at(-1), heard]).toEqual(["pause", 0]);
    /* Less motion asked and given back again: what the person paused stays paused. */
    asked.length = 0;
    setLessMotion(true);
    setLessMotion(false);
    expect(asked).not.toContain("play");
  });
});

describe("the view", () => {
  it("hears ended on its <graview-video>, with which of its list it was and whether it was the last", async () => {
    const dom = new JSDOM("<!doctype html><main></main>");
    const shadow = dom.window.document.querySelector("main")!.attachShadow({ mode: "open" });
    const drawing = createOpenDrawing(shadow, { origin: "https://app.example", send: () => {} });
    const sent: { type: string }[] = [];
    const made = createViewRuntime({ send: (request) => void (sent.push(request), request.type === "render" && drawing.apply(structuredClone(request.records))), act: () => Promise.resolve({ type: "answer", id: 0, ok: false, reason: "refused", message: "" }), navigate: () => {}, microtask: (task) => queueMicrotask(task), now: () => 0, threw: (error) => { throw error; }, warn: () => {}, hardening: () => ({ removed: [], stuck: [], sealed: false }) });
    const heard: unknown[] = [];
    made.view.on("ended", "graview-video", (event) => heard.push([event.type, event.index, event.last, event.element.getAttribute("title")]));
    made.view.render(`<section><graview-video autoplay muted title="Highlights" data-watch="https://youtu.be/${A} https://youtu.be/${B}"></graview-video></section>`);
    for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
    const target = drawing.renderer.idOf(shadow.querySelector("graview-video")!)!;
    made.hear({ type: "dom-event", target, event: "ended", index: 0, last: false });
    made.hear({ type: "dom-event", target, event: "ended", index: 1, last: true });
    expect(heard).toEqual([["ended", 0, false, "Highlights"], ["ended", 1, true, "Highlights"]]);
    expect(sent).toContainEqual({ type: "hears", events: ["ended"] });
  });
});

describe("a headless run", () => {
  const moment = defineNode("moment", { fields: z.object({ name: z.string() }), plural: "Moments" });
  const run = (markup: string) =>
    runWorkerViewHeadless({ store: new Store<AnySchema>({ schema: createSchema([moment]) as AnySchema, mutations: [], snapshot: { nodes: [{ id: "moment:one", kind: "moment", name: "One" }], edges: [] } as never }), principal: { kind: "human", id: "u:owner", roles: ["owner"] } as Principal, run: nodeIsolate(), manifest: { name: "home", title: "Home", attach: "moment", cardinality: "many" }, source: `graview.onProps(() => graview.render(${JSON.stringify(markup)}));` });

  it("lists each video of a list, and says it plays them in turn, on its own", async () => {
    const result = await run(`<graview-video autoplay muted loop title="Highlights" data-watch="https://youtu.be/${A} https://vimeo.com/76979871"></graview-video>`);
    if (!result.ok) throw new Error(result.detail);
    expect(result.description.problems).toEqual([]);
    expect(result.description.videos?.map((one) => [one.provider, one.name, one.autoplay])).toEqual([["youtube", A, true], ["vimeo", "76979871", true]]);
    expect(result.description.text).toContain("Highlights, 2 videos played in turn, again and again, starting on its own, muted, where the browser allows and the person did not ask for less motion, with a Pause button");
  });
});
