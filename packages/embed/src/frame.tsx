import type { IntentGuesser, RequestAction, SupportDeclaration, TalkSwitch } from "@graview/core";
import type { HistoryHost } from "@graview/core/history";
import type { DisplayOptionsHost } from "@graview/core";
import type { LinkSeat } from "@graview/core/rooms";
import { assetSrc, faviconHref, siteFaceFor, type SiteDeclaration, type Store, type AnySchema, type Brand, type GraviewApp, type HostFiles, type HostForms, type KeptViews, type ResolveApp, type LinkedRecords, type Person, type PresenceChannel, type Principal, type SignIn, type ViewerState, type AppVideo, type SubscriptionStore, type DismissalStore } from "@graview/core";
import type { NavigationHow, PageComponent, PageRegistry, ReportLink } from "@graview/pages";
import { AppBar, appKeyOf, barPlaceAt, barPlaces, FirstLookDoor, Notices, registerDeclaredLenses, registerReaderLenses, Standing, themeBaseCss, useFavicon, useScenePlaces, useThemeColor, useViewportHeight, type BarAction, type BarFaces, type BarFind, type BarGo, type BarMenu, type BarScheme, type BarMenuItem, type BarShare, type BarStatus, type FirstLook, type NoticeBoard, type NoticeReport, type NoticeReporting } from "@graview/primitives/frame";
import { keepTopLayerAcross, layerViews, useGraph, useTidiedViews, useGraview, useTheKeyboardLandsSomewhere, type AwaySummary, type ErrorReport, type FieldTyping, type KeepLensHost, type ProposeChangeHost, type ComposeChangeHost, type DraftChangeHost, type HostMenuItem, type MenuSectionSource, type OnExport, type HostNotification, type ReactViewRegistry, type ReaderMemory, type Scheme, type WorkflowRuns } from "@graview/react/provider";
import type { HostAi } from "@graview/tools/frame";
import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ErrorInfo, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { fontsLink } from "./fonts.js";
import { useForkedViews, type ForkedViewDefaults } from "./draft.js";
import { storeOf, storeSwitches, useHostScheme } from "./frame-light.js";

/*
 * THE FRAME EVERY FACE SHARES: the element the embed owns, the theme scoped
 * to it, the store, the bar, the routed face. The scene, the Graview and
 * the studio are `./embed.tsx`'s; the pages alone (`@graview/embed/pages`)
 * are this module and `./pages.tsx`, so a host that only ever shows the
 * pages does not bundle a map it never draws (FR-19).
 */

/**
 * The faces. `picture` is ONE NAMED LENS AND NOTHING ELSE — the place the
 * stop names (`#view=the-week`), drawn at full size over the kind's current
 * members, with no bar, no rail, no standing: a page that is about a lens
 * shows the lens, not an app with the lens somewhere inside it.
 */
export type EmbedFace = "scene" | "graview" | "pages" | "picture";

/**
 * WHAT THE BAR LEAVES OUT UNDER A HOST'S OWN BAR. A product with its own
 * shell mounts the scene in it: its bar already says the app's name, and
 * its own pages are where its pages are — Graview's switch to the derived
 * pages would lead a reader out of the product. What is left is the
 * scene's places, Find, the standing (Activity beside it, once anything has
 * happened) and the person.
 */
export interface EmbedBar {
  /** `false`: no switch between the scene and the pages. */
  readonly faces?: false;
  /** `false`: no app mark and name, the way home; the host's own bar says it. Say `heading: false` too where the host's heading names the app. The one menu offers no History then: the host's own menu does, by `showHistory()` (unless the declaration switches History off, `pages: { history: false }`). */
  readonly name?: false;
  /** `false`: the one menu offers no History (Roadmap f-host-opens-history); the host's own menu does, by `showHistory()`. The declaration's `pages: { history: false }` offers it nowhere, the host's menu included. */
  readonly history?: false;
}

/** What `bar` leaves out, read from the option: nothing when it is `true`. */
export const barLeaves = (bar: boolean | EmbedBar | undefined): EmbedBar => (typeof bar === "object" ? bar : {});

/**
 * WHAT WENT WRONG, AS A HOST MAY KEEP IT (FR-24): the error's class
 * (`TypeError`, `GraphError`), never its message, which may quote a
 * record's words.
 */
export interface EmbedError {
  readonly name: string;
}

/** Where it went wrong: the framework module that caught it, and the face it was in. */
export interface EmbedErrorWhere {
  readonly module: string;
  readonly face: EmbedFace;
}

/** How long the embed took to first render, in milliseconds, and the face it rendered. */
export interface EmbedReady {
  readonly ms: number;
  readonly face: EmbedFace;
}

/**
 * WHAT A HOST SAYS ABOUT ITS FRAME (FR-13). A chat's widget is told its
 * theme by the chat, over `postMessage` (MCP Apps' `hostContext.theme`,
 * ChatGPT's `openai.theme`), not by a `data-theme` on a document it owns.
 * The embed takes the theme from here before it looks at the page.
 */
export interface EmbedHostContext {
  readonly theme?: Scheme;
}

/**
 * A STORE THAT LIVES SOMEWHERE ELSE: what `openRemote` from
 * `@graview/ship` returns, or any host's own with the same two parts. The
 * embed acts through its store and draws who is here from its channel.
 */
export interface EmbedRemote<S extends AnySchema = AnySchema> {
  readonly store: Store<S>;
  readonly presence?: PresenceChannel;
  /** Typing into a field typed together, a keystroke at a time (Roadmap f-collab-text): a remote store's own, called without its remote. */
  readonly typing?: (node: string, field: string) => Promise<FieldTyping>;
}

