import type { ViewProblemSaid } from "./problems.js";
import { isFocus, previewOf, type FileValue, type ServedPicture } from "@graview/core";
import type { GuestFile, GuestNode, GuestProps } from "../protocol.js";
import { cropAround, isThumbShape, thumbIsSound, thumbRefusal, thumbShapeOf, type ThumbShape } from "./picture-thumb.js";
import { pictureNeedOf, pictureWidthOf } from "./picture-thumb.js";

export { PICTURE_WIDTH, pictureNeedOf, pictureWidthOf } from "./picture-thumb.js";

/*
 * THE PICTURES ON THE RECORDS A GUEST IS HANDED (FR-175).
 *
 * A record keeps a file as a path on the host (FR-162), which the host
 * serves to the app's members with their credentials. A worker view and a
 * frame run at an opaque origin, so that path is nothing they can load —
 * and nothing they should learn. A guest that asks for pictures (a worker
 * view's manifest says `pictures`; a frame's host says it for the frame)
 * is handed each file as a `GuestFile` instead: a picture with an address
 * the host made from the bytes it fetched as the reader, as the brand's
 * logo is (FR-127), and a document as its name, type and size.
 *
 * Only what the guest is handed is fetched: its props are the reader's
 * sight cut to what the guest reads, so a file on a record the seat may not
 * see is never asked for. Within budgets: one picture is at most
 * `pictureBytes` as handed, and the pictures a view is handed together at
 * most `picturesBytes`; a picture wider than the view draws one is made
 * smaller first. What is left out says why, naming the view.
 */

/**
 * What a guest asks for: `true`, every picture on the records it is handed;
 * the kinds whose pictures it draws (`["circuit"]`, FR-220); or an object
 * of the widest it draws a picture, in CSS pixels (`width`, 1 200 by
 * default), and the fields whose pictures it draws, by kind
 * (`{ circuit: "photo" }`, `{ driver: ["portrait", "helmet"] }`). An object
 * that chooses no kind hands every picture. A kind called `width` is chosen
 * in the list form.
 *
 * BY RECORD (Roadmap f-view-pictures-by-record): beside them, the records
 * whose pictures it draws — `records: { subject: true }`, the record a view
 * of one is drawn over and each record linked to it by an edge it is handed,
 * and/or `records: { ids: [...] }` — and `most`, the most pictures it is
 * handed. A view of one champion that reads every driver says
 * `{ records: { subject: true } }` and is handed the champion's photo, not
 * 820 drivers' past its budget. As with `width`, only these shapes are the
 * options: `records: "photo"` or `most: ["portrait"]` names a kind called
 * `records` or `most` and the fields it draws, as it always did.
 *
 * TWO SIZES (Roadmap f-view-pictures-load-lazily-and-small): `thumb`, a
 * width narrower than `width`, and each picture handed an address comes
 * with a second, smaller one beside `src` — `thumb`, made at that width
 * from `src`'s bytes — for a chip or a grid, while a hero draws `src`. It
 * is a still: an animated picture handed as it is keeps its animation in
 * `src` alone. Where it would be no smaller than `src` (a picture no wider
 * than the thumb, or one the page could not make smaller) no `thumb` is
 * handed, and the view draws `src`: a frame is never posted the same
 * `data:` image twice. Both are reckoned against the view's budget. A
 * string or a list under `thumb` names a kind called `thumb` and its
 * fields, as it always did; a number that is not a sound thumb
 * (`thumbIsSound`) asks for none, and is said.
 *
 * A THUMB OF A SHAPE (Graview HQ f-picture-thumb-around-focus): `thumb:
 * { width, aspect }` hands each picture a thumb cropped to that width over
 * height around its `focus` (its middle where the record says none), so a
 * grid of square tiles is handed square pictures with the subject in them,
 * not a downscale a tile crops at its middle. A cutout — said by the record,
 * or read off the picture — is never cropped: its thumb is the whole of it
 * at that width, and the view draws it whole. `{ width }` alone is
 * `thumb: <width>`.
 */
export type GuestPictures =
  | true
  | readonly string[]
  | {
      readonly width?: number;
      readonly records?: PictureRecords | string | readonly string[];
      readonly most?: number | string | readonly string[];
      readonly thumb?: number | ThumbShape | string | readonly string[];
      readonly [kind: string]: number | string | readonly string[] | PictureRecords | ThumbShape | undefined;
    };

/** The records whose pictures a view draws: its subject and what is linked to it, and/or these ids. */
export interface PictureRecords {
  readonly subject?: true;
  readonly ids?: readonly string[];
}

const isKindList = (pictures: GuestPictures): pictures is readonly string[] => Array.isArray(pictures);

/** `records` as the option it is, not a kind called `records`: an object, which no field list ever was. */
export const isPictureRecords = (value: unknown): value is PictureRecords => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * THE RECORDS WHOSE PICTURES A GUEST DRAWS (Roadmap
 * f-view-pictures-by-record), read off what it is handed: every record,
 * where it chose none; the ids it listed; and, for `subject`, the record it
 * is drawn over (`props.node`) and each record an edge it is handed joins to
 * that one, either way round — none where it is drawn over no one record.
 */
export function pictureRecordsOf(pictures: GuestPictures, props: Pick<GuestProps, "node" | "edges">): (id: string) => boolean {
  const records = pictures === true || isKindList(pictures) ? undefined : pictures.records;
  if (!isPictureRecords(records)) return () => true;
  const drawn = new Set(Array.isArray(records.ids) ? records.ids : []);
  const subject = props.node?.id;
  if (records.subject === true && subject !== undefined) {
    drawn.add(subject);
    for (const edge of props.edges ?? []) {
      if (edge.from === subject) drawn.add(edge.to);
      if (edge.to === subject) drawn.add(edge.from);
    }
  }
  return (id) => drawn.has(id);
}

/** The most pictures a guest is handed, where it said (`most`). */
const mostOf = (pictures: GuestPictures): number => (pictures === true || isKindList(pictures) || typeof pictures.most !== "number" ? Infinity : pictures.most);

/** A picture past the most a view said it is handed: handed by its facts and this sentence, said once for them all. */
export const pastTheMost = (view: string, most: number) => `The view ${view} is handed at most ${said(most)} ${most === 1 ? "picture" : "pictures"} ("most"), so those after, in the order its records are handed, come without an address.`;

