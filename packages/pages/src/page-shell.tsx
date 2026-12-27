import { supportItemAt, supportItemLabel, useSupportHere } from "./support-door.js";
import { TalkButton, useTalkDock } from "./talk-door.js";
import { AppBar, barPlaceAt, barPlaces, focusInto, keysAreWriting, OPEN_FIND_EVENT, SkipLinks, StandingDot, standingWords, toolStyle, useBarFind, useFavicon, useQuickAskDrawn, useThemeColor, type BarFind } from "@graview/primitives/pages";
import { PagesInbox } from "./pages-activity.js";
import { assetSrc, faviconHref, navOf, PAGES_TITLE, pluralLabel, roomsOn, SCENE_TITLE, servedAsker, talkOn } from "@graview/core";
import { askerOfReader, readsSharedTalk, talkSeenOf } from "./asker-of-reader.js";
import type { AnySchema } from "@graview/core";
import { Link, useHref, useLocation, useNavigate, useNavigationType, useSearchParams } from "react-router";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useGraviewIfAny, useHostAssets } from "@graview/react/provider";
import type { ReactNode } from "react";
import { kindOfSlug } from "./registry.js";
import { useOneFace, useOneFaceComing } from "./one-place-control.js";
import { heldHost, HeldHere, moveInto } from "./held-element.js";
import { createPortal } from "react-dom";
import { onTheOneFace, type PageContext, StartFreshLink, useStoreTick } from "./page-context.js";
import { usePlacedOnTheFace } from "./face-placed.js";
import { classes, sizedBy, type ControlSize } from "./control-size.js";
import { BODY, WIDE, column, h1, quiet } from "./page-typography.js";


/**
 * THE SHELL: the one app bar (FR-131) over the page, and a quiet foot.
 *
 * The bar is the app — its mark and name, the page's one heading, the way
 * home — then the switch between the scene and the pages (FR-137), the
 * place you are on, which opens every place the app has (FR-138); then
 * Find, the standing and, where there is a seat, the person. Under an embed's bar
 * (`barAbove`) the shell draws none of it: the embed's bar already says
 * every word, and the face's Find goes there.
 */