/** What every face takes: the app, its store, who is here, and the frame it sits in. */
export interface FrameOptions<S extends AnySchema = AnySchema> {
  readonly app: GraviewApp<S>;
  /** The graph to open with. Nothing means the empty city. */
  readonly seed?: { readonly nodes: readonly unknown[]; readonly edges: readonly unknown[] };
  /**
   * For the pages face: the path to open, within the app's own routes. Set
   * again (`setPath`), the face goes there. Under `routing: "address"` the
   * address the page was loaded at is where the face opens instead. For
   * the scene: nothing, or the overview's (`/places/overview`) — with no
   * `stop` either, the scene opens on the overview, the whole thing from
   * above.
   */
  readonly path?: string;
  /**
   * WHO OWNS THE ADDRESS BAR (FR-106). `"memory"`, the default, is for an
   * embed inside somebody else's page — an article, a chat's widget: the
   * routed face keeps its own history in memory and never touches
   * `location` or `history`. `"address"` is for a host whose page IS the
   * app: the routed face reads its route from the address under `basePath`
   * and pushes each page, so a place, a record and the home can be linked,
   * reloaded and shared, and the scene keeps its stop in the fragment, as
   * the whole-page Shell does. `"hash"` is for a host whose page is the app
   * but answers one address only — a file opened from disk, an export on a
   * static host (Graview HQ feature:f-embed-hash-routing): the page stands
   * against the window as under `"address"`, and the routed face keeps its
   * path in the fragment, `#/tasks/t1`, so Back, Forward and a reload land
   * where the reader was and a link inside the app carries `#/…`. It
   * touches nothing of the address outside the fragment; `basePath` is not
   * read, and the scene, where one is drawn, keeps its stop in memory.
   */
  readonly routing?: "memory" | "address" | "hash";
  /**
   * Where the app is served under address routing: `/` (the default) or a
   * path of the host's own, `/apps/<id>/`. A trailing slash is the same base.
   */
  readonly basePath?: string;
  /**
   * THE HOST'S ADDRESS FOR A PAGE OF THE APP: given a path of the routed
   * face (`/tasks/t1`, `/places/the-board?filter=…#section`), the address the
   * host's page answers for it — `https://chat.example/c/42?open=/tasks/t1`
   * — or `undefined` where it has none. A worker view's `<a data-record>`
   * and `<a data-place>`, the bar's places and the Scene's Open carry it as
   * their `href`, so Cmd-click opens it in a new tab and it copies as a link.
   * Under memory routing the face's paths are no addresses of the host's
   * page, so without this those links carry no `href` — a view's link is a
   * link by its role and the keyboard, as on the scene. Under address
   * routing it is `basePath` and the path unless given; under hash routing,
   * `#` and the path.
   */
  readonly hrefOf?: (path: string) => string | undefined;
  /**
   * TOLD WHERE THE ROUTED FACE WENT (FR-106): its path within the app's own
   * routes, with its search, each time it changes after arrival, and how
   * (`"push"`, `"replace"` or `"pop"`). Under memory routing it is how a host
   * that keeps its own history learns of a page, handing a path back with
   * `setPath` when its own Back arrives.
   */
  readonly onNavigate?: (path: string, how: NavigationHow) => void;
  readonly principal?: Principal;
  /**
   * THE SITE THE HOST SERVES (Graview HQ feature:f-embed-mount-takes-site),
   * handed to the routed face as `PagesApp`'s `site`: a declaration to draw
   * the app as one, or `false` where the host serves no site for it (a
   * private or held app, or one whose site was turned off after it was
   * declared), so its visitors are drawn the app's own face. Unsaid, the
   * declaration's `pages.site` is read. A seat the site's face is not
   * themed for (`siteFaceFor(…).themed`, a site's visitor unless the site
   * says `theme: true`) is drawn no theme stylesheet: the design's own is
   * the one a visitor came for.
   */
  readonly site?: SiteDeclaration | false;
  /**
   * THE HOST'S "REPORT THIS APP" (Graview HQ feature:f-report-this-app-hook),
   * where a reader has no menu: drawn small at the foot of a site's
   * visitor's page, to the page they are on (`PageContext.reportLink`).
   * A member finds it where the host puts it in the one menu.
   */
  readonly reportLink?: ReportLink;
  /**
   * WHO ELSE IS HERE, if the host wants that: an embed broadcasts nothing
   * and draws nobody unless it is handed a channel — a page that puts a
   * graph on it is not thereby a page that tells its readers about each
   * other.
   */
  readonly presence?: PresenceChannel;
  /**
   * The seats a reader may take, when the page wants the policy to be felt
   * rather than read: each is a name and a principal, shown in the one menu and
   * pressed while it is at the keyboard. The bar, the pages and the acts
   * all narrow to the seat, so what a gardener may not do is struck through
   * the moment a gardener sits down.
   */
  readonly seats?: readonly { readonly label: string; readonly principal: Principal }[];
  /**
   * WHO THE APP MAY NAME, apart from the seats (FR-13). A hosted app knows
   * its members and the agents that act in it; listing them as seats
   * offered every reader the chance to sit as each of them. A directory
   * names authors in the rail, the pages and presence, and offers no seat.
   * `setPeople` changes it after mount, for an agent who first acts later.
   * In an app that declares no people kind, chat's `@` offers them too: a
   * person unless `mentionable: false`, an agent only with `mentionable:
   * true`. Hand only whom this reader may know of, the reader among them,
   * and the same directory to the server (`people` on the store handler, or
   * `matchSubscriptions`), so whoever is named is told.
   */
  readonly people?: readonly Person[];
  /** "auto" follows the host: the host context's theme, else the page's `data-theme` stamp, else the system's preference, as each changes. */
  readonly scheme?: Scheme | "auto";
  /** What the host says about its frame: a chat widget's theme. `setHostContext` follows it as it changes. */
  readonly hostContext?: EmbedHostContext;
  /** Defaults to the app's own brand. */
  readonly brand?: Brand;
  /**
   * The reader's locale (FR-178): what days, times and numbers are said in
   * — "en-GB" says "10 Sept 2023" and "15:30" where en-US says "Sep 10,
   * 2023" and "3:30 PM". Wins over the app's `brand.locale`; en-US when
   * neither says. The framework's own words stay English.
   */
  readonly locale?: string;
  /**
   * The person's time zone (Roadmap f-app-time-zone): the IANA zone every
   * instant is said in — "America/New_York" says a time kept as
   * `2026-10-16T14:47:00Z` as "10:47 AM". Wins over the app's
   * `brand.timeZone`; the browser's clock when neither says.
   */
  readonly timeZone?: string;
  /** A store to share; otherwise one is made from the app and the seed. */
  readonly store?: Store<S>;
  /**
   * A store that lives on a server (`await openRemote(...)`): its store is
   * the embed's store, and its presence the embed's channel unless
   * `presence` names another. The host opened it and closes it.
   */
  readonly remote?: EmbedRemote<S>;
  /**
   * WHERE THE READER'S OWN CHOICES ARE KEPT: text size, motion, what they
   * share, this tab's session. The page's storage by default, and nothing
   * is lost but the remembering where a sandboxed frame refuses it; a host
   * that keeps them itself passes any `getItem`/`setItem` object.
   */
  readonly memory?: ReaderMemory;
  /** How long somebody a presence channel told of stands without a fresh word. Default `REMOTE_PRESENCE_TTL_MS`. */
  readonly presenceTtlMs?: number;
  /** The pages face's own pages, over the derived defaults. */
  readonly pages?: PageRegistry<S, PageComponent<S>>;
  /*
   * The app's OWN registry, in the app's own schema.
   *
   * This was typed as `ReturnType<typeof registerDefaultViews>`, which erases
   * to `AnySchema` — so a project passing the `views()` it wrote for its own
   * declaration, which is the only thing this option is for, was a type
   * error with eleven lines of variance in it.
   *
   * OVER THE DEFAULTS, NOT INSTEAD OF THEM (FR-36). The function is handed
   * a registry that already holds the framework's own view for every cell
   * and the declaration's view specs; register onto it what you want
   * different. A function that builds a registry of its own is laid over
   * the same defaults, so one card is one card and not the loss of every
   * other view. The pages draw from it too (FR-35): a view registered here
   * is the gallery's card, the list's row and the record's page.
   */
  /** Views beyond the derived defaults. */
  readonly views?: (schema: S, registry: ReactViewRegistry<S>) => ReactViewRegistry<S>;
  /**
   * THE APP BAR (FR-131) above every face: the app's name, its places —
   * the overview among them — Find, the standing and the person. Default
   * on; off for a host whose own page already says all of that. Or what
   * of it to leave out, for a host whose own bar stands above it
   * (`EmbedBar`): `{ faces: false, name: false }` is the scene under a
   * product's own shell, its places, Find, the standing and the person kept.
   */
  readonly bar?: boolean | EmbedBar;
  /**
   * PAGES AND THE SCENE AS ONE FACE (FR-239, Graview HQ
   * feature:f-one-face-by-default): what an embed draws unless its host says
   * `false`. The routed face stands over the Scene's own city, drawn with
   * the `views` it already has, and one control moves the same page from
   * Page to Nearby to Map (the keys 1, 2, 3, `[` and `]` too). There is no
   * scene face to switch to: `face` names the pages (a picture stays a
   * picture), the overview's address is the Map over the home, a `stop`
   * with no `path` opens the page it names (`#overview=1` the Map, a
   * record's focus its page, a kind's its list, a place's view the place),
   * and the bar offers no Scene/Pages switch. The bar stands in the one
   * face's slot (`[data-graview-one-face-bar]`) at every level.
   *
   * WHERE IT STANDS is said by `routing`:
   *
   * - `routing: "address"` — the host's page IS the app (Graview Cloud, a
   *   hosted app, `graview preview`): the one face stands against the
   *   window. The bar is fixed at the window's top, the page is in the
   *   window's flow and the window scrolls it, so the embed is as tall as
   *   its page, at least `height`.
   * - `routing: "hash"` — the same, its route in the fragment (Graview HQ
   *   feature:f-embed-hash-routing).
   * - otherwise, memory routing — an embed in a box on somebody else's page
   *   (a docs chapter, a demo in an article): the one face is held to the
   *   embed's own element, `height` tall (`"auto"` holds it at
   *   `AUTO_SCENE_HEIGHT`). The root is the containing block of every layer
   *   of the face (`contain: layout paint`, `data-graview-one-face-box`),
   *   so the bar stands at the box's top, Page, Nearby and Map and the
   *   panel are the box's rect, the page scrolls inside the box, nothing is
   *   drawn over the host's page, the host's page scrolls on when the
   *   pointer is outside it, and the level keys move it only while the
   *   keyboard is in it.
   *
   * `false` draws the routed face alone, with its Scene/Pages switch, and
   * the scene and the Graview as faces of their own.
   */
  readonly sceneUnderPages?: boolean;
  /**
   * THE SHARE OF A DESK'S WINDOW THE ONE FACE'S PANEL OPENS AT, beside the
   * city at Nearby (Graview HQ feature:f-one-face-wider-panel): `0.55`
   * unsaid, held to 0.25–0.75, and never wider than 1192 pixels or than
   * leaves the city 480. A width the person drags the panel to is kept for
   * the app in that browser and wins over it; a phone's sheet is not this.
   * Read only on the one face (`sceneUnderPages`).
   */
  readonly panel?: number;
  /**
   * THE ROOM THE HOST KEEPS ABOVE THE ONE FACE'S BAR, in pixels (Graview HQ
   * feature:f-host-top-inset): the height of a strip of the host's own fixed
   * at the window's top (a staff announcement), which the face takes room
   * for rather than drawing under. The bar stands at its foot; the page,
   * the panel, the Map, the level control and the banners stand under the
   * bar; and the face lays out in the window's height that is left. Written
   * on the embed's element as `--graview-host-top`, which a host may set
   * itself instead — on that element or the document's root, in any length
   * — and change as its strip comes and goes: the face follows. Read only
   * where the one face stands against the window (`routing: "address"`); a
   * face held to a box is wherever its host put the box.
   */
  readonly hostTop?: number;
  /**
   * THE PAGE'S ICON (FR-124): `true` when the host's page IS the app (a
   * hosted app on its own address), so the page wears the brand's
   * favicon while the embed is mounted. Off by default: an embed on
   * somebody else's page never changes that page's icon.
   */
  readonly favicon?: boolean;
  /** Fetch the brand's fonts. Default on; off when the host already has them. */
  readonly fonts?: boolean;
  /**
   * The embed's height; the element's own by default. `"auto"` sizes it to
   * its content: the pages face grows with its page, and the scene and the
   * Graview take `AUTO_SCENE_HEIGHT`. A frame that is sized from its content
   * (a chat's widget) wants `"auto"` and `onIntrinsicHeight`.
   *
   * `"viewport"` is the screen's height, measured by the embed and measured
   * again when a phone turns (FR-165): a page that IS the app wants it. A
   * height in viewport units (`100dvh`, `calc(100svh - 48px)`, a `var()`'s
   * fallback) is measured the same way, each unit read as a hundredth of
   * the window's `innerHeight`. The on-screen keyboard does not shrink it.
   */
  readonly height?: number | "auto" | "viewport" | (string & {});
  /**
   * THE HEIGHT THE EMBED ASKS FOR, as it changes (FR-13): the bar and the
   * whole page under it on the pages face, the bar and the picture's box
   * on the others. A widget forwards it to its host (MCP Apps'
   * `ui/notifications/size-changed`, ChatGPT's `notifyIntrinsicHeight`).
   */
  readonly onIntrinsicHeight?: (height: number) => void;
  /** What Standing says when nothing is wrong. */
  readonly standing?: string;
  /**
   * THE HOST'S BUTTONS ON THE BAR (FR-227): "Send feedback", say — presses
   * drawn on the app bar itself, on both faces, before the standing and
   * the person; on a bar too narrow for them, folded into one control that
   * lists them. Each is named by its label and reached by the keyboard.
   * Set again with `setBarActions`. A host's only: no declaration and no
   * sandboxed view can put a button here.
   */
  readonly barActions?: readonly BarAction[];
  /**
   * THE ONE MENU AS THE HOST FILLS IT (Graview HQ feature:f-one-menu-as-drawn):
   * a card opened from the person's indicator at the bar's top right — a
   * tile holding `avatar` or the person's initials, and nothing else. The app's part, headed by the app's mark and name with the
   * person in the corner, is a grid of short
   * items — the framework's own (the scene and the pages, History, Chat,
   * Notifications, Display, the keeper's ways in) and the host's `app`
   * items (Sharing, Settings, Rename). Then the host's part, headed by its
   * `mark` and `host.label`: a nested `card` ("This workspace") and its `items` (Graverse,
   * Account settings). Search stands where `search.at` says: the host's
   * part (the default where there is one), the app's, or first. Set again
   * with `setMenu`.
   */
  readonly menu?: BarMenu;
  /**
   * THE SCHEME, CHOSEN IN THE APP MENU (Roadmap f-scheme-choice-mount):
   * `{ value, onChoose }`, the person's choice of System, Light or Dark as
   * the host keeps it (`offers` narrows them). The menu asks; the host
   * keeps the choice and hands the embed its scheme (`setScheme`). Unsaid,
   * the menu offers none: an embed wears the scheme its host chose. Set
   * again with `setSchemeChoice`.
   */
  readonly schemeChoice?: BarScheme;
  /**
   * A HOST'S SHARE, BESIDE THE PEOPLE (Roadmap f-app-bar-calm,
   * f-bar-status-item): `{ label?, mark?, description, link? }` — an item
   * of the one menu ("Sharing" unless said), whose sentence says who can
   * open the app, opened in place, with the link to where that changes. Set again
   * with `setShare` when sharing changes, without a reload.
   */
  readonly share?: BarShare;
  /**
   * A HOST'S STATUS (Roadmap f-bar-status-item): `{ label, icon?,
   * description, href?, target? }` — said under the app's name at the head
   * of the one menu, "Only you" with a lock, its sentence its accessible
   * description, a link where it has an `href`. Set again with `setStatus`
   * without a reload.
   */
  readonly status?: BarStatus;
  /**
   * THE HOST'S NOTIFICATIONS (Roadmap f-app-bar-calm): what the host tells
   * this person, first in the inbox's "For you" and counted on its bell
   * until each is `read`. `onNotificationsSeen` is told the ids of the
   * unread ones a person has just been shown. Set again with
   * `setNotifications`.
   */
  readonly notifications?: readonly HostNotification[];
  readonly onNotificationsSeen?: (ids: readonly string[]) => void;
  /**
   * THE HOST'S "REPORT THIS" (FR-237). Given, every warning or error toast
   * the framework raises itself — a tidying the host refused, a take-back
   * that failed — carries a native button, "Report this", named for the
   * toast, that hands the host the toast's words, a refusal's code when it
   * had one, the place the reader is on (a list's or a place's slug, a
   * record's page as its slug and the record's id, the scene as
   * `overview` with the record it is focused on) and the framework's
   * version. The toast stays while the button has focus. The host's own
   * notices, said through `notify`, carry none.
   */
  readonly onReport?: (report: NoticeReport) => void;
  /**
   * THE BOARD THE HOST NOTICES ARE SAID ON (FR-75). `mount` makes one and
   * hands its `notify` back on the handle; a React host drawing `<Embed>`
   * makes its own with `createNoticeBoard()` and says things on it.
   */
  readonly notices?: NoticeBoard;
  /**
   * WHERE A LENS THE SEAT DREW IS KEPT. Pressed "Keep as a lens", the seat
   * hands this the check-clean `add-view` edit (and, taken back, the
   * `remove-view` edit). A host that writes the declaration — the document
   * an app was opened from — writes it and answers `{ kept: true }`; then
   * `setApp` with the new document. Otherwise, or unsaid, the lens is kept
   * as the reader's own, in this browser, and the seat says "Ask the owner
   * to keep it".
   */
  readonly onKeepLens?: KeepLensHost;
  /**
   * WHERE A CHANGE TO THE APP THE SEAT PROPOSED IS APPLIED (Roadmap
   * f-seat-reshape). "We also need who's driving" is read, through the
   * host's `decide`, as a person kind and an owner link, composed by code
   * and drawn as a card of chips; pressed Accept, the proposal — the card
   * and the edits that make it — is handed here. The host previews and
   * applies it under its own policy, as the person, as one undoable change
   * (Graview Cloud: its propose_change and apply_change), then `setApp`
   * with the new document; or declines it. Unsaid, the seat never offers a
   * change to the app, and a seat whose role may not change the declaration
   * is never offered one either.
   */
  readonly onProposeChange?: ProposeChangeHost;
  /** The host's composer and checker for a change to the app: what lets the quick ask offer a missing capability as one plan (`composeAppChange` from `@graview/core/compose`). */
  readonly composeChange?: ComposeChangeHost;
  /**
   * WHERE A CHANGE TO THE APP IS SHOWN BEFORE IT IS KEPT (Roadmap
   * f-make-any-page-better): "Make “Tasks” better" hands its drafted
   * view-spec edits here, and the host draws this page with them — nothing
   * written, nobody else shown — answering how to put the page back
   * (`setApp` with the changed app, then the app before). Unsaid, the card
   * says what would change without drawing it.
   */
  readonly onDraftChange?: DraftChangeHost;
  /** "Other ways to show this": further options the host hands in, what it remembers being chosen, and where it hears what was kept (`DisplayOptionsHost`). */
  readonly displayOptions?: DisplayOptionsHost;
  /**
   * THE AI THE SEAT MAY USE, decided by the host and never by a reader:
   * `{ complete }` (the host's model: prompt in, text out) for open
   * questions and views no template draws, `decide` for typed decisions,
   * `onDevice` to let a model run in the reader's browser. Unsaid, the
   * graph answers alone, and an open question is told AI isn't on here.
   */
  readonly ai?: HostAi;
  /**
   * THE HOST'S FILES (FR-163): `{ upload(file, name), maxBytes, kinds }`.
   * A picture or a document put on a record is sent to `upload`, which
   * stores the bytes and answers the `FileValue` the record keeps (FR-162);
   * a refusal it throws is said in the field's editor. Unsaid, the editor
   * says this host takes no files.
   */
  readonly files?: HostFiles;
  /**
   * WHERE WHAT A WORKER VIEW KEEPS FOR ITS VIEWER GOES (`graview.mine`): the
   * host's `{ read(view), write(view, key, value) }`, for the viewer it knows,
   * the seat's or the profile's. Never in the graph, the log or an export.
   * Unsaid, values are kept for the visit, in this page's memory.
   */
  readonly viewerState?: ViewerState;
  /**
   * THE APP'S OWN VIDEO (HQ f-view-names-app-video): the reel the host keeps
   * for the whole app — `{ href, poster, duration, playable }` and the rest
   * of `AppVideo`. A worker view places it with `<graview-video
   * data-app="reel">` and reads its facts in `props.theme.reel`, never its
   * address. Unsaid, such an element draws nothing and the host's problems
   * say why.
   */
  readonly reel?: AppVideo;
  /**
   * HOW A VIEW OPENS AND SENDS THE APP'S VISITOR FORMS (HQ
   * feature:f-frame-view-window-open-form-file): where a form's own page is
   * (`href`), and one answer taken as that page takes one (`submit`) — over
   * a served store, `remoteForms` of `@graview/ship/browser`. Only a form a
   * view's manifest names (`forms`) is asked for. Unsaid, a view that asks
   * is refused in a sentence.
   */
  readonly forms?: HostForms;
  /**
   * WHERE THE HOST SERVES THE APP'S OWN IMAGES (Roadmap
   * f-brand-marks-under-app-base): `assetsAt(path)` for a path under
   * `/graview/assets/` — where Graview Cloud's `add_image` keeps the
   * brand's logo, its page icon and the images a view draws by path. A
   * host serving each app under a base (`/a/<app>/`) answers
   * `base + path`, as `filesAt` does for a record's files. Inline SVG, an
   * emoji and any other address are drawn as given. Unsaid, every path as
   * the document names it, on the host's root.
   */
  readonly assetsAt?: (path: string) => string;
  /**
   * THE HOST'S WAY TO NAME ANOTHER APP (FR-171): `resolveApp(address,
   * viewer)` answers `{ name, icon?, headline?, href }`, `{ denied: true }`
   * when this viewer may not open it, or null. An app-link field draws as
   * that app — its name, icon and home headline, linked to `href` — or
   * "linked app (no access)", never its contents. Asked once per address
   * and viewer. Unsaid, the field draws its address plainly, a link only
   * when it is an absolute http(s) address.
   */
  readonly resolveApp?: ResolveApp;
  /**
   * WHAT THE HOST KEEPS OUTSIDE THE LOG, FOR PLAYBACK (Roadmap f-playback):
   * `declarations`, each change to the declaration with the seq it took
   * effect at, its sentence and the declaration it began; `declarationAt(seq)`,
   * that declaration fetched when playback first reaches a mark handed
   * without it; and `viewAt(name, seq)`, a script view's code as it stood
   * at a moment (`null`: it did not exist then). Unsaid, the past is drawn
   * under today's declaration and views.
   */
  readonly history?: HistoryHost;
  /**
   * THE HOST'S WAY TO READ ANOTHER APP'S RECORDS (FR-171), beside
   * `resolveApp`: a relation to another app's kind (`"to":
   * ["@nick/house/house"]`) draws the linked record as
   * `linkedRecords.resolve(ref, viewer)` answers it — its card, describe
   * line and the fields this viewer may see there — or "linked record (no
   * access)"; linking picks from `find(search, viewer)`; pressing it calls
   * `open(ref, viewer)` where given, else follows its `href`. A computed
   * value or a rule that walks the link reads it as the viewer.
   */
  readonly linkedRecords?: LinkedRecords;
  /**
   * WHERE "NOTIFY ME" IS KEPT (Roadmap f-notify-subscriptions), on either
   * face: the sheet "Notify me…" opens adds to it, Activity's list of what
   * the reader is told of reads it. A hosted page passes the store its host
   * keeps (`remoteSubscriptions` from `@graview/ship/browser/subscriptions`);
   * unsaid, a reader's subscriptions live in the page's memory.
   */
  readonly subscriptions?: SubscriptionStore;
  /**
   * CHAT WITH THE HOST'S STAFF (Graview HQ feature:f-support-chat): the
   * one menu offers "Chat with support" (`label`), the host's part's last row
   * unless `at: "app"` puts it among the app's items, which opens the routed face's
   * panel holding the person's thread with the host's staff, carried by
   * `transport` and never kept in the app's graph. Unsaid, nothing shows.
   */
  readonly support?: SupportDeclaration;
  /**
   * CHAT, ON OR OFF (Graview HQ feature:f-host-turns-chat-off). `false` makes
   * the store this face makes from `app` with chat off: it has no act that
   * posts, edits or removes a message, and the face routes and offers no
   * room, no record's thread, no Conversations, no talk on the city or the
   * bell. A store the host hands in (`store`, `remote`) says it itself:
   * open it with `chat: false` (`StoreOptions.chat`, `openStore`'s and
   * `openRemote`'s `storeOptions`, `createStoreHandler`'s `chat`). Unsaid,
   * chat is on wherever the app declares rooms or keeps a conversation. What the app keeps of its conversations with the AI is
   * kept whenever the AI answers, chat or none — never offered as chat
   * while it is off. A support chat (`support`) is the host's own: given, it
   * is offered whether or not chat is on.
   */
  readonly chat?: boolean;
  /**
   * TALK, AS THIS HOST SUPPLIES IT (Graview HQ feature:f-talk-to-the-app):
   * `true` (or `{ rooms, visitors }`) gives the store this face makes from
   * `app` the host's rooms — a room for everybody, a thread on any record,
   * a room to the owners — beside the app's own, so no app declares them.
   * A store the host hands in says it itself (`StoreOptions.talk`,
   * `openStore`'s and `openRemote`'s `storeOptions`, `createStoreHandler`'s
   * `talk`). `chat: false` still turns every room off.
   */
  readonly talk?: TalkSwitch;
  /**
   * READ ONLY (Graview HQ feature:f-embed-read-only-mount): `true` for a
   * copy of the app nobody here changes — a file a host exported, a page
   * shown to anybody with the link. The store this face makes from `app`
   * takes no act, by anybody (`StoreOptions.readOnly`), and every face
   * draws none, quietly: no act on a record, a list or a menu, no add form
   * and no field to edit, and no act struck through or a way in said in
   * their place. A worker view is told the acts the viewer may take, as
   * ever (`props.acts`), and they are none, so its own `data-act` buttons
   * can hide or disable themselves. A store the host hands in (`store`,
   * `remote`) says it itself: open it with `readOnly: true`
   * (`StoreOptions.readOnly`). Unsaid, the app takes acts as its policy says.
   */
  readonly readOnly?: boolean;
  /**
   * THE HOST'S GUESS AT WHAT WORDS IN TALK ARE (Graview HQ
   * feature:f-talk-host-intent-guesser): `(text, { acts }) => intent`,
   * async, its answer one of the six intents (`INTENTS`) or anything else
   * to decline — a model's, say. Talk's composer asks it once the words
   * stand still and lets its answer choose where they go; until it answers,
   * and where it declines, throws or takes too long, the app's own guess
   * (`guessIntent`) stands, and the composer never waits for it
   * (`intentFor` is its shape). Unsaid, the app's own guess alone. It
   * only suggests: the composer sends by the way the person chose, and
   * offers a guess that differs in one quiet line.
   */
  readonly intentGuesser?: IntentGuesser;
  /**
   * THE HOST'S OWN ACTIONS ON A REQUEST TO THE OWNERS (Graview HQ
   * feature:f-talk-host-request-actions): `[{ id, label, run }]`
   * (`RequestAction`), drawn in Talk beside where a request to the owners
   * stands, to the app's owners and the host's own seat alone
   * (`answersRequests`) — never a visitor, a person on a link or a member
   * who is no owner. `run(request)` is handed the message the request began
   * with (`RequestAsked`: `messageId`, `said`, `askerName`, `intent`,
   * `status`, `room`, `about`) and answers `{ said }` or `{ refused }`,
   * which Talk says in place. Unsaid, none.
   */
  readonly requestActions?: readonly RequestAction[];
  /**
   * WHERE THE READER'S "NOT NOW" IS KEPT, on either face: what this person
   * put out of sight in the Suggested tray (`Dismissal`), as `{ list,
   * dismiss, onChange? }` over the host's storage, beside what else it
   * keeps of them. Unsaid, the tray keeps it in this browser (localStorage
   * where the page may use it, else the page's memory).
   */
  readonly dismissals?: DismissalStore | undefined;
  /**
   * WHAT THE APP'S OWN ACTOR DID WHILE THE READER WAS AWAY (`whileAway`
   * from `@graview/tools/tidy` returns one): the Suggested tray says "3
   * suggestions waiting · tidied 12 things while you were away", and
   * nothing while there is nothing to say.
   */
  readonly whileAway?: AwaySummary | undefined;
  /**
   * HOW EACH WORKFLOW'S LAST RUN WENT (Roadmap f-jobs-declared): the host's
   * log of runs (`WorkflowLog` from `@graview/tools/workflows`). Given, a
   * workflow standing on the scene's map says under its title how its last
   * run went. Unsaid, the workflows stand without it.
   */
  readonly workflowRuns?: WorkflowRuns | undefined;
  /**
   * THE HOST'S VIEWS, AS THE PLACE MENU TIDIES THEM (Roadmap
   * f-place-menu-views), on either face: `{ current, onChange, hide, show,
   * remove, restore, lens? }` (`KeptViews`). Right-clicking a place in the
   * bar or its drop-down — or Shift+F10, the menu key, a long press — offers
   * Hide and Delete for a script view (registered with its manifest's
   * `name`) and, with `lens`, for a declared lens, where `current().may`
   * says this viewer may; the drop-down's foot lists what is Hidden, with
   * Show, and Recently deleted, with Restore. A view `current()` lists as
   * hidden or deleted is tidied out of every face at once. A served store's
   * host passes `remoteViews` from `@graview/ship/browser`; unsaid, the
   * place menu offers neither.
   */
  readonly keptViews?: KeptViews;
  /**
   * WHAT A PAGE MADE ITS OWN VIEW TAKES FROM THE HOST (Graview HQ
   * f-forked-views-take-own-faces-off), on either face: the parts of a
   * worker view's definition the host says for every view it registers
   * (`ownFaces: false`, `fonts`, `images` and `links` origins, `limits`,
   * `onProblem`, …), handed to each view `keptViews.forked` lists, which
   * the embed registers itself. Unsaid, a forked view is registered with
   * its manifest and code alone, as before. A host that draws the embed
   * itself keeps the one object: a new one each draw registers each forked
   * view again.
   */
  readonly forkedViews?: ForkedViewDefaults;
  /**
   * WHERE "EXPORT CSV" SAVES A LIST (Roadmap f-view-export-csv), on either
   * face: handed the CSV text and the file name a place's list is written
   * as ("Tasks — 2026-10-23.csv"), for a host that saves files itself — a
   * service that keeps them, a guest frame that may not download. Unsaid,
   * the browser downloads the file.
   */
  readonly onExport?: OnExport;
  /**
   * WHAT A SIGNED-OUT READER COULD GAIN (FR-183), on either face: `{ label,
   * run, roles? }`, handed only while the reader is a visitor. Where every
   * act withheld from them is one a member could take (one of `roles`, the
   * roles signing in gives, when said), the context menu, the Inspector and
   * the pages' acts say `label` as one press that calls `run`, in place of
   * the struck acts — the face's own rows (Open, Show in the scene) stay —
   * and "Notify me" is not offered. Unsaid, a seat is told each act it may
   * not take and why (FR-16).
   */
  readonly signIn?: SignIn;
  /**
   * THE SEATS A PERSON WHO OPENS THE APP'S LINK IS SERVED AS, on the routed
   * face (`LinkSeat` of `@graview/core/rooms`): the seat signed-out
   * visitors share and a person signed in who is not a member
   * (`linkVisitor`), each with the roles the link gives, as one seat or a
   * list; `null` where the link lets in only members. Handed to every seat
   * and again when the app is opened up or closed: a room any of them may
   * read says so before anybody posts. Unsaid, whoever comes by the link
   * holding no role (`PageContext.linkSeat`).
   */
  readonly linkSeat?: LinkSeat;
  /**
   * SECTIONS OF THE CONTEXT MENU beside its acts, on either face: each is
   * told what the menu was opened on (`MenuTarget`) and answers rows or what
   * it draws (`MenuSection`), or nothing.
   */
  readonly menuSections?: readonly MenuSectionSource[];
  /**
   * THE HOST'S OWN ROWS OF THE CONTEXT MENU (Roadmap
   * f-host-context-menu-items), on either face, after every row of the
   * framework's: each `{ id, label, run, hint?, offered? }` is a row like
   * theirs (reached by the keyboard, pressed after a phone's long press)
   * and is run with the record id or place slug under the pointer and the
   * app's link (`HostMenuAt`), "Make changes in your own AI", say.
   */
  readonly menuItems?: readonly HostMenuItem[];
  /**
   * TOLD WHAT WENT WRONG (FR-24). A view, a page or the bar that throws
   * is contained where it threw, the rest of the embed keeps working, and
   * the host is told the error's class and the framework module that
   * caught it, never what was on screen.
   */
  readonly onError?: (error: EmbedError, where: EmbedErrorWhere) => void;
  /** Told once, after the first render, how long it took (FR-24). */
  readonly onReady?: (ready: EmbedReady) => void;
  /**
   * What this embed is called, for assistive technology. Several Graviews
   * on one page each carry the same landmarks — the relation key, the
   * inspector, the pages' navigation — and a landmark has to be unique by
   * role and name; every landmark inside is named after the embed.
   */
  readonly label?: string;
  /**
   * A FIRST LOOK, ONCE: a short run of hints beside the app's own controls
   * — the switch between the scene and the pages, the problems count,
   * Activity and the quick ask, each skipped where it is not drawn — on
   * either face, then out of the way. `true` remembers it in this browser;
   * `{ seen, onDone, steps }` hands that to the host — `seen` says whether
   * this viewer has seen it, `onDone(how)` is told when it is over — and
   * adds the host's own hints after the framework's, each naming one of
   * `FIRST_LOOK_ANCHORS`. Off unless given; nothing of it is fetched until
   * it is shown.
   */
  readonly firstLook?: FirstLook;
}

