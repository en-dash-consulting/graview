/**
 * `@graview/primitives/pages` — WHAT THE ROUTED FACE DRAWS FROM HERE,
 * WITHOUT THE WORKBENCH (FR-57).
 *
 * Everything here is also exported from `@graview/primitives`. It is its
 * own entry because a bundler splits a page by which files a chunk can
 * reach, and `@graview/primitives` reaches the workbench, the inspector
 * and the scene they stand on: the pages face, importing a mark from it,
 * fetched the whole map to draw a list. `@graview/pages` imports from here,
 * and the quick ask's bar when it is first opened. Nothing in this
 * module's files may import a barrel.
 */
// A long list, and a status board's columns, draw only the rows near the screen (Graview HQ feature:f-long-list-draws-near-the-screen, f-status-board-quick-on-a-phone).
export { DRAWN_AT_ONCE, FAR_STYLE, FIRST_SCREEN, keyMovesTo, NearRows } from "./near-rows.js";
export type { Near, NearHands, RowBlockSaid } from "./near-rows.js";
export { ArrangeBar, arrangementCaption, arrangementOf, withArrangement } from "./arrange-bar.js";
export type { ArrangeBarProps } from "./arrange-bar.js";
export { DefaultViewElsewhere } from "./default-view.js";
// A record's values as the scene draws them: changed in place, prose with its paragraphs kept (FR-146, FR-147).
export { EditableValue, FieldLink, LongValue } from "./editable.js";
// A record's pictures and documents, drawn and put there, fetched with the first one drawn (FR-162, FR-163).
export { Files } from "./files-door.js";
export type { FilesProps } from "./files-door.js";
// Another app on a record, as the host names it (FR-171), fetched with the first one drawn.
export { AppLink } from "./app-link-door.js";
export type { AppLinkProps } from "./app-link-door.js";
export { LinkedPicker, LinkedRecordView } from "./linked-record-door.js";
export type { LinkedPickerProps, LinkedRecordViewProps } from "./linked-record-door.js";
// How a date repeats: asked for in a form and changed beside a record's date, fetched with the first one drawn.
export { RepeatEditor, RepeatPicker } from "./repeat-picker-door.js";
export type { RepeatPickerProps } from "./repeat-picker-door.js";
// A day or a moment, typed as people say it ("tomorrow 3pm") or picked from a month: every date a person gives, fetched when first asked for (Roadmap f-date-inputs).
export { prefetchWhenInput, WhenInput } from "./when-input-door.js";
export type { WhenInputProps } from "./when-input-door.js";
export { hasShape, TextBody, textBlocks, type TextBlock } from "./text-body.js";
export { KindFigure } from "./figure.js";
export { ownSentence, problemLine, problemTitle, RuleLineView, RuleParts, useLined, useRuleLines } from "./rule-line.js";
export { useMarkup } from "./markup.js";
export { AppMark, AppTitle, useFavicon, useThemeColor } from "./app-title.js";
// One inbox on the routed face's bar (Roadmap f-app-bar-calm), fetched only once it has anything to hold.
export { BarInbox, useInboxWanted } from "./bar-activity.js";
// What the app's seat did, for the inbox's Activity, on the one face as on the Scene's.
export { useCallLog } from "./call-log.js";
export { AppBar } from "./whole-bar.js";
export { BarFindContext, barPlaceAt, barPlaces, BAR_HEIGHT, BAR_PHONE, HOME_KEY, HOME_PATH, menuParts, OPEN_FIND_EVENT, searchAt, TOOL, toolStyle, useBarFind } from "./app-bar.js";
export type { BarMark, BarMenu, BarMenuItem, BarMenuBuiltIn, BarBuiltIn, BarMenuBanner, BarMenuBannerLink, BarMenuCard, BarMenuHost, BarNotifications, BarMenuSearch, BarMenuSearchAt, BarMenuPart, BarFace, BarFaces, BarFind, BarGo, BarPlace, BarPlaceGroup, BarScheme, BarShare, BarStatus, SchemeChoice } from "./app-bar.js";
// The ways past what stands before the work (WCAG 2.4.1), and the groups that are one Tab stop.
export { focusInto, SkipLinks } from "./skip-links.js";
export type { SkipTo } from "./skip-links.js";
export { ROVING, ROVING_ITEM, rovingItems, useRoving } from "./roving.js";
export type { RovingFlow } from "./roving.js";
export { RelationMark } from "./relation-key.js";
// The framework's own views and the declaration's specs, for a routed face that registers them outright (`@graview/embed/pages`) without reaching every lens through the package's main entry.
export { registerDefaultViews } from "./default-views.js";
export { HeadingsUnder, HomeLine, pageSays, PlacePageHead, registerViewSpecs, SpecLinks, SpecPlace } from "./spec-views.js";
// What a page's own heading already names: a lens's panel under it does not say it again.
export { NamedAbove } from "./primitives/index.js";
export { useEndsAboveItsList } from "./stretched-link.js";
export { StandingDot, standingWords } from "./workbench/standing.js";
export { useViewportHeight } from "./primitives/measure.js";
export { viewsCss } from "./views-css.js";
// Where a notice stands over a picture, clear of what stands at its foot (FR-133): the routed face's way back is one.
export { FOOT_MOVED, FOOT_OBSTACLES, NARROW_PICTURE, placeAtTheFoot, placeAtTheTop } from "./notice-place.js";
// The way back after an act, judged and timed alike on both faces (FR-152).
export { freshChangeOf, isTakeBackKey, lastChangeOf, takeBackLast, takeBackWords, UNDO_KEYS, undoneWords, WAY_BACK_MS } from "./way-back.js";
export type { LastChange } from "./way-back.js";
// The quick ask (Roadmap f-quick-ask-framework): ⌘K's bar beside what the page is about, and its answer cards, fetched when first opened.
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
export { appKeyOf } from "./reader-lenses.js";
export { registerReaderLenses } from "./declared-lens-doors.js";
// The context menu (FR-77's `acts`): the acts at the pointer, its pane and the tools fetched when it is first opened.
export { Inspector } from "./workbench/inspector-door.js";
// The inline AI (Roadmap f-ai-candidate-catalog): its part of the context menu and the ghost of what it proposed, fetched when first drawn.
export { GhostDoor, InlineAiSections, useInlineAiSection } from "./inline-ai-door.js";
export type { GhostDoorProps } from "./inline-ai-door.js";
// Notify me (Roadmap f-notify-subscriptions): its part of the context menu, the sheet, a face's own press and Activity's list, the sheet and list fetched when first drawn.
// The place menu's Hide and Delete, and what the places' foot lists (Roadmap f-place-menu-views).
export { useViewTidyingSection, ViewTidyingSections } from "./view-tidying-sections.js";
export { askToNotify, NotifiedDoor, NotifyButton, NotifyDoor, NotifySections, useNotifiedCount, useNotifySection } from "./notify-door.js";
// "Make this better" on a section of a worker view (Roadmap f-make-this-section-better): the menu's section, the outline and the card's door.
export { SectionBetterDoor, SectionBetterSections, useDisplayOptionsSection, useSectionBetterSection } from "./section-door.js";
export type { SectionAsk, SectionMode } from "./section-door.js";
// "Move to ›" on a card on a status board (Roadmap f-board-move-without-buttons).
export { BoardMoveSections, holdBoard, useBoardMoveSection } from "./board-move-section.js";
export type { BoardHere } from "./board-move-section.js";
export type { NotifyAsk } from "./notify-sheet.js";
// What AI did on a record, on its page (Roadmap f-activity-ai-entries), fetched with the first entry.
export { RecordInteractionsDoor } from "./record-interactions-door.js";
// Choosing several records on a list, and the bar that acts on them all at once — fetched with the first one chosen.
export { CHOOSING_CSS, LONG_PRESS_MS, useChoosing } from "./choosing.js";
export type { Choosing } from "./choosing.js";
export { prefetchSeveral, SeveralBarDoor } from "./several-door.js";
export type { SeveralBarProps } from "./several-door.js";
// The app as it was (Roadmap f-playback): the timeline, fetched when somebody first looks back.
export { PastBar, prefetchTimeline } from "./past-bar.js";
export type { TimelineFace } from "./past-bar.js";
// A first look that points at the app's own controls, once (its hints fetched as they are first shown).
export { FIRST_LOOK_ANCHORS, FirstLookDoor, firstLookKey } from "./first-look-door.js";
export type { FirstLook, FirstLookAnchor, FirstLookDoorProps, FirstLookEnd, FirstLookOptions, FirstLookStep } from "./first-look-door.js";
// The theme's sheet, scoped to one element: what a face with no frame wears — a visitor's form (Roadmap f-public-forms).
export { themeBaseCss } from "./theme.js";
// Whether a key is typed into a field, read from where it was typed, a shadow root's field or a frame's included: the face's `/` for Find stays in the field (Roadmap f-slash-stays-in-the-field).
export { keysAreWriting } from "./writing.js";
