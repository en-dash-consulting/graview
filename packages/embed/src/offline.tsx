import type { AnySchema } from "@graview/core";
import { Embed as EmbedLent, lendEmbedParts, mount as mountLent, preload as preloadLent, type EmbedHandle, type EmbedOptions, type EmbedProps } from "./embed.js";
import type { EmbedFace } from "./frame.js";
import { FACES } from "./faces.js";

/**
 * `@graview/embed/offline` — AN APP HANDED WHOLE, AND NO MODEL (Graview HQ
 * feature:f-embed-smaller-offline-entry).
 *
 * Graview Cloud ships an app as one HTML file: the embed mounted from a
 * seed, the app compiled on its server and handed in (`appFrom`, from
 * `@graview/core/compiled`), no AI. Built as one file, without splitting,
 * every door is in it, and `@graview/embed` was 3.6 MB of it before React:
 * the studio with the document compiler and checker, the quick ask, the
 * seat, the inline AI and its drafting, and the agent's tool surface.
 *
 * This entry draws everything a reader sees — the scene and the Graview,
 * the routed pages, a lone picture, worker and frame views, the lists —
 * and lends the frame nothing else: no studio, no AI's doors
 * (`lendAiChunks`), no headless run of a draft. A bundle of it carries
 * none of those modules, split or not (`scripts/lib/bundle-budget.mjs`,
 * "the offline embed handed a compiled app, as one file").
 *
 * It takes what `@graview/embed`'s `mount` takes, less `ai` and `studio`:
 * a host that gives a model, or offers the studio, mounts that one.
 */
export type OfflineEmbedOptions<S extends AnySchema = AnySchema> = Omit<EmbedOptions<S>, "ai" | "studio">;
export type OfflineEmbedProps<S extends AnySchema = AnySchema> = Omit<EmbedProps<S>, "ai" | "studio">;

const lendFaces = (): void => lendEmbedParts(FACES);
lendFaces();

/** No model and no studio, whatever a host written in plain JavaScript hands in. */
function offline<O extends object>(options: O): O & { readonly studio: false } {
  const { ai: _ai, ...rest } = options as O & { readonly ai?: unknown };
  return { ...(rest as O), studio: false };
}

/** Mount an app handed whole into an element: every face a reader sees, no studio and no AI. */
export function mount<S extends AnySchema>(element: HTMLElement, options: OfflineEmbedOptions<S>): EmbedHandle {
  lendFaces();
  return mountLent(element, offline(options) as EmbedOptions<S>);
}

/** An app handed whole, inside a React tree: every face a reader sees, no studio and no AI. */
export function Embed<S extends AnySchema>(props: OfflineEmbedProps<S>) {
  lendFaces();
  return <EmbedLent<S> {...(offline(props) as EmbedProps<S>)} />;
}

/** Fetch a face before it is drawn (FR-57); with none named, every face. */
export function preload(...faces: readonly EmbedFace[]): Promise<void> {
  lendFaces();
  return preloadLent(...faces);
}

export { AUTO_SCENE_HEIGHT, faceOf, mountWhenNear } from "./embed.js";
export type { EmbedHandle } from "./embed.js";
export { DRAWN_ATTRIBUTE, PAINTED_ATTRIBUTE } from "./drawn.js";
export { faceAtAddress } from "./address.js";
export type { EmbedWhere } from "./where.js";
export type { EmbedBar, EmbedError, EmbedErrorWhere, EmbedFace, EmbedHostContext, EmbedReady, EmbedRemote, FrameOptions } from "./frame.js";
