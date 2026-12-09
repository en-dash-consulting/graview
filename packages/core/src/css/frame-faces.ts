/*
 * Checker-only words: on `@graview/core/check`, never on a page's `@graview/core/css`.
 */
import { familyNameProblem, VIEW_FONTS_MOST } from "./fonts.js";

/**
 * THE FACES A FRAME IS NOT LENT (HQ f-view-served-font-weights-and-frames):
 * a frame view is another document, handed only a face's file as a `data:`
 * font, so a face named by its family alone — a web font the page loads —
 * never reaches it, and its text falls back. The families so lent, each
 * once, with where the brand first lends it; the checker warns a frame
 * view of them, as its host tells it at runtime (`face-not-lent`).
 */
export function facesNotLentToFrames(fonts: readonly unknown[] | undefined): readonly { readonly family: string; readonly index: number }[] {
  const out: { family: string; index: number }[] = [];
  for (const [index, font] of (fonts ?? []).slice(0, VIEW_FONTS_MOST).entries()) {
    if (typeof font !== "object" || font === null) continue;
    const { family, src } = font as { family?: unknown; src?: unknown };
    if (src !== undefined || typeof family !== "string" || familyNameProblem(family)) continue;
    if (!out.some((one) => one.family.toLowerCase() === family.toLowerCase())) out.push({ family, index });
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