/**
 * THE FIRST LOOK OVER EVERY FACE: found in the embed's own element, so two
 * embeds on a page each point at their own controls, and kept across a
 * change of face.
 */
export function FrameFirstLook({ rootRef, firstLook, app, ai }: { readonly rootRef: { readonly current: HTMLElement | null }; readonly firstLook: FirstLook | undefined; readonly app: string; readonly ai?: HostAi | undefined }) {
  const root = useCallback(() => rootRef.current, [rootRef]);
  return firstLook ? <FirstLookDoor firstLook={firstLook} root={root} app={app} {...(ai ? { ai } : {})} /> : null;
}

/*
 * THE DEFAULTS, THE DECLARATION'S SPECS, THEN THE HOST'S OWN — one
 * registry, each layer over the one before, so what the host leaves alone
 * stays drawn (FR-36) and what the declaration says as data is drawn with
 * no views at all (FR-03). Every face draws from it, the pages too (FR-35).
 */
export function useViews<S extends AnySchema>(
  props: Pick<FrameOptions<S>, "app" | "views" | "brand" | "keptViews" | "forkedViews">,
  /**
   * The framework's own views for the schema, its defaults with the
   * declaration's specs over them. The whole embed registers them behind
   * doors (`frameworkViewDoors`), fetched with the face that draws them
   * (FR-57); the pages alone register them outright.
   */
  framework: (schema: S, specs: GraviewApp<S>["viewSpecs"]) => ReactViewRegistry<S>,
  /** A view proposed and not kept (FR-187), registered over everything else; see `DraftOver`. */
  draft?: DraftOver,
): ReactViewRegistry<S> {
  const { app } = props;
  const views = useMemo(() => {
    // The lenses the declaration titles are places of their own (FR-79), and its arrangement goes with them (FR-80).
    const base = registerDeclaredLenses(framework(app.schema, app.viewSpecs), app);
    // The host's views, but for the kept one the draft stands in for.
    const handed = draft ? standingIn(base, draft) : base;
    const given = props.views ? props.views(app.schema, handed) : base;
    const views = (given === handed ? base : layerViews(base, given)) as ReactViewRegistry<S>;
    // The lenses this reader kept from the seat, beside the app's own.
    registerReaderLenses(views, app.schema, appKeyOf(props.brand ?? app.brand, app.schema));
    return (draft ? draft.register(views as never) : views) as ReactViewRegistry<S>;
  }, [props.views, app.schema, app.viewSpecs, app.lenses, app.viewItems, app.pages, app.home, draft]);
  // The pages the host made views of their own (Roadmap f-make-any-page-better), and the one shown as a draft.
  const forked = useForkedViews(views, props.keptViews, app.schema, props.forkedViews);
  // What the host lists as hidden or deleted (Roadmap f-place-menu-views), tidied out of every face at once.
  return useTidiedViews(forked, props.keptViews);
}