/** The thumb a guest asked for, as a width or a shape: a number or `{ width, aspect }` under `thumb`, never a kind called `thumb`'s fields. */
const askedThumb = (pictures: GuestPictures): unknown => (pictures === true || isKindList(pictures) || !(typeof pictures.thumb === "number" || isThumbShape(pictures.thumb)) ? undefined : pictures.thumb);

/** The second size a guest draws a picture at, where it asked for a sound one (`thumb`): its width in CSS pixels, and the shape it is cropped to. */
export function pictureThumbShapeOf(pictures: GuestPictures): ThumbShape | undefined {
  const thumb = askedThumb(pictures);
  return thumb !== undefined && thumbIsSound(thumb, (pictures as { width?: unknown }).width) ? thumbShapeOf(thumb) : undefined;
}

/** The width a guest draws a picture small at, in CSS pixels, where it asked for a second size (`thumb`). */
export function pictureThumbOf(pictures: GuestPictures): number | undefined {
  return pictureThumbShapeOf(pictures)?.width;
}

/** Where a guest's host asked for a thumb that is no sound one (a frame's, which no manifest check reads): what is said, once. */
export function thumbProblemOf(pictures: GuestPictures): string | undefined {
  const thumb = askedThumb(pictures);
  return thumb === undefined ? undefined : thumbRefusal(thumb, (pictures as { width?: unknown }).width);
}

/**
 * THE PICTURES A GUEST CHOSE (FR-220): whether a picture in `field` of a
 * record of `kind` is one it draws — every one, where it chose none. A view
 * of drivers and their circuits that draws only the circuits' maps says
 * `pictures: ["circuit"]`, and the drivers' photos are never fetched,
 * reckoned against its budget or handed an address.
 */
export function picturesChosen(pictures: GuestPictures): (kind: string, field: string) => boolean {
  if (pictures === true) return () => true;
  if (isKindList(pictures)) {
    const kinds = new Set(pictures);
    return (kind) => kinds.has(kind);
  }
  const fields = new Map<string, ReadonlySet<string>>();
  for (const [kind, value] of Object.entries(pictures)) {
    if (typeof value === "string") fields.set(kind, new Set([value]));
    else if (Array.isArray(value)) fields.set(kind, new Set(value as readonly string[]));
  }
  return fields.size === 0 ? () => true : (kind, field) => fields.get(kind)?.has(field) ?? false;
}

/** How many bytes of pictures a guest is handed. */
export interface GuestPictureLimits {
  /** The most one picture may be, as handed (made smaller first where it can be). 1 500 000 by default. */
  readonly pictureBytes?: number;
  /** The most the pictures a view is handed may be together. 12 000 000 by default. */
  readonly picturesBytes?: number;
}

/** The `src` a headless run hands a picture in place of the address the page's host makes: a blank GIF, one pixel. */
export const PICTURE_STAND_IN = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
/** The least time between two pushes for pictures that settled, in ms: those that settle within it go together (FR-207). */
export const PICTURES_SETTLE_MS = 100;
/** How long a worker view's drawn mark waits to know whether a picture it drew is in sight, in ms, before taking it as out of sight. */
export const SIGHT_WAIT_MS = 2_000;
/** A file larger than this, as the record says it, is not fetched for a guest at all. */
export const PICTURE_FETCH_BYTES = 40_000_000;

/** Whether a file is a picture a guest is handed an address for: an image, not an SVG, which could act. */
export const isGuestPicture = (file: { readonly type: string }): boolean => /^image\//i.test(file.type) && !/^image\/svg/i.test(file.type);

/** The bytes a preview is reckoned at against a view's budget, where its host said none: a first page drawn small. */
export const PREVIEW_BYTES = 250_000;
/** The type a document's preview is taken at before its bytes say theirs: a picture, which the host's answer must then be. */
const PREVIEW_TYPE = "image/*";

/**
 * THE PICTURE A GUEST IS HANDED FOR A FILE, where it is handed one: a
 * picture is its own, and a document with a preview its host made (HQ
 * f-file-values-carry-a-preview) is handed that, as a picture field's is —
 * fetched, reckoned, made smaller and thumbed alike, under the preview's
 * path. A video, an SVG and a document with none have no picture.
 */
export function pictureOf(file: FileValue): FileValue | undefined {
  if (isGuestPicture(file)) return file;
  const preview = previewOf(file);
  if (!preview) return undefined;
  return {
    href: preview.src,
    name: file.name,
    type: PREVIEW_TYPE,
    bytes: PREVIEW_BYTES,
    ...(preview.width !== undefined ? { width: preview.width } : {}),
    ...(preview.height !== undefined ? { height: preview.height } : {}),
    ...(file.caption !== undefined ? { caption: file.caption } : {}),
  };
}

/** What the host read of a picture's pixels: its size, and whether it is a cutout (`cutoutOf`). */
export interface PictureLook {
  readonly width: number;
  readonly height: number;
  readonly cutout?: boolean;
}

/** A picture's shape as a view is handed it (HQ f-view-picture-shape): its size, as the record says it or the host measured it, its aspect, whether it is a cutout and where its subject is. */
function shapeOf(file: FileValue, look: PictureLook | undefined): Pick<GuestFile, "width" | "height" | "aspect" | "cutout" | "focus"> {
  /* Both from one source: the record's where it says both, else the host's measure of what it hands. */
  const said = file.width !== undefined && file.height !== undefined;
  const width = said ? file.width : look?.width;
  const height = said ? file.height : look?.height;
  const cutout = file.cutout ?? look?.cutout;
  return {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(width !== undefined && height !== undefined && width > 0 && height > 0 ? { aspect: Math.round((width / height) * 10_000) / 10_000 } : {}),
    ...(cutout !== undefined ? { cutout } : {}),
    ...(isFocus(file.focus) ? { focus: { x: file.focus.x, y: file.focus.y } } : {}),
  };
}

/**
 * A file as a guest is handed it: a picture by its facts and, where the view
 * is handed one (`pictured`), the address the host made (`src`, `thumb`) or
 * why it never will (`left`); a video by its facts; a document as the record
 * keeps it.
 */
