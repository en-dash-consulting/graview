/**
 * `@graview/primitives/frame` — WHAT EVERY FACE'S FRAME DRAWS, WITHOUT THE
 * WORKBENCH (FR-57).
 *
 * Everything here is also exported from `@graview/primitives`. It is its
 * own entry because a bundler splits a page by which files its first chunk
 * can reach, and `@graview/primitives` reaches the workbench, the seat's
 * panel and the lenses: an embed that took its theme from it carried the scene's
 * panels into a page that drew only the pages. The embed's frame — the
 * theme, the strip's Profile and Standing, the views every face draws —
 * imports from here; the workbench is fetched with the face that draws it.
 * Nothing in this module's files may import a barrel: not this package's,
 * and not `@graview/react` (`@graview/react/provider` instead).
 */
/*
 * TIED DOORS (the headroom after 0.1.29). A bundler splits what a page loads
 * first by WHICH of its doors (each part fetched with `import()`) reach each
 * file: the frame's files reached by the inspector and the seat's panel went
 * in one chunk, those reached by the inspector alone in another, and a page
 * fetched twenty-three chunks before it drew — each with its own list of
 * names in and out, each compressed alone. A door is fetched by a page that
 * has already drawn its frame, so each door imports the barrel the page drew
 * first — this one, `@graview/react/provider` or `@graview/core` — for
 * nothing but that: the files every door reaches are then one set, and a
 * hosted page loads thirteen chunks before it draws, about 4 KB gzipped
 * less. The import costs a door nothing at run time (what it names is
 * already there). Only a barrel every page that fetches the door has drawn
 * first: the embed's faces and a guest's host are fetched by pages that
 * never load `@graview/embed`'s or `@graview/guest/host`'s whole barrel, and
 * a door tied to one of those carried it in. So with a field's own controls
 * (`@graview/primitives/form`: a file, a linked record, a repeat, a day and
 * a time): a visitor's form fetches them and never draws this barrel, and
 * tied here they put about 41 KB of what only the frame's files use into
 * its first load, from the modules both reach. They are tied to
 * `@graview/react/provider`, which every page that draws a form drew first.
 * `a-hosted-page-keeps-to-its-budget` counts the chunks.
 */
/* The sheet without the scene's own rules: the scene face draws those (`sceneCss`, from `./scene`) — FR-104. */
export { DARK, GRAVIEW_BRAND, LIGHT, SCHEMES, themeBaseCss, themeVariables } from "./theme.js";
export type { Brand, Scheme, ThemeCssOptions, ThemeTokens } from "./theme.js";
// The quick ask's setting, read from what a host stored for the Ask box it replaced.
export { quickAskOf } from "./quick-ask-setting.js";
export { AppMark, AppTitle, useFavicon, useThemeColor } from "./app-title.js";
export { AppBar, OneMenu } from "./whole-bar.js";
export { BarFindContext, barPlaceAt, barPlaces, BAR_HEIGHT, BAR_PHONE, FACE_EVENT, FEWEST_STANDING, HOME_KEY, HOME_PATH, PLACE_GAP, menuParts, searchAt, OPEN_FIND_EVENT, placesThatStand, TOOL, toolStyle, useBarFind } from "./app-bar.js";
export { scenePlacesOf, useScenePlaces, WHOLE_KEY, WHOLE_LABEL, type ScenePlaces } from "./scene-places.js";
export type { BarMark, BarMenu, BarMenuItem, BarMenuBuiltIn, BarBuiltIn, BarMenuBanner, BarMenuBannerLink, BarMenuCard, BarMenuHost, BarNotifications, BarMenuSearch, BarMenuSearchAt, BarMenuPart, BarAction, BarFace, BarFaces, BarFind, BarGo, BarPlace, BarPlaceGroup, BarScheme, BarShare, BarShareLink, BarStatus, SchemeChoice } from "./app-bar.js";
export { createNoticeBoard, fetchNotices, frameworkVoice, NoticeBoardContext, Notices, sceneReportWhere, TOAST_MS } from "./notices.js";
// What only a page with a model fetches, lent by what draws one (Graview HQ feature:f-embed-smaller-offline-entry).
export { aiChunksLent, lendAiChunks } from "./ai-chunks.js";
export type { AiChunks } from "./ai-chunks.js";
export { EVERY_AI_CHUNK } from "./every-ai-chunk.js";
export { appKeyOf, readerLenses } from "./reader-lenses.js";
export type { HeldNotice, Notice, NoticeAction, NoticeBoard, NoticeHandle, NoticeReport, NoticeReporting, NoticeTone } from "./notices.js";
export { Standing, StandingDot, standingWords } from "./workbench/standing.js";
export { descentTarget } from "./workbench/descent.js";
export { fetchFrameworkViews, frameworkViewDoors, registerFrameworkViews } from "./view-doors.js";
export { useViewportHeight, useWidth, VISUALLY_HIDDEN } from "./primitives/measure.js";
export { fetchDeclaredLenses, fetchHomeView, registerDeclaredLenses, registerReaderLenses } from "./declared-lens-doors.js";
// A first look that points at the app's own controls, once (its hints fetched as they are first shown).
export { FIRST_LOOK_ANCHORS, FirstLookDoor, firstLookKey } from "./first-look-door.js";
export type { FirstLook, FirstLookAnchor, FirstLookDoorProps, FirstLookEnd, FirstLookOptions, FirstLookStep } from "./first-look-door.js";
export { keepTalk } from "./ai-keeping.js";
