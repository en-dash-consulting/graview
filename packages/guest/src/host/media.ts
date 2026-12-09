import type { ViewProblemSaid } from "./problems.js";
import { isFileValue, isImage, isVideo, previewOf, videoWords, type AppVideo, type FileValue } from "@graview/core";
import { videoClock } from "@graview/core/blocks";
import type { GuestNode, GuestProps } from "../protocol.js";
import { createEmbedPlayers } from "./embed-player.js";
import { namesEmbed, type EmbedHost } from "./embeds.js";
import { reelAddressOk, reelFacts, reelType } from "./theme.js";

/*
 * A RECORD'S VIDEO IN A WORKER VIEW, AND A FULL-SCREEN VIEWER (0.1.37).
 *
 * A worker view may not draw `<video>` (it fetches), may not hold the host's
 * path to a file (FR-175), and may not cover the app (`position: fixed`, the
 * top layer). So it names what it wants and the host draws it, from the
 * records the view was last shown — the viewer's sight cut to its manifest,
 * never more:
 *
 *   <graview-video data-record="moment:x" data-field="clip">
 *       the host draws a player in it: the poster first, the browser's own
 *       controls, `preload="metadata"`, captions where the value carries
 *       them, sized from the value — in a shadow root of its own, so the
 *       view's stylesheet sizes the box and reaches nothing inside it, and
 *       the view hears nothing pressed there.
 *
 *   <button data-lightbox data-record="moment:x" data-field="photo">
 *       a trusted press opens the host's full-screen viewer for that
 *       picture or video: a modal dialog the host draws over the app, which
 *       Escape and its Close button close, giving the keyboard back to the
 *       button. A view's code cannot open it: only the viewer's press does.
 *
 *   <graview-video autoplay cover data-record="moment:x" data-field="clip">
 *       a hero background (Roadmap f-video-hero): `autoplay` is muted,
 *       looping, inline, with no controls — autoplay without muted never
 *       plays, so the one word means all of it — and `cover` fills the box
 *       the view sized (`object-fit: cover`). Where the person asked for
 *       less motion (`prefers-reduced-motion: reduce`) it stands still at
 *       its poster, fetching no more than its metadata, and is let go or
 *       held again as the setting changes.
 *
 *   <graview-video data-app="reel">
 *       the app's own video (HQ f-view-names-app-video): the reel the host
 *       keeps for the whole app and handed as `reel`, played as a record's
 *       is, `autoplay` and `cover` alike. It is the app's, not a record's,
 *       so a view whose manifest asks for no pictures places it too; the
 *       view is handed its facts (`props.theme.reel`) and never its
 *       address. With no reel handed, it draws nothing and says why.
 *
 *   <graview-video autoplay muted loop data-record="moment:a moment:b" data-field="clip">
 *       several played in turn (HQ f-view-video-autoplay-playlist): records
 *       apart by spaces, or one record's files (`data-index="0 1 2"`), in
 *       the one player, and from the first again with `loop`. Each that
 *       ends is told to the view (`graview.on("ended", …)`, with `index`
 *       and `last`). One clip alone with `autoplay` loops as a background
 *       does, and so never ends. Whatever starts on its own carries a
 *       Pause and Play button of the host's, which the keyboard reaches; a
 *       person's Play is theirs, even where they asked for less motion.
 *
 *   <graview-video data-provider="youtube" data-video="dQw4w9WgXcQ">
 *       a video on YouTube or Vimeo (HQ f-view-video-embeds), by provider
 *       and id or by its watch address (`data-watch`): a poster and a play
 *       button the host draws, its player only once it is pressed, and a
 *       link out throughout (embed-player.ts). It is nobody's record, so a
 *       view that asks for no pictures places it too.
 *
 * `data-index` picks one file of a list (0 by default). Both are for a view
 * whose manifest asks for `pictures`; the file comes from where the host
 * serves it (`file`, else the href against the page). A record the view was
 * not shown, a field that holds no picture or video, or a view that did not
 * ask draws nothing, and says why once — in the view's console and to the
 * host's problems — naming the view.
 *
 * Fetched with the first view that places one, never with the page.
 */