export function guestFileOf(file: FileValue, more: { readonly pictured?: true; readonly src?: string; readonly thumb?: string; readonly left?: string; readonly look?: PictureLook } = {}): GuestFile {
  const base = { name: file.name, type: file.type, bytes: file.bytes };
  /* A video (0.1.37) is handed its facts, never an address: the host plays it where the view places `<graview-video>` (media.ts). Whether it has a poster is a fact (f-video-hero); the poster's path is not. */
  if (/^video\//i.test(file.type)) {
    return {
      ...base,
      ...(file.width !== undefined ? { width: file.width } : {}),
      ...(file.height !== undefined ? { height: file.height } : {}),
      ...(file.width && file.height ? { aspect: Math.round((file.width / file.height) * 10_000) / 10_000 } : {}),
      ...(file.caption !== undefined ? { caption: file.caption } : {}),
      ...(file.duration !== undefined ? { duration: file.duration } : {}),
      ...(file.poster ? { poster: true } : {}),
    };
  }
  /*
   * A DOCUMENT (HQ f-file-values-carry-a-preview) comes as the record keeps
   * it — its `href`, name, type, size, caption and `at` — as it does to a
   * view that asks for no pictures:
   * asking for pictures takes nothing from a PDF in another field. Where its
   * host made a preview the view draws, it carries the preview's address
   * and shape beside, as a picture does; the preview's own path stays the
   * host's.
   */
  if (!/^image\//i.test(file.type)) {
    const kept = { href: file.href, name: file.name, type: file.type, bytes: file.bytes, ...(file.caption !== undefined ? { caption: file.caption } : {}), ...(file.at !== undefined ? { at: file.at } : {}) };
    const picture = more.pictured ? pictureOf(file) : undefined;
    if (!picture) return kept;
    return { ...kept, ...shapeOf(picture, more.look), ...(more.src !== undefined ? { src: more.src } : {}), ...(more.thumb !== undefined ? { thumb: more.thumb } : {}), ...(more.left !== undefined ? { left: more.left } : {}) };
  }
  if (!isGuestPicture(file)) return base;
  return {
    ...base,
    ...shapeOf(file, more.look),
    ...(file.caption !== undefined ? { caption: file.caption } : {}),
    ...(more.src !== undefined ? { src: more.src } : {}),
    ...(more.thumb !== undefined ? { thumb: more.thumb } : {}),
    ...(more.left !== undefined ? { left: more.left } : {}),
  };
}

const KEPT = new Set(["id", "kind", "label"]);

/* A file as a record keeps one: the store let in nothing else of this shape (`isFileValue`, FR-162), so its shape is enough here, without the store's checks on the page. */
const isFile = (value: unknown): value is FileValue => {
  const file = value as Partial<Record<keyof FileValue, unknown>> | null;
  return typeof file === "object" && file !== null && typeof file.href === "string" && typeof file.name === "string" && typeof file.type === "string" && typeof file.bytes === "number";
};

/**
 * EVERY FILE ON THE RECORDS IN `props`, as `hand` makes it — a field that
 * holds one, or a list of them — in the order a reader meets them: the
 * view's own record, then the others. Nothing else is changed.
 */
export function handFiles(props: GuestProps, hand: (file: FileValue, on: GuestNode, field: string) => GuestFile | FileValue): GuestProps {
  const node = (one: GuestNode): GuestNode => {
    let changed: Record<string, unknown> | undefined;
    for (const [key, value] of Object.entries(one)) {
      if (KEPT.has(key)) continue;
      const files = isFile(value) ? hand(value, one, key) : Array.isArray(value) && value.length > 0 && value.every(isFile) ? value.map((file) => hand(file, one, key)) : undefined;
      if (files !== undefined) (changed ??= { ...one })[key] = files;
    }
    return (changed as GuestNode | undefined) ?? one;
  };
  return { ...props, ...(props.node ? { node: node(props.node) } : {}), ...(props.nodes ? { nodes: props.nodes.map(node) } : {}) };
}

export interface GuestPicturesOptions {
  /** `"blob"` for a worker view, drawn in this page (handed a `blob:` URL, drawn as a `data:` image where the page's policy refuses `blob:`); `"data"` for a frame, another origin. */
  readonly as: "blob" | "data";
  /** The view, as a sentence names it: its title, else its name. */
  readonly view: string;
  readonly pictures: GuestPictures;
  readonly limits?: GuestPictureLimits;
  /** A picture is ready, or was left out: push again. */
  readonly moved: () => void;
  /** A picture was left out, and why, said once. */
  readonly onLeft?: ViewProblemSaid;
  /**
   * Where the page fetches a record's file (`FileValue.href`): a host that
   * serves the app under a base answers `base + href`; undefined leaves the
   * file out. The href, resolved against the page, by default.
   */
  readonly file?: (href: string) => string | undefined;
  /**
   * Where the host serves a picture smaller, for drawing it (`HostFiles.picture`):
   * asked for each picture the view draws at the width it is fetched at, in
   * device pixels; the copy it answers is fetched in place of `file`'s, and
   * the budget counts its bytes. Unsaid, or undefined for a file, `file`'s.
   */
  readonly picture?: PictureServedAt;
  /** How the bytes are made smaller: to at most `width` pixels across, and `bytes` bytes, cropped first to `crop` where a thumb of a shape asks it. The canvas, by default. */
  readonly shrink?: (blob: Blob, width: number, bytes: number, crop?: ThumbCrop) => Promise<Blob | undefined>;
  /** How a picture's pixels are read for its shape (HQ f-view-picture-shape): its size and whether it is a cutout. The canvas, by default (`lookOnCanvas`). */
  readonly look?: (blob: Blob) => Promise<PictureLook | undefined>;
  /**
   * AS THEY COME INTO SIGHT (Graview HQ f-view-pictures-lazy), for a worker
   * view (`as: "blob"`), whose drawing is this page's own: each picture is
   * handed a token for its `src` at once, fetched only once an element the
   * view drew it on comes near the screen (`seen`), and let go once none is;
   * the budget counts the pictures in sight. `within` is the element the
   * view is drawn in: what scrolls it is where sight is reckoned. `inSight`
   * is host/pictures-in-sight.ts's, which the view host fetches beside this
   * module, so a frame's host and a headless run carry none of it.
   */
  readonly lazy?: { readonly within: Element; readonly settled: () => void; readonly inSight: (at: PicturesAtHand) => GuestPictureHand };
}

