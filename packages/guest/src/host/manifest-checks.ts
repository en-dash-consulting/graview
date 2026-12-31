/*
 * A VIEW'S MANIFEST JUDGED WITH NO PAGE: `@graview/guest/host/manifest`.
 *
 * What a worker view's or a frame view's manifest may say, what is wrong
 * with one, and what it is handed and may ask for (FR-91, FR-92, FR-96), as
 * a host judges it before it keeps a view: on a server as well as in a
 * page. Its own entry, apart from `@graview/guest/host/views`, because that
 * one registers a view on a page and so reaches React and the view's host:
 * a server that judges a manifest (Graview Cloud's worker, `hostApi`'s frame
 * views) carries none of it, even when it imports this entry lazily, which
 * a bundler keeps whole.
 */
export { checkFrameView, checkFrameViewAlone, FRAME_VIEW_OPTIONS, unknownFrameOptions, checkManifest, checkProposedManifest, placeProblems, edgesReadWithoutTheirKinds, edgesReadWithoutTheirKindsProblems, edgesReadWithoutTheirKindsSaid, farKindKey, manifestActs, ownKindRelations, readsComputed, unreadEdges, unreadEdgesSentence, workerViewProps } from "./manifest.js";
export type { ComputedOn, FrameOptionTakes, FrameViewApp, FrameViewManifest, FrameViewOption, ManifestAccept, ManifestAct, WorkerViewManifest, WorkerViewPropsInput } from "./manifest.js";