export interface GuestMediaOptions {
  /** The view, as a sentence names it: `"Moments"`. */
  readonly view: string;
  /** Whether the view's manifest asks for pictures. */
  readonly pictures: boolean;
  /** The records the view was last shown, as the record keeps each file (before any picture was handed). */
  readonly shown: () => GuestProps | undefined;
  /** Where the page fetches a record's file (`FileValue.href`); undefined leaves it out. The href itself by default. */
  readonly file?: (href: string) => string | undefined;
  /** The app's own video (HQ f-view-names-app-video), where the host keeps one: what `data-app="reel"` plays. */
  readonly reel?: () => AppVideo | undefined;
  /** The providers this host plays a video from (HQ f-view-video-embeds): every one unsaid, none for an empty list. */
  readonly embeds?: EmbedHost;
  /** Something asked for was not drawn, and why, said once. */
  readonly onProblem?: ViewProblemSaid;
  /** A video a `<graview-video>` plays ended (HQ f-view-video-autoplay-playlist): which of its list, from 0, and whether it was the last. */
  readonly onEnded?: (element: Element, ended: { readonly index: number; readonly last: boolean }) => void;
}

/** The app's own video a `<graview-video data-app>` names, as the player draws it; or why it names none. */
export function namedAppVideo(element: Element, reel: AppVideo | undefined): { readonly file: FileValue } | { readonly why: string } {
  const app = element.getAttribute("data-app") ?? "";
  if (app !== "reel") return { why: `names the app's "${app.slice(0, 80)}", which is no video of the app: the app's own video is data-app="reel"` };
  const facts = reelFacts(reel);
  if (!reel || !facts) return { why: "names the app's reel, which this host did not hand it, or handed at no address a page plays it from: a host hands the app's reel as reel (mount, <Embed>, GraviewProvider, the Shell or the routed face)" };
  const file: FileValue = {
    href: reel.href.trim(),
    name: facts.name,
    type: reelType(reel),
    bytes: 0,
    ...(facts.caption ? { caption: facts.caption } : {}),
    ...(facts.duration !== undefined ? { duration: facts.duration } : {}),
    ...(facts.width !== undefined && facts.height !== undefined ? { width: facts.width, height: facts.height } : {}),
    ...(facts.poster && reel.poster ? { poster: reel.poster.trim() } : {}),
    ...(typeof reel.captions === "string" && reel.captions.trim() ? { captions: reel.captions.trim() } : {}),
  };
  return { file };
}

export interface GuestMedia {
  /** Draw (or draw again) the player in every `<graview-video>` under `root`. */
  refresh(root: ParentNode): void;
  /** A trusted press on (or in) a `data-lightbox` element: open the viewer. Whether it opened. */
  open(trigger: Element): boolean;
  /** Close the viewer, and let go of every player drawn. */
  dispose(): void;
}

/** The file a `<graview-video>` or a `data-lightbox` names, from what the view was shown; or why it names none. */
export function namedFile(element: Element, shown: GuestProps | undefined, as: "video" | "any"): { readonly file: FileValue; readonly on: GuestNode } | { readonly why: string } {
  return fileNamed(element.getAttribute("data-record") ?? "", element.getAttribute("data-field") ?? "", element.getAttribute("data-index"), shown, as);
}

/** The most files one `<graview-video>` plays in turn. */
const LIST_MOST = 50;

/**
 * The videos a `<graview-video>` plays in turn (HQ
 * f-view-video-autoplay-playlist): several records apart by spaces, each's
 * `data-field`, or one record's files by `data-index` apart by spaces; one
 * alone as ever. Or why it names none: one that is no video refuses the list.
 */
export function namedFiles(element: Element, shown: GuestProps | undefined): { readonly files: readonly FileValue[] } | { readonly why: string } {
  const records = (element.getAttribute("data-record") ?? "").trim().split(/\s+/).filter(Boolean);
  const indexes = (element.getAttribute("data-index") ?? "").trim().split(/\s+/).filter(Boolean);
  const field = element.getAttribute("data-field") ?? "";
  if (records.length > 1 && indexes.length > 1) return { why: "names several records and several files of each: a list is several records (data-record) or one record's several files (data-index), apart by spaces" };
  const pairs = records.length > 1 ? records.map((record) => [record, indexes[0] ?? null] as const) : indexes.length > 1 ? indexes.map((index) => [records[0] ?? "", index] as const) : [[records[0] ?? "", indexes[0] ?? null] as const];
  if (pairs.length > LIST_MOST) return { why: `names ${pairs.length} videos: one plays at most ${LIST_MOST} in turn` };
  const files: FileValue[] = [];
  for (const [record, index] of pairs) {
    const named = fileNamed(record, field, index, shown, "video");
    if ("why" in named) return named;
    files.push(named.file);
  }
  return { files };
}