/** What a page's pictures host lends the one that loads a worker view's pictures as they come into sight (host/pictures-in-sight.ts). */
export interface PicturesAtHand {
  readonly window: Window & typeof globalThis;
  readonly options: GuestPicturesOptions;
  readonly lazy: NonNullable<GuestPicturesOptions["lazy"]>;
  readonly budget: ReturnType<typeof pictureBudget>;
  /** Fetch a picture as the reader, made as small as the view draws it, and its address made. */
  readonly make: (file: FileValue, on: GuestNode) => Promise<PictureEntry>;
  /** Let go of the addresses a picture was made at. */
  readonly release: (entry: PictureEntry | undefined) => void;
  /** Say a picture left out or waiting, once. */
  readonly tell: (text: string, code?: "picture-left-out" | "pictures-over-budget") => void;
  /** Push the view again, at most once in `PICTURES_SETTLE_MS`. */
  readonly moved: () => void;
  readonly named: (file: FileValue, on: GuestNode) => string;
  /** Whether a push is on its way. */
  readonly pushing: () => boolean;
  /** Push no more. */
  readonly stop: () => void;
}

export interface GuestPictureHand {
  /** `props` with each file as the guest is handed it, starting what has not been fetched. */
  hand(props: GuestProps): GuestProps;
  /**
   * WHAT THE PAGE DRAWS FOR A `src` THIS HAND GAVE (FR-192): the address
   * the host made for a record's picture, at any size, or undefined where
   * `src` is none it handed (or one it has let go). A worker view's drawing
   * asks it (`JudgeContext.picture`), so the picture it was handed is drawn
   * as handed, never refused for its length.
   */
  drawn(src: string): string | undefined;
  /** Whether a picture handed is still being fetched: the view is pushed again once it is (FR-188). Lazily, only those in sight are waited for. */
  waiting(): boolean;
  /** Lazily: the view's drawing gave `element`'s image attribute `name` this value, or took it away (`null`). */
  seen?(element: Element, name: string, value: string | null): void;
  /** Lazily: what the view's drawing no longer holds is let go. */
  refresh?(): void;
  /** Let go of every address made. */
  dispose(): void;
}

/** What a thumb of a shape is cropped to: its width over its height, around where the subject is. */
export interface ThumbCrop {
  readonly aspect: number;
  readonly focus: { readonly x: number; readonly y: number };
}

/** A picture as the host has it: being fetched, made (its addresses), or left out and why. */
export type PictureEntry = Entry;
type Entry =
  | { readonly state: "pending" }
  /* `url` is what the guest is handed; `drawn` what the page draws for it — the same, but where the page will not load its own `blob:` images. */
  | { readonly state: "ready"; readonly url: string; readonly drawn: string; readonly thumb?: { readonly url: string; readonly drawn: string }; readonly look?: PictureLook }
  | { readonly state: "left"; readonly said: string };

const said = (n: number) => n.toLocaleString("en-US");

/** The picture, as a sentence about it names it. */
export const namedPicture = (file: FileValue, on: GuestNode) => `${file.type === PREVIEW_TYPE ? "The preview of" : "The picture"} "${file.name}" on ${on.label ? `"${on.label}"` : "a record"}`;

/**
 * HOW MANY BYTES A VIEW'S PICTURES COME TO, BEFORE ANY IS FETCHED: the
 * widest it draws one, in device pixels, the budgets, and what a picture
 * is reckoned at — smaller by the square of how much narrower it is drawn,
 * and no more than one picture may be — with its second size, where the
 * view asked for one (`thumb`), reckoned the same way at that width. The
 * page and a headless run reckon alike, so a run says what the page will
 * leave out.
 */
export function pictureBudget(pictures: GuestPictures, limits: GuestPictureLimits | undefined, devicePixelRatio: number, picture?: PictureServedAt) {
  const width = pictureWidthOf(pictures);
  const perFile = limits?.pictureBytes ?? 1_500_000;
  const perView = limits?.picturesBytes ?? 12_000_000;
  /* As many device pixels as the screen draws a CSS pixel with, up to two. */
  const need = pictureNeedOf(pictures, devicePixelRatio);
  /*
   * WHAT THE HOST SERVES AT THAT WIDTH (Graview HQ
   * f-view-pictures-budget-counts-served-copy): where it answers a copy and
   * says what the copy weighs, the picture is reckoned at that — a phone's
   * 4 MB photograph served as a 250 KB copy counts 250 KB — and its thumb,
   * made from that copy, at the copy's bytes made as much narrower. Else as
   * the record says it.
   */
  const servedBytes = (file: FileValue): number | undefined => {
    const bytes = servedPictureOf(picture, file.href, need)?.bytes;
    return typeof bytes === "number" && Number.isFinite(bytes) && bytes >= 0 ? bytes : undefined;
  };
  const fromRecord = (file: FileValue, across: number) => Math.min(perFile, Math.ceil(file.bytes * (file.width && file.width > across ? (across / file.width) ** 2 : 1)));
  const at = (file: FileValue, across: number) => {
    const served = servedBytes(file);
    if (served === undefined) return fromRecord(file, across);
    return Math.min(perFile, Math.ceil(served * (across < need ? (across / need) ** 2 : 1)));
  };
  const shape = pictureThumbShapeOf(pictures);
  const thumbNeed = shape === undefined ? undefined : Math.round(shape.width * Math.min(2, Math.max(1, devicePixelRatio || 1)));
  const aspect = shape?.aspect;
  /*
   * Whether a picture's thumb is its `src` itself: no wider than the thumb is
   * drawn, so the one address serves both and is reckoned once. A thumb of a
   * shape is its own picture, cropped, but for a cutout the record says is
   * one, which is never cropped.
   */
  const thumbIsSrc = (file: FileValue) => thumbNeed !== undefined && file.width !== undefined && file.width <= thumbNeed && (aspect === undefined || file.cutout === true);
  /*
   * A picture and its thumb, together: both are handed, so both are counted,
   * before either is made. Erring high: a thumb the page then finds no
   * smaller than `src` is not handed and was counted all the same, and a
   * record that says no width is counted at its bytes twice.
   */
  const reckon = (file: FileValue) => at(file, need) + (thumbNeed === undefined || thumbIsSrc(file) ? 0 : at(file, thumbNeed));
  /* Too heavy to fetch at all: as the record says it, or as the copy the host serves says it, where it serves one. */
  const tooHeavy = (file: FileValue) => {
    const served = servedPictureOf(picture, file.href, need);
    return served ? (servedBytes(file) ?? 0) > PICTURE_FETCH_BYTES : file.bytes > PICTURE_FETCH_BYTES;
  };
  return { width, perFile, perView, need, thumbNeed, aspect, thumbIsSrc, reckon, tooHeavy, chosen: picturesChosen(pictures), most: mostOf(pictures) };
}

