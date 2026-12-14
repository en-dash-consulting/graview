import * as z from "./zod.js";
import { defOf } from "./zod.js";

/*
 * A PICTURE OR A DOCUMENT ON A RECORD (FR-162).
 *
 * The bytes are the host's: it stores what its `files.upload` is handed
 * (FR-163) and serves it to whoever may read the record. The record keeps
 * what the host answered — where the file is, what it is called, its type
 * and size, and for a picture its size in pixels and a caption — as any
 * other value: written by an act, in the log, undone, exported, remixed.
 *
 * `href` is a PATH ON THE HOST, never an address of somewhere else: `/`
 * and a path (`/graview/files/3f9a….jpg`, as Graview Cloud answers), or a
 * relative one the page's base resolves (`files/3f9a….jpg`). Refused: a
 * scheme of any sort — `javascript:`, `data:`, `https:` alike, since a
 * record can be written by a seat or an import as well as by an upload —
 * another host (`//elsewhere`), a backslash (which a browser reads as a
 * slash), and a path that climbs (`..`, `.`, `%2e`). A `data:` picture is
 * refused too: the bytes belong in the host's store, not in the log.
 */

/** A file the host stored, as its upload answered and a record keeps it. */
export interface FileValue {
  /** A path on the host, under its base: `/graview/files/3f9a….jpg`. */
  readonly href: string;
  /** What it was called when it was put on the record: `porch.jpg`. */
  readonly name: string;
  /** Its media type: `image/jpeg`, `application/pdf`. */
  readonly type: string;
  /** Its size in bytes. */
  readonly bytes: number;
  /** A picture's or a video's size in pixels, where the host knows it. */
  readonly width?: number;
  readonly height?: number;
  /** What it shows, in words: a picture's alt text, and what Find matches beside its name. */
  readonly caption?: string;
  /**
   * A VIDEO'S FACTS (0.1.37), where the host's upload answered them: the
   * picture drawn before it plays (a path on the host, as `href` is), its
   * length in seconds, and its captions (a WebVTT file on the host). Unsaid,
   * the page draws the video's first frame and reads its length from what
   * the player loads first (`preload="metadata"`).
   */
  readonly poster?: string;
  readonly duration?: number;
  readonly captions?: string;
  /**
   * WHEN THE FILE WAS MADE (FR-195), where the host's upload read it from
   * the file itself — a photograph's EXIF, a video's creation time — as an
   * ISO instant: what a drop fills a required time from before the file's
   * lastModified, which a copy, a download or a sync changes.
   */
  readonly at?: string;
  /**
   * WHERE A PICTURE'S SUBJECT IS (HQ f-view-picture-shape): `x` from its
   * left and `y` from its top, each from 0 to 1, as a host worked it out or
   * a person set it. What a view draws a cropped picture around
   * (`object-position: x% y%`); unsaid, the middle.
   */
  readonly focus?: { readonly x: number; readonly y: number };
  /**
   * WHETHER A PICTURE IS A CUTOUT (HQ f-view-picture-shape): drawn on no
   * ground of its own — transparent, or on one plain color — so a view
   * draws it whole on its own ground rather than cropping it. Where the
   * host's upload judged it; a view's host judges it from the pixels
   * otherwise.
   */
  readonly cutout?: boolean;
  /**
   * A PICTURE OF A DOCUMENT (HQ f-file-values-carry-a-preview), where the
   * host made one: a PDF's first page, say. Drawn where a picture of the
   * record is drawn — a card's, a row's, a record page's, a view's — for a
   * file that is neither a picture nor a video, which are their own.
   */
  readonly preview?: FilePreview;
}

/**
 * THE APP'S OWN VIDEO (HQ f-view-names-app-video): the reel a host keeps
 * for the whole app — the video its share preview plays — handed to
 * `mount`, `<Embed>`, `GraviewProvider`, the Shell or the routed face as
 * `reel`, and to a headless run as its `reel`. A worker view places it with
 * `<graview-video data-app="reel">` and reads its facts in `props.theme.reel`
 * (duration, whether it has a poster, whether it plays); the host draws the
 * player, so the view never holds `href` or `poster`. It is the host's own
 * fact, never filled from a record's field a person wrote. Captions on
 * another origin load only where that origin allows them (CORS).
 */
