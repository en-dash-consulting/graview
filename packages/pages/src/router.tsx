import { holdsBack, numberAsRead, pluralLabel, whenFilled, type AnySchema, type Principal, type SiteDeclaration, type Store } from "@graview/core";
import { countSeen } from "@graview/core/count";
import { askerOfReader, readsSharedTalk, talkSeenOf } from "./asker-of-reader.js";
import { BrowserRouter, HashRouter, Link, MemoryRouter, Navigate, Route, Routes } from "react-router";
import { HOME_SLUG, listSeenBy, openingOf, OVERVIEW_PATH, OVERVIEW_SLUG, roleSeatKey, sayIn, viewsSeenBy } from "@graview/core";
import { narrowedPath } from "@graview/core/navigate";
import { revealSection } from "./section.js";
import { HereInAddress, VIEW_HERE } from "./view-here.js";
import { pluralSlug } from "./registry.js";
import { Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { HrefOfContext } from "./href-of.js";
import { aggregateId } from "@graview/layout/view";
import { aheadOf, afterFirstDraw, GoToContext, GraviewProvider, lazyPart, hasLanded, HostAssetsContext, HostFilesContext, HostFormsContext, HostReelContext, HostViewerStateContext, markLanded, useHostViewerState, useKeptDrawings, useHostForms, useHostReel, PlaybackContext, useGraviewIfAny, useOwnPlayback, useTheKeyboardLandsSomewhere, useTheWatchKnowsWhatIsUnseen, type FieldTyping, type GoTo, type GoToAlso, type GoToTarget, type GraviewContextValue, type Playback } from "@graview/react/provider";
import { PageQuickAsk } from "./quick-ask.js";
/* A view the seat drew, as a page: fetched when one is first shown here. */
const DraftPage = lazyPart(() => import("./page-draft.js").then((module) => ({ default: module.DraftPage })));
import { FaceControlsRoot } from "./face-controls.js";
import { PagesContextMenu } from "./context-menu.js";
import { DefaultHomePage, DefaultListPage, DefaultMapPage, DefaultPlacePage, DefaultPlacesPage, DefaultProblemsPage, DefaultRecordPage, DefaultSearchPage, DefaultShell, onTheOneFace, type PageContext } from "./pages.js";
import { pathOfPlace, placesOf } from "./page-places.js";
import { JobPage } from "./page-jobs.js";
import { createPageRegistry, kindOfSlug, type PageRegistry } from "./registry.js";
import { isVisitorRegistry, siteFaceOf, visitorContext, visitorRegistry } from "./site-face.js";
import { useHref, useLocation, useNavigate, useNavigationType, useParams } from "react-router";
// The page over the Scene's own city is fetched only on the one face (`onTheOneFace`), after the page's first draw: a face that is the routed face alone draws none of it.
import { OneFaceComing, OneFaceContext, useOneFace, useOneFaceComing, type OneFace } from "./one-place-control.js";
import { createPortal } from "react-dom";
import { heldHost, HeldHere } from "./held-element.js";
const OnePlace = lazyPart(() => import("./one-place.js").then((module) => ({ default: module.OnePlace })), { under: true });
// A room, the rooms, a record's thread and the support panel (Graview HQ feature:f-chat-rooms, f-support-chat): fetched when one is first drawn.
const RoomPage = lazyPart(() => import("./chat.js").then((module) => ({ default: module.RoomPage })));
const RoomsPage = lazyPart(() => import("./chat.js").then((module) => ({ default: module.RoomsPage })));
const ConversationsPage = lazyPart(() => import("./chat.js").then((module) => ({ default: module.ConversationsPage })));
const RecordThreads = lazyPart(() => import("./chat.js").then((module) => ({ default: module.RecordThreads })), { under: true });
const SupportPanel = lazyPart(() => import("./support-panel.js").then((module) => ({ default: module.SupportPanel })), { under: true });
// The docked Talk panel (Graview HQ feature:f-talk-to-the-app): fetched when it is first opened, never on a page's first load.
const TalkPanel = lazyPart(() => import("./talk-panel.js").then((module) => ({ default: module.TalkPanel })), { under: true });
// And the light it casts on the Map, in the panel's chunk: fetched with it, kept once it is put away.
const TalkLight = lazyPart(() => import("./talk-panel.js").then((module) => ({ default: module.TalkLight })), { under: true });
import { createTalkDock, talkOffered, TalkBadgeLook, TalkDockContext, useTalkState, type TalkDock } from "./talk-door.js";
import { keepRecentFriction, roomsOn, servedAsker, talkOn, threadRoomsFor, whenSupportOpened } from "@graview/core";
type HostNotificationLike = NonNullable<GraviewContextValue<AnySchema>["notifications"]>[number];
import { roomReadsFor, useRoomReads } from "./room-reads.js";
import { SupportHereContext, supportRowLabel, supportThreadOf, useSupportThread, type SupportHere } from "./support-door.js";
import { appKeyOf, BarFindContext, EVERY_AI_CHUNK, FirstLookDoor, HeadingsUnder, lendAiChunks, PastBar, registerReaderLenses, SpecLinks, type BarFind, type FirstLook } from "@graview/primitives/pages";

/** Who reads the face when the host names nobody. */
const ANYONE = { kind: "human" } as const;
import { OwnBarFind } from "./page-shell.js";
import { recordPath } from "./registry.js";
import { PlaceHereContext, type PlaceHereRoot } from "./place-here.js";

/**
 * A LIST CUT SHORT SAYS WHERE THE REST IS. A list of cards is never a box
 * to scroll inside: it shows its `limit`, and "See all 96 features" goes to
 * the kind's list — said so when it listed every record of the kind, else
 * how many more there are and the way to the kind's list.
 */
function SeeAll<S extends AnySchema>({ list, store }: { readonly list: { readonly members: readonly { readonly kind: string }[]; readonly total: number }; readonly store: Store<S> }) {
  const kinds = new Set(list.members.map((node) => node.kind));
  const more = list.total - list.members.length;
  const kind = kinds.size === 1 ? [...kinds][0]! : undefined;
  if (!kind) return <p className="graview-spec-text graview-spec-more">{`and ${more} more`}</p>;
  const plural = pluralLabel(store.schema, kind).toLowerCase();
  return (
    <p className="graview-spec-text graview-spec-more">
      {/* Its count a figure in the page's locale (the ninth walk, W-198). */}
      <Link to={`/${pluralSlug(store.schema, kind)}`} className="graview-spec-link graview-spec-see-all" data-testid="see-all">
        {((seen) => seen.exact && list.total === seen.count)(countSeen(store, undefined, { kind })) ? `See all ${numberAsRead(list.total)} ${plural}` : `${numberAsRead(more)} more · all ${plural}`}
      </Link>
    </p>
  );
}

/**
 * WHERE A LISTED RECORD LEADS ON THIS FACE (FR-81, FR-82): a list block in a
 * home, a lens, a card or a row draws each record as a link, and here a
 * link is the record's own address, followed by the router.
 */
function RecordLinks<S extends AnySchema>({ context, children }: { readonly context: PageContext<S>; readonly children: ReactNode }) {
  const navigate = useNavigate();
  const schema = context.store.schema;
  /*
   * THE ADDRESS CARRIES THE BASE (FR-189): this is an `<a href>`, not a
   * `<Link>`, so the router's basename (`/a/<app>`) is joined on here — a
   * card's link under a base that dropped it went outside the app in a new
   * tab, and the menu read it as a link somewhere else.
   */
  const base = useHref("/").replace(/\/$/, "");
  const value = useMemo(
    () => ({
      href: (node: { readonly id: string; readonly kind: string }) => `${base}${recordPath(schema, node.kind, node.id)}`,
      go: (node: { readonly id: string; readonly kind: string }) => navigate(recordPath(schema, node.kind, node.id)),
      more: (list: { readonly members: readonly { readonly id: string; readonly kind: string }[]; readonly total: number }) => <SeeAll list={list} store={context.store} />,
    }),
    [base, schema, navigate, context.store],
  );
  // A view's own headlines are said under the page's title, which is said under the app's name (FR-131).
  return (
    <SpecLinks.Provider value={value}>
      <HeadingsUnder.Provider value={(context.titleLevel ?? (context.framed && !context.barAbove ? 1 : 2)) - 1}>{children}</HeadingsUnder.Provider>
    </SpecLinks.Provider>
  );
}

/**
 * The routed face, assembled: `/` home, `/:plural` a list per kind,
 * `/:plural/:id` a record per node, `/problems` the standing. Routes derive
 * from the schema; the registry overrides components per cell; the shell is
 * itself a registration. One store underneath — the two faces are one
 * application because the ids are.
 */

export type PageComponent<S extends AnySchema> = ComponentType<{ context: PageContext<S> }>;

export interface PagesAppProps<S extends AnySchema> {
  /**
   * The store, seat and the rest this face draws. Chat follows the store
   * (Graview HQ feature:f-host-turns-chat-off): opened with `chat: false`
   * (`StoreOptions.chat`), it has no act that posts a message, and
   * this face routes and offers no room, thread, Conversations or talk on
   * the city or the bell (`chatOn`). A support chat (`context.support`) is
   * the host's own, offered while it is given.
   */
  readonly context: PageContext<S>;
  readonly registry?: PageRegistry<S, PageComponent<S>>;
  /** Mount path when the scene owns "/" — e.g. "/pages". */
  readonly basename?: string;
  /**
   * For tests and SSR: render at a fixed address with no real history.
   *
   * BASENAME-RELATIVE, like every `to` on this face. Given `basename`, the
   * router is mounted at it and this path is joined on — so what a test
   * renders is what a browser renders.
   */
  readonly initialPath?: string;
  /**
   * THE ROUTE IN THE FRAGMENT (Graview HQ feature:f-embed-hash-routing):
   * the face reads and writes its path after the `#` — `page.html#/tasks/t1`
   * — so a page served as one file, from `file:` or any address, is linked,
   * reloaded and gone Back through without a server answering each path.
   * Its links carry `#/…`. Read where `initialPath` is not given.
   */
  readonly hash?: boolean;
  /**
   * TOLD WHERE THE FACE WENT (FR-106): the path, basename-relative with its
   * search and the section it went to (`#shipping-soon`), each time it
   * changes after arrival — and how, `"push"`,
   * `"replace"` or `"pop"` — so a host that keeps its own history can.
   */
  readonly onNavigate?: (path: string, how: NavigationHow) => void;
  /**
   * WHERE THE HOST NOW SENDS IT (FR-106): basename-relative, like
   * `initialPath`. The face goes there whenever this changes — a host that
   * keeps its own history hands back the path its own Back arrived at.
   */
  readonly path?: string;
  /**
   * A BAR ABOVE THE FACE, OUTSIDE ITS ROUTER (FR-131): told where the face
   * is each time it moves — on arrival too — and handed the way to send it
   * somewhere, for its tabs.
   */
  readonly steering?: PagesSteering;
  /**
   * A FIRST LOOK, ONCE, when this face owns the page: hints beside the
   * app's own controls on its bar — as the whole-page Shell's `firstLook`,
   * remembered for the same app, so a person who saw it on the scene is not
   * shown it again here. Off unless given.
   */
  readonly firstLook?: FirstLook;
  /**
   * THE ADDRESS A VIEW'S LINK CARRIES, where this face's own is not the
   * page's: given a path of this face (basename-relative, with its search
   * and section), the address the host's page answers for it — or
   * `undefined` for none. `false`: no address at all, so a worker view's
   * `<a data-record>` is a link by its role and the keyboard, as on the
   * scene. By default the face's own, its base and the path — right when
   * the face owns the address bar, and a page that may not exist when it
   * is drawn in somebody else's (an embed's memory routing).
   */
  readonly hrefOf?: ((path: string) => string | undefined) | false;
  /**
   * TYPING TOGETHER, WITH NO EMBED AROUND THE PAGES (Roadmap f-collab-text):
   * a served store's `remote.typing(node, field)` — `openRemote`'s own —
   * handed to the provider under the routes (`context.views` puts one
   * there), so a field the declaration types together is edited live, each
   * keystroke sent as it is typed and others' carets drawn when
   * `context.presence` says who is here. Before `context.typing`; unsaid,
   * a provider's above the pages, else every field is written whole.
   */
  readonly typing?: (node: string, field: string) => Promise<FieldTyping>;
  /**
   * A SITE (Graview HQ feature:f-site-starter-and-site-mode): visitors are
   * drawn the design alone — no bar, Find, way back or trail, the city,
   * quick ask, seat and studio left out — and members the app as it always
   * was. Read from the declaration's `pages.site` unless handed here;
   * `false` draws everybody the app's face whatever it declares. The theme's
   * stylesheet is the host's to leave off a visitor's page:
   * `siteFaceFor(app.pages, principal).themed` says whether.
   */
  readonly site?: SiteDeclaration | false;
}

/** What a bar drawn outside the router holds of it: where the face is, and the way to move it. */
export interface PagesSteering {
  /** Set by the face to its own way of going to a path, basename-relative; none while no face is listening. */
  readonly go: { current: ((path: string) => void) | undefined };
  /** Told the path, basename-relative with its search, each time the face moves. */
  readonly at: (path: string) => void;
  /**
   * A path the bar was asked for before the face was listening (FR-140):
   * the face goes there as it arrives.
   */
  readonly pending?: { current: string | undefined };
}

/**
 * Says where the face is to a bar above it, and takes its presses.
 *
 * THE PLACE LIST IS READY WHEN IT OPENS (FR-140). The bar can be pressed
 * before this face is listening — Pages pressed, the list opened and an
 * entry chosen while the face is still being fetched — so a path asked for
 * meanwhile waits in `pending` and is gone to as the face arrives; and a
 * face that leaves takes its way of going with it, so a pick is never
 * handed to a router that is gone.
 */
function Steered({ steering }: { readonly steering: PagesSteering }) {
  const location = useLocation();
  const navigate = useNavigate();
  const here = `${location.pathname}${location.search}`;
  useLayoutEffect(() => steering.at(here), [here, steering]);
  /*
   * The way of going is handed over once this face is on the page, never
   * while it renders: a render the face's fetch suspends is never
   * committed, and a router that was never committed ignores a navigation —
   * the pick was handed to it and lost.
   */
  useLayoutEffect(() => {
    const go = (path: string) => {
      if (path !== here) navigate(path);
    };
    steering.go.current = go;
    const asked = steering.pending?.current;
    if (asked !== undefined) {
      steering.pending!.current = undefined;
      go(asked);
    }
    return () => {
      if (steering.go.current === go) steering.go.current = undefined;
    };
  }, [here, navigate, steering]);
  return null;
}

/**
 * WHERE THE READER IS, SAID TO THE OTHERS FROM THIS FACE (FR-155). The
 * page is said as the stop it is on the scene — a record, its kind's
 * group, a picture, the overview — so another reader's bar says where
 * this one is in the declaration's words, on either face, and a figure on
 * the scene stands there. A page with no place on the scene (the home,
 * Find, the problems) says none. Handed back to the scene when the face goes.
 */
function SaysWhere<S extends AnySchema>({ context, to }: { readonly context: PageContext<S>; readonly to: GraviewContextValue<AnySchema> | null }) {
  const { pathname } = useLocation();
  const nearest = useGraviewIfAny();
  // The provider above the face first: the one below says nothing of its own there (`PagesApp`).
  const say = (to ?? nearest)?.sayWhere;
  const stop = stopOfPage(context, pathname);
  useEffect(() => {
    say?.(stop);
    return () => say?.(null);
  }, [say, stop]);
  return null;
}

/** A page's stop on the scene, as a fragment: `#` for a page that has none. */
function stopOfPage<S extends AnySchema>(context: PageContext<S>, pathname: string): string {
  const [first = "", second, more] = pathname.split("/").filter(Boolean).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch {
      return part;
    }
  });
  if (more !== undefined) return "#";
  if (first === "places" && second !== undefined) {
    if (second === OVERVIEW_SLUG) return "#overview=1";
    const place = context.views?.places().find((one) => one.as === second);
    return place ? `#focus=${encodeURIComponent(aggregateId(place.kind))}&view=${encodeURIComponent(place.as)}` : "#";
  }
  const kind = kindOfSlug(context.store.schema, first);
  return kind ? `#focus=${encodeURIComponent(second ?? aggregateId(kind))}` : "#";
}