/**
 * WHERE A HOST SERVES A RECORD'S PICTURE SMALLER, for drawing it at most
 * `width` device pixels across (`HostFiles.picture`): the copy's address
 * and, where it knows, its bytes; undefined for the file itself. Asked only
 * for the pictures a view draws, never for the full-screen viewer or a
 * file link, which go to the original.
 */
export type PictureServedAt = (href: string, width: number) => ServedPicture | undefined;

/** A host's copy of a picture, asked safely: a host whose answer throws, or is no copy, serves the file itself. */
export function servedPictureOf(picture: PictureServedAt | undefined, href: string, width: number): ServedPicture | undefined {
  if (!picture) return undefined;
  try {
    const served = picture(href, width);
    return served && typeof served.src === "string" && served.src.length > 0 ? served : undefined;
  } catch {
    return undefined;
  }
}

/** A picture heavier, as the record says it, than the host fetches for a view: left out unfetched. */
export const tooHeavyToFetch = (file: FileValue, on: GuestNode) => `${namedPicture(file, on)} is left out: at ${said(file.bytes)} bytes it is more than the host fetches for a view.`;
/**
 * A picture past the view's budget for its pictures together: left out
 * unfetched. Which is left out is the same on every push and in a headless
 * run (FR-220): the pictures are reckoned in the order the view is handed
 * its records — its own first, then each kind it reads — each at what the
 * record says it weighs drawn as wide as the view draws one, never at what
 * a fetch that happened to finish first came to.
 */
const pastTheViewsBudget = (file: FileValue, on: GuestNode, view: string, perView: number) =>
  `${namedPicture(file, on)} is left out: the view ${view} is handed at most ${said(perView)} bytes of pictures, and the pictures before it, in the order its records are handed, took them. A view that draws only some kinds' pictures says which ("pictures": ["<kind>"]), and one that draws only some records' says which ("records": { "subject": true }, or their "ids").`;

/** One picture a view's budget left out, as the finding names it: the record it is on, its field, its file's name and what it was reckoned at, drawn as wide as the view draws one. */
export interface PictureLeftOut {
  readonly record: string;
  readonly label?: string;
  readonly field: string;
  readonly name: string;
  readonly bytes: number;
}

/**
 * WHAT A VIEW'S PICTURES BUDGET LEFT OUT, as a headless run reckons it
 * (Graview HQ f-view-pictures-under-budget): the budget, what the pictures
 * reckoned against it came to (handed and left out), what those handed came
 * to, and each left out. Said as a finding by `picturesOverBudget`
 * (host/pictures-over-budget.ts), which no page carries.
 */
export interface PicturesPastBudget {
  readonly budget: number;
  readonly asked: number;
  readonly handed: number;
  readonly left: readonly PictureLeftOut[];
  /** Reckoned for the first screen alone, as a worker view's pictures load as they come into sight (`IN_SIGHT_AREA`). */
  readonly screen?: true;
}

/** The screen a headless run reckons a worker view's first sight on, in CSS pixels: a desk's. */
export const PICTURES_SCREEN = { width: 1_280, height: 800 } as const;
/** What a worker view's pictures in sight may cover at first: the screen, and the screen below it the page fetches ahead. */
export const IN_SIGHT_AREA = PICTURES_SCREEN.width * PICTURES_SCREEN.height * 2;

/**
 * THE AREA A PICTURE IS RECKONED TO COVER ON A SCREEN, headless (Graview HQ
 * f-view-pictures-lazy): drawn at the widest the view draws one — its
 * `thumb`, where it asked for one, as a grid draws — no wider than it is or
 * than the screen, at its own aspect (the thumb's, where that crops it) or
 * square where its record says none.
 */
function areaOf(file: FileValue, width: number, thumb: ThumbShape | undefined): number {
  const across = Math.min(thumb?.width ?? width, file.width ?? Infinity, PICTURES_SCREEN.width);
  const aspect = thumb?.aspect !== undefined && file.cutout !== true ? thumb.aspect : file.width && file.height ? file.width / file.height : 1;
  return across * (across / aspect);
}

/**
 * THE PICTURES A HEADLESS RUN HANDS A VIEW (FR-192): each picture the page
 * would fetch with `standIn` as its `src`, and each it would leave out
 * before fetching — heavier than the host fetches, or past the view's
 * budget as the page reckons it on a screen of two device pixels to a CSS
 * pixel, the most it reckons for — with no `src` and the page's own
 * sentence, said again in `left`. Those past the budget are named together
 * as well (`past`), and what is left out for any other reason is `besides`.
 */