export interface AppVideo {
  /** Where the page fetches the video: a path, fetched where the host serves files, or an `https:` address. Anything else is no reel. */
  readonly href: string;
  /** The picture drawn before it plays, and where a person asked for less motion: an address as `href` is. */
  readonly poster?: string;
  /** Its length in seconds, where the host knows it. */
  readonly duration?: number;
  /** Whether the host judged it plays in every browser. Unsaid: an MP4, WebM or Ogg source with a poster. */
  readonly playable?: boolean;
  /** Its media type: `video/mp4` by default. */
  readonly type?: string;
  /** What it is called, said where it has no caption: "reel" by default. */
  readonly name?: string;
  /** What it shows, in words: what a person who cannot see it is told. */
  readonly caption?: string;
  /** Its captions, a WebVTT file: an address as `href` is. */
  readonly captions?: string;
  /** Its size in pixels, where the host knows it: the player's shape. */
  readonly width?: number;
  readonly height?: number;
}

/**
 * A DOCUMENT'S PREVIEW, as its host made it: `src`, the picture, a path on
 * the host as `href` is; `thumb`, a smaller one for a card or a row, where
 * the host made one (`src` stands in for it otherwise); and `src`'s size
 * in pixels, where the host knows it. The host makes it again when the file
 * is replaced, as it stores a new file: a new value, with its own paths.
 */
export interface FilePreview {
  readonly src: string;
  readonly thumb?: string;
  readonly width?: number;
  readonly height?: number;
}

/**
 * THE HOST'S FILES (FR-163): handed to `mount`, `<Embed>`, `GraviewProvider`
 * or the Shell as `files`, it is what a file field's editor sends to.
 * `upload` stores the bytes and answers the value the record will keep; a
 * refusal is thrown, and its message is said in the editor. `maxBytes` and
 * `kinds` (media types, `image/*` for any picture) are said before anything
 * is sent. Without it, the editor says this host takes no files.
 */
export interface HostFiles {
  /**
   * A video (`video/*` in `kinds`, 0.1.37) is sent as it was picked: the
   * host answers a value a browser plays (an H.264 MP4 made from a phone's
   * HEVC `.mov`, say) with its `poster`, `duration`, `width` and `height`
   * where it knows them.
   */
  upload(file: Blob, name: string): Promise<FileValue>;
  readonly maxBytes: number;
  readonly kinds: readonly string[];
  /**
   * WHETHER THE HOST STILL KEEPS A FILE'S BYTES (Roadmap f-playback). The
   * past holds every file a record ever held, and the bytes are the host's:
   * one removed since is drawn as "removed later" rather than a broken
   * picture. Unsaid, a file is drawn as kept, and one that does not load
   * while somebody looks back is said to be removed later. A host that
   * cannot say at once (its bytes are elsewhere) answers a promise
   * (Roadmap f-files-kept-async): the picture is drawn as kept until it
   * settles, the page asks once per href for as long as it holds this
   * `files`, and a promise that rejects is taken as kept.
   */
  kept?(href: string): boolean | Promise<boolean>;
  /**
   * WHERE THE HOST SERVES A FILE A RECORD HOLDS (0.1.36): the address the
   * page draws, links and downloads `href` at. A host that serves the app
   * under a base (Graview Cloud's `/a/<app>`) answers `base + href`, since
   * a record keeps the path its upload answered, without the base.
   * `filesAt(url)` derives it from its own url. Unsaid, the href itself.
   * `kept` and what the page says of a file still name it by `href`.
   */
  src?(href: string): string;
  /**
   * A PICTURE THE HOST SERVES SMALLER, for drawing alone (Graview HQ
   * f-view-pictures-budget-counts-served-copy): a view that draws a
   * record's picture at most `width` device pixels across asks here first,
   * and the host answers a copy it made — its address on this page's own
   * origin, as `src` answers one, and what it weighs, where the host knows.
   * The view fetches that copy, and its pictures budget counts those bytes,
   * not the original's. A copy that does not load (one not made yet) is
   * fetched as the file itself instead. Only drawing asks: the full-screen
   * viewer, a file link and a download still go where `src` says, to the
   * original. Undefined, or unsaid, the file itself as today.
   */
  picture?(href: string, width: number): ServedPicture | undefined;
}

/** A copy of a picture a host serves at a width (`HostFiles.picture`): where it is, and its bytes where the host knows them. */
export interface ServedPicture {
  readonly src: string;
  readonly bytes?: number;
}

