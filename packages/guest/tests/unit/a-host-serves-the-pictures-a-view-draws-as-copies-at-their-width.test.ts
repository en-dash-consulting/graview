// @vitest-environment jsdom
import type { FileValue, HostFiles } from "@graview/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pictureNeedOf, pictureWidthOf, PICTURE_WIDTH } from "../../src/host/views.js";
import { createGuestMedia } from "../../src/host/media.js";
import { createGuestPictures, PICTURES_SETTLE_MS, standInPictures, type GuestPictures, type PictureServedAt } from "../../src/host/pictures.js";
import { createGuestSections } from "../../src/host/sections.js";
import type { GuestFile, GuestNode, GuestProps } from "../../src/protocol.js";

/**
 * A HOST SERVES THE PICTURES A VIEW DRAWS AS COPIES AT THEIR WIDTH (Graview
 * HQ f-view-pictures-budget-counts-served-copy). Graview Cloud keeps 640,
 * 1 200 and 2 400 pixel copies of each uploaded picture. A view's pictures
 * were fetched through the one `file` seam the full-screen viewer and a
 * file link use too, so a host answering a copy there shrank the viewer and
 * made a download save the copy; and the pictures budget counted each
 * original's bytes, so a view of ten phone photographs read as over budget
 * though it would load a fraction. A host now answers `picture(href,
 * width)` — asked only for drawing, at the width the view fetches at — with
 * the copy's address and bytes: the view fetches the copy, the budget
 * counts the copy, and the viewer and links still reach the original.
 */

/* A phone's photograph as a record keeps it: 4 MB, and no size said. */
const photo = (index: number): FileValue => ({ href: `/graview/files/photo-${index}.jpg`, name: `IMG_${index}.jpg`, type: "image/jpeg", bytes: 4_000_000 });
const props = { view: "album", edges: [], acts: [], nodes: Array.from({ length: 10 }, (_, index) => ({ id: `moment:${index}`, kind: "moment", label: `Moment ${index}`, photo: photo(index) })) } as unknown as GuestProps;
const pictures: GuestPictures = { width: 600 };

/* Cloud's answer: the smallest copy at least as wide as asked, about 250 KB. */
const asked: [string, number][] = [];
const copies: PictureServedAt = (href, width) => {
  asked.push([href, width]);
  const copy = [640, 1_200, 2_400].find((across) => across >= width) ?? 2_400;
  return { src: `/a/album${href}?w=${copy}`, bytes: 250_000 };
};
const cloud: HostFiles = { maxBytes: 1, kinds: ["image/*"], upload: async () => photo(0), src: (href) => `/a/album${href}`, picture: copies };

const fileOf = (handed: GuestProps, index: number) => handed.nodes![index]!["photo"] as unknown as GuestFile;
const settled = async () => {
  for (let i = 0; i < 20; i += 1) await new Promise((done) => setTimeout(done, 0));
  await new Promise((done) => setTimeout(done, PICTURES_SETTLE_MS));
};
afterEach(() => {
  vi.restoreAllMocks();
  asked.length = 0;
});

describe("the width a view's pictures are fetched at", () => {
  it("is the width it draws one at, in device pixels up to two to a CSS pixel, read from the host's views entry", () => {
    expect(pictureWidthOf(pictures)).toBe(600);
    expect(pictureWidthOf(true)).toBe(PICTURE_WIDTH);
    expect([pictureNeedOf(pictures, 1), pictureNeedOf(pictures, 1.5), pictureNeedOf(pictures, 3)]).toEqual([600, 900, 1_200]);
  });
});