/**
 * A VIEW PROPOSED AND NOT KEPT, as the frame registers it (FR-187): the
 * name it goes by, whether it is the home's, and how it is registered.
 */
export interface DraftOver {
  readonly name: string;
  readonly home: boolean;
  readonly register: (views: ReactViewRegistry<AnySchema>) => ReactViewRegistry<AnySchema>;
}

/**
 * The registry the host's `views` is handed while a draft is drawn: what it
 * registers under the draft's name — the kept view the draft revises — and,
 * for a draft of the home, the home it gives, are left out, so the draft is
 * the one view of its name and nothing kept is drawn beside it.
 */
function standingIn<S extends AnySchema>(views: ReactViewRegistry<S>, draft: DraftOver): ReactViewRegistry<S> {
  const proxy: ReactViewRegistry<S> = {
    ...views,
    register(kind, cell, view, meta) {
      if (meta?.name !== draft.name) views.register(kind, cell, view, meta);
      return proxy;
    },
    ...(views.home ? { home: (view: never, meta?: { readonly name?: string }) => (draft.home ? proxy : (views.home!(view, meta), proxy)) } : {}),
  } as ReactViewRegistry<S>;
  return proxy;
}

// The store and the host's scheme are `./frame-light.ts`'s, which a visitor's form takes without the rest of the frame.
export { hostScheme, storeOf, storeSwitches } from "./frame-light.js";