/**
 * THE PICTURES THIS PAGE'S OWN UPLOAD ANSWERED, this session (Graview HQ
 * feature:f-chat-pictures): what a message may carry where the host hands
 * its store no `mayAttach`. Kept as each upload answers (`rememberUpload`),
 * by href, for as long as the page is open.
 */
const UPLOADED_HERE = new Set<string>();

/** Keeps a picture this page's upload answered, so a message here may carry it. */
export const rememberUpload = (href: string): void => void UPLOADED_HERE.add(href);

/** Whether this page's own upload answered this href, this session. */
export const uploadedHere = (href: string): boolean => UPLOADED_HERE.has(href);

/** Whether a host takes pictures at all (Graview HQ feature:f-chat-pictures): it takes files, and pictures among them (`image/*`, a picture's own type, or anything). */
export const takesPictures = (host: HostFiles | undefined): boolean =>
  host !== undefined && host.maxBytes > 0 && (host.kinds.length === 0 || host.kinds.some((kind) => kind.startsWith("image/") || kind === "*" || kind === "*/*"));

/** Where the page draws, links or downloads a record's file: where its host says it serves it (`HostFiles.src`), else the href as the record keeps it. */
export const fileSrc = (files: HostFiles | undefined, href: string): string => files?.src?.(href) ?? href;

