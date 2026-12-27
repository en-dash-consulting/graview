import { svgProblem, type AppVideo, type BrandLogo, type BrandViews } from "@graview/core";
import type { GuestReel, GuestTheme } from "../protocol.js";

/*
 * THE APP'S LOOK, AS A GUEST IS HANDED IT (FR-86, FR-91, FR-127): read off
 * the element a guest is drawn in, and watched, so a guest — a worker view,
 * or a frame — is pushed again when the app's own toggle changes the
 * scheme, whatever the system prefers; and the brand's name and logo, the
 * logo made into a URL the guest can show without loading anything. Small,
 * and apart from the worker's host, so a page that draws only frames
 * carries this and nothing of the open kit.
 */

const TOKENS: readonly (readonly [Exclude<keyof GuestTheme, "scheme" | "name" | "description" | "logo" | "reel">, string])[] = [
  ["accent", "--graview-accent"],
  ["ground", "--graview-ground"],
  ["panel", "--graview-panel"],
  ["ink", "--graview-ink"],
  ["inkMuted", "--graview-ink-muted"],
  ["edge", "--graview-edge"],
  ["fontBody", "--graview-font-body"],
  ["fontDisplay", "--graview-font-display"],
  ["fontMono", "--graview-font-mono"],
  ["radius", "--graview-radius"],
];

/**
 * The app's look as an element inherits it: its `--graview-*` tokens, and
 * the app's scheme — the nearest `data-graview-scheme` (the embed's), else
 * its `color-scheme`, else the system's — the app's own toggle first.
 */
export function readTheme(region: Element): GuestTheme {
  const window = region.ownerDocument.defaultView!;
  const style = window.getComputedStyle(region);
  const stamped = region.closest("[data-graview-scheme]")?.getAttribute("data-graview-scheme");
  const said = stamped === "dark" || stamped === "light" ? stamped : /\bdark\b/.test(style.colorScheme ?? "") ? "dark" : /\blight\b/.test(style.colorScheme ?? "") ? "light" : window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const theme = { scheme: said } as Record<string, string>;
  for (const [key, variable] of TOKENS) theme[key] = style.getPropertyValue(variable).trim();
  return theme as unknown as GuestTheme;
}

/**
 * Call `moved` whenever the look a guest is handed may have changed: the
 * app's toggle (the embed stamps `data-graview-scheme`, a page `data-theme`)
 * or the system's preference. Returns the stop.
 */
export function watchTheme(document: Document, moved: () => void): () => void {
  const window = document.defaultView as (Window & typeof globalThis) | null;
  if (!window || typeof window.MutationObserver !== "function") return () => {};
  const watch = new window.MutationObserver(moved);
  watch.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ["data-graview-scheme", "data-theme"] });
  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  media?.addEventListener?.("change", moved);
  return () => {
    watch.disconnect();
    media?.removeEventListener?.("change", moved);
  };
}

/** The app's brand as a guest is handed it (FR-127): `Brand`'s name and logo, as the app's wordmark draws them. */
export interface GuestBrand {
  readonly name?: string;
  /** An inline SVG string, a `data:` image, or an address on the page's own origin — or one for each scheme, the guest handed the one its scheme draws. */
  readonly logo?: string | BrandLogo;
  /**
   * What every worker view inherits (Roadmap f-app-wide-view-theme): the
   * app's stylesheet, drawn in the view's region winning over its own, and the
   * fade between records. Never handed to the view: the host draws them.
   */
  readonly views?: BrandViews;
  /** The brand's own line under its name (`Brand.subtitle`, a document's `description`), drawn on the home or not: a view is handed it as `theme.description`. */
  readonly subtitle?: string;
  /** Who the app is for (`purpose.for`): a view is handed it as `theme.description` where the brand has no line of its own. */
  readonly purpose?: string;
  /** The brand's own stacks: a face lent to its views never takes one of their names. */
  readonly typography?: { readonly body?: string; readonly display?: string; readonly mono?: string };
}

/**
 * WHAT THE APP IS, IN A LINE, AS A VIEW IS HANDED IT (HQ
 * feature:f-views-handed-app-description): the brand's own line under its
 * name where it has one, kept off the built-in home or not, else who the
 * app is for; none where it has neither.
 */
export function descriptionOf(brand: GuestBrand | undefined): string | undefined {
  return [brand?.subtitle, brand?.purpose].map((one) => (typeof one === "string" ? one.trim() : "")).find((one) => one !== "");
}

/**
 * The look and the brand together: the tokens read, then the brand's name
 * and its logo as `logo` hands it. What a host mounting a guest pushes.
 */
export function themeWithBrand(read: () => GuestTheme, brand: (() => GuestBrand | undefined) | undefined, logo: GuestLogo, reel?: () => AppVideo | undefined): GuestTheme {
  const given = brand?.();
  const look = read();
  // The logo the guest's scheme draws: a dark one in the dark, where the brand has one.
  const mark = given?.logo;
  const url = logo.url(typeof mark === "string" || mark === undefined ? mark : look.scheme === "dark" && mark.dark ? mark.dark : mark.light);
  const facts = reelFacts(reel?.());
  const description = descriptionOf(given);
  return { ...look, ...(given?.name ? { name: given.name } : {}), ...(description ? { description } : {}), ...(url ? { logo: url } : {}), ...(facts ? { reel: facts } : {}) };
}

/** The sources every browser plays (what a host's upload transcodes to). */
const PLAYED = new Set(["video/mp4", "video/webm", "video/ogg"]);