/** Element heights, read the one way a ResizeObserver also reads them. */
const heightOf = (element: Element | null | undefined): number => (element ? element.getBoundingClientRect().height : 0);

/**
 * THE HEIGHT THE EMBED ASKS FOR, told as it changes (FR-13). A chat's
 * widget frame is sized from its content, and an embed that filled
 * whatever box it was given had no height of its own to say: the frame
 * stayed at its first guess. The pages face asks for the bar and the
 * whole page; the other faces for the bar and the picture's box.
 */
export function useIntrinsicHeight(rootRef: { readonly current: HTMLElement | null }, face: string, onHeight: ((height: number) => void) | undefined): void {
  const told = useRef(onHeight);
  told.current = onHeight;
  const wanted = onHeight !== undefined;
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !wanted) return;
    const parts = () => {
      const children = [...root.children];
      const strip = children.find((child) => child.hasAttribute("data-graview-app-bar"));
      const content = children.find((child) => child.hasAttribute("data-embed-content"));
      const measure = content?.querySelector("[data-embed-measure]") ?? null;
      // On a phone the place is the page's first line, under the bar (FR-138).
      const line = children.find((child) => child.hasAttribute("data-graview-place-line"));
      return { strip, line, content, measure };
    };
    let last = -1;
    const report = () => {
      // The one face held to a box asks for the box: its page scrolls inside it, every layer of it placed there, so nothing of it is in the frame's flow to measure.
      if (root.hasAttribute("data-graview-one-face-box")) {
        const height = Math.ceil(heightOf(root));
        if (height === last) return;
        last = height;
        told.current?.(height);
        return;
      }
      const { strip, line, content, measure } = parts();
      const height = Math.ceil(heightOf(strip) + heightOf(line) + (measure ? heightOf(measure) : heightOf(content)));
      if (height === last) return;
      last = height;
      told.current?.(height);
    };
    report();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(report);
    const watch = () => {
      observer.disconnect();
      const { strip, line, content, measure } = parts();
      for (const element of [root, strip, line, content, measure]) if (element) observer.observe(element);
    };
    watch();
    // The bar comes and goes with the face's own children; a page that
    // routes changes size inside the measured box, which the observer sees.
    const swapped = new MutationObserver(() => {
      watch();
      report();
    });
    swapped.observe(root, { childList: true });
    return () => {
      observer.disconnect();
      swapped.disconnect();
    };
  }, [rootRef, face, wanted]);
}