function fileNamed(record: string, field: string, indexSaid: string | null, shown: GuestProps | undefined, as: "video" | "any"): { readonly file: FileValue; readonly on: GuestNode } | { readonly why: string } {
  const index = Number(indexSaid ?? "0");
  const on = [...(shown?.node ? [shown.node] : []), ...(shown?.nodes ?? [])].find((node) => node.id === record);
  if (!record || !on) return { why: record ? `names a record it was not shown ("${record.slice(0, 80)}")` : "names no record (data-record)" };
  const held = field && Object.hasOwn(on, field) ? (on as unknown as Record<string, unknown>)[field] : undefined;
  const files = (Array.isArray(held) ? held : [held]).filter(isFileValue);
  const file = Number.isInteger(index) && index >= 0 ? files[index] : undefined;
  const label = on.label ? `"${on.label}"` : "a record";
  if (!field) return { why: `names no field of ${label} (data-field)` };
  if (!file) return { why: files.length === 0 ? `names "${field}" on ${label}, which holds no file it was shown` : `names file ${indexSaid} of "${field}" on ${label}, which holds ${files.length}` };
  /* A document is opened by the preview its host made (HQ f-file-values-carry-a-preview), as a picture is. */
  if (as === "video" ? !isVideo(file) : !isVideo(file) && !isImage(file) && !previewOf(file)) return { why: `names "${file.name}" on ${label}, which is not ${as === "video" ? "a video" : "a picture, a video or a document with a preview"}` };
  return { file, on };
}

/** A video said to somebody who cannot see it. */
const videoLabel = (file: FileValue) => `${file.caption?.trim() || file.name}, ${videoWords(file)}`;

/** How a `<graview-video>` asked to be played (f-video-hero): as a background, filling its box, or held still at its poster. */
export interface PlayerWay {
  readonly autoplay?: boolean;
  readonly cover?: boolean;
  /** Started muted (`muted`); an `autoplay` player always is. */
  readonly muted?: boolean;
  /** Played again from its start as it ends (`loop`, or one `autoplay` clip alone): the browser's own loop, so it never ends. */
  readonly loop?: boolean;
  /** The person asked for less motion: an `autoplay` player stands at its poster, paused, until they do not. */
  readonly still?: boolean;
}

/** The player, drawn in `into`: what the face draws (primitives' files), with the DOM alone. */
function drawPlayer(document: Document, into: ParentNode, file: FileValue, at: (href: string) => string | undefined, src: string, way: PlayerWay = {}): HTMLVideoElement {
  const video = document.createElement("video");
  video.setAttribute("data-graview-video", "");
  video.setAttribute("playsinline", "");
  video.setAttribute("aria-label", videoLabel(file));
  if (way.autoplay) {
    /* A background: muted (autoplay without it never plays), looping, no controls; fetched ahead only where it will play. */
    video.setAttribute("data-graview-video-autoplay", "");
    video.setAttribute("muted", "");
    video.muted = true;
    if (way.loop !== false) video.setAttribute("loop", "");
    video.setAttribute("preload", way.still ? "metadata" : "auto");
    if (way.still) video.setAttribute("data-graview-video-still", "");
    else video.setAttribute("autoplay", "");
  } else {
    video.setAttribute("controls", "");
    video.setAttribute("preload", "metadata");
    if (way.muted) {
      video.setAttribute("muted", "");
      video.muted = true;
    }
    if (way.loop) video.setAttribute("loop", "");
  }
  dressPlayer(document, video, file, at, src);
  if (way.cover) {
    /* It fills the box the view sized, cut at the box's edges; the view's own stylesheet rounds and clips the box. */
    video.setAttribute("data-graview-video-cover", "");
    video.style.cssText += ";display:block;width:100%;height:100%;max-height:none;aspect-ratio:auto;object-fit:cover;background:#000";
  } else video.style.cssText += ";display:block;width:100%;height:auto;max-height:80vh;background:#000;border-radius:var(--graview-radius, 8px)";
  into.appendChild(video);
  return video;
}

