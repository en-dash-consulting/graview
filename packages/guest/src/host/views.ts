/*
 * A WORKER VIEW AS A PLACE: `@graview/guest/host/views`.
 *
 * Registering a worker view for its kind or as the home's body (FR-91), and
 * judging, with no worker, what it may be handed (FR-91), ask for from its
 * code (FR-92) and run at all (FR-96). Its own entry, apart from
 * `@graview/guest/host`, so a page that draws only frame guests carries none
 * of it; the worker's host and the open kit are fetched when a view is
 * first drawn.
 */
export { registerWorkerView, workerHome, workerView } from "./worker-react.js";
export type { WorkerHomeContext, WorkerViewDefinition } from "./worker-react.js";
export { checkFrameView, checkFrameViewAlone, FRAME_VIEW_OPTIONS, unknownFrameOptions, checkManifest, checkProposedManifest, placeProblems, edgesReadWithoutTheirKinds, edgesReadWithoutTheirKindsProblems, edgesReadWithoutTheirKindsSaid, farKindKey, manifestActs, ownKindRelations, readsComputed, unreadEdges, unreadEdgesSentence, workerViewProps } from "./manifest.js";
export type { ComputedOn, FrameOptionTakes, FrameViewApp, FrameViewManifest, FrameViewOption, ManifestAccept, ManifestAct, WorkerViewManifest, WorkerViewPropsInput } from "./manifest.js";
export { judgeCodeAct, sightIsTotal } from "./writes.js";
export type { CodeActContext, Judged, Prefilled, Press, PressedField } from "./writes.js";
export { checkSharedViewSource, checkViewSource, SHARED_VIEW_SCRIPT, withSharedScript } from "./view-source.js";
/* The deck a view that presents opens in, a script view's or a frame view's (Graview HQ feature:f-frame-view-present): a frame's `guestView` fetches it from here. */
export { DeckContext, Presenting } from "./present.js";
export type { DeckHears, DeckLink, RemoteDeck } from "./present.js";
export { viewScript } from "./view-script.js";
export type { MountWorkerViewOptions, SharedViewCode, SharedViewLoad, WorkerView, WorkerViewCode, WorkerViewFailure, WorkerViewFailureFacts, WorkerViewLimits, WorkerViewLoad } from "./view.js";
export type { GuestDroppedFile, GuestFile, GuestPlace, GuestTheme } from "../protocol.js";
export type { GuestPictureLimits, GuestPictures } from "./pictures.js";
export type { ThumbShape } from "./picture-thumb.js";
/* The width a view draws its pictures at, and in device pixels the width they are fetched at: what a host serving copies (`HostFiles.picture`) is asked for (Graview HQ f-view-pictures-budget-counts-served-copy). */
export { PICTURE_WIDTH, pictureNeedOf, pictureWidthOf } from "./picture-thumb.js";
export type { PictureServedAt } from "./pictures.js";
export type { GuestBrand } from "./theme.js";
export { EMBED_ORIGINS, EMBED_PROVIDERS } from "./embeds.js";
export type { EmbedHost, EmbedProvider } from "./embeds.js";
/* What a view's host says went wrong, by a code that stays when the words change (HQ f-view-problem-codes). */
export { VIEW_PROBLEM_CODES } from "./problems.js";
/* The rule for a place a worker view keeps in the address (`graview.here`): how long one may be, and why one was not kept. */
export { HERE_MOST_BYTES, hereRefusal } from "../here.js";
export type { ViewProblem, ViewProblemCode, ViewProblemSaid } from "./problems.js";
