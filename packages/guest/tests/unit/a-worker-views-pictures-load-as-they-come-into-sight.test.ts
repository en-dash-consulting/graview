// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOpenRenderer } from "../../src/host/open-render.js";
import { createGuestPictures, PICTURE_STAND_IN } from "../../src/host/pictures.js";
import { inSight } from "../../src/host/pictures-in-sight.js";
import type { GuestFile, GuestProps } from "../../src/protocol.js";

/*
 * A WORKER VIEW'S PICTURES LOAD AS THEY COME INTO SIGHT (Graview HQ
 * f-view-pictures-lazy, from request:picture-budget-per-view). A roster of
 * 96 portraits handed full size fetched every one the moment the view was
 * handed its records, and those past the view's 12 000 000 bytes were never
 * drawn. Now each is handed a token at once, which loads nothing; the page
 * fetches a picture once an element the view drew it on comes within a
 * screen of sight, draws it there in place, and lets it go once none is.
 * The budget counts the pictures in sight.
 */
const HEROES = 96;
const portrait = (index: number) => ({ href: `/graview/files/hero-${index}.jpg`, name: `hero-${index}.jpg`, type: "image/jpeg", bytes: 164_000, width: 480, height: 640 });
const roster = (count = HEROES): GuestProps => ({ view: "roster", edges: [], acts: [], nodes: Array.from({ length: count }, (_, index) => ({ id: `hero:${index}`, kind: "hero", label: `Hero ${index}`, portrait: portrait(index) })) }) as unknown as GuestProps;
const portraitOf = (props: GuestProps, index: number) => (props.nodes![index]!["portrait"] as unknown as GuestFile);
const TOKEN = /^blob:http:\/\/localhost:3000\/graview-picture-\d+$/;

/* The page's observer of what is in sight, which jsdom has none of: the test says what comes into sight. */
class Sight {
  static last: Sight | undefined;
  readonly observed = new Set<Element>();
  constructor(
    readonly callback: (entries: readonly { target: Element; isIntersecting: boolean; rootBounds: { width: number; height: number } | null; boundingClientRect: { width: number; height: number } }[]) => void,
    readonly options: { readonly root: Element | null; readonly rootMargin: string },
  ) {
    Sight.last = this;
  }
  observe(element: Element) {
    this.observed.add(element);
  }
  unobserve(element: Element) {
    this.observed.delete(element);
  }
  disconnect() {
    this.observed.clear();
  }
  say(elements: readonly Element[], isIntersecting: boolean, rootBounds: { width: number; height: number } | null = { width: 1_280, height: 800 }) {
    /* Laid out where what scrolls it has a size; not yet, where it has none. */
    const box = rootBounds && rootBounds.width * rootBounds.height > 0 ? { width: 640, height: 360 } : { width: 0, height: 0 };
    this.callback(elements.map((target) => ({ target, isIntersecting, rootBounds, boundingClientRect: box })));
  }
}