/** What a player says of the file it plays — its label, poster, size, captions and source — set again as a list moves on to the next. */
function dressPlayer(document: Document, video: HTMLVideoElement, file: FileValue, at: (href: string) => string | undefined, src: string): void {
  video.setAttribute("aria-label", videoLabel(file));
  for (const track of Array.from(video.querySelectorAll("track"))) track.remove();
  const poster = file.poster ? at(file.poster) : undefined;
  if (poster) video.setAttribute("poster", poster);
  else video.removeAttribute("poster");
  /* Filling the view's box, its shape is the box's: only a player sized by its video takes the next one's shape. */
  const cover = video.hasAttribute("data-graview-video-cover");
  if (file.width && file.height) {
    video.setAttribute("width", String(file.width));
    video.setAttribute("height", String(file.height));
    if (!cover) video.style.aspectRatio = `${file.width} / ${file.height}`;
  } else {
    video.removeAttribute("width");
    video.removeAttribute("height");
    if (!cover) video.style.aspectRatio = "16 / 9";
  }
  const captions = file.captions ? at(file.captions) : undefined;
  if (captions) {
    const track = document.createElement("track");
    track.setAttribute("kind", "captions");
    track.setAttribute("src", captions);
    track.setAttribute("srclang", "en");
    track.setAttribute("label", "Captions");
    track.setAttribute("default", "");
    video.appendChild(track);
  }
  /* Its length where the value did not say it, read from what the player loaded first, for who listens. */
  if (file.duration === undefined) video.addEventListener("loadedmetadata", () => Number.isFinite(video.duration) && video.duration > 0 && video.getAttribute("src") === src && video.setAttribute("aria-label", videoLabel({ ...file, duration: video.duration })), { once: true });
  video.setAttribute("src", src);
}

/* The host's own player: the box the view sized, and a Pause and Play button over the corner of a video that starts on its own. */
const PLAYER_CSS = `:host { display: block; min-width: 0; position: relative; }
[data-graview-video-toggle] { position: absolute; inset-block-end: 8px; inset-inline-start: 8px; min-width: 44px; min-height: 32px; padding: 4px 12px; border: 1px solid rgb(255 255 255 / 0.7); border-radius: var(--graview-radius, 8px); background: rgb(0 0 0 / 0.6); color: #fff; font: 600 0.875rem/1.2 var(--graview-font-body, system-ui, sans-serif); cursor: pointer; touch-action: manipulation; }
[data-graview-video-toggle]:hover { background: rgb(0 0 0 / 0.75); }
[data-graview-video-toggle]:focus-visible { outline: 3px solid #fff; outline-offset: 2px; box-shadow: 0 0 0 5px #000; }
@media print { [data-graview-video-toggle] { display: none; } }`;

/* A person's Pause, kept: less motion given back does not start what they stopped. */
const pausedByPerson = new WeakSet<HTMLVideoElement>();

/** The Pause and Play button of a video that starts on its own (WCAG 2.2.2): the keyboard reaches it, and its press is the player's, never the view's. */
function toggleFor(video: HTMLVideoElement): HTMLButtonElement {
  const toggle = video.ownerDocument.createElement("button");
  toggle.type = "button";
  toggle.setAttribute("data-graview-video-toggle", "");
  const say = () => {
    const paused = video.paused || video.hasAttribute("data-graview-video-still");
    toggle.textContent = paused ? "Play" : "Pause";
    toggle.setAttribute("aria-label", `${paused ? "Play" : "Pause"}: ${video.getAttribute("aria-label") ?? "the video"}`);
  };
  for (const type of ["play", "pause", "playing", "emptied"]) video.addEventListener(type, say);
  toggle.addEventListener("click", (event) => {
    event.stopPropagation();
    if (video.paused || video.hasAttribute("data-graview-video-still")) {
      pausedByPerson.delete(video);
      video.removeAttribute("data-graview-video-still");
      void video.play?.()?.catch?.(() => undefined);
    } else {
      pausedByPerson.add(video);
      video.pause();
    }
    say();
  });
  toggle.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") event.stopPropagation();
  });
  say();
  return toggle;
}

