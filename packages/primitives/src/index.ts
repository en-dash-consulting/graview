export {
  BOARD_REQUIRED_ROLES,
  BoardBindingError,
  BoardView,
  buildBoard,
  createBoardLens,
} from "./lens/board.js";
export type { BoardLens, BoardOptions, BoardSlot, BoardState, BoardViewProps } from "./lens/board.js";
export {
  ActivityRail,
  StartFresh,
  AgentSeat,
  AnswerArgs,
  BackOut,
  fetchInspector,
  Inspector,
  nameOf,
  OverviewButton,
  descentTarget,
  Standing,
  Trail,
  UndoTurn,
  useRecentChanges,
} from "./workbench/index.js";
export type { AgentSeatProps, Change } from "./workbench/index.js";
export {
  buildCoverage,
  capCoverage,
  CoverageBindingError,
  COVERAGE_MAX_COLUMNS,
  COVERAGE_MAX_ROWS,
  COVERAGE_REQUIRED_ROLES,
  CoverageView,
  createCoverageLens,
} from "./lens/coverage.js";
export type {
  CappedCoverage,
  CoverageCell,
  CoverageGrid,
  CoverageLens,
  CoverageOptions,
  CoverageRoles,
  CoverageViewProps,
} from "./lens/coverage.js";
export { ARRANGE_NARROW, ArrangeBar, arrangementCaption, arrangementOf, CHIP_FIELDS, chipOffers, directionWords, farCount, farCounts, MANY_AT_THE_FAR_END, offeredFilters, preloadArrangeLists, sayCondition, TYPED_FROM, withArrangement } from "./arrange-bar.js";
export { useArranging } from "./lens/arranging.js";
export type { Arranging, ArrangingOptions } from "./lens/arranging.js";
export type { ArrangeBarProps } from "./arrange-bar.js";
export { DRAWN_AT_ONCE, FAR_STYLE, FIRST_SCREEN, keyMovesTo, NearRows } from "./near-rows.js";
export type { Near, NearHands, RowBlockSaid } from "./near-rows.js";
export { ExportPress, exportShownList, listExportKey, placeExportKey, shownListSaid, useShownListExport } from "./list-export.js";
export { PlaceExportContext } from "./lens/place-export.js";
export type { PlaceExport } from "./lens/place-export.js";
export { Connections } from "./connections.js";
export type { ConnectionsProps } from "./connections.js";
export { EditableTitle, EditableValue, FieldLink, Fields, humanize, LongValue } from "./editable.js";
// A record's pictures and documents (FR-162, FR-163): drawn, and put there through the host's files.
export { Files } from "./files-door.js";
export type { FilesProps, VideoWay } from "./files-door.js";
// Choosing several records on a list, and the bar that acts on them all at once (fetched with the first one chosen).
export { CHOOSING_CSS, LONG_PRESS_MS, useChoosing } from "./choosing.js";
export type { Choosing } from "./choosing.js";
export { prefetchSeveral, SeveralBarDoor } from "./several-door.js";
export type { SeveralBarProps } from "./several-door.js";
export { AppLink } from "./app-link-door.js";
export type { AppLinkProps } from "./app-link-door.js";
// A record in another app (FR-171): drawn with its own card, picked from what the host lists.
export { LinkedPicker, LinkedRecordView } from "./linked-record-door.js";
export type { LinkedPickerProps, LinkedRecordViewProps } from "./linked-record-door.js";
// How a date repeats: asked for in a form and changed beside a record's date, fetched with the first one drawn.
export { RepeatEditor, RepeatPicker } from "./repeat-picker-door.js";
export type { RepeatPickerProps } from "./repeat-picker-door.js";
// A day or a moment, typed as people say it ("tomorrow 3pm") or picked from a month: every date a person gives, fetched when first asked for (Roadmap f-date-inputs).
export { prefetchWhenInput, WhenInput } from "./when-input-door.js";
export type { WhenInputProps } from "./when-input-door.js";
export { hasShape, TextBody, textBlocks, type TextBlock } from "./text-body.js";
// The quick ask (Roadmap f-quick-ask-framework): ⌘K's bar beside what is selected, and its answer cards, fetched when first opened.
export { QuickAskDoor } from "./quick-ask-door.js";
export { openQuickAsk, useQuickAskDrawn } from "./quick-ask-desk.js";
// What only a page with a model fetches, lent by what draws one (Graview HQ feature:f-embed-smaller-offline-entry).
export { aiChunksLent, lendAiChunks } from "./ai-chunks.js";
export type { AiChunks } from "./ai-chunks.js";
export { EVERY_AI_CHUNK } from "./every-ai-chunk.js";
export type { QuickAskDoorProps } from "./quick-ask-door.js";
export type { QuickAskOpening } from "./quick-ask-desk.js";
export { quickAskOf } from "./quick-ask-setting.js";
export { DraftDoor } from "./draft-door.js";
// The inline AI (Roadmap f-ai-candidate-catalog): its part of the context menu and the ghost of what it proposed, fetched when first drawn.
export { GhostDoor, InlineAiSections, useInlineAiSection } from "./inline-ai-door.js";
export type { GhostDoorProps } from "./inline-ai-door.js";
// Notify me (Roadmap f-notify-subscriptions): its part of the context menu, the sheet, a face's own press and Activity's list, the sheet and list fetched when first drawn.
export { askToNotify, NotifiedDoor, NotifyButton, NotifyDoor, NotifySections, useNotifiedCount, useNotifySection } from "./notify-door.js";
// "Make this better" on a section of a worker view (Roadmap f-make-this-section-better): the menu's section, the outline and the card's door.
export { SectionBetterDoor, SectionBetterSections, useDisplayOptionsSection, useSectionBetterSection } from "./section-door.js";
export type { SectionAsk, SectionMode } from "./section-door.js";
// "Move to ›" on a card on a status board (Roadmap f-board-move-without-buttons).
export { BoardMoveSections, holdBoard, useBoardMoveSection } from "./board-move-section.js";
export type { BoardHere } from "./board-move-section.js";
export { openPlaceMenu, PLACE_MENU_EVENT, placeAim, placeGesture } from "./place-menu.js";
export type { PlaceAim } from "./place-menu.js";
export { TidyGroups, useKeptViewsState, useTidied } from "./view-tidying.js";
export { placeAfter, useViewTidyingSection, ViewTidyingSections } from "./view-tidying-sections.js";
export type { NotifyAsk } from "./notify-sheet.js";
// What AI did on a record, on its page (Roadmap f-activity-ai-entries), fetched with the first entry.
export { RecordInteractionsDoor } from "./record-interactions-door.js";
export type { DraftFrameProps } from "./draft-frame.js";
export { appKeyOf, readerLenses, readerLensesKey, type KeptLens } from "./reader-lenses.js";
export { registerLensPlaces, registerReaderLenses } from "./declared-lens-doors.js";
export { NoticeBoardContext } from "./notices.js";
export { LinesKey } from "./lines-key.js";
export { MapPanel, mapPanelShows } from "./map-panel-door.js";
export type { MapPanelShowing } from "./map-panel-door.js";
export { useSubject } from "./subject.js";
export type { Subject } from "./subject.js";
export { RelationKey, RelationMark, relationWords } from "./relation-key.js";
export { QuickRelations, handles } from "./quick-relations.js";
export { rosterOf } from "./default-views.js";
export { ChatPanel } from "./chat.js";
export type { ChatPanelProps } from "./chat.js";
export {
  proposalKey,
  SeatComposer,
  SeatHeader,
  SeatThread,
  Settled,
  splitAside,
  useSeatConversation,
} from "./seat.js";
export type { SeatAnswer, SeatOutcome, SeatTurn } from "./seat.js";
export { GraviewMark } from "./graview-mark.js";
export { AppMark, AppTitle, useFavicon, useThemeColor } from "./app-title.js";
export { BarInbox, useInboxWanted } from "./bar-activity.js";
export { badgeCount } from "./badge-count.js";
export { Inbox, inboxWords, type InboxProps, type InboxTab } from "./inbox.js";
export { AppBar, OneMenu } from "./whole-bar.js";
export { BarFindContext, barPlaceAt, barPlaces, BAR_FIND_FOLDS, BAR_HEIGHT, BAR_PHONE, FACE_EVENT, FEWEST_STANDING, HOME_KEY, HOME_PATH, PLACE_GAP, appOrder, isBuiltIn, menuParts, searchAt, OPEN_FIND_EVENT, placesThatStand, TOOL, toolStyle, useBarFind } from "./app-bar.js";
export { scenePlacesOf, useScenePlaces, WHOLE_KEY, WHOLE_LABEL, type ScenePlaces } from "./scene-places.js";
export { SceneBarTools, SceneTrail } from "./scene-bar.js";
export { useCallLog } from "./call-log.js";
export { SceneWayBack } from "./scene-way-back.js";
export { freshChangeOf, isTakeBackKey, lastChangeOf, takeBackLast, takeBackWords, UNDO_KEYS, undoneWords, WAY_BACK_MS } from "./way-back.js";
export type { LastChange } from "./way-back.js";
// Whether a key is typed into a field, read from where it was typed: a shortcut's character stays in the field (Roadmap f-slash-stays-in-the-field).
export { keysAreWriting } from "./writing.js";
export type { BarAppSegment, BarMark, BarMenu, BarMenuItem, BarMenuBuiltIn, BarBuiltIn, BarMenuBanner, BarMenuBannerLink, BarMenuCard, BarMenuHost, BarNotifications, BarMenuSearch, BarMenuSearchAt, BarMenuPart, BarAction, BarFace, BarFaces, BarFind, BarGo, BarPlace, BarPlaceGroup, BarScheme, BarShare, BarShareLink, BarStatus, SchemeChoice } from "./app-bar.js";
// The ways past what stands before the work (WCAG 2.4.1), and the groups that are one Tab stop.
export { focusInto, SkipLinks } from "./skip-links.js";
export type { SkipTo } from "./skip-links.js";
export { ROVING, ROVING_ITEM, rovingItems, useRoving } from "./roving.js";
export type { RovingFlow } from "./roving.js";
export { SceneSkips } from "./scene-skips.js";
export { Places } from "./places.js";
// A seat's move, as the scene makes it: the stop it is, or the pane it opens.
export { sceneMove, useSceneGo, type SceneMove } from "./seat-move.js";
export { FindBox } from "./find.js";
export { ShowInstallation } from "./installation.js";
export { Seats } from "./seats.js";
export { createNoticeBoard, fetchNotices, frameworkVoice, Notices, TOAST_MS } from "./notices.js";
export { FOOT_MOVED, FOOT_OBSTACLES, NARROW_PICTURE, placeAtTheFoot, placeAtTheTop } from "./notice-place.js";
export type { HeldNotice, Notice, NoticeAction, NoticeBoard, NoticeHandle, NoticeReport, NoticeReporting, NoticeTone } from "./notices.js";
export { buildReach, ReachView, reachLens } from "./lens/reach.js";
export type { Reach, ReachCell } from "./lens/reach.js";
export { Shell } from "./shell.js";
export type { ShellProps } from "./shell.js";
// The primitive set: enough for a new kind to render before anyone writes a view.
export {
  Aggregate,
  Axis,
  Chip,
  Connector,
  FAINT_TEXT,
  Grid,
  MUTED_TEXT,
  Panel,
  Prose,
  VISUALLY_HIDDEN,
  Roster,
  useViewportHeight,
  useWidth,
} from "./primitives/index.js";
export type {
  AggregateProps,
  AxisProps,
  ChipProps,
  ConnectorProps,
  GridProps,
  PanelProps,
  RosterProps,
} from "./primitives/index.js";