/** How the face arrived where it is: a new entry, a replaced one, or Back and Forward. */
export type NavigationHow = "push" | "replace" | "pop";

/**
 * Says where the face went to a host that asked, and goes where the host
 * sends it. Inside the router, whichever router it is.
 */
function Reported({ onNavigate, path }: { readonly onNavigate: PagesAppProps<AnySchema>["onNavigate"]; readonly path: string | undefined }) {
  const location = useLocation();
  const type = useNavigationType();
  const navigate = useNavigate();
  // A section the face went to (`#shipping-soon`) is part of where it is, so a host that keeps the address can share it.
  const section = location.hash && !location.hash.includes("=") ? location.hash : "";
  const here = `${location.pathname}${location.search}${section}`;
  const told = useRef(onNavigate);
  told.current = onNavigate;
  // The address the face arrived at is no navigation, so it is not reported.
  const last = useRef<string | null>(null);
  useEffect(() => {
    const was = last.current;
    last.current = here;
    if (was === null) return;
    // The router tidying the entry it arrived on is no step: the same address, replaced or popped, is not said.
    if (here === was && type !== "PUSH") return;
    told.current?.(here, type === "POP" ? "pop" : type === "REPLACE" ? "replace" : "push");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);
  const asked = useRef(path);
  useEffect(() => {
    if (path === undefined || path === asked.current) return;
    asked.current = path;
    // Said as the host's: a box whose own address comes back so knows it as its own (PageFind).
    if (path !== here) navigate(path, { state: { handedBack: true } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
  return null;
}

function KindSwitch<S extends AnySchema>({
  context,
  registry,
  page,
}: {
  context: PageContext<S>;
  registry: PageRegistry<S, PageComponent<S>> | undefined;
  page: "list" | "record";
}) {
  const params = useParams();
  const kind = kindOfSlug(context.store.schema, params["slug"] ?? "");
  const Fallback = page === "list" ? DefaultListPage : DefaultRecordPage;
  // A product's own list page is not drawn for a seat its kind's list is not said for (Graview HQ feature:f-kind-list-roles): the default says there is no such list.
  const Registered = kind && (page === "record" || listSeenBy(context.views?.items?.(), kind, context.principal)) ? registry?.lookup(kind, page) : undefined;
  const Component = (Registered ?? Fallback) as PageComponent<S>;
  // A record of a kind a room is about has its thread under its page, whoever designed the page (Graview HQ feature:f-chat-rooms).
  // And a record something is said about in one of the framework's own rooms (an ask of the inline AI): read there too (Graview HQ feature:f-conversations-in-the-graph).
  // Neither, where the host turned chat off (Graview HQ feature:f-host-turns-chat-off).
  const rooms = roomsOn(context.store);
  const id = page === "record" && talkOn(context.store) ? decodeURIComponent(params["id"] ?? "") : undefined;
  // With Talk offered, every record's page lists the threads that touched it (Graview HQ feature:f-talk-to-the-app).
  const threaded = id !== undefined && kind !== undefined && (threadRoomsFor(rooms, kind).length > 0 || talkOffered(context.store as never) || (talkSeenOf(context.store as never, context.principal) as readonly { readonly about?: string; readonly room?: string; readonly asker?: string; readonly shared?: string }[]).some((one) => one.about === id && (!one.room?.startsWith("~") || readsSharedTalk(one.shared, context.principal) || (one.asker !== undefined && servedAsker(one.asker) === askerOfReader(context.principal)))));
  const node = threaded ? context.store.graph.getNode(id) : undefined;
  // A record's page asks for its own long text first, ahead of the rest (Graview HQ feature:f-page-keeps-its-copy).
  const shownId = page === "record" ? decodeURIComponent(params["id"] ?? "") : undefined;
  useEffect(() => {
    if (shownId !== undefined && holdsBack(context.store, [shownId])) void whenFilled(context.store, [shownId]);
  }, [context.store, shownId]);
  return (
    <>
      <Component context={context} />
      {node ? (
        <Suspense fallback={null}>
          <RecordThreads context={context as unknown as PageContext<AnySchema>} record={{ id: node.id, kind: node.kind as string }} />
        </Suspense>
      ) : null}
    </>
  );
}

/*
 * A NEW PAGE OPENS AT ITS TOP.
 *
 * The router keeps the document where it was: press a card at the foot of
 * the gallery and the picture's page opened already scrolled to its own
 * foot, with the heading somewhere above the window. A browser resets the
 * scroll on a full navigation and this face never had one, which the
 * readme-shaped home was short enough to hide.
 *
 * Reset on a NEW address only: Back and Forward are left to the browser,
 * which restores the position it recorded for that entry, and a change of
 * search alone — the list page writes `?q=` as you type — is an adjustment
 * of the page you are on, not a page. What scrolls is whatever holds the
 * face: the window when it owns the document, the nearest ancestor that
 * scrolls when it is inside an embed's frame or a shell's own region — so
 * a host page with three embeds is never yanked to the top of one of them.
 */
/**
 * The routed face's root: the rule that the keyboard always lands
 * somewhere, and the controls the face offers whichever shell draws it —
 * Find and the way back (face-controls.tsx).
 */
function FaceRoot<S extends AnySchema>({
  context,
  registry,
  children,
}: {
  readonly context: PageContext<S>;
  readonly registry: PageRegistry<S, PageComponent<S>> | undefined;
  readonly children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  useTheKeyboardLandsSomewhere(root);
  /* A custom page is fetched as a person comes to its link, once this page has drawn (view-ahead.ts). */
  const viewerState = useHostViewerState();
  const kept = useKeptDrawings();
  const asked = useRef({ context, registry, viewerState, kept });
  asked.current = { context, registry, viewerState, kept };
  const base = useHref("/").replace(/\/$/, "");
  useEffect(() => {
    const at = root.current;
    const views = context.views;
    /* Only where the app has a view that waits for something: a page of the framework's own pages asks for nothing more. */
    if (!at || !views || !(aheadOf(views.homeView?.()) || views.registrations().some((one) => aheadOf(one.view)))) return;
    let stop: (() => void) | undefined;
    let gone = false;
    let idle: ReturnType<typeof setTimeout> | undefined;
    /* Once the page has drawn, and after that, a moment of its own. */
    const wait = afterFirstDraw(() => (idle = setTimeout(() => void import("./view-ahead.js").then((module) => {
      /* The bar is outside this element in an embed and on the one face: its places are heard where it is. */
      if (!gone) stop = module.fetchAhead(at.closest<HTMLElement>("[data-graview-embed]") ?? (context.embedded ? at : at.ownerDocument.body), base, () => asked.current as never);
    }, () => undefined), 300)));
    return () => {
      gone = true;
      clearTimeout(idle);
      wait();
      stop?.();
    };
  }, [base, context.views, context.embedded]);
  return (
    <div ref={root} data-graview-face="pages" style={{ display: "contents" }}>
      <FaceControlsRoot context={context} registry={registry as PageRegistry<S, unknown> | undefined} root={root}>
        {/* The scene's context menu, on what a right-click, the keyboard or a resting finger lands on here. */}
        <PagesContextMenu context={context} root={root} registry={registry}>
          {children}
        </PagesContextMenu>
      </FaceControlsRoot>
    </div>
  );
}

/** Whether the keyboard is in somewhere a person types: a text field, a choice, a box that edits. */
function typingIn(active: Element | null): boolean {
  if (!(active instanceof HTMLElement)) return false;
  if (active.isContentEditable || active.tagName === "TEXTAREA" || active.tagName === "SELECT") return true;
  return active.tagName === "INPUT" && !["button", "submit", "reset", "checkbox", "radio", "image", "file", "color", "range"].includes((active as HTMLInputElement).type);
}

function ScrollReset() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  const mark = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (type === "POP") return;
    for (let at = mark.current?.parentElement; at; at = at.parentElement) {
      const { overflowY } = getComputedStyle(at);
      if ((overflowY === "auto" || overflowY === "scroll") && at.scrollHeight > at.clientHeight) {
        at.scrollTop = 0;
        return;
      }
      // A face held to a box of somebody else's page (`inBox`) scrolls only itself: the host's window stays where the reader left it.
      if (at.hasAttribute("data-graview-one-face-box")) return;
    }
    window.scrollTo(0, 0);
    // The address is the page; its search and hash are where you are on it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  /*
   * A NEW PAGE TAKES THE KEYBOARD AT ITS HEADING. Following a link removes
   * the page the link was on, and with it the keyboard, which fell to
   * <body>: Tab started again at the top of the document and a screen
   * reader said nothing about where it had arrived. Where the keyboard was
   * on the page that left, it lands on the heading of the one that came —
   * which a reader then hears — and nowhere else, so a person who was
   * typing in the search box is not moved.
   */
  // The first page is where the reader arrived, not where they went.
  const arrivedAt = useRef(pathname);
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current && pathname === arrivedAt.current) return;
    moved.current = true;
    /*
     * AND FROM A LINK THAT STAYS. A place followed from the bar left the
     * keyboard on the bar's link, which is still there: the page under it
     * changed and a screen reader said nothing at all. Only a person
     * typing — the Find box, the seat, a field — keeps the keyboard where it is.
     */
    const active = document.activeElement;
    if (typingIn(active)) return;
    // Held to a box of somebody else's page, only while the keyboard is in the box: it is never taken from the host's page.
    const box = mark.current?.closest("[data-graview-one-face-box]");
    if (box && !(active instanceof Node && box.contains(active))) return;
    const main = mark.current?.closest("main") ?? document.querySelector("main");
    const heading = mark.current?.closest("[data-graview-face]")?.querySelector<HTMLElement>("[data-graview-page-title]") ?? main?.querySelector<HTMLElement>("h1, h2") ?? null;
    const target = heading ?? main ?? null;
    if (!target) return;
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  return <span ref={mark} hidden data-graview-scroll-reset="" />;
}

/**
 * GOING SOMEWHERE, ON THIS FACE: a record is its page, a place is its
 * address under `/places/`, a kind's list is `/<plural>`. What a view that
 * is not React — a worker view (FR-93) — reaches through `useGoTo`. A list
 * or a place narrowed carries `?filter=` — the word its arranging line
 * writes — and a section `#<section>`, so the address can be shared.
 */
function GoesByAddress<S extends AnySchema>({ context, children }: { readonly context: PageContext<S>; readonly children: ReactNode }) {
  const navigate = useNavigate();
  /* The address carries the base, as a listed record's link does (RecordLinks, FR-189). */
  const base = useHref("/").replace(/\/$/, "");
  /* The host's own address for a path, where it says one; none at all where it said `false` (`PagesAppProps.hrefOf`). */
  const hostHref = useContext(HrefOfContext);
  // One face: the overview is the camera rising to the city, not another address.
  const oneFace = useOneFace();
  const face = useRef(oneFace);
  face.current = oneFace;
  /*
   * THE ONE FACE ON ITS WAY. The page is drawn before the one face's part
   * arrives (`OneFacePage`), and a view in it is wired then: its
   * `<a data-place="overview">` was given no address, and a press on it
   * before the part came went nowhere — the page had no scene to rise to and
   * no address to go to, and said nothing. Its address is the Scene's from
   * the first, and a press meanwhile rises to the city once the face is here
   * — from the page it was pressed on: a reader who has gone elsewhere since,
   * by any link, Back or Forward, is left where they went.
   */
  const coming = useRef(false);
  coming.current = useOneFaceComing();
  const { key: here } = useLocation();
  const at = useRef(here);
  at.current = here;
  /* The page a press before the face came was made on, or none. */
  const risesFrom = useRef<string | null>(null);
  useEffect(() => {
    if (risesFrom.current === null) return;
    if (risesFrom.current !== here) {
      risesFrom.current = null;
      return;
    }
    if (!oneFace) return;
    risesFrom.current = null;
    oneFace.goLevel(2);
  }, [oneFace, here]);
  const goTo = useMemo<GoTo>(() => {
    /** The face's path for a destination, basename-relative; none for one it does not have. */
    const pathOf = (to: GoToTarget, also?: GoToAlso): string | undefined => {
      if ("record" in to) {
        const node = context.store.graph.getNode(to.record);
        return node ? narrowedPath(recordPath(context.store.schema, node.kind, to.record), { section: also?.section }) : undefined;
      }
      if ("place" in to) {
        /* A view may name the home and the Scene (FR-235): the front page here, and the Scene's own address, its stop never a page's section. */
        if (to.place === HOME_SLUG) return narrowedPath("/", { section: also?.section });
        if (to.place === OVERVIEW_SLUG) return OVERVIEW_PATH;
        const place = context.views?.places().find((candidate) => candidate.as === to.place);
        return place ? narrowedPath(pathOfPlace(context, place), also) : undefined;
      }
      return context.store.schema.tryDefinition(to.list) ? narrowedPath(`/${pluralSlug(context.store.schema, to.list)}`, also) : undefined;
    };
    const go = (path: string | undefined) => {
      if (path !== undefined) navigate(path);
    };
    /*
     * THE SCENE FROM A PAGE (FR-235), as "Show in the scene" and the bar's
     * switch reach it: the host's own way where it draws the scene (an
     * embed, `context.overview`), else the scene's address where this face
     * owns its page (`sceneHref`); an embedded face that draws no scene has
     * none, and the link goes nowhere.
     */
    const toOverview = () => {
      if (face.current) return face.current.goLevel(2);
      if (coming.current) {
        risesFrom.current = at.current;
        return;
      }
      if (context.overview) return context.overview();
      if (!context.embedded) window.location.assign(context.sceneHref ?? "/");
    };
    const overviewHref = (): string | undefined => {
      if (face.current || coming.current) return hostHref === false ? undefined : hostHref ? hostHref(OVERVIEW_PATH) : `${base}${OVERVIEW_PATH}`;
      if (context.overview) return hostHref === false ? undefined : hostHref ? hostHref(OVERVIEW_PATH) : `${base}${OVERVIEW_PATH}`;
      return context.embedded ? undefined : (context.sceneHref ?? "/");
    };
    return {
      record: (id, also) => go(pathOf({ record: id }, also)),
      place: (as, also) => (as === OVERVIEW_SLUG ? toOverview() : go(pathOf({ place: as }, also))),
      list: (kind, also) => go(pathOf({ list: kind }, also)),
      // A view drawn stands in the main column, at its own address, as the seat's does.
      draft: () => navigate("/~draft"),
      // What a view's <a data-record> carries as its href: this face's address for it (0.1.47), or the host's, or none where the host has none.
      href: (to, also) => {
        if ("place" in to && to.place === OVERVIEW_SLUG) return overviewHref();
        const path = hostHref === false ? undefined : pathOf(to, also);
        if (path === undefined) return undefined;
        return hostHref ? hostHref(path) : `${base}${path}`;
      },
    };
  }, [context, navigate, base, hostHref]);
  return <GoToContext.Provider value={goTo}>{children}</GoToContext.Provider>;
}

/**
 * A SECTION OF THE PAGE, FROM THE ADDRESS: `#shipping-soon` scrolls to the
 * heading that says it (or the element with that id) once it is drawn, and
 * gives it the keyboard — on arrival from a shared link as after a view's
 * `navigate`. A scene's fragment (`#view=…`) is no section.
 */
function SectionOnArrival() {
  const { pathname, search, hash } = useLocation();
  useEffect(() => {
    const section = decodeURIComponent(hash.replace(/^#/, ""));
    if (!section || section.includes("=")) return;
    return revealSection(section);
  }, [pathname, search, hash]);
  return null;
}

/**
 * WHERE THE APP OPENS (FR-80). A reader who arrives at the home of an app
 * whose declaration names `pages.first` is taken there instead — a place
 * to its page, a kind to its list — once: the arrival is replaced, so Back
 * leaves the app rather than bouncing, and the masthead and every link to
 * the home still go home. Once a visit has landed — on this face, or on the
 * scene it opened on (`hasLanded`) — the home is the home: a press on Home
 * from the scene draws the pages at their first entry, and that is no
 * arrival.
 */
function Opening<S extends AnySchema>({ context, Home }: { readonly context: PageContext<S>; readonly Home: PageComponent<S> }) {
  const location = useLocation();
  const views = context.views;
  // The address the reader arrived at is the router's first entry, which no navigation made.
  // Nor an address that names a place in the home's own view (`?view.here=…`): a link somebody copied there, or a reload, means the home.
  const arriving = location.key === "default" && !(views && hasLanded(views)) && !new URLSearchParams(location.search).has(VIEW_HERE);
  useEffect(() => {
    if (views) markLanded(views);
  }, [views]);
  const opened = arriving ? openingOf(context.views?.arrangement?.()?.first, context.store.schema, context.views?.places() ?? []) : undefined;
  // A kind's list said for roles this seat holds none of is no place it opens on: it opens at the home (Graview HQ feature:f-kind-list-roles).
  const opening = opened?.to === "kind" && !listSeenBy(context.views?.items?.(), opened.kind, context.principal) ? undefined : opened;
  const to =
    opening?.to === "place" ? pathOfPlace(context, opening.place) : opening?.to === "kind" ? `/${pluralSlug(context.store.schema, opening.kind)}` : undefined;
  return to ? <Navigate to={to} replace /> : <Home context={context} />;
}

export function PagesRoutes<S extends AnySchema>({
  context,
  registry,
}: {
  readonly context: PageContext<S>;
  readonly registry?: PageRegistry<S, PageComponent<S>>;
}) {
  const Own = registry?.lookupSurface("shell") as ComponentType<{ context: PageContext<S>; children: ReactNode }> | undefined;
  const own = Own !== undefined;
  /*
   * ONE BAR, WHICHEVER SHELL (FR-131). A design's shell is drawn UNDER the
   * app bar, as it always was inside an embed. Standalone it used to be the
   * whole window, so every design drew its own masthead, its own Find, its
   * own "In the scene ↗" and its own "Remembered in this browser", and the
   * same app read differently at its own address than in a host's page.
   * Told `barAbove`, a design draws only what is its own. A design that
   * really is the whole window says so: `without: ["bar"]`.
   */
  const ownsTheWindow = own && (registry?.without().has("bar") ?? false);
  const under: PageContext<S> = own && !ownsTheWindow && !context.embedded ? { ...context, barAbove: true } : context;
  const frame = (children: ReactNode) =>
    Own === undefined ? (
      <DefaultShell context={context}>{children}</DefaultShell>
    ) : ownsTheWindow ? (
      <Own context={context}>{children}</Own>
    ) : (
      <DefaultShell context={context}>
        <Own context={under}>{children}</Own>
      </DefaultShell>
    );
  const Home = (registry?.lookupSurface("home") ?? DefaultHomePage) as PageComponent<S>;
  const Problems = (registry?.lookupSurface("problems") ?? DefaultProblemsPage) as PageComponent<S>;
  /*
   * A SHELL OF THE APP'S OWN OWNS THE LANDMARK.
   *
   * `graview-pages-design` tells a design's shell to render the one `main`, and the
   * framework's own pages went on wrapping themselves in `PageMain`
   * underneath it — so every route a design left derived had a main inside a
   * main, and so did the not-found page, which is reachable in EVERY design
   * because there is no kind to register it on. The registry already knows;
   * the pages under the shell just had to be told.
   */
  const inside: PageContext<S> = own ? { ...under, framed: true } : context;
  /* The own bar's Find slot, where the face's root puts the one Find box (an embed's bar keeps its own). */
  const [barFind, setBarFind] = useState<BarFind | null>(null);
  // Where the face is, for a shell's `usePlaceHere()` and each page's trail: read as the pages read the store.
  const placeRoot = useMemo<PlaceHereRoot>(() => ({ context: inside as unknown as PlaceHereRoot["context"], registry: registry as PlaceHereRoot["registry"] }), [inside, registry]);
  // The one face, here or on its way: the page is drawn once, as it will stand on it.
  const faceHere = useOneFace() !== null;
  const oneFace = useOneFaceComing() || faceHere;
  const told = useMemo(() => ({ onFind: setBarFind, find: !(registry?.without().has("find") ?? false), places: !(registry?.without().has("places") ?? false) }), [registry]);
  const routes = (
    // The routed face holds the keyboard the way the scene does, and offers Find and the way back, whichever shell an app draws.
    // Going somewhere is this face's own for all it draws, the menu at the pointer too (FR-184): its "Draw a panel" lands on `/~draft`.
    <PlaceHereContext.Provider value={placeRoot}>
    {/* The view drawn as a page's own keeps its place in this face's address (`graview.here`): here where `PagesRoutes` is drawn alone, and `PagesApp`'s, around everything in its router, where it is drawn there. */}
    <HereInAddress>
    <GoesByAddress context={context}>
    <FaceRoot context={context} registry={registry}>
    {frame(<>
    {/* The app as it was, and the way through it (Roadmap f-playback): at the head of the page, under the bar — or, on the one face, at the window's foot beside the button that moves a level, where it is reached at every level (`one-place.tsx`). */}
    {oneFace ? null : <PastBar face="pages" />}
    <RecordLinks context={inside}>
      <ScrollReset />
      <SectionOnArrival />
      <Routes>
        {/*
          * THE APP'S OWN ROUTES FIRST — a survey desk, an onboarding, a
          * settings page — because `/:slug` would otherwise swallow every
          * one of them and hand the address to the kind switch.
          */}
        {(registry?.routes() ?? []).map(({ path, component }) => {
          const Page = component as PageComponent<S>;
          return <Route key={path} path={path} element={<Page context={inside} />} />;
        })}
        <Route path="/" element={<Opening context={inside} Home={Home} />} />
        {/* A site's visitor is routed the design alone (`site-face.tsx`): the home and the app's own routes, and every other address lands home. */}
        {isVisitorRegistry(registry) ? <Route path="*" element={<Navigate to="/" replace />} /> : null}
        {isVisitorRegistry(registry) ? null : <>
        <Route path="/problems" element={<Problems context={inside} />} />
        {/* A view the seat drew, before it is kept as a lens or put away. */}
        <Route
          path="/~draft"
          element={
            <Suspense fallback={null}>
              <DraftPage context={inside as unknown as PageContext<AnySchema>} />
            </Suspense>
          }
        />
        {/* What the words find, anywhere: the Find box's matcher at an address. */}
        <Route path="/search" element={<DefaultSearchPage context={inside} />} />
        {/* The app's pictures, when it handed the face its views: an index, and each lens at its name. */}
        <Route path="/map" element={<DefaultMapPage context={inside} />} />
        <Route path="/places" element={<DefaultPlacesPage context={inside} />} />
        {/*
          * THE OVERVIEW'S ADDRESS ON THE ROUTED FACE (FR-132): the scene is
          * drawn there, so the routed face reaches it only where the scene
          * stands aside — an embed narrower than `pagesBelow` arriving at
          * it — and there it is the home, never a place nobody declared. A
          * place that took the address (`pages-overview-taken` warns of it)
          * keeps its page here.
          */}
        {/* On the one face the overview is the city over the home: the face takes its address there itself (`one-place.tsx`), keeping what it carries. */}
        {placesOf(inside).some((place) => place.as === OVERVIEW_SLUG) || onTheOneFace(inside) ? null : <Route path={OVERVIEW_PATH} element={<Navigate to="/" replace />} />}
        <Route path="/places/:as" element={<DefaultPlacePage context={inside} />} />
        {/* Where the app's people talk (Graview HQ feature:f-chat-rooms): each room at its address word, and the rooms together — under `~`, the framework's own, so no kind's list (a venue's Rooms) is shadowed. */}
        {/* None of them where the host turned chat off (Graview HQ feature:f-host-turns-chat-off): not routed, so not offered either. */}
        {roomsOn(inside.store) ? <Route path="/~rooms" element={<Suspense fallback={null}><RoomsPage context={inside as unknown as PageContext<AnySchema>} /></Suspense>} /> : null}
        {roomsOn(inside.store) ? <Route path="/~rooms/:room" element={<Suspense fallback={null}><RoomPage context={inside as unknown as PageContext<AnySchema>} /></Suspense>} /> : null}
        {/* Every conversation this reader may see, rooms and records' threads together, newest first (Graview HQ feature:f-conversations-in-the-graph). */}
        {talkOn(inside.store) ? <Route path="/~conversations" element={<Suspense fallback={null}><ConversationsPage context={inside as unknown as PageContext<AnySchema>} /></Suspense>} /> : null}
        {/* A job the app declares, at its name (Graview HQ feature:f-declared-job-drawn-somewhere): what the bar offers while the home is a view of its own. Under `~`, so no kind's list (a crew's Jobs) is shadowed. */}
        <Route path="/~jobs/:name" element={<JobPage context={inside} />} />
        <Route path="/:slug" element={<KindSwitch context={inside} registry={registry} page="list" />} />
        <Route
          path="/:slug/:id"
          element={<KindSwitch context={inside} registry={registry} page="record" />}
        />
        </>}
      </Routes>
    </RecordLinks>
    </>)}
    </FaceRoot>
    </GoesByAddress>
    </HereInAddress>
    </PlaceHereContext.Provider>
  );
  // Only a design under the bar hands the bar its Find: the derived shell draws its own in the bar, and so says it before any script runs.
  if (context.embedded || !own || ownsTheWindow) return routes;
  return (
    <OwnBarFind.Provider value={told}>
      <BarFindContext.Provider value={barFind}>{routes}</BarFindContext.Provider>
    </OwnBarFind.Provider>
  );
}

/**
 * THE PAGE OVER THE SCENE'S OWN CITY, DRAWN ONCE: one place at every
 * altitude (`one-place.tsx`). Its part is fetched as the page first draws,
 * and the page is not drawn again when it arrives. It used to be: the
 * routed page stood as the Suspense fallback, and the one face drew it anew
 * inside itself some 300 ms later, so a press, the keyboard and a word typed
 * in that time were lost with the elements they were in. The page is drawn
 * once, into an element of its own, and that element moves — into the
 * fallback's place first, then into the one face's sheet — so it is the
 * same page, its fields and focus as they were. The one face says itself to
 * the page from where the page is drawn, once it has come.
 */
const noChange = () => () => undefined;
const notOnAServer = () => false;
const onAServer = () => true;

function OneFacePage({ context, registry }: { readonly context: PageContext<AnySchema>; readonly registry: PageRegistry<AnySchema, PageComponent<AnySchema>> | undefined }) {
  const [host] = useState(() => heldHost("data-graview-one-face-page"));
  const [face, setFace] = useState<OneFace | null>(null);
  // Gone with the face: where it was last put while nothing held it.
  useEffect(() => () => host?.remove(), [host]);
  // One element across the face's changes: a level moved re-renders the face, never the whole page (`setFace`).
  const page = useMemo(() => <PagesRoutes context={context} {...(registry ? { registry } : {})} />, [context, registry]);
  // Drawn on a server, nothing moves: the page as the fallback draws it — a string drawn where a document is shimmed too, which has no portal to move.
  const toAString = useSyncExternalStore(noChange, notOnAServer, onAServer);
  if (!host || toAString)
    return (
      <Suspense fallback={<OneFaceArriving>{page}</OneFaceArriving>}>
        <OnePlace context={context} onFace={setFace}>
          {page}
        </OnePlace>
      </Suspense>
    );
  return (
    <OneFaceComing.Provider value={true}>
      {/* The place first, the page after: the element is in the document before the page's own refs, focus and measures run. */}
      <Suspense
        fallback={
          <OneFaceArriving>
            <HeldHere host={host} />
          </OneFaceArriving>
        }
      >
        <OnePlace context={context} page={host} onFace={setFace} />
      </Suspense>
      <OneFaceContext.Provider value={face}>{createPortal(page, host)}</OneFaceContext.Provider>
    </OneFaceComing.Provider>
  );
}

/**
 * THE ONE FACE ON ITS WAY. While the one face's part is fetched the page
 * stands where the routed face would draw it; once it arrives the same page
 * moves into it (`OneFacePage`). Until then the document says so
 * (`data-graview-one-face-arriving` on `<html>`), so a host, a harness or a
 * screenshot that waits for the face waits for the face — the same signal
 * for every face on the page, counted.
 */
let arriving = 0;
function OneFaceArriving({ children }: { readonly children: ReactNode }) {
  useLayoutEffect(() => {
    const root = typeof document === "undefined" ? null : document.documentElement;
    if (!root) return undefined;
    arriving += 1;
    root.setAttribute(ONE_FACE_ARRIVING, "");
    return () => {
      arriving -= 1;
      if (arriving === 0) root.removeAttribute(ONE_FACE_ARRIVING);
    };
  }, []);
  return <>{children}</>;
}

/** Said on `<html>` while the one face's part is on its way; the page drawn meanwhile is the page that stays, moved into the face when it comes. */
export const ONE_FACE_ARRIVING = "data-graview-one-face-arriving";

/** Where a first look finds the controls of a face that owns the page. */
const thePage = (): Element | null => (typeof document === "undefined" ? null : document.body);

/**
 * THE ROUTED FACE, WITH THE AI WHERE THE HOST GIVES A MODEL: its doors fetch
 * what this lends (`lendAiChunks`). A page that never offers a model draws
 * `PagesAppWithoutAi`, and carries none of the AI (`@graview/embed/offline`).
 */
export function PagesApp<S extends AnySchema>(props: PagesAppProps<S>) {
  lendAiChunks(EVERY_AI_CHUNK);
  return <PagesAppWithoutAi<S> {...props} />;
}

/** The routed face, lending no AI: what `PagesApp` draws, for an entry that never offers a model (Graview HQ feature:f-embed-smaller-offline-entry). */
export function PagesAppWithoutAi<S extends AnySchema>({
  context: handed,
  registry,
  basename,
  initialPath,
  hash = false,
  onNavigate,
  path,
  steering,
  firstLook,
  hrefOf,
  typing: typingProp,
  site,
}: PagesAppProps<S>) {
  /*
   * THE SEAT THE READER TOOK, where the app offers seats and no provider
   * above holds them. The face names the person by their seat (the tenth
   * walk found "user-lena" on the person's button: the seats never reached
   * the provider), and once they reach it the one menu offers "Sit as
   * somebody else" — so the face sits there too, until the app hands it
   * another principal.
   */
  const [taken, setTaken] = useState<{ readonly from: PageContext<S>["principal"]; readonly seat: NonNullable<PageContext<S>["principal"]> } | undefined>(undefined);
  const sat = taken !== undefined && taken.from === handed.principal ? { ...handed, principal: taken.seat } : handed;
  /* A site's visitor is drawn the design alone (`site-face.tsx`): the registry goes without the face's own controls, and the context without what is a member's. */
  const siteFace = siteFaceOf(sat, site);
  const given = useMemo(() => (siteFace.visitor ? visitorContext(sat) : sat), [sat, siteFace.visitor]);
  const markHref = siteFace.mark?.href;
  const visitorRoutes = useMemo(
    () => (siteFace.visitor ? visitorRegistry(registry, sat.store.schema, siteFace) : undefined),
    // By what the face draws, not the object: a host handing the same site anew keeps the same shell.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [siteFace.visitor, markHref, registry, sat.store.schema],
  );
  registry = visitorRoutes ?? registry;
  /*
   * WHAT THE SEAT MAY SEE. Every page reads `context.store`; under a policy
   * that says who sees what (`sees`), that store holds only what this seat
   * may see — a stranger is not shown the customers — and acts still go to
   * the store itself. With no `sees`, it is the store, unchanged.
   */
  /* The lenses this reader kept from the seat, beside the app's own places, before a page draws them. */
  useState(() => (given.views ? registerReaderLenses(given.views, given.store.schema, appKeyOf(given.brand, given.store.schema)) : undefined));
  /*
   * A provider above this face — an embed's, drawing the bar — already says
   * where this tab is: it is told this face's page, and the provider below
   * says nothing of its own, or one tab would say two places by turns.
   */
  const outer = useGraviewIfAny();
  /* The app's reel the provider around these pages was handed, where their context says none. */
  const reelAround = useHostReel();
  const formsAround = useHostForms();
  const typing = typingProp ?? given.typing;
  // Days, times and numbers in the reader's locale, else the app's (FR-178), and instants on the person's clock, else the app's — whether or not a provider is drawn under the pages.
  sayIn({
    reader: given.locale ?? outer?.locale,
    app: given.brand?.locale ?? given.app?.brand?.locale,
    readerTimeZone: given.timeZone ?? outer?.timeZone,
    appTimeZone: given.brand?.timeZone ?? given.app?.brand?.timeZone,
  });
  /*
   * THE MOMENT DRAWN (Roadmap f-playback): now, or the app as it stood at
   * a moment somebody asked to see — the provider's this face is drawn
   * inside when that one holds this store, else the face's own. Every page
   * reads the one store, so the place a person is on is drawn as it was.
   */
  const seat = given.principal ?? ANYONE;
  const playback = useOwnPlayback(given.store, seat, given.history);
  const shown = playback.past && playback.live === given.store ? playback.past.store : given.store;
  const viewed = shown.seenBy(seat);
  /*
   * WHAT THE SEAT IS DRAWN (Graview HQ feature:f-places-and-views-by-role):
   * the places and views said for roles it holds none of are taken out of
   * the registry every page reads — not drawn, not in the bar, the gallery
   * or Find, and an address that names one lands as if there were none.
   */
  const handedViews = given.views;
  const seatDrawn = useRef(seat);
  seatDrawn.current = seat;
  const drawnAs = roleSeatKey(seat);
  const seenViews = useMemo(() => {
    if (!handedViews) return undefined;
    const seen = viewsSeenBy(handedViews, seatDrawn.current) as typeof handedViews;
    if (seen !== handedViews && hasLanded(handedViews)) markLanded(seen);
    return seen;
    // By what the seat is drawn by, not the object: a host handing an equal seat anew draws the same registry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handedViews, drawnAs]);
  const context = viewed === given.store && seenViews === handedViews ? given : { ...given, store: viewed, ...(seenViews ? { views: seenViews } : {}) };
  useTheWatchKnowsWhatIsUnseen(given.store, given.principal);
  /*
   * WHAT IS NEW IN THE ROOMS, ON THE BELL (Graview HQ feature:f-chat-rooms),
   * beside what a host or the provider around this face hands it; and a
   * reply from the host's staff that came while the support panel was shut
   * (Graview HQ feature:f-support-chat).
   */
  const [roomNotices, setNotices] = useState<readonly HostNotificationLike[]>([]);
  // Set only when what they say moved: an empty list handed again on every change would draw the whole face again each time.
  const said = useRef("");
  const setRoomNotices = useCallback((next: readonly HostNotificationLike[]) => {
    const key = next.map((one) => `${one.id}|${one.title}|${one.body ?? ""}|${one.needs ? 1 : 0}`).join("\n");
    if (key === said.current) return;
    said.current = key;
    setNotices(next);
  }, []);
  const [supportOpen, setSupportOpen] = useState(false);
  const supportHere = useMemo<SupportHere | null>(() => (given.support ? { support: given.support, open: () => setSupportOpen(true) } : null), [given.support]);
  // What the person could not do is kept from the first draw, for the messages they send staff.
  useState(() => (given.support ? keepRecentFriction(given.store as object) : undefined));
  // A bar above this face (an embed's) offers the row too, and opens this face's panel.
  useEffect(() => (given.support ? whenSupportOpened(given.support, () => setSupportOpen(true)) : undefined), [given.support]);
  /*
   * TALK, DOCKED BESIDE WHICHEVER FACE (Graview HQ feature:f-talk-to-the-app):
   * one panel for the face's life, offered where chat is on and the app has
   * a room — its own or its host's (`talk`).
   */
  const [dockMade] = useState(createTalkDock);
  const talkDock = talkOffered(context.store as never) ? dockMade : null;
  const notifications = useMemo(() => (roomNotices.length > 0 ? [...(outer?.notifications ?? []), ...roomNotices] : undefined), [roomNotices, outer?.notifications]);
  const routed = (
    <>
      {/* Always drawn, so a path a host first hands after the face opened (a handle's setPath) is gone to, not taken for where it began. */}
      <Reported onNavigate={onNavigate} path={path} />
      {steering ? <Steered steering={steering} /> : null}
      {roomsOn(context.store) || given.support ? <RoomNotices context={context as unknown as PageContext<AnySchema>} onNotices={setRoomNotices} /> : null}
      {talkDock ? <TalkHost context={context as unknown as PageContext<AnySchema>} dock={talkDock} /> : null}
      {supportOpen && given.support ? (
        <Suspense fallback={null}>
          <SupportPanel context={context as unknown as PageContext<AnySchema>} support={given.support} onClose={() => setSupportOpen(false)} />
        </Suspense>
      ) : null}
      {context.presence || outer ? <SaysWhere context={context} to={outer} /> : null}
      {onTheOneFace(context) ? (
        <OneFacePage context={context as unknown as PageContext<AnySchema>} registry={registry as unknown as PageRegistry<AnySchema, PageComponent<AnySchema>> | undefined} />
      ) : (
        <PagesRoutes context={context} {...(registry ? { registry } : {})} />
      )}
      {/* The face owns the page: its controls are found in the page. */}
      {firstLook ? <FirstLookDoor firstLook={firstLook} root={thePage} app={appKeyOf(given.brand, given.store.schema)} /> : null}
    </>
  );
  /*
   * A PROVIDER UNDER THE PAGES when the app handed over its views, so a lens
   * drawn on a page finds the store, the seat and the registry its hooks ask
   * for — the same provider the embed puts under this face. No scene, no
   * URL sync: the router owns the address here.
   */
  /*
   * THE SEAT BELONGS TO THE FACE, NOT TO ONE SHELL. Mounted here rather
   * than inside the derived chrome, so an app that replaced every surface
   * with a design of its own still has the assistant — the same panel, on
   * every route, however the pages around it are drawn.
   */
  const inner = context.views ? (
    <GraviewProvider
      store={context.store}
      views={context.views}
      {...(context.principal ? { principal: context.principal } : {})}
      {...(context.brand ? { brand: context.brand } : {})}
      {...(context.locale ? { locale: context.locale } : {})}
      {...(context.timeZone ? { timeZone: context.timeZone } : {})}

      {...(context.settings ? { settings: context.settings } : {})}
      {...(context.presence && !outer ? { presence: context.presence } : {})}
      {...(typing ? { typing } : {})}
      {...(context.people ? { people: context.people } : {})}
      {...(context.seats ? { seats: context.seats } : {}) /* So the person's button names the seat, not its principal id. */}
      onSeat={(seat) => (outer ? outer.takeSeat(seat) : setTaken({ from: handed.principal, seat }))}
      {...(context.onKeepLens ? { onKeepLens: context.onKeepLens } : {})}
      {...(context.onProposeChange ? { onProposeChange: context.onProposeChange } : {})}
      {...(context.composeChange ? { composeChange: context.composeChange } : {})}
      {...(context.onDraftChange ? { onDraftChange: context.onDraftChange } : {})}
      {...(context.displayOptions ? { displayOptions: context.displayOptions } : {})}
      {...(context.keptViews ? { keptViews: context.keptViews } : {})}
      {...(context.onExport ? { onExport: context.onExport } : {})}
      {...(context.ai ? { ai: context.ai } : {})}
      {...(context.subscriptions ? { subscriptions: context.subscriptions } : {})}
      dismissals={context.dismissals}
      whileAway={context.whileAway}
      {...(context.signIn ? { signIn: context.signIn } : {})}
      resolveApp={context.resolveApp ?? outer?.resolveApp /* The host's way to name another app (FR-171): the face's own, else the provider's it is drawn inside. */}
      linkedRecords={context.linkedRecords ?? outer?.linkedRecords /* And to read its records, as this viewer (FR-171). */}
      {...(context.app ? { app: context.app } : {})}
      {...(context.menuSections ? { menuSections: context.menuSections } : {})}
      {...(notifications ? { notifications } : {})}
    >
      {routed}
      {/* Its card goes the way this face goes: a panel to `/~draft`, a place to its page. */}
      <GoesByAddress context={context}>
        <PageQuickAsk context={context} />
      </GoesByAddress>
    </GraviewProvider>
  ) : (
    routed
  );
  const timed = <PlaybackContext.Provider value={playback as unknown as Playback}>{inner}</PlaybackContext.Provider>;
  const assetsHeld = context.assetsAt ? <HostAssetsContext.Provider value={context.assetsAt}>{timed}</HostAssetsContext.Provider> : timed;
  const filesHeld = context.files ? <HostFilesContext.Provider value={context.files}>{assetsHeld}</HostFilesContext.Provider> : assetsHeld;
  const stateHeld = context.viewerState ? <HostViewerStateContext.Provider value={context.viewerState}>{filesHeld}</HostViewerStateContext.Provider> : filesHeld;
  /* Always held, so a reel handed, changed or taken away moves only the value: the views under it are pushed again, never mounted afresh (HQ f-reel-mount-tests-and-frames). */
  const hosted = <HostReelContext.Provider value={context.reel ?? reelAround}><HostFormsContext.Provider value={context.forms ?? formsAround}>{stateHeld}</HostFormsContext.Provider></HostReelContext.Provider>;
  const linked = hrefOf === undefined ? hosted : <HrefOfContext.Provider value={hrefOf}>{hosted}</HrefOfContext.Provider>;
  const supported = supportHere ? <SupportHereContext.Provider value={supportHere}>{linked}</SupportHereContext.Provider> : linked;
  /* A view's place in the address is kept around all of it, so a step a host steers (its bar, a path it hands) and the one face's own write what waits first, as the face's links do. */
  const filed = (
    <HereInAddress>
      <TalkDockContext.Provider value={talkDock}>{supported}</TalkDockContext.Provider>
    </HereInAddress>
  );
  if (initialPath !== undefined) {
    /*
     * THE TEST ROUTER CARRIES THE BASENAME TOO, OR THE TESTS ARE A LIE.
     *
     * `MemoryRouter` used to be handed the path and nothing else, so under
     * `basename="/pages"` a `<Link to="/survey">` rendered `/survey` in a
     * test and `/pages/survey` in a browser — and a link written the other
     * way round, `to="/pages/survey"`, rendered correctly in every test and
     * doubled to `/pages/pages/survey` the moment anybody opened it. A
     * product shipped nine of those with twenty-five green tests asserting
     * the exact hrefs.
     *
     * `initialPath` is basename-RELATIVE, like every `to` on this face, and
     * the router is given both — so a test renders the hrefs a browser will.
     * A path that already carries the basename now doubles here as well,
     * which is the whole point: the mistake fails where it is cheap.
     */
    const entry = basename === undefined ? initialPath : `${basename.replace(/\/$/, "")}${initialPath}`;
    return (
      <MemoryRouter initialEntries={[entry]} {...(basename === undefined ? {} : { basename })}>
        {filed}
      </MemoryRouter>
    );
  }
  if (hash) return <HashRouter {...(basename === undefined ? {} : { basename })}>{filed}</HashRouter>;
  return <BrowserRouter {...(basename === undefined ? {} : { basename })}>{filed}</BrowserRouter>;
}

export { createPageRegistry };

/*
 * THE BELL'S ROOM NOTICES, worked out under the router so each can go where
 * it opens: fetched once the app has rooms, and worked out again as what
 * was said, or where the person read up to, moves.
 */
function RoomNotices({ context, onNotices }: { readonly context: PageContext<AnySchema>; readonly onNotices: (notices: readonly HostNotificationLike[]) => void }) {
  const navigate = useNavigate();
  const principal: Principal = context.principal ?? ANYONE;
  const reads = useRoomReads(roomReadsFor(context.viewerState, principal.id));
  const [tick, setTick] = useState(0);
  useEffect(() => context.store.subscribe(() => setTick((n) => n + 1)), [context.store]);
  const [work, setWork] = useState<typeof import("./room-notices.js") | null>(null);
  const rooms = roomsOn(context.store);
  useEffect(() => {
    if (rooms) void import("./room-notices.js").then(setWork, () => undefined);
  }, [Boolean(rooms)]);
  const support = useContext(SupportHereContext);
  const [replies, setReplies] = useState(0);
  useEffect(() => {
    const said = work ? work.roomNotices(context.store as never, principal, reads, context.people) : [];
    const notices: HostNotificationLike[] = said.map((one) => ({ id: one.id, title: one.title, ...(one.body ? { body: one.body } : {}), ...(one.at ? { at: one.at } : {}), read: false, ...(one.needs ? { needs: true } : {}), onSelect: () => navigate(one.path) }));
    if (support && replies > 0) notices.unshift({ id: "support:replies", title: `${supportRowLabel(support.support.title).replace(/^Chat with /, "")} replied`, body: replies === 1 ? "A reply is waiting in your chat." : `${replies} replies are waiting in your chat.`, read: false, needs: true, onSelect: support.open });
    onNotices(notices);
  }, [work, tick, reads, principal, context.store, context.people, replies, support]);
  return support ? <SupportCount here={support} onCount={setReplies} /> : null;
}

/** How many replies from staff wait unseen: what the bell says while the panel is shut. */
function SupportCount({ here, onCount }: { readonly here: SupportHere; readonly onCount: (count: number) => void }) {
  const { unseen } = useSupportThread(supportThreadOf(here.support));
  useEffect(() => onCount(unseen), [unseen]);
  return null;
}

/**
 * The Talk panel while it is open, fetched the first time it is; the light
 * on what its chosen thread touched, from then on, so a building lit fades
 * back as it went when the panel is put away; and the badges' look always.
 */
function TalkHost({ context, dock }: { readonly context: PageContext<AnySchema>; readonly dock: TalkDock }) {
  const { open } = useTalkState(dock);
  const opened = useRef(false);
  if (open) opened.current = true;
  return (
    <>
      <TalkBadgeLook />
      {opened.current ? (
        <Suspense fallback={null}>
          <TalkLight />
        </Suspense>
      ) : null}
      {open ? (
        <Suspense fallback={null}>
          <TalkPanel context={context} dock={dock} />
        </Suspense>
      ) : null}
    </>
  );
}
