import { facesNotLentToFrames, frameFaceFix, frameFaceNotLentSentence } from "@graview/core/check";
import { actsFromFrame } from "@graview/core";
import { checkFrameView, type FrameViewManifest } from "./host/manifest.js";
import { sightIsTotal } from "./host/total.js";

/**
 * A FRAME VIEW, CHECKED (HQ f-view-served-font-weights-and-frames): what is
 * wrong with its manifest (`checkFrameView`, a host keeps none that says
 * anything), and, warned, each face the app lends by its family alone,
 * which a frame is never handed: its host says so at runtime
 * (`face-not-lent`), and this says it first, with the fix. And, given its
 * page, whether each act it asks for is confirmed by the person first,
 * as it is where the app's sight is not total.
 */
export function frameViewCheck(manifest: FrameViewManifest, store: Parameters<typeof checkFrameView>[1], fonts: readonly unknown[] | undefined, page?: string): { readonly problems: readonly string[]; readonly warnings: readonly ({ readonly code: "frame-face-not-lent"; readonly family: string; readonly message: string; readonly fix: string } | { readonly code: "frame-acts-confirmed"; readonly message: string; readonly fix: string })[] } {
  const name = typeof manifest.title === "string" && manifest.title.trim() !== "" ? manifest.title : String(manifest.name);
  return {
    problems: checkFrameView(manifest, store),
    warnings: [
      ...facesNotLentToFrames(fonts).map(({ family }) => ({ code: "frame-face-not-lent" as const, family, message: frameFaceNotLentSentence(family, [name]), fix: `${frameFaceFix(family)}.` })),
      ...(page !== undefined && actsFromFrame(page) && !sightIsTotal(store, manifest.reads?.kinds)
        ? [{ code: "frame-acts-confirmed" as const, message: `"${name}" asks for acts (guest.act), and in this app some records are read only by some members, so the person confirms each one in the host's dialog, which shows the act and its values, before it applies.`, fix: 'Ask for an act from a button the person presses, once, and read its answer: "declined" where they said no. Or draw it as a script view, whose data-act buttons apply at the press.' }]
        : []),
    ],
  };
}