// The visual system: tokens, and the stylesheet an app drops in.
export { DARK, GRAVIEW_BRAND, LIGHT, SCHEMES, themeBaseCss, themeVariables } from "./theme.js";
export { viewsCss } from "./views-css.js";
export { sceneCss, themeCss } from "./scene-css.js";
export type { Brand, Scheme, ThemeCssOptions, ThemeTokens } from "./theme.js";

// Generic views for every cell, derived from the declaration.
export { hueFor, registerDefaultViews } from "./default-views.js";
// Views as data (FR-03), and the default for a cell drawn inside a view of your own (FR-36).
export { BlockSlots, compileBlocks, HeadingsUnder, HomeLine, MAX_LIST_DEPTH, pageSays, PlacePageHead, registerViewSpecs, safeHref, sayNumber, SpecBlocks, SpecLinks, SpecPlace, SpecView, SPEC_VIEW_CSS, useSpecContext } from "./spec-views.js";
export type { BlockSlotComponent, BlockSlotProps, ClaimedSlots, SpecLinkTo } from "./spec-views.js";
export { useEndsAboveItsList } from "./stretched-link.js";
export type { SpecBlock, SpecContext } from "./spec-views.js";
export { DefaultView, DefaultViewElsewhere, defaultViewsOf, useDefaultElsewhere } from "./default-view.js";
export { RecordHeadContext } from "./record-head.js";
export type { RecordHead } from "./record-head.js";
export { hasFigure, KindFigure } from "./figure.js";
// A rule drawn as its shape: the kind's mark, then what must hold in symbols a person knows; broken, the record's values.
export { problemLine, problemTitle, RuleLineView, RuleParts, useLined, useRuleLines } from "./rule-line.js";
export { useMarkup } from "./markup.js";

