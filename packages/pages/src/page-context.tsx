import type { IntentGuesser, RequestAction, SupportDeclaration } from "@graview/core";
import type { HistoryHost } from "@graview/core/history";
import type { DisplayOptionsHost } from "@graview/core";
import type { LinkSeat } from "@graview/core/rooms";
import { freshAddress, type AnySchema, type Brand, type GraviewApp, type AppVideo, type HostFiles, type HostForms, type ViewerState, type ResolveApp, type LinkedRecords, type Person, type Principal, type Scheme, type Store, type PresenceChannel, type SettingDeclaration, type SignIn, type SubscriptionStore, type DismissalStore, type KeptViews } from "@graview/core";
import { useCallback, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import type { AwaySummary, FieldTyping, KeepLensHost, ProposeChangeHost, ComposeChangeHost, DraftChangeHost, HostMenuItem, MenuSectionSource, OnExport, ReactViewRegistry } from "@graview/react/provider";
import type { HostAi } from "@graview/tools/frame";
import type { BarMenu } from "@graview/primitives/pages";
import type { ToolCall } from "@graview/tools";
import { Onward } from "./onward.js";
import type { ReportLink } from "./report-link.js";


/**
 * The default pages: the product's own site, derived.
 *
 * Traditional on purpose — lists, records, links, forms, the paradigms
 * people already know — but in the POSTURE of a good web page rather than a
 * back office: every route opens with the thing itself, titled in the
 * brand's display face and summarized in the app's own declared words, and
 * the controls recede beneath the content. Nothing here is a template for
 * any one app. It is all read off the declaration, which is what lets one
 * component set read as a household's week, a bid document and a team
 * sheet — and every component is a default registration an app can replace
 * cell by cell, the same move as replacing a view.
 */

export interface PageContext<S extends AnySchema> {
  readonly store: Store<S>;
  readonly principal?: Principal;
  /**
   * The seats a person may sit in, by the names they are offered under — so
   * the history can name another seat's work by that name rather than by
   * the principal's id, where the app has no installation to look it up in.
   */
  readonly seats?: readonly { readonly label: string; readonly principal: Principal }[];
  /** Who else the history may name: a host's directory, which offers nobody a seat (FR-13); and whom chat's `@` offers where the app declares no people kind (`Person.mentionable`). */
  readonly people?: readonly Person[];
  readonly brand?: Brand;
  /**
   * The reader's locale (FR-178): what days, times and numbers are said in
   * on every page — "en-GB" keeps the day first. Wins over the brand's
   * `locale`; en-US when neither says. The framework's words stay English.
   */
  readonly locale?: string;
  /**
   * The person's time zone (Roadmap f-app-time-zone): the IANA zone every
   * instant is said in on every page. Wins over the brand's `timeZone`;
   * the browser's clock when neither says.
   */
  readonly timeZone?: string;

  /** Where the Scene's own face lives, for the cross-links, on a face that is the routed face alone. Default "/". */
  readonly sceneHref?: string;
  /**
   * PAGES AND THE SCENE ARE ONE FACE (Graview HQ
   * feature:f-one-face-by-default): the Scene's own city is drawn under
   * the page, and one control — or a pinch — moves the page itself,
   * continuously, from the window (Page) to a panel beside its place in
   * that city (Nearby) to the whole city (Map) (`one-place.tsx`). Needs
   * `views`, the registry the Scene draws with. On unless said: `false`
   * keeps the routed face alone, with its Scene/Pages switch. An embedded
   * face is the one face too, held to its box where `inBox` says so
   * (`onTheOneFace`).
   */
  readonly sceneUnderPages?: boolean;
  /**
   * THE ONE FACE HELD TO A BOX, NOT THE WINDOW (Graview HQ
   * feature:f-one-face-by-default): for a face drawn in an element of
   * somebody else's page — a docs chapter, a demo in an article. Every
   * layer of the one face (the bar's slot, the page, the city, the boards,
   * the level control and the panel's edge) is drawn inside the nearest
   * element that holds it marked `data-graview-one-face-box`, which is the
   * containing block of each (`contain: layout paint`, as `@graview/embed`
   * draws its root), so none is drawn over the host's page; Page, Nearby
   * and Map are that element's rect, its own page scrolls inside it under
   * the bar, and the level keys move it only while the keyboard is in it.
   * Unsaid, it is `embedded`; where no marked element holds the face, or it
   * is `false`, the one face stands against the window and the window
   * scrolls its page. Read only where `sceneUnderPages` is.
   */
  readonly inBox?: boolean;
  /**
   * WHERE A HOST'S OWN BAR GOES ON THE ONE FACE (FR-239): handed the bar's
   * slot, fixed at the window's top (the box's, `inBox`) over the page and the city, above every
   * layer of the one face (`[data-graview-one-face-bar]`), once it is drawn,
   * and null once it is gone. A host that draws the app's bar itself (the
   * embed's, with `barAbove`) draws it there, so it stays at Page, Nearby
   * and Map, and the page keeps its room under it. Read only where
   * `sceneUnderPages` is.
   */
  readonly onBarSlot?: (slot: HTMLElement | null) => void;
  /**
   * THE SHARE OF A DESK'S WINDOW THE ONE FACE'S PANEL OPENS AT (Graview HQ
   * feature:f-one-face-wider-panel): `0.55` unsaid, held to 0.25–0.75, and
   * never wider than 1192 pixels or than leaves the city 480. A width the
   * person drags the panel to is kept for the app in that browser and wins
   * over it. A phone's sheet is not this. Read only where
   * `sceneUnderPages` is.
   */
  readonly panel?: number;
  /**
   * THE SCENE'S OWN RULES UNDER THE ONE FACE, WHERE THE HOST'S SHEET HAS NONE.
   * A page that writes `themeCss` carries the Scene's rules already and
   * leaves this unsaid. A host whose sheet is `themeBaseCss` — the embed's
   * frame — says its scheme and scope here, and the city's part writes
   * `sceneCss` for them as it is fetched, after the page's first draw and
   * before the city's own rules: the city then draws as it does under
   * `themeCss`, and they are never in the page's first load. Read only
   * where `sceneUnderPages` is.
   */
  readonly sceneRules?: { readonly scheme: Scheme; readonly scope?: string };
  readonly invariantContext?: Readonly<Record<string, unknown>>;
  /**
   * Whether this browser remembers the edits (a ship browser adapter behind
   * the store). When it does, the face says so and offers the way back to
   * the example — the `fresh` address `@graview/ship` reads (`freshAddress`).
   */
  readonly remembers?: boolean;
  /**
   * Whether the face is inside somebody else's page. A standalone face owns
   * its document and its pages are its <main>; embedded, the host owns the
   * landmarks and the face's pages are plain regions of it.
   */
  readonly embedded?: boolean;
  /**
   * Whether a shell of the app's own is already around these pages.
   *
   * A design's shell owns the document's landmark — `graview-pages-design` says so
   * in as many words — and the framework's own pages went on wrapping
   * themselves in `PageMain` underneath it, so every route the design left
   * derived had a main inside a main. Set by the router from the registry,
   * never by an app: it is the same question `embedded` asks (does somebody
   * above me own the landmark) with a different somebody.
   */
  readonly framed?: boolean;
  /**
   * WHETHER THE APP BAR IS ABOVE THE FACE (FR-131): the embed's, which says
   * the app's name, its places, Find, the standing and the person. The
   * derived shell then draws no header of its own — nothing on the bar is
   * said twice — and the face's Find box goes in the bar.
   */
  readonly barAbove?: boolean;
  /**
   * The level each page's own title is said at (FR-131): one below the
   * app's name on the bar — `2` when the bar's is the page's `h1`, the
   * default; deeper when the host says the app's name lower down; `1`
   * under a shell of the app's own that says no heading of its own.
   */
  readonly titleLevel?: 1 | 2 | 3 | 4 | 5 | 6;
  /**
   * THE WAY TO THE OVERVIEW FROM A PAGE (FR-132), when the scene is drawn by
   * whoever holds this face: handed a stop, it goes there; handed none, to
   * the overview from above (a view's `data-place="overview"`, FR-235).
   * Without it a face that owns its page links to `sceneHref`, and an
   * embedded one that draws no scene offers none.
   */
  readonly overview?: (stop?: string) => void;
  /**
   * THE APP'S PICTURES. The view registry the scene draws from; given, every
   * registered place is a page on this face too — an index at `/places`,
   * each lens at `/places/<as>` — the home leads with them, each kind's page
   * lists its own, and the nav mirrors the scene's bar. Absent, the face is
   * the derived site it always was. A registry means a provider under the
   * routes (the same one the embed puts there), so a lens's hooks work with
   * no scene at all.
   */
  readonly views?: ReactViewRegistry<S>;
  /** The reader's own settings, for the provider under the pages when `views` is given. */
  readonly settings?: readonly SettingDeclaration[];
  /** Who else is here, for the same provider. */
  readonly presence?: PresenceChannel;
  /**
   * TYPING TOGETHER (Roadmap f-collab-text): a served store's
   * `remote.typing(node, field)`, so a field typed together is edited live
   * on these pages — with or without `views`, and with no embed around
   * them. Unsaid, a provider's above the pages, else every field is
   * written whole with a Save.
   */
  readonly typing?: (node: string, field: string) => Promise<FieldTyping>;
  /**
   * Where a lens the seat drew is kept (`onKeepLens`): handed the
   * check-clean `add-view` edit, and `remove-view` to take it back. A host
   * that writes the declaration answers `{ kept: true }`; otherwise the
   * lens is the reader's own.
   */
  readonly onKeepLens?: KeepLensHost;
  /**
   * Where a change to the app the seat proposed is applied (`onProposeChange`,
   * Roadmap f-seat-reshape): handed the accepted proposal's card and edits,
   * the host applies it as the person, as one undoable change, and answers
   * `"applied"` or `"declined"`. Unsaid, the seat never offers one.
   */
  readonly onProposeChange?: ProposeChangeHost;
  /** The host's composer and checker for a change to the app (`composeChange`), for a plan the quick ask offers. */
  readonly composeChange?: ComposeChangeHost;
  /** Where a change to the app is shown on this page only before it is kept (`onDraftChange`, Roadmap f-make-any-page-better): "Make “Tasks” better" draws its draft with it. */
  readonly onDraftChange?: DraftChangeHost;
  /** What the host says of "Other ways to show this" (`DisplayOptionsHost`). */
  readonly displayOptions?: DisplayOptionsHost;
  /**
   * THE HOST'S VIEWS (`KeptViews`, Roadmap f-make-this-section-better):
   * where it lends `revise`, "Make this better" on a section of a worker
   * view, kept through it; the place menu's Hide and Delete too. The
   * registry is the host's to tidy (`useTidiedViews`), as `views` is.
   */
  readonly keptViews?: KeptViews;
  /**
   * WHERE "EXPORT CSV" SAVES A LIST (Roadmap f-view-export-csv): handed the
   * CSV text and the file name, for a host that saves files itself. Unsaid,
   * a provider's above the pages, else the browser downloads the file.
   */
  readonly onExport?: OnExport;
  /**
   * A GRAVIEW SIGNATURE: a quiet "Built with Graview" at the foot of the
   * one menu (drawn when `views` is given), linking to graview.dev.
   * Off by default — an app leads with its own name and mark; Graview's own
   * examples turn it on.
   */
  readonly signature?: boolean;
  /**
   * THE AI THE SEAT MAY USE, decided by the host and never by a reader:
   * `{ complete }` (the host's model: prompt in, text out) for open
   * questions and views no template draws, `decide` for typed decisions,
   * `onDevice` to let a model run in the reader's browser — for the
   * provider under the pages when `views` is given. Unsaid, the graph
   * answers alone, and an open question is told AI isn't on here.
   */
  readonly ai?: HostAi;
  /**
   * WHERE "NOTIFY ME" IS KEPT (Roadmap f-notify-subscriptions), for the
   * provider under the pages when `views` is given: the host's store, else
   * the provider's around the face, else the page's own memory.
   */
  readonly subscriptions?: SubscriptionStore;
  /**
   * CHAT WITH THE HOST'S STAFF (Graview HQ feature:f-support-chat): the
   * one menu offers "Chat with support" (`label`) as the host's part's last row
   * (`at: "app"`: among the app's items),
   * and opens a panel that holds the person's thread with them, carried
   * by the host's `transport` and never kept in the app's graph. Each
   * message carries where the person was and what they last could not do.
   * Unsaid, nothing shows.
   */
  readonly support?: SupportDeclaration;
  /**
   * THE HOST'S "REPORT THIS APP" (Graview HQ feature:f-report-this-app-hook),
   * where a reader has no menu to find it in: drawn small at the foot of a
   * site's visitor's page, to the page they are on. A member, who has the
   * one menu, is drawn none: the host puts the link there (`menu.app`).
   * Unsaid, nothing is drawn.
   */
  readonly reportLink?: ReportLink;
  /**
   * THE ONE MENU AS THE HOST FILLS IT (Graview HQ feature:f-one-menu-top-right),
   * as a `Shell`'s and an embed's `menu`: the host's mark at the bar's right
   * end, its search beyond this app, and its rows for This app, This
   * workspace and Global — each a link (`href`, and `target` if it opens
   * elsewhere) or a press (`onSelect`). Seedbed's "Start empty" and "Load
   * the example garden" are two of This app's. Read where the face was
   * handed `views`; unsaid, the menu holds the framework's own.
   */
  readonly menu?: BarMenu;
  /**
   * THE HOST'S GUESS AT WHAT WORDS IN TALK ARE (Graview HQ
   * feature:f-talk-host-intent-guesser): asked by Talk's composer once the
   * words stand still, its answer choosing where they go. It may answer
   * later, decline (anything not an intent), throw or not answer in time;
   * the composer shows and sends the app's own guess (`guessIntent`) until
   * it answers, and never waits for it. Unsaid, the app's own guess alone.
   * It only suggests: the way the composer sends by is the one the person
   * chose, and a guess that differs is offered in one quiet line.
   */
  readonly intentGuesser?: IntentGuesser;
  /**
   * THE HOST'S OWN ACTIONS ON A REQUEST TO THE OWNERS (Graview HQ
   * feature:f-talk-host-request-actions): `{ id, label, run }` each
   * (`RequestAction`), drawn beside where a request stands in a room to the
   * owners, to the app's owners and the host's own seat alone
   * (`answersRequests`). `run` is handed the request (`RequestAsked`) and
   * answers `{ said }` or `{ refused }`, said in place. Unsaid, none.
   */
  readonly requestActions?: readonly RequestAction[];
  /**
   * WHERE THE READER'S "NOT NOW" IS KEPT, for the provider under the pages when `views` is given: what this person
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
   * WHAT A SIGNED-OUT READER COULD GAIN (FR-183): `{ label, run, roles? }`,
   * handed only while the reader is a visitor. Where every act withheld
   * from them is one a member could take, a list's foot, a record's acts
   * and the context menu say `label` as one press that calls `run`, in
   * place of the struck acts, and "Notify me" is not offered. Unsaid, the
   * provider's around the face.
   */
  readonly signIn?: SignIn;
  /**
   * THE SEATS A PERSON WHO OPENS THE APP'S LINK IS SERVED AS (`LinkSeat`):
   * one seat or several — the seat every signed-out visitor shares, and a
   * person signed in who is not a member (`linkVisitor`) holding the role
   * the link gives — or `null` where the link lets in only members. Handed
   * to every seat, a member's too, and again when the app is opened up or
   * closed: a room any of them may read says so before anybody posts, in
   * its composer and in Talk ("People who open this app's link can read
   * this, with your name."). Unsaid, the framework's own rule: whoever
   * comes by the link, holding no role, reads every room that names no
   * readers (`linkSeatsOf`).
   */
  readonly linkSeat?: LinkSeat;
  /**
   * THE QUICK ASK on every page (Roadmap f-quick-ask-framework): ⌘K's bar
   * beside what the page is about, and its answer cards. On by default
   * where `ai` gives a model; `false` draws none — the same setting the
   * Shell's `quickAsk` reads, so one app has it on both faces or neither.
   */
  readonly quickAsk?: boolean;
  /**
   * THE HOST'S FILES (FR-163): where a picture or a document put on a
   * record from these pages is sent. Unsaid, the provider around them
   * says, and without one a file field's editor says this host takes none.
   */
  readonly files?: HostFiles;
  /** Where what a worker view keeps for its viewer goes (`graview.mine`), by the view's name. Unsaid, for the visit. */
  readonly viewerState?: ViewerState;
  /** The app's own video (HQ f-view-names-app-video): what a worker view's `<graview-video data-app="reel">` plays. Unsaid, the provider around these pages says. */
  readonly reel?: AppVideo;
  /** How a view opens and sends the app's visitor forms (HQ feature:f-frame-view-window-open-form-file). Unsaid, the provider around these pages says. */
  readonly forms?: HostForms;
  /**
   * WHERE THE HOST SERVES THE APP'S OWN IMAGES (Roadmap
   * f-brand-marks-under-app-base): `assetsAt(path)` for a path under
   * `/graview/assets/` — the logo, the page icon, an image a script view
   * draws by its path. Unsaid, the provider around these pages says, and
   * without one every path is drawn as it is.
   */
  readonly assetsAt?: (path: string) => string;
  /**
   * THE HOST'S WAY TO NAME ANOTHER APP (FR-171): an app-link field draws as
   * the app `resolveApp` answers — its name, icon and home headline, linked
   * to it — "linked app (no access)" where it says this viewer may not open
   * it, and its address plainly where there is none.
   */
  readonly resolveApp?: ResolveApp;
  /** What the host keeps outside the log, for playback (Roadmap f-playback): its declaration changes (each declaration handed, or asked for by `declarationAt`), and a script view's code at a moment. */
  readonly history?: HistoryHost;
  /**
   * THE HOST'S WAY TO READ ANOTHER APP'S RECORDS (FR-171): a linked record
   * draws with its own card from its home app, as this viewer is told it,
   * "linked record (no access)" where they may not open that app; linking
   * picks from what it lists. Unsaid, the provider around them says.
   */
  readonly linkedRecords?: LinkedRecords;
  /**
   * SECTIONS OF THE CONTEXT MENU the host adds beside its acts, on these
   * pages and, through the provider around them, the scene: each told what
   * the menu was opened on, answering rows or what it draws (`MenuSection`).
   */
  readonly menuSections?: readonly MenuSectionSource[];
  /**
   * THE HOST'S OWN ROWS OF THE CONTEXT MENU (Roadmap
   * f-host-context-menu-items), drawn on these pages after every row of
   * the framework's: each `{ id, label, run, hint?, offered? }` is pressed
   * with the record id or place slug under the pointer and the app's link,
   * the whole address of these pages' home (`HostMenuAt`).
   */
  readonly menuItems?: readonly HostMenuItem[];
  /**
   * The app these pages are of, for the provider under them when `views`
   * is given: the seat's tools and a host's turn describe its places with
   * it (`describe_place`). Unsaid, the app of the provider around them.
   */
  readonly app?: GraviewApp<S>;
  /**
   * THE APP'S AGENT SEAT (Graview HQ feature:f-studio-and-seat-on-the-one-face),
   * as the Scene's `Shell` takes it: handed the call recorder, it draws the
   * seat — `AgentSeat`, a `ChatPanel` — and the bar's inbox holds it in
   * Activity under "The agent's seat", with the calls it makes, whether or
   * not anything has happened yet. Read where the face was handed `views`.
   */
  readonly seat?: (onCall: (call: ToolCall) => void) => ReactNode;
  /**
   * THE WAY INTO THE APP'S OWN DECLARATION (Graview HQ
   * feature:f-studio-and-seat-on-the-one-face): `<StudioPlace app={…} />`
   * from `@graview/studio`, drawn in the one menu as "Edit this app",
   * as on the Scene's own face. Taken as a node because the studio
   * lives in a package this one must not depend on. Read where the face was
   * handed `views`.
   */
  readonly studio?: ReactNode;
}

/**
 * WHETHER A ROUTED FACE IS THE ONE FACE: the page over the Scene's own city.
 * It is wherever the face was handed the `views` the city is drawn with and
 * the host did not say `sceneUnderPages: false` — an embedded face, drawn
 * in a box of somebody else's page, as much as one that owns its page
 * (held to its box there, `inBox`).
 */
export function onTheOneFace(context: { readonly views?: unknown; readonly sceneUnderPages?: boolean | undefined }): boolean {
  if (!context.views) return false;
  return context.sceneUnderPages !== false;
}

/**
 * WHERE A THING STANDS IN THE SCENE (FR-132, FR-137): a link from a page to
 * the scene at a stop — a record in focus, a picture in place. Through the
 * embed's own way when the face is in one that draws the scene; to the
 * scene's address when the face owns its page and is the routed face alone;
 * nowhere, and nothing drawn, on the one face or when there is no scene.
 */
export function SceneLink<S extends AnySchema>({
  context,
  stop,
  title,
  label,
  style,
  className,
  children,
  ...rest
}: {
  readonly context: PageContext<S>;
  readonly stop: string;
  readonly title?: string;
  /** What a screen reader calls it, where its words are a mark ("↗"): the mark is said as nothing at all. */
  readonly label?: string;
  readonly style?: CSSProperties;
  /** A design's own class for the link. */
  readonly className?: string;
  readonly children?: ReactNode;
} & Record<`data-${string}`, string>) {
  // The arrow is drawn, not said: "In the scene, link", never "In the scene north east arrow".
  const words = children ?? (
    <>
      <Onward mark="↗">In the scene</Onward>
    </>
  );
  const named = label ? { "aria-label": label } : {};
  // One face: the city is the camera rising from this page (the button at the window's foot), never another address.
  if (onTheOneFace(context)) return null;
  if (context.overview) {
    const go = context.overview;
    return (
      <a
        href={stop}
        {...rest}
        {...named}
        {...(title ? { title } : {})}
        style={style}
        {...(className ? { className } : {})}
        onClick={(event) => {
          event.preventDefault();
          go(stop);
        }}
      >
        {words}
      </a>
    );
  }
  if (context.embedded) return null;
  return (
    <a href={`${context.sceneHref ?? "/"}${stop}`} {...rest} {...named} {...(title ? { title } : {})} style={style} {...(className ? { className } : {})}>
      {words}
    </a>
  );
}

/** The way back to the example, for a face whose browser remembers. */
export function StartFreshLink() {
  return (
    <a
      href="#fresh"
      data-testid="start-fresh"
      title="Forget every edit made in this browser and return to the example"
      onClick={(event) => {
        event.preventDefault();
        window.location.assign(freshAddress(window.location.href));
      }}
      /*
       * A TARGET, not just a phrase. Inline text at 12.5px is a 15-pixel
       * target — under the 24 WCAG 2.2 asks for, and the only control on the
       * routed face that was: it sits in the footer of every page of every
       * app, so every page of the pages face had exactly one control too
       * small to hit.
       */
      style={{
        color: "inherit",
        display: "inline-flex",
        alignItems: "center",
        minHeight: 24,
        minWidth: 24,
      }}
    >
      Start fresh
    </a>
  );
}

/** Re-render on every applied diff — the page face is as live as the scene. */
export function useStoreTick<S extends AnySchema>(store: Store<S>): number {
  // The version bumps INSIDE the subscription, so the snapshot is stable
  // between diffs — a snapshot that changed on every read would re-render
  // for ever.
  const version = useRef(0);
  const subscribe = useCallback(
    (listener: () => void) =>
      store.subscribe(() => {
        version.current += 1;
        listener();
      }),
    [store],
  );
  return useSyncExternalStore(subscribe, () => version.current, () => 0);
}