export function createGuestMedia(window: Window & typeof globalThis, options: GuestMediaOptions): GuestMedia {
  const document = window.document;
  const told = new Set<string>();
  const say = (said: string) => {
    if (told.has(said)) return;
    told.add(said);
    options.onProblem?.(said, { code: "media-not-drawn" });
  };
  /** A path on the host, as a record keeps one, where the host serves it, on this page's own origin only. */
  const at = (href: string): string | undefined => {
    const given = options.file ? options.file(href) : href;
    if (given === undefined) return undefined;
    try {
      const url = new window.URL(given, document.baseURI);
      return url.origin === window.location.origin && /^https?:$/.test(url.protocol) ? given : undefined;
    } catch {
      return undefined;
    }
  };
  /** What each player was drawn for: drawn again only when the file it names, or the way it is played, moved. */
  const drawn = new WeakMap<Element, string>();
  /*
   * LESS MOTION, WHERE A PERSON ASKS FOR IT: a background plays only while
   * they do not. Every `autoplay` player drawn is kept here, so a setting
   * changed while the page is open pauses each at its poster, or lets it go.
   */
  const lessMotion = typeof window.matchMedia === "function" ? window.matchMedia("(prefers-reduced-motion: reduce)") : undefined;
  const backgrounds = new Set<HTMLVideoElement>();
  const hold = (video: HTMLVideoElement, still: boolean) => {
    if (still) {
      video.removeAttribute("autoplay");
      video.setAttribute("data-graview-video-still", "");
      video.pause();
    } else {
      if (pausedByPerson.has(video)) return;
      video.removeAttribute("data-graview-video-still");
      video.setAttribute("autoplay", "");
      video.setAttribute("preload", "auto");
      void video.play?.()?.catch?.(() => undefined);
    }
  };
  const onMotionChange = () => {
    for (const video of backgrounds) {
      if (!video.isConnected) backgrounds.delete(video);
      else hold(video, lessMotion?.matches === true);
    }
  };
  lessMotion?.addEventListener?.("change", onMotionChange);
  let dialog: HTMLDialogElement | undefined;
  /* Closed as a dialog closes, where the engine has no `close` of its own. */
  const shut = (box: HTMLDialogElement) => {
    if (typeof box.close === "function") return box.close();
    box.removeAttribute("open");
    box.dispatchEvent(new window.Event("close"));
  };

  const refused = (what: string, why: string) => say(`The ${what} in the view ${options.view} was not drawn: it ${why}.`);
  const sayEmbed = (said: string, code: "embed-refused" | "embed-not-allowed") => {
    if (told.has(said)) return;
    told.add(said);
    options.onProblem?.(said, { code });
  };
  const embeds = createEmbedPlayers(window, {
    ...(options.embeds ? { embeds: options.embeds } : {}),
    ...(options.onEnded ? { onEnded: options.onEnded } : {}),
    onRefused: (why) => sayEmbed(`A video in the view ${options.view} was not played: it ${why}.`, "embed-not-allowed"),
  });
  /**
   * Where the app's reel is fetched: the host handed the address, so an
   * `https:` one on another origin is played as given; a path is fetched
   * where the host serves files, as a record's is.
   */
  const reelAt = (href: string): string | undefined => {
    if (!reelAddressOk(href)) return undefined;
    return /^https:/i.test(href.trim()) ? new window.URL(href.trim()).href : at(href);
  };

  return {
    refresh(root) {
      const shown = options.shown();
      for (const element of Array.from(root.querySelectorAll("graview-video"))) {
        const shadow = element.shadowRoot ?? element.attachShadow({ mode: "open" });
        if (namesEmbed((name) => element.getAttribute(name))) {
          drawn.delete(element);
          const why = embeds.draw(element, shadow);
          if (why !== undefined) sayEmbed(`A video in the view ${options.view} was not drawn: it ${why}.`, "embed-refused");
          continue;
        }
        embeds.forget(element);
        if (element.hasAttribute("poster")) refused("poster", "is given beside a video that is no provider's, which stands at its own");
        const app = element.hasAttribute("data-app");
        if (!app && !options.pictures) {
          drawn.delete(element);
          shadow.replaceChildren();
          refused("video", 'asks for no pictures: a view places a record\'s video where its manifest says "pictures": true');
          continue;
        }
        const reel = app ? namedAppVideo(element, options.reel?.()) : undefined;
        const named = reel ? ("why" in reel ? reel : { files: [reel.file] }) : namedFiles(element, shown);
        const fetchedAt = app ? reelAt : at;
        const autoplay = element.hasAttribute("autoplay");
        const loop = element.hasAttribute("loop");
        const many = "files" in named && named.files.length > 1;
        /* One clip alone loops by the browser's own loop; a list moves on by the host, and from the first again with `loop`. */
        const way: PlayerWay = { autoplay, cover: element.hasAttribute("cover"), muted: element.hasAttribute("muted"), loop: !many && (autoplay || loop), still: lessMotion?.matches === true };
        const key = "files" in named ? JSON.stringify([named.files, way.autoplay, way.cover, way.muted, loop]) : "";
        if (drawn.get(element) === key && shadow.childNodes.length > 0) continue;
        drawn.set(element, key);
        shadow.replaceChildren();
        if ("why" in named) {
          refused("video", named.why);
          continue;
        }
        const sources: string[] = [];
        for (const file of named.files) {
          const src = fetchedAt(file.href);
          if (src) sources.push(src);
          else {
            refused("video", app ? "names the app's reel, whose address this host does not serve on this page" : `names "${file.name}", which this host does not say it serves on this page`);
            break;
          }
        }
        if (sources.length < named.files.length) continue;
        const style = document.createElement("style");
        style.textContent = PLAYER_CSS;
        shadow.appendChild(style);
        const video = drawPlayer(document, shadow, named.files[0]!, fetchedAt, sources[0]!, way);
        if (way.autoplay) backgrounds.add(video);
        /* In turn: each that ends is told to the view, and the next put in the one player. */
        let index = 0;
        video.addEventListener("ended", () => {
          const last = index === named.files.length - 1;
          options.onEnded?.(element, { index, last });
          if (last && !loop) return;
          index = last ? 0 : index + 1;
          dressPlayer(document, video, named.files[index]!, fetchedAt, sources[index]!);
          void video.play?.()?.catch?.(() => undefined);
        });
        if (way.autoplay) shadow.appendChild(toggleFor(video));
      }
    },
    open(trigger) {
      if (!options.pictures) {
        refused("full-screen viewer", 'asks for no pictures: a view opens a record\'s picture or video full screen where its manifest says "pictures": true');
        return false;
      }
      const named = namedFile(trigger, options.shown(), "any");
      if ("why" in named) {
        refused("full-screen viewer", named.why);
        return false;
      }
      const src = at(previewOf(named.file)?.src ?? named.file.href);
      if (!src) {
        refused("full-screen viewer", `names "${named.file.name}", which this host does not say it serves on this page`);
        return false;
      }
      if (dialog) shut(dialog);
      const file = named.file;
      const shownAs = file.caption?.trim() || file.name;
      const box = document.createElement("dialog");
      box.setAttribute("data-graview-lightbox", "");
      box.setAttribute("aria-label", isVideo(file) ? videoLabel(file) : shownAs);
      box.style.cssText = "padding:0;border:0;border-radius:var(--graview-radius, 8px);max-width:min(96vw, 1600px);max-height:94vh;background:var(--graview-panel, Canvas);color:var(--graview-ink, CanvasText)";
      const figure = document.createElement("figure");
      figure.style.cssText = "margin:0;display:grid;gap:8px;padding:10px";
      if (isVideo(file)) drawPlayer(document, figure, file, at, src);
      else {
        const image = document.createElement("img");
        image.setAttribute("src", src);
        image.setAttribute("alt", shownAs);
        image.style.cssText = "max-width:100%;max-height:80vh;object-fit:contain;display:block;margin:0 auto";
        figure.appendChild(image);
      }
      const caption = document.createElement("figcaption");
      caption.style.cssText = "display:flex;gap:12px;align-items:center;justify-content:space-between";
      const words = document.createElement("span");
      words.textContent = isVideo(file) && file.duration !== undefined ? `${shownAs} · ${videoClock(file.duration)}` : shownAs;
      const close = document.createElement("button");
      close.type = "button";
      close.textContent = "Close";
      close.addEventListener("click", () => shut(box));
      caption.append(words, close);
      figure.appendChild(caption);
      box.appendChild(figure);
      /* A press on the dimmed page around it closes it; closed, it is gone, and the keyboard is back on what opened it. */
      box.addEventListener("click", (event) => event.target === box && shut(box));
      box.addEventListener("close", () => {
        box.remove();
        if (dialog === box) dialog = undefined;
        (trigger as HTMLElement).focus?.();
      });
      document.body.appendChild(box);
      dialog = box;
      if (typeof box.showModal === "function") box.showModal();
      else box.setAttribute("open", "");
      close.focus();
      return true;
    },
    dispose() {
      if (dialog) shut(dialog);
      dialog?.remove();
      dialog = undefined;
      embeds.dispose();
      lessMotion?.removeEventListener?.("change", onMotionChange);
      backgrounds.clear();
    },
  };
}