/** An address a reel may be played from: a path, which the host serves as a record's file, or an `https:` address the host gave. */
export const reelAddressOk = (href: string): boolean => {
  const given = href.trim();
  if (given === "") return false;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(given)) return !given.startsWith("//");
  try {
    return new URL(given).protocol === "https:";
  } catch {
    return false;
  }
};

/** The media type of the app's reel: as the host said it, else MP4. */
export const reelType = (reel: AppVideo): string => (typeof reel.type === "string" && /^video\/[\w.+-]{1,60}$/i.test(reel.type) ? reel.type : "video/mp4");

/**
 * THE APP'S REEL, AS A VIEW IS HANDED IT (HQ f-view-names-app-video): its
 * facts — what it is, how long, whether it has a poster and whether it
 * plays — and never `href`, `poster` or `captions`, which the host plays
 * where the view places `<graview-video data-app="reel">`. Undefined where
 * the host handed none, or one at no address a page plays it from
 * (`reelAddressOk`), so the view, the page and a headless run agree.
 */
export function reelFacts(reel: AppVideo | undefined): GuestReel | undefined {
  if (!reel || typeof reel.href !== "string" || !reelAddressOk(reel.href)) return undefined;
  const type = reelType(reel);
  const poster = typeof reel.poster === "string" && reel.poster.trim() !== "";
  const caption = typeof reel.caption === "string" && reel.caption.trim() ? reel.caption.trim() : undefined;
  const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined);
  const duration = count(reel.duration);
  const width = count(reel.width);
  const height = count(reel.height);
  return {
    name: typeof reel.name === "string" && reel.name.trim() ? reel.name.trim().slice(0, 255) : "reel",
    ...(caption ? { caption } : {}),
    type,
    ...(duration !== undefined ? { duration } : {}),
    ...(poster ? { poster: true as const } : {}),
    playable: typeof reel.playable === "boolean" ? reel.playable : PLAYED.has(type.toLowerCase()) && poster,
    ...(width !== undefined && height !== undefined ? { width, height, aspect: Math.round((width / height) * 10_000) / 10_000 } : {}),
  };
}

/** The logo a guest is handed, kept up as the brand changes. */
export interface GuestLogo {
  /** The URL to hand for this logo: the last one made, until this one is ready and `moved` is called. */
  url(logo: string | undefined): string | undefined;
  /** Let go of what was made. */
  dispose(): void;
}

/**
 * THE BRAND'S LOGO, AS A GUEST CAN SHOW IT WITHOUT LOADING ANYTHING (FR-127).
 *
 * An inline SVG becomes a Blob; an address is fetched by the host, on the
 * page's own origin only — another origin's logo is not handed; a `data:`
 * image is handed as it is. `"blob"` hands a `blob:` URL of this page: a
 * worker view is drawn here, so it resolves, and the open kit draws a
 * `blob:` of the page's own. Where the page's policy refuses `blob:`
 * images (ChatGPT's `img-src` has no `blob:`), the probe fails and the
 * `data:` URL is handed instead. `"data"` always hands `data:`: a frame is
 * another origin, where this page's `blob:` does not resolve. A URL made
 * for the last logo is revoked once the next is ready, and at `dispose`.
 */
export function createGuestLogo(window: Window & typeof globalThis, moved: () => void, as: "blob" | "data"): GuestLogo {
  let asked: string | undefined;
  let shown: string | undefined;
  const release = (url: string | undefined) => {
    if (url?.startsWith("blob:")) window.URL.revokeObjectURL(url);
  };
  const blobOf = async (logo: string): Promise<Blob | undefined> => {
    // An SVG that could act is never made an image of this page's origin; a path that climbs (`..`, `%2e`) never reaches another page of it.
    if (logo.startsWith("<")) return svgProblem(logo) === null ? new window.Blob([logo], { type: "image/svg+xml" }) : undefined;
    if (/\\|%2e/i.test(logo) || logo.split(/[?#]/)[0]!.split("/").some((part) => part === "." || part === "..")) return undefined;
    const url = new window.URL(logo, window.document.baseURI);
    if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return undefined;
    const response = await window.fetch(url.href, { credentials: "same-origin" });
    const type = (response.headers.get("content-type") ?? "").split(";")[0]!.trim();
    return response.ok && type.startsWith("image/") ? new window.Blob([await response.arrayBuffer()], { type }) : undefined;
  };
  /* An image the page's policy refuses says `error`; a page that never answers is taken as a refusal. */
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
  const resolve = async (logo: string): Promise<string | undefined> => {
    if (/^data:image\//i.test(logo)) return logo;
    const blob = await blobOf(logo);
    if (!blob || asked !== logo) return undefined;
    if (as === "blob") {
      const url = window.URL.createObjectURL(blob);
      if (await loads(url)) return url;
      window.URL.revokeObjectURL(url);
    }
    return dataOf(blob);
  };
  const settle = (logo: string, url: string | undefined) => {
    if (asked !== logo) return release(url);
    if (url === shown) return;
    release(shown);
    shown = url;
    moved();
  };
  return {
    url(logo) {
      const given = logo?.trim() || undefined;
      if (given !== asked) {
        asked = given;
        if (given) void resolve(given).then((url) => settle(given, url), () => settle(given, undefined));
        else {
          release(shown);
          shown = undefined;
        }
      }
      return shown;
    },
    dispose() {
      asked = undefined;
      release(shown);
      shown = undefined;
    },
  };
}