// The worked example: one fully-built lens, from public primitives only.
export {
  activeWindow,
  assignLanes,
  createTimelineLens,
  placeOnTimeline,
  TimelineBindingError,
  TimelineView,
  TIMELINE_REQUIRED_ROLES,
} from "./lens/timeline.js";
export type {
  LanedSpan,
  PlacedSpan,
  TimelineBindings,
  TimelineColumn,
  TimelineLens,
  TimelineOptions,
  TimelineRoles,
  TimelineViewProps,
} from "./lens/timeline.js";

// The calendar: day, week, month, quarter, year and a horizon the app names,
// over real dates. Bound by roles like every other starter, and it has never
// heard of a task, a shift or a planting.
export {
  actThatMoves,
  addDays,
  addMonths,
  CalendarBindingError,
  CALENDAR_RANGES,
  CALENDAR_REQUIRED_ROLES,
  createCalendarLens,
  dayOf,
  daysBetween,
  daysCovered,
  daysFrom,
  endOfMonth,
  entriesIn,
  entriesOn,
  finerThan,
  knowsOnlyItsYear,
  minutesOf,
  placeOnCalendar,
  rangesOf,
  spanOf,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  titleOf,
  weekdayOf,
} from "./lens/calendar.js";
export type {
  CalendarBindings,
  CalendarCell,
  CalendarGrain,
  CalendarHorizon,
  CalendarLens,
  CalendarOptions,
  CalendarRange,
  CalendarRoles,
  CalendarSpan,
  PlacedEntry,
} from "./lens/calendar.js";