/** The scene and the Graview's height when the embed sizes itself to its content (`height: "auto"`). */
export const AUTO_SCENE_HEIGHT = 480;

let sequence = 0;

/**
 * The frame itself: the element's own keyboard, its scoped theme, the
 * brand's fonts, the landmarks inside named after the embed, and the store.
 */
export function useFrame<S extends AnySchema>(props: FrameOptions<S>) {
  const { app, seed, scheme: askedScheme = "auto", brand = app.brand, fonts = true, height = "100%", label } = props;
  const rootRef = useRef<HTMLElement>(null);
  useTheKeyboardLandsSomewhere(rootRef as never);
  // The screen's height, when the host asked for it in any words (FR-165).
  const asked = height === "viewport" ? "100dvh" : height;
  const screen = useViewportHeight(typeof asked === "string" && /vh\b/.test(asked));
  const scope = useMemo(() => `graview-embed-${++sequence}`, []);
  /*
   * ONE STORE ACROSS THE SEATS. Who is at the keyboard is the provider's
   * business, not the store's: with the principal in these dependencies a
   * seat change made a fresh store from the seed, and a React host that sat
   * somebody else down lost every edit and the history with them.
   */
  const store = useMemo(() => props.store ?? props.remote?.store ?? storeOf(app, seed, storeSwitches(props)), [props.store, props.remote, app, seed, props.chat, props.talk, props.readOnly]);
  const presence = props.presence ?? props.remote?.presence;
  const told = props.hostContext?.theme;
  const followed = useHostScheme(askedScheme === "auto" && told === undefined, brand?.scheme);
  const scheme: Scheme = askedScheme === "auto" ? (told ?? followed) : askedScheme;
  /*
   * Every face's sheet; the scene face draws the scene's own rules beside it (`sceneCss`, FR-104), and the one face's city with it (`sceneRules`).
   * `themed` says whether the routed face's seat is drawn it (Graview HQ feature:f-embed-mount-takes-site): a site's visitor is not, the design's own stylesheet being theirs; every other face draws it whatever the seat.
   */
  const themed = siteFaceFor(props.site === false ? undefined : app.pages, props.principal, props.site === false ? undefined : props.site).themed;
  const css = useMemo(() => themeBaseCss(scheme, brand, { scope: `.${scope}` }), [scheme, brand, scope]);

  // The page's icon, only when the host said its page is the app's (FR-124).
  useFavicon(props.favicon ? assetSrc(props.assetsAt, faviconHref(brand)) : undefined);
  useThemeColor(props.favicon ? brand : undefined);

  // The brand's fonts, fetched once per family set, without the host's help.
  useEffect(() => {
    if (!fonts || typeof document === "undefined") return;
    const href = fontsLink(brand);
    if (!href || document.querySelector(`link[href="${href}"]`)) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    document.head.appendChild(link);
  }, [brand, fonts]);

  // Landmarks inside, named after the embed — kept so through re-renders, and through a new label (FR-128).
  const namedAfter = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const before = namedAfter.current;
    namedAfter.current = label;
    if (!root || !label) return;
    const name = (el: Element) => {
      const said = el.getAttribute("aria-label") ?? "";
      // The last label's part of a name was the embed's, not the landmark's own.
      const own = before && before !== label ? (said.startsWith(`${before} · `) ? said.slice(before.length + 3) : said === before ? "" : said) : said;
      // Named the same thing: "The pipeline · The pipeline" is one name said
      // twice, not a place inside a place. A region of that name IS the
      // embed's region, so it stops being a second landmark (two regions of
      // one name is axe's `landmark-unique`) and stays a named group.
      if (own === label && (el.getAttribute("role") === "region" || (el.tagName === "SECTION" && !el.hasAttribute("role")))) el.setAttribute("role", "group");
      const next = own.startsWith(`${label} · `) || own === label ? own : own ? `${label} · ${own}` : label;
      if (next !== said) el.setAttribute("aria-label", next);
    };
    // The root is the embed's own region and already wears the label; the
    // sweep names what is INSIDE it — a named section is a region too, and
    // the seat is one (FR-40).
    // A landmark that already says which picture it is in — a board's column, "Vendors by status · Researching, 0" (FR-109) — keeps its name.
    /*
     * A REGION NAMED BY ITS OWN HEADING (`aria-labelledby`, as a design's
     * sections are) is named after the embed too: two embeds of one design on
     * a page were two regions of one name. Its heading's words become its
     * label, under the embed's, and the reference is let go.
     */
    const byHeading = (el: Element) => {
      const ids = el.getAttribute("aria-labelledby")?.split(/\s+/).filter(Boolean) ?? [];
      const words = ids.map((id) => root.querySelector(`[id="${CSS.escape(id)}"]`)?.textContent?.trim() ?? "").filter(Boolean).join(" ");
      if (!words) return;
      el.removeAttribute("aria-labelledby");
      el.setAttribute("aria-label", words);
    };
    const sweep = () => {
      root.querySelectorAll("section[aria-labelledby]:not([role]), [role=region][aria-labelledby]").forEach((el) => {
        if (!el.hasAttribute("data-graview-named-by-lens")) byHeading(el);
      });
      root.querySelectorAll("aside, nav, main, header, footer, section[aria-label]:not([role]), [role=region], [role=complementary], [role=navigation], [role=search]").forEach((el) => {
        if (!el.hasAttribute("data-graview-named-by-lens")) name(el);
      });
    };
    sweep();
    const observer = new MutationObserver(sweep);
    observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-label", "aria-labelledby"] });
    return () => observer.disconnect();
  }, [label]);

  const measured = screen ? `${asked}`.replace(/([\d.]+)[sdl]?vh\b/g, (_, units: string) => `${(+units * screen) / 100}px`) : asked;
  return { rootRef, scope, css, themed, scheme, store, presence, brand, auto: height === "auto", height: measured };
}

/**
 * THE HOST'S NOTICES, over the face (FR-75): banners at the top of the
 * picture, toasts at its foot, said aloud. The board is the host's when it
 * gave one, else the frame's own — made by the embed, which hands the same
 * board to the faces under it, so what a face says (the way back after an
 * act, FR-153) is drawn here.
 */
