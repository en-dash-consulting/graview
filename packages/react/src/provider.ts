/**
 * `@graview/react/provider` — THE PROVIDER, THE HOOKS AND THE VIEW
 * REGISTRY, WITHOUT THE SCENE (FR-57).
 *
 * Everything here is also exported from `@graview/react`. It is its own
 * entry because a bundler splits a page by which files its first chunk can
 * reach, and `@graview/react` reaches the scene: a frame that imported the
 * provider from it carried the map into a page that drew only the pages.
 * What the frame of every face needs — the app bar, the default
 * views, the routed face — imports from here, and the scene is fetched
 * with the face that draws it. Nothing in this module's files may import
 * the scene's, or `@graview/react`.
 *
 * And no more than the frame draws with: a bundler places a whole file in
 * the first chunk when the first chunk can reach it and any chunk uses it,
 * so what only a drawn view uses — the measured text, the kit's connector,
 * the boundary, the emphasis sets, the editable fields, the others placed —
 * is `@graview/react/drawing`'s, fetched with the face that draws it.
 */
export { GraviewProvider, hasLanded, markLanded, matchWith, openingView, PLACE_MENU_EVENT, ROBOT_REST_MS, useFound, useGraph, useGraview, useGraviewIfAny, useNode, useRobots, useScenePointer, useTheWatchKnowsWhatIsUnseen, useViewMode, useWhereIs, ViewModeProvider } from "./context.js";
export { GoToContext, useGoTo, ViewHereContext } from "./go.js";
// Sections of the context menu beside its acts: a host's are the provider's `menuSections`; a face adds its own with `MenuSections` (`./drawing`).
export type { HostMenuAt, HostMenuItem, MenuColumn, MenuItem, MenuMode, MenuPage, MenuReadying, MenuSection, MenuSectionSource, MenuTarget } from "./menu-types.js";
// A section of a view under the cursor (Roadmap f-make-this-section-better); finding one and what a view's place lends are `./drawing`'s.
export type { MenuViewSection, ViewPlaceDraft, ViewPlaceDrawing, ViewPlaceHandle, ViewPresses } from "./view-places.js";
// Whether a panel beside the map lists a district opened from altitude.
export { BesideTheMap } from "./beside-the-map.js";
// The host's files (FR-163), where a file field's editor finds them.
export { HostAssetsContext, HostFilesContext, HostFormsContext, HostReelContext, HostViewerStateContext, useHostAssets, useHostFiles, useHostForms, useHostReel, useHostViewerState } from "./files.js";
// What a view drew on a page left, kept for the visit so the page stands at once when it is gone back to.
export { PageOfItsOwn, useKeptDrawings } from "./kept-drawings.js";
export type { KeptDrawing, KeptDrawings } from "./kept-drawings.js";
export type { GoTo, GoToAlso, GoToTarget, ViewHere } from "./go.js";
export type { ActsDoor, AdministeredModule, AwaySummary, DrawnBox, GraviewContextValue, GraviewProviderProps, HostNotification, OnExport, PointerMenu, SceneHandle, Scheme, Seat, ViewMode, WorkflowRuns } from "./context.js";
// Typing together (Roadmap f-collab-text): the host's `typing`, where an editor of a field typed together finds it.
export { TypingContext } from "./typing.js";
export type { FieldTyping, LiveTyping } from "./typing.js";
export { HEARTBEAT_MS, PRESENCE_SETTINGS, PresenceContext, SHARE_OVER, SHARE_WHERE, tabSession, usePresenceState } from "./presence.js";
export type { PresenceHere } from "./presence.js";
export type { PresenceInputs, PresenceState } from "./presence.js";
export { foldRobots, participantOf, standingFor, VISIT_EACH_UP_TO } from "./robot.js";
export type { RobotEvent, RobotMode, RobotState, SeatNote } from "./robot.js";
export { createPointerStore } from "./pointer.js";
export type { PointerStore, ScenePoint } from "./pointer.js";
export { applySettings, honorSetting, loadSetting, rememberSetting } from "./settings.js";
export type { ReaderMemory } from "./settings.js";
export { createViews, layerViews } from "./view-registry.js";
// The host's views as the place menu tidies them (Roadmap f-place-menu-views).
export { KeptViewsProvider, useTidiedViews } from "./tidied-views.js";
export { aheadOf, markAhead, type ViewAhead } from "./view-marks.js";
export { BLEEDS, bleeds, bleedsFull, DEFAULT_VIEW, isDefaultView, markBleeds, markDefaultView, markViewPlace, markPreviews, markReplacesPage, PREVIEWS, previewOf, REPLACES_PAGE, replacesPage, type ScenePreviewing, type ViewPlaceMarks } from "./view-marks.js";
// Which view a kind's list page draws (FR-238).
export { listPageViewOf } from "./list-page-view.js";
export { DefaultDrawnElsewhere } from "./default-elsewhere.js";
export { HomeFallsBack, HomeWaits } from "./home-falls-back.js";
export { PageDoorContext, ViewContentHeight, type PageDoor } from "./content-height.js";
export type { Cardinality, Fidelity, ReactViewRegistry, ViewCell, ViewComponent, ViewProps } from "./view-registry.js";
export { ErrorReportContext } from "./error-report.js";
export type { ErrorReport } from "./error-report.js";
export { ACTIVITY_HOLD_MS, markActivity } from "./activity.js";
export type { ActivityMark, Attention, Manner, ToolCallLike } from "./activity.js";
export { useBacktrack, useJackIn, useNavigation, useSelection, useViolations } from "./hooks.js";
export { useLocalIntelligence } from "./local-intelligence.js";
export type { Ask, LocalIntelligence } from "./local-intelligence.js";
export { createMotionStore, useSceneStill } from "./motion.js";
export type { MotionStore } from "./motion.js";
export { landingIn, useTheKeyboardLandsSomewhere } from "./keyboard.js";
export { inTopLayer, keepTopLayerAcross, placePane, POPOVER_STYLE, POPOVERS, raiseOverPopovers, TOP_LAYER_KEPT, TOP_LAYER_LOST, usePopover, useTopLayer } from "./popover.js";
export type { PlaceOptions, Popover, PopoverAnchor, PopoverName, PopoverOptions } from "./popover.js";
// A part fetched when it is first drawn: the line and "Try again" in its place until it arrives (FR-139).
export { useWholeTextFor } from "./whole-text.js";
export { afterFirstDraw, createPartsWatch, firstDrawn, lazyModule, lazyPart, partArriving, partsArriving, partsWaiting, partsWatchMoved, PartsWatchContext, placeDrawn, placeWatched, retryLazyParts } from "./lazy-part.js";
// The conversation with the seat, held by the app so a face switch keeps it.
export { createSeatTalk, seatTalkKey, useSeatTalkState } from "./seat-talk.js";
// The inline AI's desk: the interactions Activity draws and the ghost waiting to be accepted, held by the app.
export { createAiDesk, useAiDeskState } from "./ai-desk.js";
export type { AiDesk, AiDeskGraph, AiDeskState, AiKeeper, HeldGhost, SeatTurnKept } from "./ai-desk.js";
export type { KeepLensAnswer, KeepLensHost, LensEdit, ComposeChangeHost, DraftChangeHost, ProposeChangeAnswer, ProposeChangeHost, ReshapeProposal, SeatKept, SeatOutcome, SeatTalk, SeatTalkState, SeatTurn } from "./seat-talk.js";
export type { LazyModule, LazyPartOptions, PartsWatch } from "./lazy-part.js";
// The app as it was (Roadmap f-playback): the moment a face draws instead of now, held by its outermost provider.
export { createHistoryDoor, HistoryDoorContext, PlaybackContext, useLiveStore, useOwnPlayback, usePlayback, useReadersServed } from "./past.js";
export type { HistoryDoor, PastShown, Playback } from "./past.js";