// The surfaces a blank graph needs, derived from the chain the declaration
// already states: the way in, what a model proposes before it does it, and
// the doors it was declared to be reachable through.
export { Begin, Door, downscale, Intake, PlanReview, PHOTO_MAX_EDGE, PHOTO_QUALITY } from "./seeding.js";
export type { BeginProps, DoorProps, IntakeProps, PlanReviewProps } from "./seeding.js";
export {
  buildPlanLens,
  createPlanLens,
  PlanBindingError,
  PlanView,
  PLAN_REQUIRED_ROLES,
} from "./lens/plan.js";
export type { PlanLens, PlanLensOptions, PlanLensState, PlanViewProps } from "./lens/plan.js";
// The map: records pinned where they are, on a ground drawn here; a host may hand tiles of its own.
export { createMapLens, MapTilesContext, unplacedWords } from "./lens/map.js";
export type { MapLens, MapOptions, MapTiles } from "./lens/map.js";
export { fanOut, frameOf, graticuleOf, inFrame, mercator, pinsOf, pointOf, tilesFor } from "./lens/map-ground.js";
export type { LaidPin, LaidTile, MapFrame, MapPin, Pinned } from "./lens/map-ground.js";
export { withMore } from "./lens/more.js";
export { withNaturalTime } from "./lens/natural-time.js";
export { fetchFrameworkViews, frameworkViewDoors, registerFrameworkViews } from "./view-doors.js";
// A declared lens draws (FR-79): each titled lens a place, from the declaration alone; the arrangement beside them (FR-80).
export { fetchDeclaredLenses, fetchHomeView, registerDeclaredLenses } from "./declared-lens-doors.js";
export { declaredViews } from "./declared-views.js";
// The app as it was (Roadmap f-playback): the timeline, fetched when somebody first looks back.
export { PastBar, prefetchTimeline } from "./past-bar.js";
export type { TimelineFace } from "./past-bar.js";
// A first look that points at the app's own controls, once (its hints fetched as they are first shown).
export { FIRST_LOOK_ANCHORS, FirstLookDoor, firstLookKey } from "./first-look-door.js";
export type { FirstLook, FirstLookAnchor, FirstLookDoorProps, FirstLookEnd, FirstLookOptions, FirstLookStep } from "./first-look-door.js";

// What people told Graview (Roadmap f-menu-learns): the Studio's panel, fetched when it is opened.
export { ToldPanelDoor } from "./told-panel-door.js";
export type { ToldPanelProps } from "./told-panel-door.js";
export { keepTalk } from "./ai-keeping.js";
// A surface that cannot draw on a page opened a piece at a time says so in words (Graview HQ feature:f-page-opens-on-windows, piece 8).
export { TOO_LARGE_HERE_WHY, TooLargeHere } from "./too-large-here.js";
export type { TooLargeHereProps } from "./too-large-here.js";