export function FrameNotices({ rootRef, board, onReport, where }: { readonly rootRef: { readonly current: HTMLElement | null }; readonly board: NoticeBoard; readonly onReport?: FrameOptions["onReport"]; readonly where: () => Pick<NoticeReport, "place" | "record"> }) {
  const anchor = useCallback(() => rootRef.current?.querySelector<HTMLElement>("[data-embed-content]") ?? rootRef.current, [rootRef]);
  // The host's Report this (FR-237), asking where the reader is when it is pressed.
  const spot = useRef(where);
  spot.current = where;
  const report = useMemo<NoticeReporting | undefined>(() => (onReport ? { tell: onReport, where: () => spot.current() } : undefined), [onReport]);
  return <Notices board={board} anchor={anchor} report={report} />;
}

/**
 * WHERE A REPORT SAYS THE ROUTED FACE'S READER IS (FR-237): the place a
 * path names — `/places/<as>` as its slug, `/<kind's slug>/<id>` as the
 * slug and the record, `/problems` and the rest as their first word, `/`
 * as `home` — with its search and fragment left off.
 */
export function placeOfPath(path: string): Pick<NoticeReport, "place" | "record"> {
  const parts = path.split(/[?#]/)[0]!.split("/").filter(Boolean).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
  if (parts.length === 0) return { place: "home" };
  if (parts[0] === "places") return { place: parts[1] ?? "places" };
  return { place: parts[0]!, ...(parts[1] !== undefined ? { record: parts[1] } : {}) };
}

/** What the provider under every face is handed from the options, beside the store and the views. */
export function providerProps<S extends AnySchema>(props: FrameOptions<S>, presence: PresenceChannel | undefined, brand: Brand | undefined) {
  /* Each as given: the provider takes an unsaid one as its own default. */
  return {
    brand,
    locale: props.locale,
    timeZone: props.timeZone,
    principal: props.principal,

    /* The seats, so every surface under the provider names a seat as it was offered (W-114). */
    seats: props.seats,
    presence,
    typing: props.remote?.typing,
    people: props.people,
    memory: props.memory,
    presenceTtlMs: props.presenceTtlMs,
    onKeepLens: props.onKeepLens,
    onProposeChange: props.onProposeChange,
    composeChange: props.composeChange,
    onDraftChange: props.onDraftChange,
    displayOptions: props.displayOptions,
    ai: props.ai,
    files: props.files,
    viewerState: props.viewerState,
    reel: props.reel,
    forms: props.forms,
    assetsAt: props.assetsAt,
    resolveApp: props.resolveApp,
    history: props.history,
    linkedRecords: props.linkedRecords,
    subscriptions: props.subscriptions,
    dismissals: props.dismissals,
    whileAway: props.whileAway,
    notifications: props.notifications,
    onNotificationsSeen: props.onNotificationsSeen,
    workflowRuns: props.workflowRuns,
    keptViews: props.keptViews,
    onExport: props.onExport,
    signIn: props.signIn,
    menuSections: props.menuSections,
    menuItems: props.menuItems,
    /* The app, so the seat's tools and a host's turn describe its places (`describe_place`), and its
       reader settings: the reader's own text size and motion, on somebody else's page too. */
    app: props.app,
  };
}

/**
 * THE FRAME'S ROOT, as every face draws it: its own stacking context, so
 * every layer inside it is ordered inside it and never over the host's
 * page, and the face's box at the height asked for. Where the one face
 * stands against the window (`sceneUnderPages` under address routing,
 * FR-239) the page is in the window's flow and the window scrolls it, so
 * the root is at least that height, as tall as its page, and clips
 * nothing. Where it is held to the box (`oneFace: "box"`) the root is the
 * containing block of every layer of the face — the bar's slot, the page,
 * the city, the boards, the level control — so each is placed from the
 * box's corner and clipped to it, and none is drawn over the host's page.
 */
export function rootStyle(height: number | string, auto: boolean, oneFace: false | "window" | "box", hostTop?: number): CSSProperties {
  if (oneFace === "window") {
    // The host's strip above the bar (`hostTop`), said where the one face reads it.
    const room = hostTop !== undefined && Number.isFinite(hostTop) ? { ["--graview-host-top" as string]: `${Math.max(0, hostTop)}px` } : {};
    return { position: "relative", isolation: "isolate", minHeight: auto ? 0 : height, display: "flex", flexDirection: "column", borderRadius: "var(--graview-radius, 12px)", ...room };
  }
  if (oneFace === "box") return { position: "relative", isolation: "isolate", contain: "layout paint", overflow: "clip", height: auto ? AUTO_SCENE_HEIGHT : height, minHeight: auto ? 0 : 320, display: "flex", flexDirection: "column", borderRadius: "var(--graview-radius, 12px)" };
  return { position: "relative", isolation: "isolate", height, minHeight: auto ? 0 : 320, display: "flex", flexDirection: "column", overflow: "hidden", borderRadius: "var(--graview-radius, 12px)" };
}

/**
 * THE BAR WHERE THE FACE KEEPS IT: in the one face's slot, fixed at the
 * window's top — the box's, where the face is held to one — over the page and the city (FR-239), once the face has drawn
 * it; in the frame's flow until then, and on every other face.
 *
 * ONE BAR ACROSS THE MOVE. The one face's part is fetched after the page
 * first draws, and is fetched again when it suspends, so the slot comes and
 * goes under a bar already in use. The bar is drawn into one element the
 * frame owns, and that element is what moves — into the slot and back to
 * its place in the frame's flow — so the bar is never drawn again: the
 * keyboard stays where it was, and a word typed in Find or an open menu is
 * kept. Where the browser can move a node without taking it out of the
 * page (`moveBefore`) it does; elsewhere the keyboard is put back.
 */
export function InBarSlot({ oneFace, slot, children }: { readonly oneFace: boolean; readonly slot: HTMLElement | null; readonly children: ReactNode }) {
  const [host] = useState(() => (typeof document === "undefined" ? null : barHost()));
  const where = useRef<HTMLElement | null>(null);
  const toSlot = useRef(slot);
  toSlot.current = slot;
  const place = useCallback(
    (el: HTMLDivElement | null) => {
      where.current = el;
      if (el && host) moveInto(toSlot.current ?? el, host);
    },
    [host],
  );
  useLayoutEffect(() => {
    const to = slot ?? where.current;
    if (to && host) moveInto(to, host);
  }, [slot, host]);
  // Off, the bar is drawn in the frame's flow: no empty holder is left in the slot.
  useLayoutEffect(() => {
    if (!oneFace) host?.remove();
  }, [oneFace, host]);
  useEffect(() => () => host?.remove(), [host]);
  if (!oneFace || !host) return <>{children}</>;
  return (
    <>
      <div ref={place} data-graview-bar-place="" style={{ display: "contents" }} />
      {createPortal(children, host)}
    </>
  );
}

/** The element the one face's bar is drawn into: no box of its own. */
function barHost(): HTMLElement {
  const host = document.createElement("div");
  host.setAttribute("data-graview-bar-host", "");
  host.style.display = "contents";
  return host;
}

/** `host` to the end of `to`, the keyboard kept on what had it inside, and what stood open in the top layer under it. */
function moveInto(to: HTMLElement, host: HTMLElement): void {
  if (host.parentNode === to) return;
  const active = document.activeElement;
  const held = active instanceof HTMLElement && host.contains(active) ? active : null;
  const keeping = to as HTMLElement & { moveBefore?: (node: Node, child: Node | null) => void };
  // The one menu or the inbox open on the bar stands open after it, before the keyboard goes back into it.
  keepTopLayerAcross(host, () => {
    if (typeof keeping.moveBefore === "function" && host.isConnected && to.isConnected) {
      try {
        keeping.moveBefore(host, null);
      } catch {
        to.appendChild(host);
      }
    } else to.appendChild(host);
  });
  if (held && held.isConnected && document.activeElement !== held) held.focus({ preventScroll: true });
}

/**
 * THE ONE APP BAR (FR-131), as every face of the embed draws it: the app's
 * mark and name — the heading, the way home — the switch between the scene
 * and the pages (FR-137), the place you are on (FR-138) — on the scene,
 * what it shows (FR-144) — or the places themselves where they fit (FR-145), then
 * Find (the face under the bar puts its own box there), the standing and
 * the person, whose menu holds the seats, the host's own actions and, for
 * the seat that keeps the app, the ways into it.
 */
export function FrameBar({
  name,
  heading,
  faces,
  at,
  without,
  home,
  reach,
  standing,
  appItems,
  hostItems,
  barActions,
  menu,
  schemeChoice,
  share,
  status,
  keeping,
  onFind,
  named = true,
  history = true,
}: {
  readonly name: string;
  /** Whether the bar draws the app's mark and name (`EmbedBar.name`). */
  readonly named?: boolean;
  /** Whether the one menu offers History (`EmbedBar.history`). */
  readonly history?: boolean;
  readonly heading: 1 | 2 | 3 | 4 | 5 | 6 | false;
  /** The switch between the scene and the pages (FR-137); none where only the pages are drawn. */
  readonly faces?: BarFaces | undefined;
  /** Where the routed face is; null while the scene is drawn. */
  readonly at: string | null;
  /** What the app's own shell goes without (`ShellOptions`): with `"places"`, its rail names them and the bar names none. */
  readonly without?: ReadonlySet<string> | undefined;
  readonly home: { readonly href?: string | undefined; readonly go: () => void; readonly current: boolean };
  readonly reach: BarGo;
  readonly standing: string;
  /** The face's own rows for This app, after the scene and the pages (the host's support chat where it says `at: "app"`). */
  readonly appItems?: readonly BarMenuItem[] | undefined;
  /** The face's own rows for the host's part, its last (the host's support chat). */
  readonly hostItems?: readonly BarMenuItem[] | undefined;
  /** The host's buttons on the bar (FR-227). */
  readonly barActions?: readonly BarAction[] | undefined;
  /** The one menu as the host fills it (Graview HQ feature:f-one-menu-top-right). */
  readonly menu?: BarMenu | undefined;
  /** The scheme the one menu offers (Roadmap f-scheme-choice-mount). */
  readonly schemeChoice?: BarScheme | undefined;
  /** The host's Share beside the people (Roadmap f-app-bar-calm). */
  readonly share?: BarShare | undefined;
  /** The host's status beside its tools (Roadmap f-bar-status-item). */
  readonly status?: BarStatus | undefined;
  /** The ways into the app, for the seat that keeps it. */
  readonly keeping?: ReactNode;
  readonly onFind: (find: BarFind | null) => void;
}) {
  const { brand, store, principal, views, app } = useGraview();
  // Drawn again as the graph changes: a kind's first record brings it back to the row (`barPlaces`).
  useGraph();
  const places = without?.has("places") ? [] : barPlaces({ store, principal, views, app });
  // On the scene, what it can show, from the view it holds (FR-144).
  const scene = useScenePlaces();
  return (
    <AppBar
      brand={brand}
      name={name}
      named={named}
      history={history}
      description={brand?.subtitle}
      heading={heading}
      faces={faces}
      home={home}
      places={places}
      current={at === null ? null : barPlaceAt(places, at)}
      reach={reach}
      onFind={onFind}
      // A design that goes without Find keeps no room for one, before the pages chunk can say so (Graview HQ feature:f-bar-search-corner-cases).
      find={!(at !== null && without?.has("find"))}
      {...(faces || at === null ? { scenePlaces: scene } : {})}
      {...(barActions ? { actions: barActions } : {})}
      {...(menu ? { menu } : {})}
      {...(appItems ? { appItems } : {})}
      {...(hostItems ? { hostItems } : {})}
      {...(keeping ? { keeping } : {})}
      {...(schemeChoice ? { scheme: schemeChoice } : {})}
      {...(share ? { share } : {})}
      {...(status ? { status } : {})}
      tools={<Standing clean={standing} />}
    />
  );
}

/** WHAT A HOST SETS ON THE BAR AFTER MOUNTING (Roadmap f-app-bar-calm): its one menu, its Share, its status, the scheme choice and its notifications. */
export interface HostBar {
  readonly menu?: BarMenu | undefined;
  readonly share?: BarShare | undefined;
  readonly status?: BarStatus | undefined;
  readonly schemeChoice?: BarScheme | undefined;
  readonly notifications?: readonly HostNotification[] | undefined;
}

/** What the host gave on the bar when it mounted. */
export const hostBarOf = (options: Pick<FrameOptions, "menu" | "share" | "status" | "schemeChoice" | "notifications">): HostBar => ({ menu: options.menu, share: options.share, status: options.status, schemeChoice: options.schemeChoice, notifications: options.notifications });

/**
 * The bar's host settings as the frame's props. Every one is said, an unset
 * one as undefined: these are spread over the options the host mounted with,
 * so one left out would leave the mounted value standing, and a host's
 * `setSchemeChoice(undefined)` (or `setShare`, `setStatus`, …) could not take
 * back what it handed at mount.
 */
export function hostBarProps(bar: HostBar): Pick<FrameOptions, "menu" | "share" | "status" | "schemeChoice" | "notifications"> {
  return { menu: bar.menu, share: bar.share, status: bar.status, schemeChoice: bar.schemeChoice, notifications: bar.notifications };
}

/** The level a page's own title is said at: one below the app's name on the bar, or 2 when the host's own heading says the name (FR-131). */
export const titleBelow = (heading: 1 | 2 | 3 | 4 | 5 | 6 | false): 2 | 3 | 4 | 5 | 6 => (heading === false ? 2 : (Math.min(heading + 1, 6) as 2 | 3 | 4 | 5 | 6));

/**
 * THE PLACE THE ROUTED FACE IS ON, and the way to send it elsewhere (FR-131):
 * the bar is drawn above the face, outside its router, so the router says
 * where it is as it moves, and takes the bar's presses.
 */
export function useSteering(initial: string) {
  const [at, setAt] = useState(initial);
  const go = useRef<((path: string) => void) | undefined>(undefined);
  const pending = useRef<string | undefined>(undefined);
  const steering = useMemo(() => ({ go, at: setAt, pending }), []);
  /*
   * Sends the routed face to a path, or, while it is still arriving (FR-140:
   * fetched as it is first drawn), keeps the path for it to go to as it does.
   */
  const steer = useCallback((path: string) => {
    if (go.current) {
      go.current(path);
      return;
    }
    pending.current = path;
    setAt(path);
  }, []);
  return { at, setAt, steering, steer };
}

/** An error as a host may keep it: its class, and nothing it says. */
export function errorClass(error: unknown): EmbedError {
  const name = typeof error === "object" && error !== null ? (error as { name?: unknown }).name : undefined;
  return { name: typeof name === "string" && name.length > 0 ? name : typeof error === "object" ? "Error" : typeof error };
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** The report every boundary under the embed tells, as the host's `onError` with the face it was in. */
export function useErrorReport(onError: FrameOptions["onError"], face: EmbedFace): ErrorReport {
  const latest = useRef({ onError, face });
  latest.current = { onError, face };
  return useCallback<ErrorReport>((error, where) => latest.current.onError?.(errorClass(error), { module: where.module, face: latest.current.face }), []);
}

/**
 * `onReady`, once: from the first render to the moment the first face is
 * drawn. The returned function is called as a face draws; only its first
 * call tells the host. A face is fetched as it is first drawn (FR-57), so
 * the frame's own first commit is not the app on the page.
 */
export function useReady(onReady: FrameOptions["onReady"], face: EmbedFace): (drawn: EmbedFace) => void {
  const start = useRef<number | null>(null);
  if (start.current === null) start.current = now();
  const latest = useRef({ onReady, face });
  latest.current = { onReady, face };
  const fired = useRef(false);
  return useCallback((drawn: EmbedFace) => {
    if (fired.current) return;
    fired.current = true;
    latest.current.onReady?.({ ms: Math.max(0, now() - (start.current ?? now())), face: drawn });
  }, []);
}

interface FaceBoundaryProps {
  /** The framework module this part of the embed is drawn by. */
  readonly module: string;
  readonly report: ErrorReport;
  /** Whether the fallback stands in for the face's content (measured for height) or for a part of the bar. */
  readonly content?: boolean;
  readonly children: ReactNode;
}

/**
 * A PART THAT THROWS STAYS A PART (FR-24). Each face, the bar and the
 * studio's place on it draw behind one of these: what threw says it could
 * not draw, in the framework's words rather than the error's, and offers
 * to try again; everything around it keeps working.
 */
export class FaceBoundary extends Component<FaceBoundaryProps, { readonly failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // The console, for whoever fixes it; the host, told only the class.
    console.error(`[graview] ${this.props.module} threw while rendering`, error, info.componentStack);
    this.props.report(error, { module: this.props.module });
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        data-graview-face-error={this.props.module}
        {...(this.props.content ? { "data-embed-content": "" } : {})}
        style={
          this.props.content
            ? { flex: "1 1 auto", display: "grid", alignContent: "center", justifyItems: "center", gap: 8, padding: 24, background: "var(--graview-ground)", color: "var(--graview-ink)", fontSize: "0.9375rem" }
            : { display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.8125rem", color: "var(--graview-ink-muted)" }
        }
      >
        <span>{this.props.content ? "This part of the app could not draw." : "Could not draw."}</span>
        <button type="button" onClick={() => this.setState({ failed: false })} style={{ padding: "3px 11px", fontSize: "0.8125rem" }}>
          Try again
        </button>
      </div>
    );
  }
}
