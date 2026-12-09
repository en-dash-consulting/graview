/*
 * THE FACES AN APP LENDS ITS VIEWS (Roadmap f-view-authoring-friction-2026-11).
 *
 * A view's stylesheet loads nothing — no `url()`, no `@font-face` — so a
 * children's app could draw its views in the system's faces and the web
 * fonts its brand names, and never in the rounded face its brand is set in.
 * Now the brand may declare faces for its views (`brand.views.fonts`), each
 * a family and one file, and the HOST loads them into the page, where a
 * view and the app's stylesheet for views name them as they name any face.
 * A face is loaded only from where the host lets a face come from: a file
 * the app holds by its content address (`/graview/assets/<sha256>.woff2`,
 * what Graview Cloud's add_file answers), where the host says where those
 * live, or an `https:` address on an origin the host lists for faces
 * (`fonts.origins`, apart from a view's images). The view never names a
 * file itself, so nothing it reads can ride out in a font's address.
 *
 * A face may also be named by its family alone where it is one of the web
 * fonts the host serves (`DOCUMENT_FONTS`, Graview's own, the host's own):
 * the page loads it as it loads the brand's own faces, and no file is lent.
 *
 * In the document a face is the page's, so it never takes a name the page
 * already draws in: `new FontFace("Arial", …)` replaces Arial in the app's
 * own text. The checker and the page's host judge a face alike.
 *
 * Its own table of those names, as the sanitizer has of `CSS_DRAWN_AS`: reading
 * `isSystemFamily` here would bring it to the first load of every page, since
 * the main entry that exports it is what a page loads first. A test holds this
 * table to that one (`a-brand-lends-its-views-faces-it-declares`, core).
 */
import type { BrandViewFont } from "../theme/types.js";

/** The most faces a brand lends its views. */
export const VIEW_FONTS_MOST = 8;

/**
 * The most bytes one face lent to views may be (Roadmap f-lent-faces-bounded):
 * a face is loaded with the first view dressed in its brand, so it has a size
 * it may not pass. Two million is more than any one Latin face needs — a whole
 * variable family in WOFF2 is a few hundred thousand — and less than one weight
 * of a whole CJK face, which wants subsetting before a page loads it eagerly.
 */
export const VIEW_FONT_MOST_BYTES = 2_000_000;

/** A face the brand lends its views (`BrandViewFont`). */
export type ViewFont = BrandViewFont;

/** What a lent face may not be called: the identity's face, and the families `isSystemFamily` reads as the reader's own. */
export const VIEW_FONTS_NOT_NAMED: readonly string[] = [
  "montserrat", "serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "math", "emoji", "-apple-system", "blinkmacsystemfont",
  "georgia", "times new roman", "times", "iowan old style", "palatino", "palatino linotype", "charter", "cambria", "baskerville", "optima",
  "helvetica", "helvetica neue", "arial", "verdana", "segoe ui", "roboto", "avenir", "avenir next", "gill sans",
  "menlo", "monaco", "consolas", "sf mono", "sfmono-regular", "courier new",
];

