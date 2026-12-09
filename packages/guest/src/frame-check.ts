import { facesNotLentToFrames, frameFaceFix, frameFaceNotLentSentence } from "@graview/core/check";
import { checkFrameView, type FrameViewManifest } from "./host/manifest.js";

/**
 * A FRAME VIEW, CHECKED (HQ f-view-served-font-weights-and-frames): what is
 * wrong with its manifest (`checkFrameView`, a host keeps none that says
 * anything), and, warned, each face the app lends by its family alone,
 * which a frame is never handed: its host says so at runtime
 * (`face-not-lent`), and this says it first, with the fix.
 */
export function frameViewCheck(manifest: FrameViewManifest, store: Parameters<typeof checkFrameView>[1], fonts: readonly unknown[] | undefined): { readonly problems: readonly string[]; readonly warnings: readonly { readonly code: "frame-face-not-lent"; readonly family: string; readonly message: string; readonly fix: string }[] } {
  const name = typeof manifest.title === "string" && manifest.title.trim() !== "" ? manifest.title : String(manifest.name);
  return {
    problems: checkFrameView(manifest, store),
    warnings: facesNotLentToFrames(fonts).map(({ family }) => ({ code: "frame-face-not-lent" as const, family, message: frameFaceNotLentSentence(family, [name]), fix: `${frameFaceFix(family)}.` })),
  };
}
