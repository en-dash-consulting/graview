import { facesNotLentToFrames, frameFaceFix, frameFaceNotLentSentence } from "@graview/core/check";
import { checkFrameView, checkFrameViewAlone, FRAME_VIEW_OPTIONS, unknownFrameOptions, type FrameViewManifest } from "./host/manifest.js";

/** Something a frame view's check warns of: kept all the same. */
export interface FrameViewWarning {
  /** A face the app lends by its family alone, or a manifest key no frame view has. */
  readonly code: "frame-face-not-lent" | "frame-option-unknown";
  readonly family?: string;
  readonly option?: string;
  readonly message: string;
  readonly fix: string;
}

/** What a frame view's check says: a problem keeps it out, a warning does not. */
export interface FrameViewChecked {
  readonly problems: readonly string[];
  readonly warnings: readonly FrameViewWarning[];
}

const unread = (manifest: unknown): readonly FrameViewWarning[] =>
  unknownFrameOptions(manifest).map((option) => ({
    code: "frame-option-unknown" as const,
    option,
    message: `The manifest says "${option}", which is no option of a frame view, so nothing reads it.`,
    fix: `Take it out, or name one of ${FRAME_VIEW_OPTIONS.map((one) => one.name).join(", ")}.`,
  }));

/**
 * A FRAME VIEW, CHECKED (HQ f-view-served-font-weights-and-frames): what is
 * wrong with its manifest (`checkFrameView`, a host keeps none that says
 * anything), and, warned, each face the app lends by its family alone,
 * which a frame is never handed: its host says so at runtime
 * (`face-not-lent`), and this says it first, with the fix. And each key of
 * the manifest that is no option of a frame view's (`FRAME_VIEW_OPTIONS`).
 */
export function frameViewCheck(manifest: FrameViewManifest, store: Parameters<typeof checkFrameView>[1], fonts: readonly unknown[] | undefined): FrameViewChecked {
  const name = typeof manifest?.title === "string" && manifest.title.trim() !== "" ? manifest.title : typeof manifest?.name === "string" ? manifest.name : "the view";
  return {
    problems: checkFrameView(manifest, store),
    warnings: [
      ...facesNotLentToFrames(fonts).map(({ family }) => ({ code: "frame-face-not-lent" as const, family, message: frameFaceNotLentSentence(family, [name]), fix: `${frameFaceFix(family)}.` })),
      ...unread(manifest),
    ],
  };
}

/** The same with no declaration to hand: what is wrong whatever the app. Its kinds, relations and roles are the host's to judge. */
export function frameViewCheckAlone(manifest: FrameViewManifest): FrameViewChecked {
  return { problems: checkFrameViewAlone(manifest), warnings: unread(manifest) };
}

/** A check in lines, as `graview view check` and `graview view push` print it. */
export function frameCheckText({ problems, warnings }: FrameViewChecked): string {
  return `${problems.map((one) => `  ERROR ${one}\n`).join("")}${warnings.map((one) => `  warn  ${one.message}\n        fix: ${one.fix}\n`).join("")}`;
}