const ASSET = /^\/graview\/assets\/[0-9a-f]{64}\.(?:woff2|woff|ttf|otf)$/;
const HTTPS = /^https:\/\/([a-z0-9.-]+(?::\d+)?)\/[A-Za-z0-9._~!$&*+,;=:@%/-]*\.(?:woff2|woff|ttf|otf)(?:\?[A-Za-z0-9._~!$&*+,;=:@%/?-]*)?$/i;
const CSS_WIDE = new Set(["serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "math", "emoji", "fangsong", "inherit", "initial", "unset", "revert", "default"]);

/** Where a face's file is: the app's own file by its path, or an address on an origin. Undefined where it is neither. */
export function viewFontSource(src: string): { readonly asset: string } | { readonly https: string; readonly origin: string } | undefined {
  if (ASSET.test(src)) return { asset: src };
  const at = HTTPS.exec(src);
  return at ? { https: src, origin: `https://${at[1]!.toLowerCase()}` } : undefined;
}

const weightOk = (weight: unknown) => {
  const one = (value: number) => Number.isInteger(value) && value >= 1 && value <= 1_000;
  if (typeof weight === "number") return one(weight);
  if (typeof weight !== "string") return false;
  const parts = weight.trim().split(/\s+/).map(Number);
  return parts.length >= 1 && parts.length <= 2 && parts.every(one) && (parts.length === 1 || parts[0]! <= parts[1]!);
};

/** The families a brand's own stacks name: what a face lent to its views may not be called. */
export function brandFamilies(typography: { readonly body?: unknown; readonly display?: unknown; readonly mono?: unknown } | undefined): readonly string[] {
  return [typography?.body, typography?.display, typography?.mono].flatMap((stack) => (typeof stack === "string" ? stack.split(",").map((family) => family.trim().replace(/^["']|["']$/g, "").trim().replace(/\s+/g, " ")).filter((family) => family !== "") : []));
}

/**
 * Why a name is no plain family, or null: words of letters, digits and
 * hyphens, and no name CSS keeps for itself. A face a view's own stylesheet
 * declares is held to this alone, since it is drawn under a name of the
 * view's on the page (faces.ts).
 */
export function familyNameProblem(family: unknown): string | null {
  /* Single spaces between words alone: Firefox reads "Arial " as Arial, so any other whitespace would get a name past what follows. */
  if (typeof family !== "string" || family.length > 60 || !/^[A-Za-z0-9][A-Za-z0-9-]*(?: [A-Za-z0-9-]+)*$/.test(family)) return "its family is words of letters, digits and hyphens with single spaces between them, at most 60 characters";
  if (CSS_WIDE.has(family.toLowerCase())) return `"${family}" is a name CSS keeps for itself`;
  return null;
}

/**
 * Why a face lent to views may not be called this, or null: it is the
 * page's once loaded, so it never takes a name the page already draws in.
 * `taken`: the families the brand's own stacks name.
 */
export function viewFamilyProblem(family: unknown, taken: readonly string[] = []): string | null {
  const plain = familyNameProblem(family);
  if (plain) return plain;
  const name = (family as string).toLowerCase();
  if (VIEW_FONTS_NOT_NAMED.includes(name) || name.startsWith("ui-") || taken.some((one) => one.toLowerCase() === name)) return `"${family}" would replace a face the page already draws in: call it something of its own`;
  return null;
}

/**
 * Why a brand may not lend its views this face, or null. `taken`: the
 * families the brand's own stacks name. `served`: the web fonts the host
 * serves (`DOCUMENT_FONTS`, Graview's own and the host's own), against
 * which a face named by its family alone is held; left out, as where a
 * page lends what was judged already, it is taken as said.
 *
 * A FACE NAMED BY ITS FAMILY ALONE (HQ f-view-brand-fonts): one of the web
 * fonts the host serves, `{ "family": "Merriweather" }`, is the page's
 * already, loaded as the brand's own faces are, and no file of the app's.
 */
export function viewFontProblem(font: unknown, taken: readonly string[] = [], served?: readonly string[]): string | null {
  if (typeof font !== "object" || font === null || Array.isArray(font)) return 'a face is { "family": <its name>, "src": <its file> }, or { "family": <a web font the host serves> }';
  const { family, src, weight, style } = font as Record<string, unknown>;
  if (src === undefined) {
    const plain = familyNameProblem(family);
    if (plain) return plain;
    if (served && !served.some((one) => one.toLowerCase() === (family as string).toLowerCase())) return `"${family as string}" is no web font this host serves, so named by its family alone it loads nothing: give its file as src, or name one the host serves (${served.join(", ")})`;
  } else {
    const named = viewFamilyProblem(family, taken);
    if (named) return named;
    if (typeof src === "string" && served?.some((one) => one.toLowerCase() === src.trim().toLowerCase())) return `its src names the web font ${JSON.stringify(src)}, not a file: a face the host serves is named by its family alone, { "family": ${JSON.stringify(src.trim())} }`;
    if (typeof src !== "string" || !viewFontSource(src)) return `its src is a file the app holds (/graview/assets/<sha256>.woff2) or an https: address of a WOFF2, WOFF, TTF or OTF file, not ${JSON.stringify(src)}`;
  }
  if (weight !== undefined && !weightOk(weight)) return "its weight is a whole number from 1 to 1000, or a range of two (\"300 700\")";
  if (style !== undefined && style !== "normal" && style !== "italic") return 'its style is "normal" or "italic"';
  return null;
}

/**
 * THE FACES A FRAME IS NOT LENT (HQ f-view-served-font-weights-and-frames):
 * a frame view is another document, handed only a face's file as a `data:`
 * font, so a face named by its family alone — a web font the page loads —
 * never reaches it, and its text falls back. The families so lent, each
 * once, in the brand's order; the checker warns a frame view of them, as
 * its host tells it at runtime (`face-not-lent`).
 */
export function facesNotLentToFrames(fonts: readonly unknown[] | undefined): readonly string[] {
  const out: string[] = [];
  for (const font of (fonts ?? []).slice(0, VIEW_FONTS_MOST)) {
    if (typeof font !== "object" || font === null) continue;
    const { family, src } = font as { family?: unknown; src?: unknown };
    if (src !== undefined || typeof family !== "string" || familyNameProblem(family)) continue;
    if (!out.some((one) => one.toLowerCase() === family.toLowerCase())) out.push(family);
  }
  return out;
}

/** A face a frame is not lent, said with the views it is not lent to. */
export function frameFaceNotLentSentence(family: string, views: readonly string[]): string {
  const named = views.map((one) => `"${one}"`).join(", ");
  return `The face "${family}" is lent to the views by its family alone, a web font the page loads, and a frame is handed only a face's file: the frame view${views.length === 1 ? "" : "s"} ${named} ${views.length === 1 ? "is" : "are"} drawn without it, in a fallback face.`;
}

/** How a face reaches a frame: with its file. */
export function frameFaceFix(family: string): string {
  return `give it its file, { "family": ${JSON.stringify(family)}, "src": "/graview/assets/<sha256>.woff2" } (a font file the app holds) or an https: address on an origin the host lists for faces (fonts.origins), under a name the brand's typography does not use, and a frame is handed it as a worker view is; or draw the frame in a system stack`;
}