export function DefaultShell<S extends AnySchema>({
  context,
  children,
}: {
  context: PageContext<S>;
  children: ReactNode;
}) {
  const { store, brand } = context;
  useStoreTick(store);
  const bar = useOneFace()?.bar ?? null;
  // Where the one face is on its way the bar is drawn once, into an element of its own that moves into the face's slot when it comes.
  const coming = useOneFaceComing();
  const [barHost] = useState(() => (coming ? heldHost("data-graview-bar-host") : null));
  useEffect(() => () => barHost?.remove(), [barHost]);
  // On its own the routed face owns the page, and wears the brand's icon where the host serves it, and its colors; embedded, the host's page keeps its own (FR-124).
  const providedAssetsAt = useHostAssets();
  useFavicon(context.embedded ? undefined : assetSrc(context.assetsAt ?? providedAssetsAt, faviconHref(brand)));
  useThemeColor(context.embedded ? undefined : brand);
  return (
    <div
      style={{
        /*
         * A WINDOW'S HEIGHT ONLY FOR A FACE THAT OWNS THE WINDOW. Embedded,
         * `100vh` is the host's viewport, or the frame's when the embed is
         * a chat's widget sized from its content: the page asked for the
         * frame's height, the frame grew to the page plus the bar, and
         * the page asked again, without end (FR-13).
         */
        ...(context.embedded ? {} : { minHeight: "100vh" }),
        display: "flex",
        flexDirection: "column",
        background: "var(--graview-ground)",
        color: "var(--graview-ink)",
        fontFamily: "var(--graview-font-body, system-ui)",
        fontSize: BODY,
        lineHeight: 1.5,
      }}
    >
      {context.embedded ? null : barHost ? (
        <>
          {/* The one face here or on its way: the bar drawn once, in the page's flow until the face's slot is there, then moved into it. */}
          {createPortal(<OwnBar context={context} />, barHost)}
          {bar ? <InSlot slot={bar} host={barHost} /> : <HeldHere host={barHost} />}
          {bar ? <div aria-hidden="true" data-graview-bar-room="" style={{ height: "var(--graview-one-face-bar, 0px)", flex: "0 0 auto" }} /> : null}
        </>
      ) : bar ? (
        <>
          {/* On the one face the bar stands fixed at the window's top, outside the page that moves; the page keeps its room. */}
          {createPortal(<OwnBar context={context} />, bar)}
          <div aria-hidden="true" data-graview-bar-room="" style={{ height: "var(--graview-one-face-bar, 0px)", flex: "0 0 auto" }} />
        </>
      ) : (
        <OwnBar context={context} />
      )}
      <div style={{ flex: 1 }}>{children}</div>
      {/*
        * Whether this browser remembers, and the way back to the example: the
        * reader's own, at the foot, under whichever shell. What answers the
        * seat is the host's to decide (`ai`), so nothing here asks a reader.
        */}
      {context.remembers ? (
        <footer
          style={{
            borderTop: "1px solid var(--graview-edge)",
            /*
             * The page's very end, so it clears what stands over the foot as
             * the main does: on a phone the old ask field stood over "Start
             * fresh" however far the page scrolled (the watch's
             * `control-covered`, the tenth walk's carried pass).
             */
            padding: "14px 20px max(20px, calc(var(--graview-foot-room, 0px) + env(safe-area-inset-bottom, 0px)))",
            ...quiet,
          }}
        >
          <div style={{ maxWidth: WIDE, margin: "0 auto", display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", justifyContent: "flex-end" }}>
            <span data-testid="remembered">
              Remembered in this browser · <StartFreshLink />
            </span>
          </div>
        </footer>
      ) : null}
    </div>
  );
}

/** The bar's own element in the one face's slot, for as long as the slot stands; set down at the page's end as it goes, for its place in the page to take back. */
function InSlot({ slot, host }: { readonly slot: HTMLElement; readonly host: HTMLElement }) {
  useLayoutEffect(() => {
    moveInto(slot, host);
    return () => {
      if (host.parentNode === slot && document.body) moveInto(document.body, host);
    };
  }, [slot, host]);
  return null;
}

/**
 * WHERE THE OWN BAR KEEPS ITS FIND (set by the router): the bar tells the
 * face's root its slot, and the root puts the face's one Find box there —
 * unless the shell under the bar placed its own, or goes without. Unset,
 * the bar draws its own box.
 */
export const OwnBarFind = createContext<{ readonly onFind: (find: BarFind | null) => void; readonly find: boolean; readonly places: boolean } | null>(null);

/** Two speech bubbles, one answering the other (Talk's mark), as the one menu's row draws a mark: an inline `<svg>`. */
const TALK_ICON =
  '<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true" focusable="false"><path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v4A1.5 1.5 0 0 1 11.5 10H7l-3 2.5V10h0.5A1.5 1.5 0 0 1 3 8.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M15 7h0.5A1.5 1.5 0 0 1 17 8.5v4a1.5 1.5 0 0 1-1.5 1.5H15v2.5L12 14H9.5A1.5 1.5 0 0 1 8 12.5V12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';

/**
 * The bar of a routed face that owns its page: the scene is on
 * its own address (`sceneHref`), every other place is this face's.
 */
function OwnBar<S extends AnySchema>({ context }: { readonly context: PageContext<S> }) {
  const { store, brand, sceneHref = "/", invariantContext } = context;
  const location = useLocation();
  const navigate = useNavigate();
  const base = useHref("/").replace(/\/$/, "");
  const toldFind = useContext(OwnBarFind);
  // A shell with a rail of its own (`without: ["places"]`) keeps the bar and its tools; the bar names no place.
  const derived = toldFind?.places === false ? [] : barPlaces({ store: store as never, principal: context.principal, views: context.views, app: context.app as never });
  const places = derived;
  // How the app's nav is drawn and what it leaves out (Graview HQ feature:f-nav-styles-declared): the bar reads it too.
  const nav = navOf(context.views?.arrangement?.());
  /*
   * ONE CONVERSATIONS ROW, UNDER THIS APP IN THE ONE MENU (Graview HQ
   * feature:f-chat-rooms, feature:f-one-menu-top-right): every room this
   * seat may read, each record's thread, its conversations with the AI and
   * the host's support chat, reached inside the one panel it opens — the
   * docked Talk panel, where the face offers one, else every conversation's
   * page — never a row each. A room is no picture standing in the city, so
   * not on the bar. None of it where the host turned chat off (Graview HQ
   * feature:f-host-turns-chat-off); the host's support, which it gave, is
   * then a row of its own.
   */
  const rooms = roomsOn(store);
  const dock = useTalkDock();
  // An app that declares no room has a page of conversations once this person has a conversation with the AI of their own, or one shared with them.
  // Whom this reader's own conversations with the AI are kept under: a visitor's one visitor, else the seat.
  const me = askerOfReader(context.principal);
  const talksWithTheAi = !rooms && talkOn(store) && (talkSeenOf(store as never, context.principal) as readonly { readonly room?: string; readonly asker?: string; readonly shared?: string; readonly removed?: boolean }[]).some((one) => !one.removed && one.room?.startsWith("~") && (readsSharedTalk(one.shared, context.principal) || (me !== undefined && servedAsker(one.asker) === me)));
  const conversations = dock ? () => dock.open() : rooms || talksWithTheAi ? () => navigate("/~conversations") : undefined;
  // Chat with the host's staff (Graview HQ feature:f-support-chat): a row of its own, the host's part's last unless the host puts it among the app's items.
  const support = useSupportHere();
  const supportRow = support ? [{ label: supportItemLabel(support.support), icon: TALK_ICON, onSelect: support.open }] : [];
  const supportAt = support ? supportItemAt(support.support) : "host";
  // Where Talk docks, its own Chat is the menu's one item for it (Graview HQ feature:f-one-menu-as-drawn): no second "Conversations" beside it.
  const talk = [...(dock && !nav.omit.has("talk") ? [] : conversations ? [{ label: "Conversations", icon: TALK_ICON, onSelect: conversations }] : []), ...(supportAt === "app" ? supportRow : [])];
  const hostRows = supportAt === "host" ? supportRow : [];
  const here = `${location.pathname}${location.search}`;
  const broken = store.violations(invariantContext);
  const problems = broken.length;
  const said = standingWords(broken, "All rules hold");
  // A record's own page: `/<its kind's plural>/<its id>`.
  const segments = location.pathname.split("/").filter(Boolean);
  const onRecord = segments.length === 2 && kindOfSlug(store.schema, segments[0]!) !== undefined && store.graph.getNode(decodeURIComponent(segments[1]!)) !== undefined;
  return (
    <>
      <AppBar
        brand={brand}
        name={brand?.name ?? "Graview"}
        description={brand?.subtitle}
        home={{ href: `${base}/`, go: () => navigate("/"), current: location.pathname === "/" }}
        /*
         * The scene is on its own address (`sceneHref`); this face is the
         * pages. Where the Scene's city stands under the pages there is one
         * face, and nothing to switch to: the city is the camera rising
         * (`one-place.tsx`), and the bar offers no switch.
         */
        faces={
          onTheOneFace(context)
            ? undefined
            : {
                scene: { label: SCENE_TITLE, current: false, go: () => window.location.assign(sceneHref) },
                pages: { label: PAGES_TITLE, current: true, go: () => undefined },
              }
        }
        places={places}
        current={barPlaceAt(places, here)}
        reach={{ href: (path) => `${base}${path}`, go: (place) => navigate(place.path) }}
        {...(toldFind ? { onFind: toldFind.onFind, find: toldFind.find } : { findBox: <PageFind context={context} /> })}
        skips={
          /*
           * THE WAYS PAST THE BAR, onto what the page is for: a list's
           * records, where the page is a list, else the page itself — and on a
           * record's page, onto what can be done with it, past its fields and
           * its relations (nine Tabs on, the twelfth walk's relate), whoever
           * designed the page. No more than that: every stop before the bar
           * is a press more for everything in it, and the problems are a
           * place of the bar's own, its count the press.
           */
          <SkipLinks
            to={[
              {
                label: "Skip to the content",
                testid: "content",
                go: () => {
                  const records = document.querySelector<HTMLElement>("[data-graview-skip-target]");
                  focusInto(records?.querySelector<HTMLElement>('[data-graview-choose-box][tabindex="0"]') ?? records ?? document.querySelector<HTMLElement>("main"));
                },
              },
              ...(onRecord
                ? [{ label: "Skip to what can be done", testid: "acts", go: () => void focusInto(document.querySelector<HTMLElement>("main [data-affordance]:not([disabled]):not([tabindex='-1'])") ?? document.querySelector<HTMLElement>("main [data-affordance]:not([disabled])") ?? document.querySelector<HTMLElement>("main")) }]
                : []),
            ]}
          />
        }
        /*
         * THE ONE MENU (Graview HQ feature:f-one-menu-top-right): who you are
         * where `views` is given, Conversations under This app, and, for whoever keeps the app, the way into its
         * own declaration (`studio`), as on the Scene's own face.
         */
        person={Boolean(context.views)}
        {...(context.menu ? { menu: context.menu } : {})}
        {...(context.signature ? { signature: true } : {})}
        {...(context.studio !== undefined ? { keeping: context.studio } : {})}
        {...(talk.length > 0 ? { appItems: talk } : {})}
        {...(hostRows.length > 0 ? { hostItems: hostRows } : {})}
        // Chat: every conversation here, docked beside the face; the face's own controls put it there where a design is under the bar.
        {...(toldFind || nav.omit.has("talk") ? {} : { chat: <TalkButton /> })}
        tools={
          <>
            {/* The standing, as the problems' own page: a dot and its name, with no count of its own; the bell counts what needs you (Roadmap f-inbox-needs-you-first). */}
            <Link to="/problems" data-testid="standing-link" aria-label={said} title={said} style={{ ...toolStyle, position: "relative", textDecoration: "none", color: problems === 0 ? "var(--graview-ink-muted)" : "var(--graview-warn)" }}>
              <StandingDot tone={problems === 0 ? "var(--graview-good)" : "var(--graview-warn)"} broken={problems > 0} />
            </Link>
            {/*
              * One inbox — what waits for you, what has happened, what you asked — as the scene's
              * bar has it (FR-152, Roadmap f-app-bar-calm), drawn here only when no design is under
              * the bar: one that is is handed the bar's own slot, and its face controls draw the
              * inbox there, so drawing it here too put two side by side on todo's routed face.
              */}
            {toldFind || nav.omit.has("inbox") ? null : <PagesInbox context={context} />}
          </>
        }
      />
    </>
  );
}

/**
 * A page's outer element: <main> when the face owns the document, a plain
 * section when it is embedded in a page that has its own — `main` allows no
 * other role, so the tag itself has to change.
 */
export function PageMain<S extends AnySchema>({
  context,
  style,
  bleedTop,
  spans,
  children,
  ...rest
}: {
  context: PageContext<S>;
  style?: React.CSSProperties;
  /** The page opens on a view that bleeds: on a phone it starts right under the bar (`BLEED_TOP_CSS`); `"full"`, at every width (`BLEED_TOP_FULL_CSS`). */
  bleedTop?: boolean | "full";
  /** The page holds a view that bleeds full: the page's whole width is what it spans (`SpansThePage`). */
  spans?: boolean;
  children?: React.ReactNode;
} & Record<`data-${string}`, string>) {
  // Somebody above owns the landmark: the host page, or the app's own shell.
  const Tag = (context.embedded || context.framed ? "section" : "main") as "main";
  const main = (
    <Tag style={{ ...column, ...style }} data-graview-page-main="" {...(bleedTop ? { "data-graview-bleed-top": bleedTop === "full" ? "full" : "" } : {})} {...rest}>
      {bleedTop ? <style>{bleedTop === "full" ? BLEED_TOP_FULL_CSS : BLEED_TOP_CSS}</style> : null}
      {children}
    </Tag>
  );
  return spans ? <SpansThePage>{main}</SpansThePage> : main;
}

/*
 * A HOME THAT OPENS ON A VIEW THAT BLEEDS STARTS UNDER THE BAR (FR-216).
 * `Bleed` took back the side gutters, and the page's 40 pixels of top
 * padding stayed: at 390 a hero sat under an empty band between the bar
 * and its first pixel, and a home view may not say `heading: "own"` to
 * lose it. On a phone the page gives that padding back too; at a desk the
 * column keeps its spacing, as a view that bleeds keeps the column's
 * width. A view that did not draw keeps it, as it keeps the gutter.
 */
const BLEED_TOP_CSS = `@media (max-width:680px){[data-graview-bleed-top=""]:not(:has([data-graview-bleed]>:is([data-worker-view-fallback],[data-graview-view-error]))){padding-top:0 !important}}`;
/*
 * A VIEW THAT BLEEDS FULL STARTS UNDER THE BAR AT EVERY WIDTH (Roadmap
 * f-views-bleed-full-width), as it spans the page at every width. A place
 * whose view says its own heading keeps that heading for a screen reader
 * only: a header holding nothing else is taken out of the page's flow, and
 * the gap after it with it. A header holding more — a trail, a narrowing —
 * stays above the view with the page's spacing: a person keeps where they
 * are, and that page is not flush. The app's line over a home's view is said
 * unseen, or it would stand in a gutter above the view's first band. Scoped
 * to the page that says it, so another face on the document keeps its own.
 */
// What stands where a view did not draw: what the host drew in its stead, the host's plain face for a view it stopped, the panel for a view that threw.
const DID_NOT_DRAW = "[data-worker-view-fallback],[data-worker-view-failed],[data-graview-view-error]";
const TOP_OF_A_VIEW_THAT_DREW = `[data-graview-bleed-top=full]:not(:has([data-graview-bleed=full] :is(${DID_NOT_DRAW})))`;
const BLEED_TOP_FULL_CSS = `${TOP_OF_A_VIEW_THAT_DREW}:not(:has(>header>:not([data-graview-page-title]))){padding-top:0 !important}${TOP_OF_A_VIEW_THAT_DREW}>header:not(:has(>:not([data-graview-page-title]))){position:absolute}${TOP_OF_A_VIEW_THAT_DREW} [data-graview-line-over-view]{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}`;

/*
 * THE PAGE'S WHOLE WIDTH, SAID TO A VIEW THAT BLEEDS FULL (Roadmap
 * f-views-bleed-full-width). The column is centered in what holds the page,
 * so a box centered in the column whose sides reach half that width either
 * way is that width: `calc(50% - 50cqw)` either side. What holds the page
 * says its width as a container, so it is the face's — the window's on its
 * own, the element's in an embed, the region a design's shell gives its
 * pages — never `100vw`, which counts a desk's scrollbar. A container has no
 * width of its content's, so the box says its own: the whole of a centered
 * grid, and what a shell's row leaves beside its rail.
 */
function SpansThePage({ children }: { readonly children: ReactNode }) {
  return (
    <div data-graview-page-spans="" style={{ containerType: "inline-size", minWidth: 0, width: "100%", flex: "1 1 0%" }}>
      {children}
    </div>
  );
}

/**
 * A VIEW DRAWN EDGE TO EDGE ON A PHONE (a worker view's `bleed: true`).
 * On a face 680 pixels wide or less the page's column fills it, so its
 * side gutter is all that stands between the view and the edge: the view's
 * box takes the gutter back, less the device's safe areas, and is that much
 * wider — what it draws is not clipped short of the edge. Wider than that
 * it is the column's width, as any view is.
 *
 * `full` (`bleed: "full"`): across the page's whole width at every width,
 * less the safe areas, in a page drawn with `PageMain`'s `spans`.
 */
export function Bleed({ when, full, children }: { readonly when: boolean; readonly full?: boolean; readonly children: ReactNode }) {
  if (!when && !full) return <>{children}</>;
  return (
    <div data-graview-bleed={full ? "full" : ""} style={{ display: "grid", minWidth: 0 }}>
      <style>{full ? BLEED_FULL_CSS : BLEED_CSS}</style>
      {children}
    </div>
  );
}

/*
 * A slot that bleeds full may hold a place's frame with the view in it, so
 * what did not draw is looked for anywhere in it. Each side takes its own safe
 * area, whichever way the page reads. What stands in the slot with the view
 * is not the view's: the kind's page blocks keep the record's column (the
 * width the page's content is, its gutter either side), a draft's line the gutter.
 */
const SLOT_OF_A_VIEW_THAT_DREW = `[data-graview-bleed=full]:not(:has(${DID_NOT_DRAW}))`;
const BLEED_FULL_CSS = `${SLOT_OF_A_VIEW_THAT_DREW}{margin-left:calc(50% - 50cqw + env(safe-area-inset-left,0px));margin-right:calc(50% - 50cqw + env(safe-area-inset-right,0px))}${SLOT_OF_A_VIEW_THAT_DREW} [data-worker-view-beside-under]{box-sizing:border-box;width:100%;max-width:calc(760px + 2*var(--graview-gutter,20px));margin-inline:auto;padding-inline:var(--graview-gutter,20px)}${SLOT_OF_A_VIEW_THAT_DREW} [data-testid="draft-view-line"]{padding-inline:var(--graview-gutter,20px)}`;
/*
 * What a view that did not draw left in its slot (`data-worker-view-fallback`, or the panel for a React view that threw) keeps the gutter: the bleed was the view's.
 * Each side takes its own safe area, whichever way the page reads: the insets are the device's, not the text's (Roadmap f-bleed-phone-rule-rtl).
 */
const LEFT_IN_ITS_SLOT = "[data-worker-view-fallback],[data-graview-view-error]";
const BLEED_CSS = `@media (max-width:680px){[data-graview-bleed=""]:not(:has(>:is(${LEFT_IN_ITS_SLOT}))){margin-left:min(0px,calc(env(safe-area-inset-left,0px) - var(--graview-gutter,20px)));margin-right:min(0px,calc(env(safe-area-inset-right,0px) - var(--graview-gutter,20px)))}}`;

const UNSEEN: React.CSSProperties = { position: "absolute", width: 1, height: 1, margin: -1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" };

/**
 * A PAGE'S OWN TITLE (FR-131): said under the app's name, which the bar
 * says as the heading — so a level below it (`titleLevel`, `2` by default),
 * never a second `h1` on a page that is the app's.
 */
/** A page's title said as a quiet line: the reading face and size, the quiet ink. */
const QUIET_TITLE: React.CSSProperties = { ...h1, fontFamily: "var(--graview-font-body)", fontSize: "var(--graview-text-body)", fontWeight: 400, letterSpacing: "normal", lineHeight: 1.5, color: "var(--graview-ink-muted)" };

export function PageTitle<S extends AnySchema>({
  context,
  unseen,
  look,
  children,
  ...rest
}: {
  context: PageContext<S>;
  children?: ReactNode;
  /** Said to a screen reader and the keyboard only: what is under it draws its own heading. */
  unseen?: boolean;
  /** `quiet`: a heading said as a line in the page's quiet ink, where something else on the page is what the eye goes to. */
  look?: "quiet";
} & Record<`data-${string}`, string>) {
  // Under a shell of the app's own, which says the app however it likes, a page's title is its h1 again.
  const Tag = `h${context.titleLevel ?? (context.framed && !context.barAbove ? 1 : 2)}` as "h2";
  return (
    <Tag style={unseen ? UNSEEN : look === "quiet" ? QUIET_TITLE : h1} data-graview-page-title="" {...(look ? { "data-graview-title-look": look } : {})} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * THE NAV'S FIND BOX. On a kind's list it narrows that list — `?q=` is the
 * list's own word — and anywhere else it goes to `/search`. Typing is an
 * adjustment of the page you are on, so each keystroke replaces the address
 * rather than piling up history; the first keystroke away from a list or
 * the search page is the one step Back undoes.
 *
 * Exported for a shell an app draws itself. `narrowsLists: false` is for an
 * app whose own list pages already carry a box for their words: then this
 * one always goes to `/search`, and a list never has two.
 *
 * Placed by a shell, it is THE face's Find box: the face's root sees it and
 * draws no second one above the shell (face-controls.tsx).
 */
/** How many of its own addresses the box knows again when one is drawn late: more keys than come before any address is drawn. */
const KEPT_MARKS = 64;
let markCount = 0;

export function PageFind<S extends AnySchema>({
  context,
  narrowsLists = true,
  className,
  size,
}: {
  context: PageContext<S>;
  narrowsLists?: boolean;
  /** A design's own class, on the form; the box inside it is `.graview-find-box`. */
  className?: string;
  /** How tall it stands in a design's bar: `"sm"` (30 px, as it stands by default), `"md"` (36 px), or the bar's own height. */
  size?: ControlSize;
}) {
  usePlacedOnTheFace("find");
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const segments = location.pathname.split("/").filter(Boolean);
  const onList = narrowsLists && segments.length === 1 && kindOfSlug(context.store.schema, segments[0]!) !== undefined;
  const onSearch = location.pathname === "/search";
  const addressed = onList || onSearch ? (params.get("q") ?? "") : "";
  /*
   * "NARROW ALBUMS…" WHERE IT FITS, "NARROW…" WHERE IT DOES NOT. The box is
   * as wide as the bar can spare, and a placeholder cut at its edge
   * ("Narrow albu") says less than the short one: the words are measured
   * in the box's own face against the room inside it.
   */
  const narrowing = onList ? `Narrow ${pluralLabel(context.store.schema, kindOfSlug(context.store.schema, segments[0]!)!).toLowerCase()}…` : "";
  const [named, setNamed] = useState(true);
  useLayoutEffect(() => {
    const input = box.current;
    if (!input || !narrowing || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const style = getComputedStyle(input);
      const pen = document.createElement("canvas").getContext("2d");
      if (!pen) return;
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      setNamed(pen.measureText(narrowing).width <= input.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(input);
    return () => watch.disconnect();
  }, [narrowing]);
  const [typed, setTyped] = useState(addressed);
  // Where the quick ask holds ⌘K, the box names only `/` as its key, as the bar's magnifier does.
  const asks = useQuickAskDrawn(useGraviewIfAny()?.aiDesk);
  /* ⌘K or Ctrl+K (and `/`), from the keyboard anywhere in the app or on nothing at all: this box (FR-131), unless the quick ask took ⌘K first. The scene's own Find hears its own. */
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey) return;
      const chord = !event.shiftKey && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      /* `/` too, as the scene's Find hears it, unless the keys are writing somewhere: where the quick ask holds ⌘K, it is the way to Find. */
      // Where the key was typed, a worker view's shadow root or a guest's frame included: `document.activeElement` names only their host.
      const slash = event.key === "/" && !event.metaKey && !event.ctrlKey && !keysAreWriting(event);
      if (!chord && !slash) return;
      const input = box.current;
      const root = input?.closest("[data-graview-embed]");
      const target = event.target;
      const nowhere = target === document.body || target === document.documentElement;
      if (!input || !(nowhere || !root || (target instanceof Node && root.contains(target)))) return;
      event.preventDefault();
      // The bar keeps the box put away until it is asked for (Graview HQ feature:f-one-menu-as-drawn).
      if (input.getClientRects().length === 0) {
        const bar = input.closest<HTMLElement>("[data-graview-app-bar]");
        // Shown at once, as the scene's Find is, so the keyboard is in the box before the next key; the bar's own state follows the event.
        bar?.setAttribute("data-finding", "");
        bar?.dispatchEvent(new CustomEvent(OPEN_FIND_EVENT));
      }
      input.focus();
      input.select();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  /*
   * Back, a link, or the list's own row changed the words: the box follows
   * the address. But not its own words coming back: each keystroke writes the
   * address, and an address that caught up after the next key was taken for
   * a change and written over the box — a key typed quickly on a slow phone
   * was lost ("digital" searched as "dgtl"). Each address the box writes
   * carries a mark of the keystroke's own (`typed`), so its own address is
   * known as its own however late it is drawn, and a link, the bar or Back
   * never is (Graview HQ feature:f-bar-search-corner-cases). A host that
   * keeps the address hands each one back through `path`, later and once
   * more: an address the box wrote, handed back so (`handedBack`, router.tsx),
   * is its own too, once each and in order, until the address goes anywhere else. Anywhere else, the
   * box follows; on another page, or another place on this one, the words
   * were left behind and a box open over the row is put away.
   */
  const marks = useRef<string[]>([]);
  const handed = useRef<string[]>([]);
  const path = useRef(location.pathname);
  const barFind = useBarFind();
  const left = barFind?.left;
  const leftNow = useRef(left);
  leftNow.current = left;
  const navigationType = useNavigationType();
  const drawn = useRef(false);
  useEffect(() => {
    const samePage = onSearch || path.current === location.pathname;
    path.current = location.pathname;
    const state = location.state as { readonly typed?: unknown; readonly handedBack?: unknown } | null;
    if (navigationType !== "POP" && samePage && typeof state?.typed === "string" && marks.current.includes(state.typed)) return;
    // Handed back in the order the box wrote them, each once: one the host hands back again later (its own Back) is followed.
    const echo = navigationType !== "POP" && samePage && state?.handedBack === true ? handed.current.indexOf(`${location.pathname}${location.search}`) : -1;
    if (echo >= 0) {
      handed.current = handed.current.slice(echo + 1);
      return;
    }
    handed.current = [];
    setTyped(addressed);
    // Not as the box is first drawn: nothing was left behind yet.
    if (drawn.current) left?.();
    drawn.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read as the address moves, and only then.
  }, [location.key]);
  // A face changed (the embed's), or a design drew the box elsewhere: what was open over the row for it is put away.
  useEffect(() => () => leftNow.current?.(), []);
  /** The address the first key left for the search page: a key before the search page is drawn replaces it. */
  const leftFrom = useRef<string | null>(null);
  const shownKey = useRef(location.key);
  shownKey.current = location.key;
  useEffect(() => {
    // Drawn at another address: the next first key leaves that one.
    if (leftFrom.current !== location.key) leftFrom.current = null;
  }, [location.key]);
  /** A mark of this keystroke's own, for the address it writes; the last few kept, for an address drawn late. */
  const mark = (address: string): string => {
    const one = `${Date.now().toString(36)}-${(markCount = (markCount + 1) % 1_000_000)}`;
    marks.current = [...marks.current.slice(-(KEPT_MARKS - 1)), one];
    handed.current = [...handed.current.slice(-(KEPT_MARKS - 1)), address];
    return one;
  };
  const go = (words: string) => {
    setTyped(words);
    if (onList) {
      const next = new URLSearchParams(params);
      if (words.trim()) next.set("q", words);
      else next.delete("q");
      const search = next.toString();
      setParams(next, { replace: true, state: { typed: mark(`${location.pathname}${search ? `?${search}` : ""}`) } });
      return;
    }
    const to = words.trim() ? `/search?${new URLSearchParams({ q: words }).toString()}` : "/search";
    // Said as the box's own: a result chosen from here takes the search's place in the history, so Back goes where Find was opened.
    /*
     * On the search page already, each key replaces it — and so does a key
     * a fast typist presses before the search page has been drawn: the
     * address this face shows is still the one the first key left.
     */
    const searching = onSearch || leftFrom.current === location.key;
    if (!searching) {
      const from = location.key;
      leftFrom.current = from;
      // A step that never landed (refused, or kept by the host) leaves the address as it was: the next key pushes again, never over it.
      window.setTimeout(() => {
        if (leftFrom.current === from && shownKey.current === from) leftFrom.current = null;
      }, 1000);
    }
    navigate(to, { replace: searching, state: { found: true, typed: mark(to) } });
  };
  return (
    <form
      role="search"
      aria-label={onList ? "Narrow this list" : "Find anything"}
      className={classes("graview-find", className)}
      {...sizedBy(size)}
      onSubmit={(event) => {
        event.preventDefault();
        // Enter from a list widens the look to everything the words find.
        if (onList && typed.trim()) navigate(`/search?${new URLSearchParams({ q: typed }).toString()}`);
      }}
    >
      <input
        ref={box}
        type="search"
        data-testid="nav-find"
        value={typed}
        onChange={(event) => go(event.target.value)}
        onKeyDown={(event) => {
          // Escape empties the box, in every engine (Firefox's search field keeps its words); pressed again, the bar gives the keyboard back.
          if (event.key === "Escape" && typed) {
            event.preventDefault();
            go("");
            return;
          }
          // The arrow down from the box goes onto the first thing the words found; Enter there goes to it.
          if (event.key !== "ArrowDown" || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
          const first = document.querySelector<HTMLAnchorElement>('[data-testid="search-hit"] a[href]');
          if (!first) return;
          event.preventDefault();
          first.focus();
        }}
        placeholder={onList ? (named ? narrowing : "Narrow…") : "Find…"}
        aria-keyshortcuts={asks ? "/" : "/ Meta+K Control+K"}
        aria-label={onList ? "Narrow this list" : "Find anything"}
        className="graview-find-box"
      />
      <style>{FIND_CSS}</style>
    </form>
  );
}

/*
 * THE FIND BOX'S LOOK, as rules a design's one class outweighs (`:where`
 * weighs nothing): a bar that wants it 24 px tall says `size={24}`, or
 * `.my-find { --graview-control-height: 24px }`, and needs no `!important`.
 * The room at its end is for the shortcut the app bar says over the box
 * until it is used.
 */
const FIND_CSS = `:where(.graview-find){display:flex;min-width:0;flex:1 1 auto}
:where(.graview-find[data-size=md]){--graview-control-height:36px}
:where(.graview-find-box){box-sizing:border-box;width:100%;min-width:0;height:var(--graview-control-height,30px);padding:0 var(--graview-bar-find-end,10px) 0 10px;font:inherit;font-size:.875rem;color:var(--graview-ink);background:var(--graview-ground);border:1px solid var(--graview-edge);border-radius:8px}`;
