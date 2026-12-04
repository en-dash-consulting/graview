import type { AnySchema } from "@graview/core";
import { retryingImport } from "@graview/core/retry";
import { lendViewPressing } from "@graview/guest/host/pressing";
import { EVERY_AI_CHUNK, lendAiChunks } from "@graview/primitives/frame";
import { Embed as EmbedLent, lendEmbedParts, mount as mountLent, preload as preloadLent, type EmbedHandle, type EmbedOptions, type EmbedProps } from "./embed.js";
import type { EmbedFace } from "./frame.js";
import { FACES } from "./faces.js";

/**
 * `@graview/embed` — EVERY FACE, THE STUDIO AND THE AI. The frame names no
 * face itself (`EmbedParts`): this entry lends it every face, the studio
 * where an embed offers it, the AI's doors where the host gives a model
 * (`lendAiChunks`), and the headless run that presses a draft's controls
 * before anybody sees it (Roadmap f-make-any-page-better), each fetched
 * only when it is first wanted. `@graview/embed/offline` lends the faces
 * alone.
 */
function lendEverything(): void {
  lendEmbedParts({ ...FACES, studio: () => import("@graview/studio") });
  lendAiChunks(EVERY_AI_CHUNK);
  lendViewPressing(pressing);
}
const pressing = retryingImport(() => import("@graview/guest/headless/pressed-here"));
lendEverything();

/** Mount an app into an element, every face, the studio and the AI with it. */
export function mount<S extends AnySchema>(element: HTMLElement, options: EmbedOptions<S>): EmbedHandle {
  lendEverything();
  return mountLent(element, options);
}

/** An app inside a React tree, every face, the studio and the AI with it. */
export function Embed<S extends AnySchema>(props: EmbedProps<S>) {
  lendEverything();
  return <EmbedLent<S> {...props} />;
}

/** Fetch a face before it is drawn (FR-57); with none named, every face. */
export function preload(...faces: readonly EmbedFace[]): Promise<void> {
  lendEverything();
  return preloadLent(...faces);
}