describe("a view of ten 4 MB photographs drawn at 600 pixels", () => {
  it("reads as over its pictures budget where its host serves the originals", () => {
    const run = standInPictures(props, { view: '"Album"', pictures, standIn: "data:x" });
    expect(run.past?.left.length).toBeGreaterThan(0);
  });

  it("is under budget where its host serves 250 KB copies, asked at the width the view fetches at", () => {
    const run = standInPictures(props, { view: '"Album"', pictures, standIn: "data:x", picture: copies });
    expect(run.past).toBeUndefined();
    expect(run.left).toEqual([]);
    expect(Array.from({ length: 10 }, (_, index) => fileOf(run.props, index).src)).toEqual(Array.from({ length: 10 }, () => "data:x"));
    expect(new Set(asked.map(([, width]) => width))).toEqual(new Set([1_200]));
  });

  it("on the page, fetches each copy the host serves and hands every one, none left out", async () => {
    const fetched: string[] = [];
    vi.spyOn(window, "fetch").mockImplementation(async (url) => {
      fetched.push(new URL(String(url)).pathname + new URL(String(url)).search);
      return new Response(new Uint8Array(250), { status: 200, headers: { "content-type": "image/webp" } });
    });
    const left: string[] = [];
    Object.defineProperty(window, "devicePixelRatio", { value: 2, configurable: true });
    const host = createGuestPictures(window, { as: "data", view: '"Album"', pictures, file: cloud.src!, picture: copies, moved: () => {}, onLeft: (said) => left.push(said), shrink: async (blob) => blob, look: async () => undefined });
    host.hand(props);
    await settled();
    const handed = host.hand(props);
    expect(left).toEqual([]);
    expect(Array.from({ length: 10 }, (_, index) => fileOf(handed, index).src).every((src) => src?.startsWith("data:image/webp"))).toBe(true);
    expect(fetched.sort()).toEqual(Array.from({ length: 10 }, (_, index) => `/a/album/graview/files/photo-${index}.jpg?w=1200`).sort());
    host.dispose();
  });

  it("on the page, fetches the original where its host serves no copy, and leaves out what is over budget", async () => {
    const fetched: string[] = [];
    vi.spyOn(window, "fetch").mockImplementation(async (url) => {
      fetched.push(new URL(String(url)).pathname + new URL(String(url)).search);
      return new Response(new Uint8Array(250), { status: 200, headers: { "content-type": "image/jpeg" } });
    });
    const left: string[] = [];
    const host = createGuestPictures(window, { as: "data", view: '"Album"', pictures, file: cloud.src!, picture: () => undefined, moved: () => {}, onLeft: (said) => left.push(said), shrink: async (blob) => blob, look: async () => undefined });
    host.hand(props);
    await settled();
    expect(fetched.every((path) => /^\/a\/album\/graview\/files\/photo-\d\.jpg$/.test(path))).toBe(true);
    expect(left.some((said) => said.includes("is left out: the view \"Album\" is handed at most"))).toBe(true);
    host.dispose();
  });

  it("fetches the original where a copy does not load yet", async () => {
    const fetched: string[] = [];
    vi.spyOn(window, "fetch").mockImplementation(async (url) => {
      const at = new URL(String(url));
      fetched.push(at.pathname + at.search);
      return at.search ? new Response("not yet", { status: 404, headers: { "content-type": "text/plain" } }) : new Response(new Uint8Array(250), { status: 200, headers: { "content-type": "image/jpeg" } });
    });
    const left: string[] = [];
    const one = { ...props, nodes: props.nodes!.slice(0, 1) } as GuestProps;
    const host = createGuestPictures(window, { as: "data", view: '"Album"', pictures, file: cloud.src!, picture: copies, moved: () => {}, onLeft: (said) => left.push(said), shrink: async (blob) => blob, look: async () => undefined });
    host.hand(one);
    await settled();
    expect(left).toEqual([]);
    expect(fileOf(host.hand(one), 0).src).toMatch(/^data:image\/jpeg/);
    expect(fetched).toEqual([expect.stringMatching(/\?w=/), "/a/album/graview/files/photo-0.jpg"]);
    host.dispose();
  });

  it("fetches a 50 MB original's copy, which the host says is small, rather than leaving it out as too heavy", () => {
    const heavy = { ...props, nodes: [{ id: "moment:raw", kind: "moment", label: "Raw", photo: { ...photo(0), bytes: 50_000_000 } }] } as unknown as GuestProps;
    expect(standInPictures(heavy, { view: '"Album"', pictures, standIn: "data:x" }).left[0]).toContain("more than the host fetches for a view");
    const run = standInPictures(heavy, { view: '"Album"', pictures, standIn: "data:x", picture: copies });
    expect(run.left).toEqual([]);
    expect(fileOf(run.props, 0).src).toBe("data:x");
  });

  it("serves the file itself where the host's answer throws", () => {
    const run = standInPictures(props, {
      view: '"Album"',
      pictures,
      standIn: "data:x",
      picture: () => {
        throw new Error("no copies here");
      },
    });
    expect(run.past?.left.length).toBeGreaterThan(0);
  });
});

describe("the same host's full-screen viewer and file links", () => {
  const shown = props;
  it("open the original, never the copy drawing asked for", () => {
    const media = createGuestMedia(window, { view: '"Album"', pictures: true, shown: () => shown, file: cloud.src! });
    const button = window.document.createElement("button");
    button.setAttribute("data-lightbox", "");
    button.setAttribute("data-record", "moment:3");
    button.setAttribute("data-field", "photo");
    window.document.body.appendChild(button);
    expect(media.open(button)).toBe(true);
    expect(window.document.querySelector("dialog[data-graview-lightbox] img")?.getAttribute("src")).toBe("/a/album/graview/files/photo-3.jpg");
    media.dispose();
    button.remove();
  });

  it("download the original under its own name", () => {
    const host = window.document.createElement("div");
    window.document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `<a id="get" data-file="moment:3" data-field="photo" data-download>Download</a>`;
    const node = shown.nodes![3] as GuestNode;
    const sections = createGuestSections(window, { shadow, idOf: () => undefined, send: () => {}, record: (id) => (id === node.id ? (node as unknown as Record<string, unknown>) : undefined), file: cloud.src! });
    sections.refresh();
    const get = shadow.getElementById("get")!;
    expect([get.getAttribute("href"), get.getAttribute("download")]).toEqual(["/a/album/graview/files/photo-3.jpg", "IMG_3.jpg"]);
    sections.dispose();
    host.remove();
  });
});