/** Whether `href` is a path on the host: no scheme, no other host, no backslash, nothing that climbs. */
export const safeFileHref = (href: unknown): href is string =>
  typeof href === "string" && href.length < 2049 && /^(?![^/?#]*:|\/\/)(?!(?:.*\/)?\.\.?(?:[/?#]|$))(?!.*%2e)[^\\\s]+$/i.test(href);

/** A picture's focus: `x` and `y`, each a number from 0 to 1, and nothing else. */
export const isFocus = (focus: unknown): focus is { readonly x: number; readonly y: number } => {
  if (typeof focus !== "object" || focus === null || Array.isArray(focus)) return false;
  const { x, y, ...rest } = focus as Record<string, unknown>;
  const unit = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
  return unit(x) && unit(y) && Object.keys(rest).length === 0;
};

/** A whole number at least `least`, or nothing at all where `least` is 1 (a size in pixels may be unsaid). */
const count = (n: unknown, least = 1) => (least > 0 && n === undefined) || (Number.isInteger(n) && (n as number) >= least);

/** Whether a value is a file a record may keep: the shape, a path on the host, a media type (`image/jpeg`), its size, a caption of at most 500 characters. */
export function isFileValue(value: unknown): value is FileValue {
  const v = (value ?? {}) as Partial<Record<keyof FileValue, unknown>>;
  return (
    safeFileHref(v.href) &&
    typeof v.name === "string" &&
    /^.{1,255}$/s.test(v.name) &&
    /^[\w.+-]{1,60}\/[\w.+-]{1,60}$/.test(v.type as string) &&
    count(v.bytes, 0) &&
    count(v.width) &&
    count(v.height) &&
    (v.caption === undefined || (typeof v.caption === "string" && v.caption.length < 501)) &&
    (v.poster === undefined || safeFileHref(v.poster)) &&
    (v.captions === undefined || safeFileHref(v.captions)) &&
    (v.duration === undefined || (typeof v.duration === "number" && Number.isFinite(v.duration) && v.duration > 0)) &&
    (v.at === undefined || fileAt(v.at) !== undefined) &&
    (v.focus === undefined || isFocus(v.focus)) &&
    (v.cutout === undefined || typeof v.cutout === "boolean") &&
    (v.preview === undefined || isFilePreview(v.preview))
  );
}

/** Whether a value is a document's preview: `src` and any `thumb` paths on the host, a size in pixels where it is said, and nothing else. */
export function isFilePreview(preview: unknown): preview is FilePreview {
  if (typeof preview !== "object" || preview === null || Array.isArray(preview)) return false;
  const { src, thumb, width, height, ...rest } = preview as Record<string, unknown>;
  return safeFileHref(src) && (thumb === undefined || safeFileHref(thumb)) && count(width) && count(height) && Object.keys(rest).length === 0;
}

/** A document's preview, where it has one: never a picture's or a video's, which are drawn as themselves. */
export const previewOf = (file: FileValue): FilePreview | undefined => (!isImage(file) && !isVideo(file) && isFilePreview(file.preview) ? file.preview : undefined);

/** Whether a file is drawn as a picture where a record's picture is: a picture, a video (by its poster), or a document with a preview. */
export const isPictured = (file: FileValue): boolean => isImage(file) || isVideo(file) || previewOf(file) !== undefined;

/** A file's `at` as the host said it, where it is an ISO date and time (an offset or a Z) a page can read; undefined where it is not. */
export function fileAt(at: unknown): string | undefined {
  return typeof at === "string" && at.length < 41 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/.test(at) && Number.isFinite(Date.parse(at)) ? at : undefined;
}

/** Whether a file is a picture a page can draw. */
export const isImage = (file: { readonly type: string }): boolean => file.type.startsWith("image/");

/** Whether a file is a video a page can play (0.1.37). */
export const isVideo = (file: { readonly type: string }): boolean => file.type.startsWith("video/");

/** A video's length as a person reads it: "a 45-second video", "a 3-minute video", "a 1-hour 7-minute video"; "a video" where its length is unsaid. */
export function videoWords(file: { readonly duration?: number }): string {
  const seconds = file.duration === undefined ? 0 : Math.round(file.duration);
  if (seconds < 1) return "a video";
  if (seconds < 60) return `a ${seconds}-second video`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `a ${minutes}-minute video`;
  const hours = Math.floor(minutes / 60);
  return `a ${hours}-hour${minutes % 60 > 0 ? ` ${minutes % 60}-minute` : ""} video`;
}

/** What a file field holds: a picture, a video, or a file of any type. */
export type FileKind = "image" | "video" | "file";

/** Whether a file is of the sort a field of `as` holds. */
export const fileOfKind = (file: { readonly type: string }, as: FileKind): boolean => (as === "image" ? isImage(file) : as === "video" ? isVideo(file) : true);

/** What a field of `as` holds, said where a value is refused. */
export const fileRefusal = (as: FileKind): string => `${as === "image" ? "an image" : as === "video" ? "a video" : "a file"} the host stored, at a path on this host`;

/** The files a value holds: one, a list of them, or none. */
export const filesOf = (value: unknown): readonly FileValue[] => (Array.isArray(value) ? value : [value]).filter(isFileValue);

/*
 * WHICH FIELDS HOLD FILES: a mark on the schema's def, under a registry
 * symbol, as a node reference is marked — so a clone (`.describe()`) shares
 * it, a refinement spreads it (it is enumerable), a wrapper (`.optional()`)
 * holds it inside, and another copy of the framework reads it alike.
 */
const FILE = Symbol.for("@graview/core:file");

/** Marks a schema as holding an image, a video or a file. */
export const markFile = <T extends object>(schema: T, as: FileKind): T => (Object.defineProperty(defOf(schema)!, FILE, { value: as, enumerable: true }), schema);

/** Whether a field holds an image, a video or a file — under optional, default and nullable — or none of them. */
export function fileKindOf(schema: unknown): FileKind | undefined {
  const def = defOf(schema) as { [FILE]?: FileKind; innerType?: unknown } | undefined;
  return def?.[FILE] ?? (def?.innerType ? fileKindOf(def.innerType) : undefined);
}

/** The value's fields, as a tool schema says them. */
export const fileShape = () => ({
  href: z.string(),
  name: z.string(),
  type: z.string(),
  bytes: z.number(),
  width: z.optional(z.number()),
  height: z.optional(z.number()),
  caption: z.optional(z.string()),
  poster: z.optional(z.string()),
  duration: z.optional(z.number()),
  captions: z.optional(z.string()),
  at: z.optional(z.string()),
  focus: z.optional(z.object({ x: z.number().check(z.gte(0), z.lte(1)), y: z.number().check(z.gte(0), z.lte(1)) })),
  cutout: z.optional(z.boolean()),
  preview: z.optional(z.object({ src: z.string(), thumb: z.optional(z.string()), width: z.optional(z.number()), height: z.optional(z.number()) })),
});

/** A document's `image`, `video` or `file` field, in zod/mini. */
export function fileSchema(as: FileKind): z.ZodMiniType {
  return markFile(z.object(fileShape()).check(z.refine((v) => isFileValue(v) && fileOfKind(v, as), fileRefusal(as))), as);
}