let fetched: string[];
let revoked: string[];
let made: number;
beforeEach(() => {
  fetched = [];
  revoked = [];
  made = 0;
  Sight.last = undefined;
  Object.assign(window, { IntersectionObserver: Sight });
  Object.assign(URL, { createObjectURL: () => `blob:http://localhost:3000/${(made += 1)}`, revokeObjectURL: (url: string) => void revoked.push(url) });
  /* The page's policy lets a blob: image load. */
  vi.spyOn(window, "Image").mockImplementation(function () {
    const image = { set src(_: string) { queueMicrotask(() => image.onload?.()); }, onload: undefined as undefined | (() => void), onerror: undefined };
    return image as never;
  } as never);
  vi.spyOn(window, "fetch").mockImplementation(async (url) => {
    fetched.push(new URL(String(url)).pathname);
    return new Response(new Uint8Array(100), { status: 200, headers: { "content-type": "image/jpeg" } });
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  delete (window as { IntersectionObserver?: unknown }).IntersectionObserver;
  document.body.replaceChildren();
});
const settled = async () => {
  for (let i = 0; i < 40; i += 1) await new Promise((done) => setTimeout(done, 0));
};

/* The host's pictures for a worker view, and the elements its drawing drew each one on. */
function page(options: { readonly picturesBytes?: number } = {}) {
  const within = document.createElement("div");
  document.body.appendChild(within);
  const said: { said: string; code: string }[] = [];
  let marks = 0;
  const pictures = createGuestPictures(window, {
    as: "blob",
    view: '"Roster"',
    pictures: { width: 480 },
    ...(options.picturesBytes ? { limits: { picturesBytes: options.picturesBytes } } : {}),
    shrink: async (blob) => blob,
    look: async () => undefined,
    moved: () => {},
    onLeft: (one, problem) => said.push({ said: one, code: problem.code }),
    lazy: { within, settled: () => void (marks += 1), inSight },
  });
  const handed = pictures.hand(roster());
  const images = Array.from({ length: HEROES }, (_, index) => {
    const image = document.createElement("img");
    const token = portraitOf(handed, index).src!;
    image.setAttribute("src", pictures.drawn(token)!);
    within.appendChild(image);
    pictures.seen!(image, "src", token);
    return image;
  });
  return { pictures, handed, images, said, marks: () => marks };
}

describe("a worker view handed 96 portraits", () => {
  it("is handed a token for each at once, which names no path and loads nothing, and nothing is fetched", () => {
    const pictures = createGuestPictures(window, { as: "blob", view: '"Roster"', pictures: { width: 480 }, moved: () => {}, lazy: { within: document.body, settled: () => {}, inSight } });
    const handed = pictures.hand(roster());
    const tokens = handed.nodes!.map((_, index) => portraitOf(handed, index).src!);
    expect(tokens.every((token) => TOKEN.test(token))).toBe(true);
    expect(new Set(tokens).size).toBe(HEROES);
    expect(JSON.stringify(handed)).not.toContain("/graview/files/");
    /* Handed again, each keeps its token. */
    expect(portraitOf(pictures.hand(roster()), 7).src).toBe(tokens[7]);
    expect(fetched).toEqual([]);
    /* Until it is fetched, its token draws a blank as large as the picture will be. */
    expect(decodeURIComponent(pictures.drawn(tokens[0]!)!)).toBe('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="480" height="640"/>');
    pictures.dispose();
  });

  it("fetches only what comes into sight, draws it on the element in place, and is drawn once those have landed", async () => {
    const { pictures, images, marks } = page();
    expect(Sight.last!.options.rootMargin).toBe("100% 0px");
    expect(Sight.last!.observed.size).toBe(HEROES);
    /* Not yet said in sight or not: waited for. */
    expect(pictures.waiting()).toBe(true);
    Sight.last!.say(images.slice(0, 6), true);
    Sight.last!.say(images.slice(6), false);
    expect(pictures.waiting()).toBe(true);
    await settled();
    expect(fetched).toEqual(Array.from({ length: 6 }, (_, index) => `/graview/files/hero-${index}.jpg`));
    expect(images.slice(0, 6).every((image) => /^blob:http:\/\/localhost:3000\/\d+$/.test(image.getAttribute("src")!))).toBe(true);
    expect(images[6]!.getAttribute("src")).toMatch(/^data:image\/svg\+xml,/);
    expect(pictures.waiting()).toBe(false);
    expect(marks()).toBeGreaterThan(0);
    pictures.dispose();
  });

  it("is not drawn on an answer given before what scrolls it was laid out, and is once sight is known", async () => {
    const { pictures, images } = page();
    /* A place's first frame: nothing laid out, so nothing is known to be out of sight. */
    Sight.last!.say(images, false, null);
    Sight.last!.say(images, false, { width: 0, height: 0 });
    expect(pictures.waiting()).toBe(true);
    Sight.last!.say(images.slice(0, 4), true);
    Sight.last!.say(images.slice(4), false);
    await settled();
    expect(fetched).toHaveLength(4);
    expect(pictures.waiting()).toBe(false);
    pictures.dispose();
  });

  it("lets a picture go as it leaves sight, keeps it made a while, and draws it again on its return without fetching it", async () => {
    const { pictures, images } = page();
    Sight.last!.say(images.slice(0, 6), true);
    Sight.last!.say(images.slice(6), false);
    await settled();
    const first = images[0]!.getAttribute("src")!;
    Sight.last!.say([images[0]!], false);
    await settled();
    expect(images[0]!.getAttribute("src")).toMatch(/^data:image\/svg\+xml,/);
    expect(revoked).toEqual([]);
    Sight.last!.say([images[0]!], true);
    await settled();
    expect(fetched.filter((path) => path === "/graview/files/hero-0.jpg")).toHaveLength(1);
    expect(images[0]!.getAttribute("src")).toBe(first);
    pictures.dispose();
    expect(revoked).toHaveLength(6);
  });

  it("keeps no more out of sight than the budget's worth, letting the longest gone go first", async () => {
    const { pictures, images } = page({ picturesBytes: 2 * 164_000 });
    for (let at = 0; at < 6; at += 2) {
      Sight.last!.say(images.slice(at, at + 2), true);
      await settled();
      Sight.last!.say(images.slice(at, at + 2), false);
      await settled();
    }
    /* Six made, two kept: the four gone longest are let go. */
    expect(fetched).toHaveLength(6);
    expect(revoked).toHaveLength(4);
    pictures.dispose();
  });

  it("moves a picture from one element to another in a batch without letting it go or fetching it again", async () => {
    const { pictures, images, handed } = page();
    Sight.last!.say(images.slice(0, 3), true);
    Sight.last!.say(images.slice(3), false);
    await settled();
    const drawn = images.slice(0, 3).map((image) => image.getAttribute("src"));
    /* A record gained at the top: each element now draws the picture the one before it drew. */
    const token = (index: number) => portraitOf(handed, index).src!;
    pictures.seen!(images[0]!, "src", token(95));
    pictures.seen!(images[1]!, "src", token(0));
    pictures.seen!(images[2]!, "src", token(1));
    pictures.seen!(images[3]!, "src", token(2));
    pictures.refresh!();
    await settled();
    expect(revoked).toEqual([]);
    expect(fetched).toHaveLength(4);
    expect(fetched.at(-1)).toBe("/graview/files/hero-95.jpg");
    expect(drawn.every((src) => src!.startsWith("blob:"))).toBe(true);
    pictures.dispose();
  });

  it("says no picture waits for room while those it fetched have only left sight, as on a fast scroll", async () => {
    const { pictures, images, said } = page({ picturesBytes: 6 * 164_000 });
    let release: () => void = () => {};
    const slow = new Promise<void>((done) => (release = done));
    vi.mocked(window.fetch).mockImplementation(async (url) => {
      fetched.push(new URL(String(url)).pathname);
      await slow;
      return new Response(new Uint8Array(100), { status: 200, headers: { "content-type": "image/jpeg" } });
    });
    Sight.last!.say(images.slice(0, 6), true);
    await settled();
    /* Flung past them before any arrives: six on their way, out of sight, and six new in sight. */
    Sight.last!.say(images.slice(0, 6), false);
    Sight.last!.say(images.slice(40, 46), true);
    await settled();
    expect(said).toEqual([]);
    release();
    await settled();
    expect(images.slice(40, 46).every((image) => image.getAttribute("src")!.startsWith("blob:"))).toBe(true);
    pictures.dispose();
  });

  it("in a frame of another origin, which has no root bounds, still knows a picture has left sight", async () => {
    const { pictures, images } = page();
    const laidOut = (target: Element, isIntersecting: boolean) => ({ target, isIntersecting, rootBounds: null, boundingClientRect: { width: 640, height: 360 } });
    Sight.last!.callback(images.slice(0, 3).map((image) => laidOut(image, true)));
    Sight.last!.callback(images.slice(3).map((image) => laidOut(image, false)));
    await settled();
    expect(pictures.waiting()).toBe(false);
    Sight.last!.callback([laidOut(images[0]!, false)]);
    await settled();
    expect(images[0]!.getAttribute("src")).toMatch(/^data:image\/svg\+xml,/);
    pictures.dispose();
  });

  it("scrolled from top to bottom, draws every one, and never holds more than the budget", async () => {
    const { pictures, images, said } = page();
    let most = 0;
    for (let top = 0; top < HEROES; top += 3) {
      Sight.last!.say(images.slice(Math.max(0, top - 6), top), false);
      Sight.last!.say(images.slice(top, top + 6), true);
      await settled();
      most = Math.max(most, images.filter((image) => image.getAttribute("src")!.startsWith("blob:")).length);
    }
    expect(new Set(fetched).size).toBe(HEROES);
    expect(most * 164_000).toBeLessThanOrEqual(12_000_000);
    expect(said).toEqual([]);
    pictures.dispose();
  });

  it("past the budget in sight, waits, says so by pictures-over-budget, and is drawn once room is made", async () => {
    const { pictures, images, said } = page({ picturesBytes: 3 * 164_000 });
    Sight.last!.say(images.slice(0, 4), true);
    Sight.last!.say(images.slice(4), false);
    await settled();
    expect(fetched).toEqual([0, 1, 2].map((index) => `/graview/files/hero-${index}.jpg`));
    expect(said.map((one) => one.code)).toEqual(["pictures-over-budget"]);
    expect(said[0]!.said).toContain('"hero-3.jpg" on "Hero 3" waits to be drawn');
    /* One that waits for room is not what the view is waiting on. */
    expect(pictures.waiting()).toBe(false);
    Sight.last!.say([images[0]!], false);
    await settled();
    expect(fetched.at(-1)).toBe("/graview/files/hero-3.jpg");
    expect(images[3]!.getAttribute("src")).toMatch(/^blob:/);
    pictures.dispose();
  });
});

describe("a token, as the sandbox's drawing gives it back", () => {
  it("draws only a picture this hand gave: another token, or one it let go, is a blank and fetches nothing", async () => {
    const { pictures, images } = page();
    const stale = "blob:http://localhost:3000/graview-picture-9999";
    expect(pictures.drawn(stale)).toBe(PICTURE_STAND_IN);
    /* An address that is no token is judged as any image a view draws, as before. */
    expect(pictures.drawn("blob:http://localhost:3000/abc")).toBeUndefined();
    const other = document.createElement("img");
    document.body.appendChild(other);
    pictures.seen!(other, "src", stale);
    Sight.last!.say([other], true);
    await settled();
    expect(fetched).toEqual([]);
    /* A record no longer handed: its token stands for nothing, and its element is no longer watched. */
    const token = portraitOf(pictures.hand(roster()), 0).src!;
    pictures.hand(roster(0));
    expect(pictures.drawn(token)).toBe(PICTURE_STAND_IN);
    Sight.last!.say([images[0]!], true);
    await settled();
    expect(fetched).toEqual([]);
    pictures.dispose();
  });

  it("is seen by the renderer where the view draws it, and where it takes it away", () => {
    const seen: [string, string | null][] = [];
    const into = document.createElement("div");
    const renderer = createOpenRenderer(into, { origin: "http://localhost:3000", picture: (value) => (value.startsWith("blob:http://localhost:3000/graview-picture-") ? PICTURE_STAND_IN : undefined), onPicture: (element, name, value) => seen.push([`${element.localName} ${name}`, value]) });
    renderer.apply([[0, "~", { id: "i1", type: 1, element: "img", attributes: { src: "blob:http://localhost:3000/graview-picture-1", alt: "" }, children: [] }, 0]]);
    expect(into.querySelector("img")!.getAttribute("src")).toBe(PICTURE_STAND_IN);
    renderer.apply([[3, "i1", "src", "https://elsewhere.example/a.png", 2]]);
    renderer.apply([[3, "i1", "alt", "A face", 2]]);
    expect(seen).toEqual([
      ["img src", "blob:http://localhost:3000/graview-picture-1"],
      ["img src", null],
    ]);
  });
});