export function standInPictures(
  props: GuestProps,
  options: { readonly view: string; readonly pictures: GuestPictures; readonly limits?: GuestPictureLimits; readonly standIn: string; readonly inSight?: true; readonly picture?: PictureServedAt },
): { readonly props: GuestProps; readonly left: readonly string[]; readonly besides: readonly string[]; readonly past?: PicturesPastBudget } {
  const { width, perView, reckon, tooHeavy, chosen, most, thumbNeed, thumbIsSrc } = pictureBudget(options.pictures, options.limits, 2, options.picture);
  /*
   * AS A WORKER VIEW'S PAGE FETCHES THEM (Graview HQ f-view-pictures-lazy):
   * only the pictures in sight count, and a headless run has no scroll. It
   * reckons those the first screen and the one below it would hold, in the
   * order the view is handed its records, each drawn as wide as the view
   * draws one (`areaOf`): a long list is not over its budget, one screen
   * that is over still is. Those after are handed a `src` and not reckoned.
   */
  const thumb = pictureThumbShapeOf(options.pictures);
  let covered = 0;
  const records = pictureRecordsOf(options.pictures, props);
  const left: string[] = [];
  /* What is left out for any reason but the budget: said each on its own, beside the finding. */
  const besides: string[] = [];
  const past: PictureLeftOut[] = [];
  let total = 0;
  let asked = 0;
  let count = 0;
  const handed = handFiles(props, (file, on, field) => {
    const picture = pictureOf(file);
    if (!picture || !chosen(on.kind, field) || !records(on.id)) return guestFileOf(file);
    const leave = (said: string, byBudget = false) => {
      if (!left.includes(said)) left.push(said);
      if (!byBudget && !besides.includes(said)) besides.push(said);
      return guestFileOf(file, { pictured: true, left: said });
    };
    if (tooHeavy(picture)) return leave(tooHeavyToFetch(picture, on));
    if (count >= most) return leave(pastTheMost(options.view, most));
    const standIn = () => guestFileOf(file, { pictured: true, src: options.standIn, ...(thumbNeed !== undefined && !thumbIsSrc(picture) ? { thumb: options.standIn } : {}) });
    count += 1;
    if (options.inSight) {
      if (covered >= IN_SIGHT_AREA) return standIn();
      covered += areaOf(picture, width, thumb);
    }
    const bytes = reckon(picture);
    asked += bytes;
    if (total + bytes > perView) {
      past.push({ record: on.id, ...(on.label ? { label: on.label } : {}), field, name: picture.name, bytes });
      /* In sight, a picture past the budget is handed its `src` and waits for room, as the page does; said in the finding all the same. */
      if (options.inSight) return standIn();
      count -= 1;
      return leave(pastTheViewsBudget(picture, on, options.view, perView), true);
    }
    total += bytes;
    return standIn();
  });
  return { props: handed, left, besides, ...(past.length > 0 ? { past: { budget: perView, asked, handed: total, left: past, ...(options.inSight ? { screen: true as const } : {}) } } : {}) };
}

/**
 * THE HOST'S PICTURES FOR ONE GUEST: fetched once each, on the page's own
 * origin with the reader's credentials, made smaller where the view needs
 * no more, and let go when no record handed holds them.
 */
export function createGuestPictures(window: Window & typeof globalThis, options: GuestPicturesOptions): GuestPictureHand {
  const budget = pictureBudget(options.pictures, options.limits, window.devicePixelRatio, options.picture);
  const { width, perFile, perView, need, thumbNeed, aspect, thumbIsSrc, reckon, tooHeavy, chosen, most } = budget;
  const shrink = options.shrink ?? ((blob: Blob, across: number, bytes: number, crop?: ThumbCrop) => shrinkOnCanvas(window, blob, across, bytes, crop));
  const look = options.look ?? ((blob: Blob) => lookOnCanvas(window, blob));
  const entries = new Map<string, Entry>();
  /* Each `src` handed, to what the page draws for it. */
  const drawnFor = new Map<string, string>();
  const told = new Set<string>();
  let disposed = false;
  /* A thumb its host asked for that is no sound one: none is made, and it is said once. */
  const thumbProblem = thumbProblemOf(options.pictures);
  if (thumbProblem) queueMicrotask(() => (options.onLeft ? options.onLeft(thumbProblem, { code: "picture-thumb-unsound" }) : window.console.warn(thumbProblem)));
  /*
   * PUSHED AGAIN AT MOST ONCE IN `PICTURES_SETTLE_MS` (FR-207): each push is
   * the view's whole props, drawn and answered, so sixty pictures settling
   * one by one were sixty pushes, and more messages back than a view may
   * send in a second. The first picture to settle is pushed at once; those
   * that settle after it within the span wait for its end, and go together.
   */
  let moving: number | true | undefined;
  let movedAt = -Infinity;
  const moved = () => {
    if (moving !== undefined || disposed) return;
    const go = () => {
      moving = undefined;
      if (disposed) return;
      movedAt = window.performance.now();
      options.moved();
    };
    const wait = movedAt + PICTURES_SETTLE_MS - window.performance.now();
    if (wait <= 0) {
      moving = true;
      queueMicrotask(go);
    } else moving = window.setTimeout(go, wait);
  };
  /* A picture past the view's budget says so by its own code (`pictures-over-budget`), as the describer's finding does; any other left out, `picture-left-out`. */
  const tell = (text: string, code: "picture-left-out" | "pictures-over-budget" = "picture-left-out") => {
    if (told.has(text)) return;
    told.add(text);
    options.onLeft?.(text, { code });
  };
  const release = (entry: Entry | undefined) => {
    if (entry?.state !== "ready") return;
    for (const url of new Set([entry.url, ...(entry.thumb ? [entry.thumb.url] : [])])) {
      drawnFor.delete(url);
      if (url.startsWith("blob:")) window.URL.revokeObjectURL(url);
    }
  };
  const named = namedPicture;

  /* Whether this page's policy lets an image load from its own `blob:` (ChatGPT's img-src has none): asked once. */
  let blobLoads: Promise<boolean> | undefined;
  const loads = (url: string) =>
    new Promise<boolean>((done) => {
      const image = new window.Image();
      image.onload = () => done(true);
      image.onerror = () => done(false);
      window.setTimeout(() => done(false), 2_000);
      image.src = url;
    });
  const dataOf = (blob: Blob) =>
    new Promise<string>((done, fail) => {
      const reader = new window.FileReader();
      reader.onload = () => done(String(reader.result));
      reader.onerror = fail;
      reader.readAsDataURL(blob);
    });
  /*
   * WHAT THE GUEST IS HANDED, AND WHAT THE PAGE DRAWS FOR IT. A worker view
   * is handed a `blob:` URL of this page; where the page's policy will not
   * load one, it is handed it all the same — short, whatever the picture's
   * size — and the page draws the `data:` image behind it (FR-192). A frame,
   * another origin, is handed the `data:` image itself.
   */
  const addressOf = async (blob: Blob): Promise<{ readonly url: string; readonly drawn: string }> => {
    if (options.as === "blob") {
      const url = window.URL.createObjectURL(blob);
      blobLoads ??= loads(url);
      if (await blobLoads) return { url, drawn: url };
      return { url, drawn: await dataOf(blob) };
    }
    const data = await dataOf(blob);
    return { url: data, drawn: data };
  };

  /*
   * WHERE THE HOST'S ANSWER WAS NOT A PICTURE, said with what it answered —
   * never the path, which the view is not to learn — and, where the host
   * did not say where its files are, what a host under a base passes: the
   * record's path resolved against the page is not the app's when the app
   * is served under a base (Graview Cloud's `/a/<app>`, 2026-10-18).
   */
  const unanswered = (file: FileValue, on: GuestNode, answered?: string): Entry => ({
    state: "left",
    said: `${named(file, on)} could not be loaded for the view ${options.view}${answered ? `: the host answered ${answered}.` : "."}${answered && !options.file ? " A host that serves the app under a base says where a record's files are (file, on the view's definition)." : ""}`,
  });
  const make = async (file: FileValue, on: GuestNode): Promise<Entry> => {
    const failed = unanswered(file, on);
    /* A path on the host, as a record keeps one (FR-162), where the host says it is, on this page's own origin: never another's. */
    const fetched = async (at: string | undefined): Promise<Blob | Entry> => {
      if (at === undefined) return failed;
      const url = new window.URL(at, window.document.baseURI);
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return failed;
      const response = await window.fetch(url.href, { credentials: "same-origin" });
      const type = (response.headers.get("content-type") ?? "").split(";")[0]!.trim();
      if (!response.ok) return unanswered(file, on, String(response.status));
      if (!isGuestPicture({ type })) return unanswered(file, on, `${type || "no type"}, not a picture`);
      return new window.Blob([await response.arrayBuffer()], { type });
    };
    /*
     * A copy the host serves at the width the view draws, where it answers
     * one (`picture`); else, or where the copy does not load (one not made
     * yet), the file itself, where `file` says. What is fetched is held to
     * one picture's bytes below either way.
     */
    const served = servedPictureOf(options.picture, file.href, need);
    const copy = served ? await fetched(served.src).catch((): Entry => failed) : undefined;
    const got = copy instanceof window.Blob ? copy : await fetched(options.file ? options.file(file.href) : file.href);
    if (!(got instanceof window.Blob)) return got;
    let blob: Blob = got;
    if (blob.size > PICTURE_FETCH_BYTES) return failed;
    /* Made smaller where it is wider than the view draws a picture, or heavier than one may be; a picture that fits is handed as it is, animation and all. */
    const narrow = file.width !== undefined && file.width <= need;
    if (!narrow || blob.size > perFile) {
      const smaller = await shrink(blob, need, perFile).catch(() => undefined);
      if (smaller) blob = smaller;
      else if (blob.size > perFile) return failed;
    }
    if (blob.size > perFile) return { state: "left", said: `${named(file, on)} is left out: made as small as the ${said(width)} pixels across the view ${options.view} draws a picture at, it is still more than the ${said(perFile)} bytes one picture is handed.` };
    /*
     * Its shape (HQ f-view-picture-shape), read from what is handed — already
     * no wider than the view draws one, so it is small to decode — where the
     * record does not say all of it: the size of `src`, and whether it is a
     * cutout. A PNG made a JPEG lost its transparency for a plain ground,
     * which still reads as one.
     */
    const seen = file.width !== undefined && file.height !== undefined && file.cutout !== undefined ? undefined : await look(blob).catch(() => undefined);
    const full = await addressOf(blob);
    const shape = seen ? { look: seen } : {};
    if (thumbNeed === undefined) return { state: "ready", ...full, ...shape };
    /*
     * Its second size (`thumb`): made from `src`'s bytes, already no wider than
     * the view draws one, so the picture as fetched — as large as 40 MB — is
     * decoded once and let go. Where it is no smaller than `src`, none.
     */
    /*
     * Of a shape, where it asked one: cropped around the subject — its focus,
     * else its middle — and whole for a cutout, as the record says it or the
     * pixels read. A crop is its own picture, handed whatever it weighs
     * beside `src`; a thumb that is only smaller, only where it is.
     */
    const cutout = file.cutout ?? seen?.cutout;
    const crop: ThumbCrop | undefined = aspect !== undefined && cutout !== true ? { aspect, focus: isFocus(file.focus) ? file.focus : { x: 0.5, y: 0.5 } } : undefined;
    const small = thumbIsSrc(file) && !crop ? undefined : await shrink(blob, thumbNeed, perFile, crop).catch(() => undefined);
    const keep = small !== undefined && (crop ? small.size <= perFile : small.size < blob.size);
    return { state: "ready", ...full, ...shape, ...(keep ? { thumb: await addressOf(small) } : {}) };
  };

  const start = (file: FileValue, on: GuestNode) => {
    entries.set(file.href, { state: "pending" });
    void make(file, on).then(
      (entry) => settle(file.href, entry),
      () => settle(file.href, { state: "left", said: `${named(file, on)} could not be loaded for the view ${options.view}.` }),
    );
  };
  const settle = (href: string, entry: Entry) => {
    if (disposed || entries.get(href)?.state !== "pending") return release(entry);
    entries.set(href, entry);
    if (entry.state === "ready") {
      drawnFor.set(entry.url, entry.drawn);
      if (entry.thumb) drawnFor.set(entry.thumb.url, entry.thumb.drawn);
    }
    if (entry.state === "left") tell(entry.said);
    moved();
  };

  /* A worker view's, as they come into sight (Graview HQ f-view-pictures-lazy): the module that does it was lent beside this one. */
  if (options.lazy && options.as === "blob") {
    return options.lazy.inSight({
      window,
      options,
      lazy: options.lazy,
      budget,
      make,
      release,
      tell,
      moved,
      named,
      pushing: () => moving !== undefined,
      stop: () => {
        disposed = true;
        if (moving !== undefined && moving !== true) window.clearTimeout(moving);
      },
    });
  }

  return {
    hand(props) {
      if (disposed) return handFiles(props, (file) => guestFileOf(file));
      let total = 0;
      let count = 0;
      const held = new Set<string>();
      /* The records whose pictures it draws, read off what it is handed now: its subject moves with it (Roadmap f-view-pictures-by-record). */
      const records = pictureRecordsOf(options.pictures, props);
      const handed = handFiles(props, (record, on, field) => {
        /* The picture it is handed for the file: its own, or its preview's (HQ f-file-values-carry-a-preview). */
        const file = pictureOf(record);
        /* A picture the view did not choose — its kind, its field or its record — is handed by its facts alone, never fetched (FR-220); a document, as the record keeps it. */
        if (!file || !chosen(on.kind, field) || !records(on.id)) return guestFileOf(record);
        /*
         * IN THE ORDER A HEADLESS RUN TAKES THEM (`standInPictures`): too heavy
         * to fetch, then past the most it said it is handed, then past the
         * view's budget, each reckoned as the record says it — so which come
         * with an address is the same on every push, and on the page as in a
         * run. A picture whose fetch failed keeps the place it was given.
         */
        if (tooHeavy(file)) {
          const left = tooHeavyToFetch(file, on);
          tell(left);
          return guestFileOf(record, { pictured: true, left });
        }
        if (count >= most) {
          const left = pastTheMost(options.view, most);
          tell(left);
          return guestFileOf(record, { pictured: true, left });
        }
        /* Reckoned as the record says it, whatever a fetch came to: which pictures fit is the same on every push (FR-220). */
        const bytes = reckon(file);
        if (total + bytes > perView) {
          const left = pastTheViewsBudget(file, on, options.view, perView);
          tell(left, "pictures-over-budget");
          return guestFileOf(record, { pictured: true, left });
        }
        total += bytes;
        count += 1;
        held.add(file.href);
        const entry = entries.get(file.href);
        if (entry?.state === "left") return guestFileOf(record, { pictured: true, left: entry.said });
        if (!entry) start(file, on);
        return guestFileOf(record, entry?.state === "ready" ? { pictured: true, src: entry.url, ...(entry.thumb ? { thumb: entry.thumb.url } : {}), ...(entry.look ? { look: entry.look } : {}) } : { pictured: true });
      });
      /* What no record handed holds any more is let go: its address, and a fetch still on its way. */
      for (const [href, entry] of entries) {
        if (held.has(href)) continue;
        release(entry);
        entries.delete(href);
      }
      return handed;
    },
    drawn: (src) => drawnFor.get(src),
    /* A picture that settled and is not yet pushed is still waited for: the view has not been handed it. */
    waiting: () => moving !== undefined || [...entries.values()].some((entry) => entry.state === "pending"),
    dispose() {
      disposed = true;
      if (moving !== undefined && moving !== true) window.clearTimeout(moving);
      for (const entry of entries.values()) release(entry);
      entries.clear();
      drawnFor.clear();
    },
  };
}

/** The side of the square a picture is read at for whether it is a cutout: enough to see its edges, little to decode. */
const LOOK_SIDE = 32;

/**
 * WHETHER A PICTURE IS A CUTOUT (HQ f-view-picture-shape), from its pixels
 * read at `side` by `side` (RGBA, a row at a time): a quarter or more of its
 * edge transparent, or nineteen in twenty of its edge transparent or one
 * plain color — a drawing or a product on white, which a view draws whole
 * rather than crops. A photograph's edge is neither; one whose edge is one
 * dark or plain color reads as one, and is drawn whole.
 */
export function cutoutOf(pixels: ArrayLike<number>, side: number): boolean {
  const edge: number[] = [];
  for (let at = 0; at < side; at += 1) edge.push(at, (side - 1) * side + at);
  for (let at = 1; at < side - 1; at += 1) edge.push(at * side, at * side + side - 1);
  const clear = edge.filter((at) => pixels[at * 4 + 3]! < 250).length;
  if (clear >= edge.length / 4) return true;
  const opaque = edge.filter((at) => pixels[at * 4 + 3]! >= 250);
  const mean = [0, 1, 2].map((channel) => opaque.reduce((sum, at) => sum + pixels[at * 4 + channel]!, 0) / opaque.length);
  const plain = opaque.filter((at) => [0, 1, 2].reduce((sum, channel) => sum + Math.abs(pixels[at * 4 + channel]! - mean[channel]!), 0) <= 30).length;
  return clear + plain >= edge.length * 0.95;
}

/** A picture's size and whether it is a cutout, read on a canvas: nothing where the browser cannot decode it. */
export async function lookOnCanvas(window: Window & typeof globalThis, blob: Blob): Promise<PictureLook | undefined> {
  if (typeof window.createImageBitmap !== "function") return undefined;
  const bitmap = await window.createImageBitmap(blob);
  try {
    const { width, height } = bitmap;
    const canvas = window.document.createElement("canvas");
    canvas.width = LOOK_SIDE;
    canvas.height = LOOK_SIDE;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return { width, height };
    context.drawImage(bitmap, 0, 0, LOOK_SIDE, LOOK_SIDE);
    return { width, height, cutout: cutoutOf(context.getImageData(0, 0, LOOK_SIDE, LOOK_SIDE).data, LOOK_SIDE) };
  } finally {
    bitmap.close();
  }
}

/**
 * A PICTURE MADE SMALLER ON A CANVAS: at most `across` pixels wide, kept in
 * its own type where the canvas writes it (a JPEG stays a JPEG), and a JPEG
 * where that is still heavier than `bytes`; cropped first, where `crop`
 * says, to that shape around its focus (`cropAround`). Nothing where the
 * browser cannot decode it.
 */
async function shrinkOnCanvas(window: Window & typeof globalThis, blob: Blob, across: number, bytes: number, crop?: ThumbCrop): Promise<Blob | undefined> {
  if (typeof window.createImageBitmap !== "function") return undefined;
  const bitmap = await window.createImageBitmap(blob);
  try {
    if (!crop && bitmap.width <= across && blob.size <= bytes) return blob;
    const part = crop ? cropAround(bitmap.width, bitmap.height, crop.aspect, crop.focus) : { x: 0, y: 0, width: bitmap.width, height: bitmap.height };
    const scale = Math.min(1, across / part.width);
    const w = Math.max(1, Math.round(part.width * scale));
    const h = Math.max(1, Math.round(part.height * scale));
    const canvas = window.document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d");
    if (!context) return undefined;
    context.drawImage(bitmap, part.x, part.y, part.width, part.height, 0, 0, w, h);
    const write = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85));
    const own = /^image\/(jpeg|webp|png)$/i.test(blob.type) ? blob.type : "image/png";
    const first = await write(own);
    if (first && first.size <= bytes) return first;
    return (await write("image/jpeg")) ?? first ?? undefined;
  } finally {
    bitmap.close();
  }
}
