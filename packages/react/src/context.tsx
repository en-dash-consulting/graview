import type {
  AnySchema,
  AppVideo,
  Brand,
  GraviewApp,
  HostFiles,
  HostForms,
  ViewerState,
  ResolveApp,
  LinkedRecords,
  LinkedReads,
  NodeOfSchema,
  Person,
  Presence,
  PresenceDeck,
  PresenceChannel,
  Principal,
  SearchRanker,
  SearchResult,
  SettingDeclaration,
  SignIn,
  Store,
  ViewRegistry,
} from "@graview/core";
import type { DisplayOptionsHost } from "@graview/core";
import { holdsBack, isSharedSeat, memorySubscriptions, openingOf, visitorAskerOf, whenFilled, sayIn, tellTheWatchWhatIsUnseen, roleSeatKey, viewsSeenBy, type DismissalStore, type Place, type KeptViews, type PagesArrangement, type SubscriptionStore } from "@graview/core";
import { NO_AI, type AffordanceProvider, type HostAi } from "@graview/tools/frame";
import { honorSetting, loadSetting, rememberSetting, type ReaderMemory } from "./settings.js";
import { createSeatTalk, type ComposeChangeHost, type DraftChangeHost, type KeepLensHost, type ProposeChangeHost, type SeatTalk } from "./seat-talk.js";
import { createAiDesk, type AiDesk, type AiDeskGraph } from "./ai-desk.js";
import { PRESENCE_SETTINGS, PresenceContext, tabSession, usePresenceState, type AiPresence } from "./presence.js";
import { useActivityState, type ActivityMark, type Attention } from "./activity.js";
import type { ViewState } from "@graview/layout/view";
import { EMPTY_VIEW, aggregateId, edgeOfSelection, isBandAggregate, kindOfCard, kindsOfAggregate, withFocus, withSelection } from "@graview/layout/view";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { afterFirstDraw } from "./lazy-part.js";
import { createPointerStore, type PointerStore, type ScenePoint } from "./pointer.js";
import { HostAssetsContext, HostFilesContext, HostFormsContext, HostReelContext, HostViewerStateContext } from "./files.js";
import { KeptDrawingsContext, useOwnKeptDrawings } from "./kept-drawings.js";
import { useLinkedReads, useLinkedRecords } from "./linked-reads.js";
import type { HostMenuItem, MenuColumn, MenuPage, MenuSectionSource } from "./menu-types.js";
import type { MenuViewSection } from "./view-places.js";

import { createMotionStore, type MotionStore } from "./motion-store.js";
import { foldRobots, type RobotEvent, type RobotState, type SeatNote } from "./robot.js";
import type { ViewComponent, ViewMode } from "./view-registry.js";
import type { HistoryHost } from "@graview/core/history";
import type { RunSaid } from "@graview/core/scene";
import { PlaybackContext, useOwnPlayback, useReadersServed, type Playback } from "./past.js";
import { TypingContext, type FieldTyping } from "./typing.js";

export type { ViewMode } from "./view-registry.js";

/** Which visual scheme the scene is drawn in. */
export type Scheme = "light" | "dark";

/** Where "Export CSV" saves a list (Roadmap f-view-export-csv): handed the CSV text and the file name it is written as. */
export type OnExport = (csv: string, filename: string) => void | Promise<void>;

/**
 * A menu asked for at a point — and, when the gesture landed on something,
 * WHAT it landed on.
 *
 * The point alone was enough to draw the menu and not enough to order it: a
 * right-click on the fourth of six late tasks produced the same list as a
 * right-click on the first, led by whichever repair the rule happened to
 * name first. `on` is the thing under the pointer, and it reaches the
 * derivation as its focus so the menu opens on the press.
 */
/** One person a reader may sit down as, for an app that declares roles. */
export interface Seat {
  readonly label: string;
  readonly principal: Principal;
}

/**
 * THE KEY THAT TAKES THE KEYBOARD FROM A CARD TO ITS ACTS.
 *
 * On a phone the acts live in a folded sheet, and from the keyboard the
 * sheet's toggle was a walk of a dozen Tabs past every other card from the
 * card you were on. Whatever draws the acts — the Shell's seat — lends the
 * scene this door; a card with the keyboard on it then answers `key` the
 * way it answers a right-click, and says so (`aria-keyshortcuts`). With no
 * seat drawn there is no door, and the card claims no key.
 */
export interface ActsDoor {
  /** The key, as `aria-keyshortcuts` names it: one letter, pressed on the card. */
  readonly key: string;
  /** Open the acts and put the keyboard on them; `from` is where it comes back to. */
  open(from: HTMLElement): void;
}

/**
 * The event the bar asks the routed face's menu to open with, on the face
 * (Roadmap f-place-menu-views); its `detail` is the menu, placed. Beside the
 * menu's own shape so the face hears it without fetching what the bar says.
 */
export const PLACE_MENU_EVENT = "graview:place-menu";

export interface PointerMenu {
  readonly x: number;
  readonly y: number;
  /** The node or edge the gesture landed on, when it landed on one. */
  readonly on?: string | undefined;
  /**
   * WHAT THE ACTS ARE DERIVED FOR, when not the selection. The routed face
   * selects nothing: a right-click on a row there names the row's record
   * here, on a list's empty ground the list's kind, on the home nothing.
   */
  readonly about?: readonly string[] | undefined;
  /** The face that opened it; the scene when unsaid. */
  readonly face?: "scene" | "pages" | undefined;
  /** The field of `on` it was opened on, on a record's page. */
  readonly field?: string | undefined;
  /** The place (a lens) it was opened in. */
  readonly place?: string | undefined;
  /** The address it was opened on, when that was a link. */
  readonly href?: string | undefined;
  /** The act it was opened on, by its declared name: a record's act, a list's way to begin one. */
  readonly act?: string | undefined;
  /** The column it was opened in (`MenuTarget.column`). */
  readonly column?: MenuColumn | undefined;
  /** The section of a worker view it was opened in (`MenuTarget.section`): the menu is headed with its name. */
  readonly section?: MenuViewSection | undefined;
  /** The routed face's page it was opened on (`MenuTarget.page`). */
  readonly page?: MenuPage | undefined;
  /**
   * AN ACT TO BEGIN AT ONCE, its form open under it with these values
   * already given — "Add a task in Doing" from a column's menu: the add act,
   * the column's field given its value, asking only what is left.
   */
  readonly begin?: { readonly act: string; readonly given: Readonly<Record<string, unknown>> } | undefined;
  /** What the menu is headed with, when not the name of what it is about: a place's title. */
  readonly title?: string | undefined;
  /** Where the keyboard goes back to when it closes; the card it was opened on when unsaid. */
  readonly returnTo?: HTMLElement | null | undefined;
}

/** A box in scene coordinates: where something is drawn. */
export interface DrawnBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What a mounted scene lends the context: its own answer to "where is". */
export interface SceneHandle {
  whereIs(id: string): DrawnBox | null;
}

/**
 * WHAT THE APP'S OWN ACTOR DID WHILE A READER WAS AWAY, as a host hands it:
 * how many things it did on its own (`tidied`) and, when the host counted
 * them, how many suggestions wait (`waiting`). `whileAway` from
 * `@graview/tools/tidy` returns one; any object with these keys does.
 */
export interface AwaySummary {
  readonly tidied: number;
  readonly waiting?: number;
  /**
   * HOW MANY AGREE WITH ONE THAT WAITS (Roadmap f-votes-shared-seat): the
   * most people whose vote stands for a waiting suggestion, said in the
   * tray's line, "3 readers agree with one that waits". `whileAway` counts it.
   */
  readonly agreed?: number;
}

/**
 * ONE OF A HOST'S NOTIFICATIONS, IN THE INBOX'S "FOR YOU" (Roadmap
 * f-app-bar-calm): what the host tells this person — an invitation, a
 * digest, a mention — said in a line, with a line under it where the host
 * gives one, when it came, and where it goes: a link (`href`, `target`) or
 * a press (`onSelect`). Counted on the bell until it is `read`.
 */
export interface HostNotification {
  readonly id: string;
  readonly title: string;
  readonly body?: string;
  /** When it came, ISO. */
  readonly at?: string;
  readonly href?: string;
  readonly target?: string;
  readonly onSelect?: () => void;
  /** Already read: listed, and no dot on the bell. A notice with `needs` is counted whether read or not. */
  readonly read?: boolean;
  /**
   * THIS ASKS SOMETHING OF THE PERSON (Roadmap f-inbox-needs-you-first): a
   * proposal to review, a workflow that failed. Listed under Needs you and
   * counted on the bell for as long as the host hands it, read or not; unsaid,
   * it is an Update, listed, its unread drawn as the bell's dot and not counted.
   */
  readonly needs?: boolean;
}

export interface GraviewContextValue<S extends AnySchema> {
  /**
   * The app as this seat is served it (`store.seenBy(seat)`): what its sight
   * reaches, through the seq it is served (`store.servedSeq`) — the head
   * today, though a policy may serve a seat behind it. Acts still go to the
   * store itself and are judged at the head.
   */
  readonly store: Store<S>;
  /**
   * The scheme, so the RENDERER can match it. Depth is drawn differently in
   * daylight and in the dark, and a plane that recedes by losing light looks
   * wrong on paper.
   */
  readonly scheme: Scheme;
  readonly views: ViewRegistry<S, ViewComponent<S>>;
  readonly view: ViewState;
  setView(next: ViewState | ((current: ViewState) => ViewState)): void;
  /**
   * The view the app OPENED ON — the landing stop. The wordmark returns
   * here, the way a site's logo returns to its front page; remembered at
   * mount so navigation cannot redefine what "home" means.
   */
  readonly homeView: ViewState;
  readonly selection: readonly string[];
  setSelection(next: readonly string[] | ((current: readonly string[]) => readonly string[])): void;
  /**
   * Where a context menu was asked for, in viewport coordinates.
   *
   * Selection stopped moving the view, so the actions want to be near the
   * thing rather than only in a strip at the bottom. This is the anchor; the
   * workbench draws the same derived affordances there that it draws in the
   * strip, because there must not be two renderings of an action.
   */
  readonly menuAt: PointerMenu | null;
  setMenuAt(at: PointerMenu | null): void;
  /**
   * WHERE SOMETHING IS DRAWN, RIGHT NOW — the spatial API everything later
   * stands on. `id` is a node id, `kind:<kind>`, `aggregate:<kind>` or a
   * Place slug; the answer is its box in scene coordinates from the CURRENT
   * frame, so it rides the tween and the pan. A node not drawn itself
   * answers as the nearest drawn container, the rule the connectors use.
   * Null when nothing is drawing (no scene mounted, or the id is nowhere).
   */
  whereIs(id: string): DrawnBox | null;
  /**
   * The pointer over the scene, for whoever subscribes — and a quiet scene
   * runs no listener at all: the store counts its subscribers and the scene
   * attaches on the first, detaches on the last.
   */
  readonly pointer: PointerStore;
  /** Whether the scene is moving: set by the scene, read with `useSceneStill`. */
  readonly motion: MotionStore;
  /** The scene says what it is drawing. Nobody else calls this. */
  registerScene(handle: SceneHandle | null): void;
  /**
   * THE ROBOTS: one body per agent participant, standing where it read,
   * wrote, was refused or is asking — folded from the same events the
   * activity marks are folded from, plus what the seat itself says.
   */
  readonly robots: ReadonlyMap<string, RobotState>;
  /** Tell the robots something the log cannot: a refusal, a question, a reply, a follow. */
  noteSeat(event: SeatNote): void;
  /**
   * The seat this tab's interactive surfaces act as, so the one-press seat
   * and the chat are ONE robot: the seat registers its name and the chat
   * writes as it. Null until a seat sits down; the chat then writes as
   * "chat".
   */
  readonly seatWho: string | null;
  registerSeatWho(who: string | null): void;
  /** The way from a card to its acts, lent by whatever draws them; null when nothing does. */
  readonly actsDoor: ActsDoor | null;
  registerActsDoor(door: ActsDoor | null): void;
  /**
   * THE CONVERSATION WITH THE SEAT, held by the app rather than by the face
   * drawing it (see `seat-talk.ts`): the turns, what became of each
   * proposal, whether the seat is open and at which foot. A face switch
   * keeps it; Find's "Ask:" row asks through it.
   */
  readonly seatTalk: SeatTalk;
  /** Where the reader's own choices are kept: the host's, or the page's storage when it gave none. */
  readonly memory?: ReaderMemory;
  /**
   * WHO IS WHERE. The others on this map, by participant; whose stop this
   * tab is adopting; how this tab is seen; and this tab's own session —
   * the third part of every participant key, on its ops and its figure alike.
   */
  readonly who: ReadonlyMap<string, Presence>;
  /** The app's AI said here while it thinks for this person, or gone (`PresenceState.aiHere`, Roadmap f-menu-type-anything). */
  aiHere(presence: AiPresence | null): void;
  readonly following: Presence | null;
  follow(participant: string | null): void;
  /**
   * Says where this tab is on a face that is not the scene: the routed face
   * hands the stop its page is on the scene, so the others see where the
   * reader is on either face (FR-155); null hands it back to the scene's view.
   */
  sayWhere(stop: string | null): void;
  /** Where this tab stands in a deck it presents, and whether it leads it; null once it has left it (`PresenceState.sayDeck`, Graview HQ feature:f-present-lead-and-follow). */
  sayDeck(deck: PresenceDeck | null): void;
  readonly sharing: { readonly participant: string; readonly name: string } | null;
  readonly session: string;
  /**
   * THE AI THE HOST GAVE THE SEAT (`ai` on the provider): its model, its
   * decision provider, whether a model may run on this device. Decided
   * once, in code — a reader is never asked which machine answers.
   */
  readonly ai: HostAi;
  /**
   * THE INLINE AI'S DESK: the interactions Activity draws and the ghost
   * waiting to be accepted, held by the app so both faces read one.
   */
  readonly aiDesk: AiDesk;
  /** THE HOST'S WAY TO NAME ANOTHER APP (`resolveApp` on the provider, FR-171), where an app-link field asks it. */
  readonly resolveApp?: ResolveApp | undefined;
  /** THE HOST'S WAY TO READ ANOTHER APP'S RECORDS (`linkedRecords` on the provider, FR-171), where a linked record is drawn or picked. */
  readonly linkedRecords?: LinkedRecords | undefined;
  /** THE HOST'S SECTIONS OF THE CONTEXT MENU (`menuSections` on the provider, else the provider's around it). */
  readonly menuSections?: readonly MenuSectionSource[] | undefined;
  /** THE HOST'S OWN ROWS OF THE CONTEXT MENU (`menuItems` on the provider, else the provider's around it). */
  readonly menuItems?: readonly HostMenuItem[] | undefined;
  /** THE APP'S LINK A HOST'S OWN ROW IS HANDED where no face says it (`menuLink` on the provider, else the provider's around it). */
  readonly menuLink?: (() => string) | undefined;
  /** THE HOST'S VIEWS, AS THE PLACE MENU TIDIES THEM (`keptViews` on the provider, else the provider's around it): read with `useKeptViews` from `@graview/primitives`. */
  readonly keptViews?: KeptViews | undefined;
  /** WHERE "EXPORT CSV" SAVES A LIST (`onExport` on the provider, else the provider's around it); unsaid, the browser downloads it. */
  readonly onExport?: OnExport | undefined;
  /**
   * WHERE "NOTIFY ME" IS KEPT (Roadmap f-notify-subscriptions): the host's
   * `subscriptions`, else the provider's around it, else this page's own,
   * in memory. The menu's sheet, Activity's list and the chat's tools all
   * keep the reader's subscriptions here.
   */
  readonly subscriptions: SubscriptionStore;
  /** WHERE THE READER'S "NOT NOW" IS KEPT: the host's `dismissals`; unsaid, the Suggested tray keeps its own in the page. */
  readonly dismissals?: DismissalStore | undefined;
  /** WHAT THE APP'S OWN ACTOR DID WHILE THE READER WAS AWAY: the host's `whileAway`. */
  readonly whileAway?: AwaySummary | undefined;
  /** THE HOST'S NOTIFICATIONS, in the inbox's "For you": the host's `notifications`, else the provider's around it. */
  readonly notifications?: readonly HostNotification[] | undefined;
  /** Told the ids of the unread notifications a person has just been shown in "For you": the host's `onNotificationsSeen`, else the provider's around it. */
  readonly onNotificationsSeen?: ((ids: readonly string[]) => void) | undefined;
  /** HOW EACH WORKFLOW'S LAST RUN WENT: the host's `workflowRuns`, else the provider's around it. */
  readonly workflowRuns?: WorkflowRuns | undefined;
  /**
   * WHAT A SIGNED-OUT READER COULD GAIN (FR-183): the host's `signIn`, else
   * the provider's around it. Given, the reader is a visitor: the menu and
   * the Inspector say its line where every withheld act is a member's, and
   * "Notify me" is not offered.
   */
  readonly signIn?: SignIn | undefined;
  /** The far records this viewer has been told, read at once: what a linked record draws from, as the rule language reads them (`@graview/core/linked`). */
  readonly linkedReads?: LinkedReads | undefined;
  /** Whether a hand has panned or dragged in this tab, so "moved" on the bar means a move somebody made. */
  readonly movedByHand: boolean;
  noteMoved(): void;
  /**
   * The seats a reader may sit in, and how to sit down in one.
   *
   * A policy nobody can feel is a policy nobody believes. An app that
   * declares roles can offer the seats that hold them, and the bar draws a
   * control for them — the same way an embed's strip already did, except
   * that the demo people actually open is the app, not the embed.
   *
   * Empty when the app offers none, which is every app that has no policy.
   */
  readonly seats: readonly Seat[];
  /**
   * THE PEOPLE THE APP MAY NAME, apart from the seats (FR-13): a host's
   * directory of who has an account here, so the rail and the pages say
   * "Nick" for an op a member made, without anybody being offered a seat.
   */
  readonly people: readonly Person[];
  /** Sit down in one of `seats`. A no-op when the app offered none. */
  takeSeat(principal: Principal): void;
  /**
   * The settings this app declares as the READER's, and what this reader
   * has them set to. The profile pane draws exactly these; nothing else
   * needs to know a setting exists, because the shell has already carried
   * the answer to the root element that every surface is sized against.
   */
  readonly settings: readonly SettingDeclaration[];
  readonly settingValues: Readonly<Record<string, string>>;
  chooseSetting(name: string, value: string): void;
  /**
   * A relation singled out for emphasis, by edge kind, or null for none.
   *
   * Hovering a row of the relation key names the relation whose lines should
   * come forward while the rest recede — which is what makes the legend part
   * of the picture instead of a caption beside it. Held here for the same
   * reason selection is: the key is chrome and the connectors are the
   * scene's, and the two must agree about which relation is being asked
   * about.
   */
  readonly emphasis: string | null;
  setEmphasis(kind: string | null): void;
  /**
   * What has just happened, per node, for a few seconds.
   *
   * Here for the same reason selection is: the scene, the chrome and an agent
   * seat must be looking at the same activity, or the picture and the list
   * disagree about what just happened.
   */
  readonly activity: ReadonlyMap<string, ActivityMark>;
  /** Report something looked at. A read leaves no diff, so it has to be told. */
  noteAttention(note: Attention): void;
  /**
   * Who is using this installation.
   *
   * Not a UI concern with a UI copy of the rules: this is the principal the
   * store enforces against and the log attributes to. The interface reads it
   * to decide what to OFFER; the store decides what to allow, and the two
   * cannot drift because they are the same object.
   */
  readonly principal: Principal;
  /**
   * The kinds not drawn for this seat at this stop: a workspace's disabled
   * modules, the administered modules this seat may not see, and the ones
   * it may see but has not asked to. One set, so the scene, the shelf, the
   * chat and the pages never disagree about what is there.
   */
  readonly hiddenKinds: ReadonlySet<string>;
  /**
   * The modules drawn only for those who administer them, as this seat
   * meets them: whether it may show each, and whether it is shown now.
   */
  readonly administered: readonly AdministeredModule[];
  /**
   * The intelligence this installation runs, as affordance providers.
   *
   * Held here so every suggestion surface derives from the same set — the
   * inspector, the pointer menu and a seat must not disagree about which
   * providers exist. Absent means the defaults.
   */
  readonly providers?: readonly AffordanceProvider<S>[];
  /**
   * Whose product this is: name, wordmark, typography, palette.
   *
   * Absent means the framework's own, which is what makes branding an
   * installation a matter of passing one object rather than forking the
   * components that read it.
   */
  readonly brand?: Brand;
  /** Where a lens the seat drew is kept: the host's, when it keeps one (`GraviewProviderProps.onKeepLens`). */
  readonly onKeepLens?: KeepLensHost;
  /** Where a change to the app the seat proposed is applied: the host's, when it gave one (`GraviewProviderProps.onProposeChange`). */
  readonly onProposeChange?: ProposeChangeHost;
  /** The host's composer and checker for a change to the app (`GraviewProviderProps.composeChange`). */
  readonly composeChange?: ComposeChangeHost;
  /** Where a change to the app is shown on this page only, not kept (`GraviewProviderProps.onDraftChange`). */
  readonly onDraftChange?: DraftChangeHost;
  /** What the host says of "Other ways to show this" (`GraviewProviderProps.displayOptions`). */
  readonly displayOptions?: DisplayOptionsHost;
  /** The app this is mounted with (`GraviewProviderProps.app`), or the one it is drawn inside. */
  readonly app?: GraviewApp<S> | undefined;
  /** The reader's locale the host passed (`GraviewProviderProps.locale`, FR-178), or the one it is drawn inside. */
  readonly locale?: string | undefined;
  /** The person's time zone the host passed (`GraviewProviderProps.timeZone`), or the one it is drawn inside. */
  readonly timeZone?: string | undefined;
}

/** What the Scene reads of a host's log of workflow runs: the last run of one, by name (`WorkflowLog` from `@graview/tools/workflows` has it). */
export interface WorkflowRuns {
  last(name: string): RunSaid | undefined;
}

/** The provider's value; exported for `KeptViewsProvider` (./tidied-views.ts), never from a barrel. */
export const GraviewContext = createContext<GraviewContextValue<AnySchema> | null>(null);

/**
 * Which mode the view being rendered right now is in.
 *
 * `mode` already arrives as a prop, and every view author was expected to
 * thread it into whatever primitive needed it — which is the kind of contract
 * that holds for the framework's own views and quietly does not for anyone
 * else's. Three apps in, the app-written views were still drawing card
 * furniture on a full page because nobody remembers a prop they only need on
 * one screen.
 *
 * So the primitives read it themselves. A view can still say `variant`
 * explicitly and win; the context is only what happens when it says nothing.
 */
const ViewModeContext = createContext<ViewMode>("scene");

export function ViewModeProvider({
  mode,
  children,
}: {
  readonly mode: ViewMode;
  readonly children: ReactNode;
}) {
  return <ViewModeContext.Provider value={mode}>{children}</ViewModeContext.Provider>;
}

/** How the surrounding view is being drawn. `scene` outside any view. */
export function useViewMode(): ViewMode {
  return useContext(ViewModeContext);
}

/**
 * Nobody in particular. A store with no policy permits this principal
 * everything, which is what makes permission opt-in rather than a tax every
 * app pays before it has decided it has users.
 */
const ANONYMOUS: Principal = { kind: "human" };
/** The name the app's AI says what it said by, in a conversation kept in the graph: the name it stands among who is here by. */
const AI_SAID_AS = "Graview";
const NO_SEATS: readonly Seat[] = [];
const NO_PEOPLE: readonly Person[] = [];
const NO_SETTINGS: readonly SettingDeclaration[] = [];

/** One shared empty, so "nothing selected" is referentially stable. */
const EMPTY_SELECTION: readonly string[] = [];

export interface AdministeredModule {
  readonly name: string;
  readonly description?: string;
  readonly kinds: readonly string[];
  /** Whether this seat may run any of the module's acts, and so may see it. */
  readonly canShow: boolean;
  /** Whether the stop shows it. Never true when `canShow` is false. */
  readonly shown: boolean;
}

export interface GraviewProviderProps<S extends AnySchema> {
  readonly store: Store<S>;
  readonly views: ViewRegistry<S, ViewComponent<S>>;
  readonly initialView?: ViewState;
  readonly scheme?: Scheme;
  /**
   * Start with something already selected.
   *
   * The deep-link case again: "here is the thing I am talking about" is a
   * legitimate way to arrive, and the interface should open with its actions
   * already on screen rather than making the arrival a second gesture.
   */
  readonly initialSelection?: readonly string[];
  /** Defaults to an unroled human, which a store with no policy permits everything. */
  readonly principal?: Principal | undefined;
  /**
   * AS READERS SEE IT (Roadmap f-publishing-lifecycle): in an app that
   * publishes, `"published"` shows a collaborator the app as readers are
   * served it — the last publish — to preview it before publishing; acts
   * still land on the head. Absent, `?as=published` in the page's address
   * says it; otherwise the seat is served as it is.
   */
  readonly as?: "head" | "published";
  /**
   * The seats a reader may take. The first is where they start unless
   * `principal` says otherwise; the bar draws a control when there are two
   * or more, and nothing at all when there are none.
   */
  readonly seats?: readonly Seat[] | undefined;
  /** Told when a seat is taken, for a host that keeps the choice (a URL, storage). */
  readonly onSeat?: (principal: Principal) => void;
  /**
   * Who the app may name: a host's directory, kept apart from the seats so
   * naming a member never offers to sit as them. Changes as the host's do.
   */
  readonly people?: readonly Person[] | undefined;
  /**
   * Where the reader's own choices are kept. The page's `localStorage` by
   * default, which a sandboxed frame refuses; a host passes its own.
   */
  readonly memory?: ReaderMemory | undefined;
  /** How long a participant the presence channel told of stands without a fresh word. */
  readonly presenceTtlMs?: number | undefined;
  /** The app's declared reader settings — `app.settings`, which is what they are when unsaid. */
  readonly settings?: readonly SettingDeclaration[];
  /**
   * The channel that carries who is where — `createBroadcastPresence` beside
   * the browser adapter, or a remote store's own. Without one this tab
   * broadcasts nothing and draws nobody, which is what an embed wants
   * unless it opts in.
   */
  readonly presence?: PresenceChannel | undefined;
  /**
   * TYPING TOGETHER (Roadmap f-collab-text): a served store's
   * `remote.typing(node, field)`. Given, a field typed together is edited
   * live — each keystroke sent as it is typed, others' carets drawn in it;
   * unsaid, under a provider that was handed one, that one's.
   */
  readonly typing?: ((node: string, field: string) => Promise<FieldTyping>) | undefined;
  readonly brand?: Brand | undefined;
  /**
   * THE READER'S LOCALE (FR-178): what days, times and numbers are said in
   * on every face under this provider — the Scene's labels, a glance, the
   * pages, the calendar, the seat — "en-GB" for a reader in Britain. A host
   * passes the reader's (`navigator.language`, an account setting); it wins
   * over the app's own `brand.locale`, and en-US is said when neither is.
   * The framework's own words stay English. One page says one locale: the
   * provider drawn last says it for the page.
   */
  readonly locale?: string | undefined;
  /**
   * THE PERSON'S TIME ZONE (Roadmap f-app-time-zone): the IANA zone every
   * instant is said in under this provider — a list, a record's page, a
   * card, an act's sentence, Activity, the date editor and what a view is
   * handed. A host passes it where a person chose one (an account
   * setting); it wins over the app's own `brand.timeZone`, and the
   * browser's clock is said when neither is.
   */
  readonly timeZone?: string | undefined;
  /**
   * WHERE A LENS THE SEAT DREW IS KEPT (`KeepLensHost`): handed the
   * check-clean `add-view` edit when a reader presses "Keep as a lens", and
   * the `remove-view` edit when they take it back. A host that writes the
   * declaration (a document app's server, a dev server) answers
   * `{ kept: true }`; otherwise the lens is kept as the reader's own.
   */
  readonly onKeepLens?: KeepLensHost | undefined;
  /**
   * WHERE A CHANGE TO THE APP THE SEAT PROPOSED IS APPLIED (`ProposeChangeHost`,
   * Roadmap f-seat-reshape): handed the proposal a person accepted on the
   * seat's card — "we also need who's driving" read as a person kind and
   * an owner link, composed by code — the host previews and applies it
   * under its own policy, as the person, as one undoable change, and
   * answers `"applied"` or `"declined"`. Unsaid, the seat never offers a
   * change to the app: the tool does not exist for it.
   */
  readonly onProposeChange?: ProposeChangeHost | undefined;
  /**
   * THE HOST'S COMPOSER AND CHECKER FOR A CHANGE TO THE APP (Roadmap
   * f-menu-type-anything; `composeAppChange` from `@graview/core/compose`
   * is one): what lets the quick ask offer a missing capability as one plan
   * that finishes the ask — the app's change and the records — rehearsed
   * before it is offered. Unsaid, the card says what is missing and who
   * could add it, with no plan.
   */
  readonly composeChange?: ComposeChangeHost | undefined;
  /**
   * A CHANGE TO THE APP SHOWN ON THIS PAGE ONLY (`DraftChangeHost`, Roadmap
   * f-make-any-page-better): "Make “Tasks” better" draws the page with
   * drafted view-spec edits before they are kept; the host lays the changed
   * app over this page alone and answers how to put it back. Unsaid, the
   * card says what would change without drawing it.
   */
  readonly onDraftChange?: DraftChangeHost | undefined;
  /**
   * "OTHER WAYS TO SHOW THIS" (`DisplayOptionsHost`, Roadmap
   * f-display-options-switch): further options a host hands in, what it
   * remembers being chosen, and where it hears what was kept. Unsaid, the
   * options are the ones the declaration can draw.
   */
  readonly displayOptions?: DisplayOptionsHost | undefined;
  /** Extra or replacement affordance providers (e.g. an LLM intelligence). */
  readonly providers?: readonly AffordanceProvider<S>[];
  /**
   * THE APP THIS IS MOUNTED WITH: its home, lenses, views and arrangement.
   * The seat hands it to its tools and to a host's turn, so `describe_place`
   * says what a lens or the home shows, as it does over `graview mcp`.
   * Unsaid, it is the app of the provider this is drawn inside, if any;
   * `mount` and `<Embed>` pass theirs. Its `settings` are the reader
   * settings when `settings` is unsaid.
   */
  readonly app?: GraviewApp<S> | undefined;
  /**
   * THE AI THE SEAT MAY USE, decided here by the host and nowhere by a
   * reader: `complete` (the host's model) for open questions and views no
   * template draws, `decide` for typed decisions, `onDevice` to let a model
   * run in the reader's browser. Unsaid, the graph answers alone and the
   * seat says so when an ask needs more.
   */
  readonly ai?: HostAi | undefined;
  /**
   * THE HOST'S FILES (FR-163): where a picture or a document put on a
   * record is sent — `upload` answers the value the record keeps — with the
   * most it takes and the kinds. Unsaid, a file field's editor says this
   * host takes no files.
   */
  readonly files?: HostFiles | undefined;
  /** WHERE WHAT A WORKER VIEW KEEPS FOR ITS VIEWER GOES (`graview.mine`): the host's, by the view's name. Unsaid, for the visit, in this page's memory. */
  readonly viewerState?: ViewerState | undefined;
  /**
   * THE APP'S OWN VIDEO (HQ f-view-names-app-video): the reel the host keeps
   * for the whole app — `{ href, poster, duration, playable }` and the rest
   * of `AppVideo`. A worker view places it with `<graview-video
   * data-app="reel">` and reads its facts in `props.theme.reel`; the view is
   * never handed its address. Unsaid, such an element draws nothing and the
   * host's problems say why.
   */
  readonly reel?: AppVideo | undefined;
  /**
   * HOW A VIEW OPENS AND SENDS THE APP'S VISITOR FORMS (HQ
   * feature:f-frame-view-window-open-form-file): where a form's own page is
   * (`href`), and one answer to it taken as that page takes one (`submit`)
   * — over a served store, `remoteForms` of `@graview/ship/browser`. Unsaid,
   * a view that asks is refused in a sentence.
   */
  readonly forms?: HostForms | undefined;
  /**
   * WHERE THE HOST SERVES AN APP'S OWN IMAGES (Roadmap
   * f-brand-marks-under-app-base): `assetsAt(path)` for a path under
   * `/graview/assets/` — a host serving each app under a base
   * (`/a/<app>/`) answers `base + path` — so the brand's logo, its page
   * icon and an image a script view draws by its path load there. Inline
   * SVG, an emoji and any other address are drawn as given. Unsaid, every
   * path as it is.
   */
  readonly assetsAt?: ((path: string) => string) | undefined;
  /**
   * THE HOST'S WAY TO NAME ANOTHER APP (FR-171): `resolveApp(address,
   * viewer)` answers an app-link field's app — its name, icon, home
   * headline and where it opens — `{ denied: true }` when this viewer may
   * not open it, or null. Unsaid, the field draws its address plainly.
   */
  readonly resolveApp?: ResolveApp | undefined;
  /**
   * WHAT THE HOST KEEPS OUTSIDE THE LOG, for playback (Roadmap f-playback):
   * the declaration changes it knows, each with the declaration it began
   * or `declarationAt(seq)` to ask for it when playback reaches it, and
   * `viewAt(name, seq)`, a script view's code as it stood then. Unsaid,
   * the past is drawn under this declaration and with today's views.
   */
  readonly history?: HistoryHost | undefined;
  /**
   * THE HOST'S WAY TO READ ANOTHER APP'S RECORDS (FR-171): a relation to
   * another app's kind (`"to": ["@nick/house/house"]`) draws the linked
   * record as `linkedRecords.resolve(ref, viewer)` answers it — its card,
   * describe line and the fields this viewer may see there — picks one
   * from `find`, and opens it with `open` or its `href`. A computed value
   * or a rule that walks the link reads it as this viewer. Unsaid, a linked
   * record reads as not read.
   */
  readonly linkedRecords?: LinkedRecords | undefined;
  /**
   * SECTIONS OF THE CONTEXT MENU, beside the acts it derives — on the scene
   * and on the pages alike. Each is told what the menu was opened on and
   * answers a section (rows, or what it draws) or nothing.
   */
  readonly menuSections?: readonly MenuSectionSource[] | undefined;
  /**
   * THE HOST'S OWN ROWS OF THE CONTEXT MENU (Roadmap
   * f-host-context-menu-items), drawn after every row of the framework's on
   * either face: each a `{ id, label, run, hint?, offered? }`, pressed with
   * the record id or place slug under the pointer and the app's link
   * (`HostMenuAt`). Unsaid, the provider around this one's.
   */
  readonly menuItems?: readonly HostMenuItem[] | undefined;
  /**
   * THE APP'S LINK A HOST'S OWN ROW IS HANDED (`HostMenuAt.link`), where no
   * face says it: `mount` gives the whole address of the app's home on the
   * host's page. Unsaid, the provider around this one's, else this page's
   * address without its `#`.
   */
  readonly menuLink?: (() => string) | undefined;
  /**
   * THE HOST'S VIEWS, AS THE PLACE MENU TIDIES THEM (Roadmap
   * f-place-menu-views): `{ current, onChange, hide, show, remove, restore,
   * lens? }` (`KeptViews` from `@graview/core`). Given, right-clicking a
   * place in the bar or its drop-down offers Hide and Delete for a script
   * view — and, with `lens`, a declared lens — where `current().may` says
   * this viewer may, and the drop-down's foot lists what is Hidden and
   * Recently deleted. The views it lists as hidden or deleted are tidied
   * out of the registry the frame hands its faces (`useTidiedViews`).
   * Unsaid, the provider around this one's, else nothing is offered.
   */
  readonly keptViews?: KeptViews | undefined;
  /**
   * WHERE "EXPORT CSV" SAVES A LIST (Roadmap f-view-export-csv): handed the
   * CSV text and the file name a place's list is written as, for a host
   * that saves files itself — a service that keeps them, a guest frame
   * that may not download. Unsaid, the provider around this one's, else
   * the browser downloads the file.
   */
  readonly onExport?: OnExport | undefined;
  /**
   * WHERE "NOTIFY ME" IS KEPT (Roadmap f-notify-subscriptions): a person's
   * subscriptions — made from the context menu, a record's page, after an
   * act, or by the chat — are kept here: `{ list, add, remove, onChange? }`
   * over the host's own storage (`remoteSubscriptions` from
   * `@graview/ship/browser` for a served store). Unsaid, the provider
   * around this one's, else this page's memory, gone with the page. Who is
   * told of a match is the host's to decide where commits land: its server
   * (`createStoreHandler`'s `onSubscriptionMatch`), or, for a store that
   * lives in the page, `watchSubscriptions` from `@graview/core/subscriptions`.
   */
  readonly subscriptions?: SubscriptionStore | undefined;
  /**
   * WHERE THE READER'S "NOT NOW" IS KEPT: what this person put out of sight
   * in the Suggested tray (`Dismissal`, `@graview/core/tidying`) — their own
   * state, never the app's — as `{ list, dismiss, onChange? }` over the
   * host's storage, beside what else it keeps of them. Unsaid, the tray
   * keeps them in this browser (localStorage, where the page may use it,
   * else the page's memory).
   */
  readonly dismissals?: DismissalStore | undefined;
  /**
   * WHAT THE APP'S OWN ACTOR DID WHILE THE READER WAS AWAY, as the host
   * worked it out (`whileAway` from `@graview/tools/tidy` is one): the
   * Suggested tray says "3 suggestions waiting · tidied 12 things while you
   * were away" from it, and nothing while there is nothing to say.
   */
  readonly whileAway?: AwaySummary | undefined;
  /**
   * WHAT THE HOST TELLS THIS PERSON (Roadmap f-app-bar-calm): an
   * invitation, a digest, a mention — listed first in the inbox's "For
   * you", beside what tidying suggests and what people propose, and
   * counted on the bell until each is `read`. Unsaid, the provider's around
   * it, else none.
   */
  readonly notifications?: readonly HostNotification[] | undefined;
  /** Told the ids of the unread notifications a person has just been shown, when "For you" is opened: mark them read and hand them back. */
  readonly onNotificationsSeen?: ((ids: readonly string[]) => void) | undefined;
  /**
   * HOW EACH WORKFLOW'S LAST RUN WENT (Roadmap f-jobs-declared): the host's
   * log of runs (`WorkflowLog` from `@graview/tools/workflows`, or anything
   * with its `last(name)`). Given, each workflow standing on the Scene's
   * map says under its title how its last run went — "Last ran 2 hours
   * ago: made 28" — read again whenever the graph changes. Unsaid, the
   * provider around this one's, else the workflows stand without it.
   */
  readonly workflowRuns?: WorkflowRuns | undefined;
  /**
   * WHAT A SIGNED-OUT READER COULD GAIN (FR-183): `{ label, run, roles? }`,
   * handed only while the reader is a visitor. Where every act withheld
   * from them is one a member could take (one of `roles`, the roles signing
   * in gives, when said), the context menu, the Inspector and a list's foot
   * say `label` as one row that calls `run`, in place of the struck acts;
   * the face's own rows stay. "Notify me" is not offered to a visitor.
   * Unsaid, the provider around this one's, else the struck list (FR-16).
   */
  readonly signIn?: SignIn | undefined;
  /** Controlled mode: pass both to own navigation yourself (e.g. from a router). */
  readonly view?: ViewState;
  readonly onViewChange?: (next: ViewState) => void;
  readonly children: ReactNode;
}

/**
 * One provider holds the store, the view registry, the current view and the
 * selection.
 *
 * Selection lives HERE rather than inside the scene so that the scene and the
 * affordance surface are looking at the same thing — an action offered for a
 * selection the scene no longer has is the bug this prevents.
 */
/**
 * A watching harness is told what this seat may not see, and told again as
 * the graph changes, so every screen can be held to it (`scripts/lib/watch.mjs`,
 * "shown-what-is-not-theirs"). Outside a harness this is one property read.
 */
export function useTheWatchKnowsWhatIsUnseen<S extends AnySchema>(store: Store<S>, principal: Principal | undefined): void {
  const from = useId();
  useEffect(() => {
    if (!(globalThis as { __graviewWatch?: unknown }).__graviewWatch) return;
    const seat = principal ?? ANONYMOUS;
    const tell = () => tellTheWatchWhatIsUnseen(store, seat, from);
    tell();
    let soon: ReturnType<typeof setTimeout> | undefined;
    const off = store.subscribe(() => {
      clearTimeout(soon);
      soon = setTimeout(tell, 250);
    });
    return () => {
      clearTimeout(soon);
      off();
      // This surface is gone: what it could not see no longer counts.
      (globalThis as { __graviewWatch?: { unseen?(said: { words: readonly string[]; from: string; gone: true }): void } }).__graviewWatch?.unseen?.({ words: [], from, gone: true });
    };
  }, [store, principal, from]);
}

/** `?as=published` in the page's address: a collaborator previewing what readers are served. */
const previewAsked = (): "published" | undefined => {
  try {
    return typeof location !== "undefined" && new URLSearchParams(location.search).get("as") === "published" ? "published" : undefined;
  } catch {
    return undefined;
  }
};

/** What a host that turned AI off is handed on: nothing but that it is off. */
const AI_OFF: HostAi = { off: true };

export function GraviewProvider<S extends AnySchema>({
  store: given,
  views: handedViews,
  initialView,
  scheme = "dark",
  initialSelection,
  principal,
  as: servedAs,
  seats = NO_SEATS,
  onSeat,
  people = NO_PEOPLE,
  memory,
  presenceTtlMs,
  app: mountedApp,
  settings: appSettings = mountedApp?.settings ?? NO_SETTINGS,
  presence,
  typing,
  brand,
  locale: readerLocale,
  timeZone: readerTimeZone,
  onKeepLens,
  onProposeChange,
  composeChange,
  onDraftChange,
  displayOptions,
  providers,
  ai: handedAi,
  files,
  viewerState,
  reel,
  forms,
  assetsAt,
  resolveApp,
  history,
  linkedRecords,
  menuSections,
  menuItems,
  menuLink,
  keptViews: hostKeptViews,
  onExport: hostOnExport,
  subscriptions: hostSubscriptions,
  dismissals,
  whileAway,
  notifications: hostNotifications,
  onNotificationsSeen: hostNotificationsSeen,
  workflowRuns: hostWorkflowRuns,
  signIn: hostSignIn,
  view,
  onViewChange,
  children,
}: GraviewProviderProps<S>) {
  // A provider inside another (the pages under an embed) keeps the host's menu sections when it was given none.
  const around = useContext(GraviewContext);
  /* The app's reel a provider around this one was handed (HQ f-reel-mount-tests-and-frames): kept where this one was handed none. */
  const reelAround = useContext(HostReelContext);
  const formsAround = useContext(HostFormsContext);
  const hostSections = menuSections ?? around?.menuSections;
  const hostItems = menuItems ?? around?.menuItems;
  const hostLink = menuLink ?? around?.menuLink;
  const signIn = hostSignIn ?? around?.signIn;
  const workflowRuns = hostWorkflowRuns ?? around?.workflowRuns;
  const keptViews = hostKeptViews ?? around?.keptViews;
  const onExport = hostOnExport ?? around?.onExport;
  const notifications = hostNotifications ?? around?.notifications;
  const onNotificationsSeen = hostNotificationsSeen ?? around?.onNotificationsSeen;
  /* Who is at the keyboard: see "WHO IS AT THE KEYBOARD" below. */
  const [seated, setSeated] = useState<Principal | null>(null);
  const seatNow = seated ?? principal ?? seats[0]?.principal ?? ANONYMOUS;
  /*
   * WHAT THEY ARE DRAWN (Graview HQ feature:f-places-and-views-by-role): the
   * places and views said for roles this seat holds none of are taken out of
   * the registry every surface under this provider reads, so none of them
   * draws, lists or names one. Where nothing says roles, it is the registry.
   */
  const seatDrawn = useRef(seatNow);
  seatDrawn.current = seatNow;
  const drawnAs = roleSeatKey(seatNow);
  const views = useMemo(() => {
    const seen = viewsSeenBy(handedViews, seatDrawn.current);
    if (seen !== handedViews && hasLanded(handedViews)) markLanded(seen);
    return seen;
    // By what the seat is drawn by, not the object: a host handing an equal seat anew draws the same registry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handedViews, drawnAs]);
  /*
   * THE MOMENT DRAWN (Roadmap f-playback): now, or the app as it stood at
   * a moment somebody asked to see — the one store every surface reads, so
   * the past is drawn by the renderer the present is, and offers no act.
   */
  const playback = useOwnPlayback(given, seatNow, history);
  const shown = playback.past && playback.live === given ? playback.past.store : given;
  /*
   * WHAT THEY MAY SEE. Every surface under this provider reads the store it
   * hands out — the app as this seat is served it — and that store holds
   * only what the policy's `sees` lets the seat see: a stranger at a
   * storefront is not shown the customers. Acts still go to the store
   * itself. With no `sees` it is the store, unchanged.
   */
  const as = servedAs ?? previewAsked();
  /*
   * AN APP THAT PUBLISHES serves its readers the last publish, which
   * `@graview/core/publishing` folds: fetched here before anything is drawn
   * for such an app, so a live app's page carries none of it, and a reader
   * is never drawn the head while it arrives (Roadmap f-publishing-lifecycle).
   */
  const waiting = !useReadersServed(given);
  const store = useMemo(() => (waiting ? given : shown.seenBy(seatNow, as ? { as } : undefined)), [waiting, given, shown, seatNow, as]);
  useTheWatchKnowsWhatIsUnseen(given, seatNow);
  // Long text the host sent as its first words (Graview HQ feature:f-page-keeps-its-copy): the rest is asked for once the first draw is behind us, at idle.
  useEffect(() => (holdsBack(given) ? afterFirstDraw(() => void whenFilled(given)) : undefined), [given]);
  /* This tab, for the life of the tab: see `tabSession`. */
  const [session] = useState(() => tabSession(memory));
  const [movedByHand, setMovedByHand] = useState(false);
  const noteMoved = useCallback(() => setMovedByHand(true), []);
  /* Privacy is a reader setting, and it appears only where there is somebody to be seen by. */
  const settings = useMemo(
    () => (presence ? [...appSettings, ...PRESENCE_SETTINGS] : appSettings),
    [appSettings, presence],
  );
  /*
   * WHERE THE APP OPENS: the view it was handed, else the place its
   * declaration names first (FR-80, `pages.first`), else nowhere in
   * particular.
   */
  const [opening] = useState<ViewState | undefined>(() => initialView ?? openingView(views, given.schema));
  const [internalView, setInternalView] = useState<ViewState>(() =>
    withSelection(opening ?? EMPTY_VIEW, initialSelection ?? opening?.selection ?? []),
  );
  const homeView = useRef<ViewState>(opening ?? EMPTY_VIEW).current;
  const [menuAt, setMenuAt] = useState<PointerMenu | null>(null);
  const [actsDoor, registerActsDoor] = useState<ActsDoor | null>(null);
  /* One conversation per app: an outer provider's when this one is drawn inside it (the routed face in an embed). */
  const outer = useContext(GraviewContext);
  /* Its finished turns kept in the app's graph, and read back when it opens empty (feature:f-conversations-in-the-graph). */
  const deskOf = useRef<AiDesk | null>(null);
  const [seatTalk] = useState<SeatTalk>(
    () =>
      outer?.seatTalk ??
      createSeatTalk(brand?.name ?? given.schema.kinds.join(","), {
        keep: (turn) => deskOf.current?.keepSeatTurn(turn),
        restore: () => deskOf.current?.seatTurns() ?? Promise.resolve([]),
      }),
  );
  /*
   * AI OFF IS NO AI AT ALL: a host that says `off` is handed nothing else to
   * any surface, so no model is asked and every AI part reads it as hidden.
   */
  /* A provider drawn inside another (the routed face in an embed) is handed the outer one's AI unless given its own: one app, one host's say. */
  const givenAi = handedAi ?? outer?.ai ?? NO_AI;
  const ai = useMemo<HostAi>(() => (givenAi.off ? AI_OFF : givenAi), [givenAi]);
  /* One desk per app, like the conversation: the host's store of entries read as it is now. */
  const aiHost = useRef(ai.interactions);
  aiHost.current = ai.interactions;
  /* Where the desk keeps what is said to the AI (feature:f-conversations-in-the-graph): the app's own store, as whoever is at the keyboard. */
  const deskGraph = useRef<AiDeskGraph | undefined>(undefined);
  const [aiDesk] = useState<AiDesk>(() => outer?.aiDesk ?? createAiDesk(() => aiHost.current, () => deskGraph.current));
  deskOf.current = aiDesk;
  /* Where "Notify me" is kept: the host's, else the provider's around this one, else this page's own memory. */
  const [ownSubscriptions] = useState<SubscriptionStore>(() => outer?.subscriptions ?? memorySubscriptions());
  const subscriptions = hostSubscriptions ?? outer?.subscriptions ?? ownSubscriptions;
  /* The host that keeps a drawn lens: this provider's, else the one it is drawn inside. */
  const keepLens = onKeepLens ?? outer?.onKeepLens;
  /* The host that applies a change to the app: this provider's, else the one it is drawn inside. */
  const proposeChange = onProposeChange ?? outer?.onProposeChange;
  const composeAppChange = composeChange ?? outer?.composeChange;
  const draftChange = onDraftChange ?? outer?.onDraftChange;
  const optionsHost = displayOptions ?? outer?.displayOptions;
  const app = mountedApp ?? (outer?.app as GraviewApp<S> | undefined);
  /*
   * WHAT DAYS, TIMES AND NUMBERS ARE SAID IN (FR-178): the reader's a host
   * passed, else the app's own. Said before anything under this draws, so
   * the first frame's labels are already the page's — a label is a function
   * of a node alone and cannot be handed a locale where it is said.
   */
  const locale = readerLocale ?? outer?.locale;
  const appLocale = brand?.locale ?? app?.brand?.locale;
  // And the clock an instant is said on: the person's a host passed, else the app's `brand.timeZone` (Roadmap f-app-time-zone).
  const timeZone = readerTimeZone ?? outer?.timeZone;
  sayIn({ reader: locale, app: appLocale, readerTimeZone: timeZone, appTimeZone: brand?.timeZone ?? app?.brand?.timeZone });
  /*
   * The scene's handle, held in a ref: where things are changes every frame
   * of a tween, and a context value that changed with it would re-render
   * every consumer sixty times a second for a question most never ask.
   */
  const sceneHandle = useRef<SceneHandle | null>(null);
  const registerScene = useCallback((handle: SceneHandle | null) => {
    sceneHandle.current = handle;
  }, []);
  const whereIs = useCallback((id: string): DrawnBox | null => sceneHandle.current?.whereIs(id) ?? null, []);
  const [pointer] = useState<PointerStore>(() => createPointerStore());
  const [motion] = useState<MotionStore>(() => createMotionStore());
  const [seatWho, setSeatWho] = useState<string | null>(null);
  /*
   * THE ROBOTS' STATE, folded here beside the activity marks, from the same
   * two sources — ops as they land, reads as the runtime reports them —
   * and from what a seat says of itself. One timer rests them after the
   * hold; a quiet city holds no timer.
   */
  const [robots, setRobots] = useState<ReadonlyMap<string, RobotState>>(() => new Map());
  const robotsLive = useRef(robots);
  robotsLive.current = robots;
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const kindOf = useCallback((id: string) => store.graph.getNode(id)?.kind as string | undefined, [store]);
  const foldSeat = useCallback(
    (event: RobotEvent) => {
      const next = foldRobots(robotsLive.current, event, kindOf);
      robotsLive.current = next;
      setRobots(next);
      if (restTimer.current) clearTimeout(restTimer.current);
      const busy = [...next.values()].some((robot) => robot.mode !== "docked" && robot.mode !== "asking");
      if (busy) {
        restTimer.current = setTimeout(() => {
          const rested = foldRobots(robotsLive.current, { type: "rest", at: Date.now(), holdMs: ROBOT_REST_MS }, kindOf);
          robotsLive.current = rested;
          setRobots(rested);
        }, ROBOT_REST_MS + 20);
      }
    },
    [kindOf],
  );
  const noteSeat = useCallback((event: SeatNote) => foldSeat({ ...event, at: event.at ?? Date.now() } as RobotEvent), [foldSeat]);
  /*
   * A SEAT THAT SITS DOWN HAS A BODY AT ONCE, docked: the robot is in the
   * city from the first frame, not from the first turn.
   */
  const registerSeatWho = useCallback(
    (who: string | null) => {
      setSeatWho(who);
      if (who) foldSeat({ type: "home", author: { kind: "agent", id: who, session }, at: Date.now() });
    },
    [foldSeat, session],
  );
  useEffect(
    () =>
      store.subscribe((_diff, ops) => {
        for (const op of ops) {
          if (op.author.kind !== "agent") continue;
          foldSeat({ type: "write", author: op.author, ids: op.writes, at: Date.now() });
        }
      }),
    [store, foldSeat],
  );
  useEffect(
    () => () => {
      if (restTimer.current) clearTimeout(restTimer.current);
    },
    [],
  );
  /*
   * WHO IS AT THE KEYBOARD, and the reader's own answer to it.
   *
   * `principal` is the app's: a host that knows who signed in passes one and
   * the seats never move it. Where the app instead offers seats — the demos,
   * an embed on a page, anywhere the point is to FEEL the policy — sitting
   * down is a state change here, so every surface (the strip's narrowing,
   * the withheld sentence, "Show the installation", the pages, the agent's
   * tools) re-derives from one principal rather than each reading its own.
   */
  // With this tab's session on it, so every op this seat authors names the tab that made it.
  const who = useMemo<Principal>(() => ({ ...seatNow, session }), [seatNow, session]);
  deskGraph.current = { store: given as unknown as Store<AnySchema>, principal: who, agent: AI_SAID_AS };
  /* Another seat sat down: the desk draws their conversations, not the last person's. */
  // The seat every signed-out visitor shares is another seat for another visitor, and for none: its id is the same for all of them.
  const seatedId = visitorAskerOf(who) ?? (isSharedSeat(who) ? "~shared" : who.id);
  const firstSeat = useRef(seatedId);
  useEffect(() => {
    if (firstSeat.current === seatedId) return;
    firstSeat.current = seatedId;
    aiDesk.reseat();
  }, [aiDesk, seatedId]);
  // Another app's records, read as this seat (FR-171): only where the host reads them and the app links one.
  const linkedThrough = useLinkedRecords(store, linkedRecords);
  const linkedReads = useLinkedReads(store, linkedThrough, who);
  const takeSeat = useCallback(
    (next: Principal) => {
      setSeated(next);
      onSeat?.(next);
    },
    [onSeat],
  );

  /*
   * WHAT THE READER SET FOR THEMSELVES, read once and applied to the root.
   *
   * Read lazily so a browser that cannot remember still opens on the
   * declaration's own values, and applied in an effect rather than during
   * render — writing to `document.documentElement` while React is
   * rendering is a side effect in the wrong place, and would also run on a
   * server where there is no document at all.
   */
  const [settingValues, setSettingValues] = useState<Readonly<Record<string, string>>>(() =>
    Object.fromEntries(settings.map((setting) => [setting.name, loadSetting(setting, memory)])),
  );
  useEffect(() => {
    for (const setting of settings) {
      honorSetting(setting, settingValues[setting.name] ?? setting.initial);
    }
  }, [settings, settingValues]);
  const chooseSetting = useCallback(
    (name: string, value: string) => {
      const setting = settings.find((candidate) => candidate.name === name);
      if (!setting || !setting.options.some((option) => option.value === value)) return;
      rememberSetting(setting, value, memory);
      setSettingValues((current) => ({ ...current, [name]: value }));
    },
    [settings, memory],
  );
  const [emphasis, setEmphasis] = useState<string | null>(null);
  const { activity, noteAttention: markAttention } = useActivityState(store);
  const noteAttention = useCallback(
    (note: Attention) => {
      markAttention(note);
      foldSeat({ type: "read", author: note.author, ids: note.reads, at: Date.now() });
    },
    [markAttention, foldSeat],
  );

  /** Whether an id in the address still names something the graph has. */
  const stillThere = useCallback(
    (id: string): boolean => {
      if (kindOfCard(id) !== null || kindsOfAggregate(id).length > 0) return true;
      // A band's group names a run of a relation, not a kind: it is kept as itself.
      if (isBandAggregate(id)) return true;
      const edge = edgeOfSelection(id);
      if (edge) {
        return store.graph
          .allEdges()
          .some(
            (other) => other.kind === edge.kind && other.from === edge.from && other.to === edge.to,
          );
      }
      return store.graph.getNode(id) !== undefined;
    },
    [store],
  );

  /** The same stop with every dead id taken out of it. */
  const withoutWhatIsGone = useCallback(
    (state: ViewState): ViewState => {
      const held = state.selection ?? EMPTY_SELECTION;
      const kept = held.filter(stillThere);
      let next = kept.length === held.length ? state : withSelection(state, kept);
      // Null, not home: `resolveStop` below already knows where an app's
      // home is, and an app that opens from altitude has no in-stack one.
      if (next.focusId !== null && !stillThere(next.focusId)) next = withFocus(next, null);
      return next;
    },
    [stillThere],
  );

  /*
   * A STOP, MADE STANDABLE-ON.
   *
   * Every way in writes here — a control, a popstate, a pasted link — and
   * so does the render itself, because the graph can change underneath a
   * stop nobody navigated away from. An id resolved at navigation time only
   * is an id that goes stale the moment an act removes what it names.
   */
  const resolveStop = useCallback(
    (state: ViewState): ViewState => {
      let resolved = withoutWhatIsGone(state);
      /*
       * A focus this workspace cannot show — a bookmarked node whose
       * module is off — lands on home rather than on a void with its
       * name in the address bar.
       */
      const disabled = hiddenFor(store, who, resolved.shown);
      if (resolved.focusId !== null && disabled.size > 0) {
        const kinds = kindsOfAggregate(resolved.focusId);
        const node = store.graph.getNode(resolved.focusId);
        const gone =
          kinds.length > 0
            ? kinds.every((kind) => disabled.has(kind))
            : node
              ? disabled.has(node.kind as string)
              : false;
        if (gone) resolved = { ...resolved, focusId: null };
      }
      /*
       * INSIDE THE STACK, SOMETHING IS ALWAYS FOCUSED.
       *
       * A focusless in-stack view renders a shelf and a void — a screen
       * with no main view, which reads as being stuck rather than as being
       * anywhere. No control writes that state on purpose, but URLs,
       * history pops and chains of chrome can compose it. Whatever asked
       * for nothing lands on the view the app opened with instead. The
       * overview stays free to be focusless: up there the ring is the
       * picture.
       */
      if (!resolved.overview && resolved.focusId === null) {
        /*
         * A HOME THAT IS GONE IS NO HOME. The stop an app opened on is its
         * home, and it may name a record — an embed handed `#focus=<id>`,
         * an address (FR-106) — that was since removed or that this seat
         * may not see. Falling back to it put the dead id straight back,
         * the next resolution took it out again, and the page re-rendered
         * for ever; such a home gives way to where the app opens.
         */
        const home = homeView.focusId !== null && !stillThere(homeView.focusId) ? (openingView(views, given.schema) ?? { ...EMPTY_VIEW, overview: true }) : homeView;
        if (home.focusId !== null && stillThere(home.focusId)) {
          resolved = { ...resolved, focusId: home.focusId };
        } else if (home.overview === true) {
          // An app that OPENS from altitude has no in-stack default:
          // falling out of the overview with nothing to focus lands back
          // on the overview, so Escape at the outermost place is a no-op
          // rather than a void.
          resolved = { ...resolved, overview: true };
        }
      }
      return resolved;
    },
    [withoutWhatIsGone, stillThere, store, homeView, who, views, given.schema],
  );

  /*
   * Resolved on the way OUT, not only on the way in: an act that removes
   * the focused record has to leave a stop standing on solid ground in the
   * very render that reports the removal, before a layout is asked to place
   * a node that is not there.
   */
  const current = resolveStop(view ?? internalView);
  const hiddenKinds = useMemo(() => hiddenFor(store, who, current.shown), [store, who, current.shown]);
  const administered = useMemo<readonly AdministeredModule[]>(
    () =>
      [...store.modules.administered.entries()].map(([name, module]) => {
        const canShow = store.mayAdminister(name, who);
        return {
          name,
          ...(module.description ? { description: module.description } : {}),
          kinds: module.kinds ?? [],
          canShow,
          shown: canShow && (current.shown ?? []).includes(name),
        };
      }),
    [store, who, current.shown],
  );

  const setView = useCallback(
    (next: ViewState | ((currentView: ViewState) => ViewState)) => {
      const resolve = (base: ViewState): ViewState =>
        resolveStop(typeof next === "function" ? next(base) : next);
      if (view !== undefined) {
        onViewChange?.(resolve(view));
        return;
      }
      if (onViewChange) onViewChange(resolve(current));
      /*
       * Resolved against the PREVIOUS state, not the render-time view.
       *
       * Two writes in one gesture are ordinary — traveling also selects,
       * going home also clears — and React batches them into one commit.
       * Resolving both against the same stale render made the second write
       * silently discard the first: the travel never happened, only its
       * selection did. Functional composition is what "two updates" means.
       */
      setInternalView((previous) => resolve(previous));
    },
    [current, onViewChange, view, resolveStop],
  );

  /*
   * And the address follows: once the render has resolved the stop, the
   * fragment says the place you are actually standing in rather than the
   * one that was removed underneath you. `useUrlSync` writes from the
   * resolved view, so this only has to make sure the state behind it
   * agrees — otherwise the next navigation resolves against a dead id.
   */
  useEffect(() => {
    if (view !== undefined) return;
    setInternalView((previous) => {
      const resolved = resolveStop(previous);
      return resolved === previous ? previous : resolved;
    });
  }, [current, view, resolveStop]);

  /*
   * Selection is VIEW STATE — part of the stop, not component state beside
   * it. That is what makes back/forward restore the pane that was open, a
   * refresh keep what you were pointing at, and a link carry the thing as
   * well as the place. Changing it is an adjustment of the stop you are on
   * (like a pan), so a run of clicks is not a run of history entries.
   */
  const selection = current.selection ?? EMPTY_SELECTION;
  const setSelection = useCallback(
    (next: readonly string[] | ((currentSelection: readonly string[]) => readonly string[])) => {
      setView((currentView) =>
        withSelection(
          currentView,
          typeof next === "function" ? next(currentView.selection ?? EMPTY_SELECTION) : next,
        ),
      );
    },
    [setView],
  );

  const { who: others, aiHere, following, follow, sayWhere, sayCaret, sayDeck, sharing } = usePresenceState<S>({
    channel: presence,
    store,
    view: current,
    principal: who,
    session,
    robots,
    seatWho,
    settingValues,
    setView,
    seats,
    people,
    ...(presenceTtlMs !== undefined ? { ttlMs: presenceTtlMs } : {}),
  });

  const value = useMemo<GraviewContextValue<S>>(
    () => ({
      store,
      scheme,
      views,
      view: current,
      setView,
      homeView,
      selection,
      setSelection,
      menuAt,
      setMenuAt,
      whereIs,
      pointer,
      motion,
      registerScene,
      robots,
      noteSeat,
      seatWho,
      registerSeatWho,
      actsDoor,
      registerActsDoor,
      seatTalk,
      aiDesk,
      ...(memory ? { memory } : {}),
      who: others,
      aiHere,
      following,
      follow,
      sayWhere,
      sayDeck,
      sharing,
      session,
      ai,
      resolveApp,
      linkedRecords: linkedThrough,
      menuSections: hostSections,
      ...(hostItems ? { menuItems: hostItems } : {}),
      ...(hostLink ? { menuLink: hostLink } : {}),
      ...(keptViews ? { keptViews } : {}),
      ...(onExport ? { onExport } : {}),
      subscriptions,
      dismissals,
      whileAway,
      ...(notifications ? { notifications } : {}),
      ...(onNotificationsSeen ? { onNotificationsSeen } : {}),
      ...(workflowRuns ? { workflowRuns } : {}),
      signIn,
      linkedReads,
      movedByHand,
      noteMoved,
      emphasis,
      setEmphasis,
      activity,
      noteAttention,
      principal: who,
      seats,
      people,
      takeSeat,
      settings,
      settingValues,
      chooseSetting,
      hiddenKinds,
      administered,
      ...(providers ? { providers } : {}),
      ...(brand ? { brand } : {}),
      ...(keepLens ? { onKeepLens: keepLens } : {}),
      ...(proposeChange ? { onProposeChange: proposeChange } : {}),
      ...(composeAppChange ? { composeChange: composeAppChange } : {}),
      ...(draftChange ? { onDraftChange: draftChange } : {}),
      ...(optionsHost ? { displayOptions: optionsHost } : {}),
      app,
      ...(locale ? { locale } : {}),
      ...(timeZone ? { timeZone } : {}),
    }),
    [
      store,
      scheme,
      views,
      current,
      setView,
      selection,
      setSelection,
      menuAt,
      whereIs,
      pointer,
      motion,
      registerScene,
      robots,
      noteSeat,
      seatWho,
      registerSeatWho,
      actsDoor,
      seatTalk,
      aiDesk,
      memory,
      others,
      aiHere,
      following,
      follow,
      sharing,
      session,
      ai,
      resolveApp,
      linkedThrough,
      hostSections,
      hostItems,
      hostLink,
      keptViews,
      onExport,
      subscriptions,
      dismissals,
      whileAway,
      notifications,
      onNotificationsSeen,
      workflowRuns,
      signIn,
      linkedReads,
      movedByHand,
      noteMoved,
      emphasis,
      activity,
      noteAttention,
      who,
      seats,
      people,
      takeSeat,
      settings,
      settingValues,
      chooseSetting,
      hiddenKinds,
      administered,
      providers,
      brand,
      keepLens,
      app,
      locale,
      timeZone,
    ],

  );

  const live = useMemo(() => (typing ? { typing, sayCaret, who: others } : null), [typing, sayCaret, others]);
  /* The presence this provider carries, for what is drawn under a provider nested in it that carries none (Graview HQ feature:f-present-lead-and-follow). */
  const here = useMemo(() => (presence ? { who: others, sharing, sayDeck } : null), [presence, others, sharing, sayDeck]);
  /* What views of the app's own drew on pages left, for going back to them: this store's and this seat's alone, let go as either changes, the registry does, or a person signs in or out. */
  const keptDrawings = useOwnKeptDrawings(given, store, who, views, signIn !== undefined);
  const assetsHeld = assetsAt ? <HostAssetsContext.Provider value={assetsAt}>{children}</HostAssetsContext.Provider> : children;
  const filesHeld = files ? <HostFilesContext.Provider value={files}>{assetsHeld}</HostFilesContext.Provider> : assetsHeld;
  const stateHeld = viewerState ? <HostViewerStateContext.Provider value={viewerState}>{filesHeld}</HostViewerStateContext.Provider> : filesHeld;
  /* Always held, so a reel handed, changed or taken away moves only the value: the views under it are pushed again, never mounted afresh. */
  const filed = <HostReelContext.Provider value={reel ?? reelAround}><HostFormsContext.Provider value={forms ?? formsAround}>{stateHeld}</HostFormsContext.Provider></HostReelContext.Provider>;
  const kept = <KeptDrawingsContext.Provider value={keptDrawings}>{filed}</KeptDrawingsContext.Provider>;
  const drawn = here ? <PresenceContext.Provider value={here}>{kept}</PresenceContext.Provider> : kept;
  return (
    <GraviewContext.Provider value={value as unknown as GraviewContextValue<AnySchema>}>
      <PlaybackContext.Provider value={playback as unknown as Playback}>
        <FoundProvider>{waiting ? null : live ? <TypingContext.Provider value={live}>{drawn}</TypingContext.Provider> : drawn}</FoundProvider>
      </PlaybackContext.Provider>
    </GraviewContext.Provider>
  );
}

/*
 * WHAT THE WORDS FIND, once for the whole scene.
 *
 * Every view reads the hits — to light them, to count them on a district —
 * and a search per view per render would be the same scan dozens of times.
 * So it runs here, once per change of the words, the graph, the seat or
 * the selection (nearness ranks by it), and only over the districts this
 * seat has drawn.
 */
const FoundContext = createContext<SearchResult | null>(null);

/*
 * THE MATCHER ARRIVES WITH WHAT SEARCHES (FR-179). The provider draws every
 * face and the bar before anybody searches, and a page's first chunk carried
 * the matcher for it. It is `@graview/core/search`'s now, and what reads the
 * words — the scene, its Find box, the districts that light their hits —
 * imports it and hands it here (`matchWith`) as it is fetched; until then
 * there is nothing to find, since nothing that searches has been drawn.
 */
export interface Matcher {
  readonly search: typeof import("@graview/core/search").search;
  readonly touchWeights: typeof import("@graview/core/search").touchWeights;
}
let matcher: Matcher | undefined;
const matcherArrives = new Set<() => void>();
const awaitMatcher = (arrived: () => void) => {
  matcherArrives.add(arrived);
  return () => void matcherArrives.delete(arrived);
};
const theMatcher = () => matcher;

/** Hand the provider the matcher: called by what searches, as it is fetched. */
export function matchWith(given: Matcher): void {
  if (matcher) return;
  matcher = given;
  for (const arrived of [...matcherArrives]) arrived();
}

/** How long Find waits after a keystroke before it asks the host's ranker, which may be a model a call away. */
export const RANKER_PAUSE = 300;

/**
 * A HOST'S RANKER ASKED ONLY WHEN THE TYPING PAUSES: each ask waits
 * `RANKER_PAUSE`, and one a later ask overtook in the meantime answers
 * nothing without reaching the host — its words are no longer the box's,
 * and its answer would never be shown.
 */
export function whenTypingPauses(rank: SearchRanker): SearchRanker {
  let asked = 0;
  return async (words, candidates) => {
    const mine = ++asked;
    await new Promise((resolve) => setTimeout(resolve, RANKER_PAUSE));
    return mine === asked ? rank(words, candidates) : [];
  };
}

function FoundProvider({ children }: { children: ReactNode }) {
  const { store, view, views, principal, hiddenKinds, selection, ai } = useGraview();
  const nodes = useGraph();
  const q = view.q;
  const focusId = view.focusId;
  /*
   * What the rules flag and what the log touched change only with the
   * graph, so they are worked out once per graph change — not re-run, every
   * invariant and the whole log, on every keystroke.
   */
  const searching = Boolean(q && q.trim().length > 0);
  const matching = useSyncExternalStore(awaitMatcher, theMatcher, theMatcher);
  const standing = useMemo(
    () =>
      searching && matching
        ? { flagged: new Set(store.violations().flatMap((violation) => violation.nodeIds)), touched: matching.touchWeights(store.log.all()) }
        : null,
    // `nodes` is the graph's tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, nodes, searching, matching],
  );
  // The kind the person is in: the district they went into, or the kind of the record they are on.
  const inKind = focusId
    ? (store.graph.getNode(focusId)?.kind as string | undefined) ??
      kindOfCard(focusId) ??
      (kindsOfAggregate(focusId).length === 1 ? kindsOfAggregate(focusId)[0] : undefined)
    : undefined;
  // The host's ranker is asked only once the typing pauses: a word typed since is asked instead.
  const paused = useMemo(() => ai.near && whenTypingPauses(ai.near), [ai.near]);
  const found = useMemo(() => {
    if (!q || !standing || !matching) return null;
    return matching.search(store, q, {
      ...(inKind ? { inKind } : {}),
      principal,
      places: views.places(),
      kinds: (store.schema.kinds as readonly string[]).filter((kind) => !hiddenKinds.has(kind)),
      from: [...selection, ...(focusId && store.graph.has(focusId) ? [focusId] : [])],
      flagged: standing.flagged,
      touched: standing.touched,
      // The strip reads this many; the picture lights every match through `matched`.
      limit: 200,
      rank: paused,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, q, principal, views, hiddenKinds, selection, focusId, inKind, standing, paused]);
  // The exact hits at once; the host's ranker's near ones when they come, for the words they were asked of.
  const [later, setLater] = useState<readonly [SearchResult, SearchResult]>();
  // An answer for words since changed is kept beside the result it was for, and so never shown.
  useEffect(() => void found?.later?.then((more) => setLater([found, more])), [found]);
  return <FoundContext.Provider value={later?.[0] === found ? later[1] : found}>{children}</FoundContext.Provider>;
}

/*
 * WHAT THE WORDS FOUND, AS A SET: "is this one of them", asked by every
 * band card and by the layout. Made once per search rather than once per
 * reader per render — "the" at a hub matches most of a thousand songs, and
 * each card building its own two sets of them was most of a keystroke's
 * frame (docs/scale.md).
 */
const foundSets = new WeakMap<SearchResult, ReadonlySet<string>>();
export function foundIds(found: SearchResult): ReadonlySet<string> {
  let ids = foundSets.get(found);
  if (!ids) foundSets.set(found, (ids = new Set(found.matched)));
  return ids;
}

/** The scene's search, when `#q=` says there is one; null otherwise. */
export function useFound(): SearchResult | null {
  return useContext(FoundContext);
}

export function useGraview<S extends AnySchema>(): GraviewContextValue<S> {
  const value = useContext(GraviewContext);
  if (!value) {
    throw new Error("useGraview must be used inside a <GraviewProvider>.");
  }
  return value as unknown as GraviewContextValue<S>;
}

/**
 * The same, for a surface that can live on EITHER FACE.
 *
 * The scene is always inside a provider; the routed face is not — it carries
 * its store in a `PageContext` instead. Most primitives belong to one face
 * and can insist, but the few that belong to both must be able to ask
 * without throwing: a component cannot call a hook conditionally, so "is
 * there a provider" has to be a hook that answers rather than one that
 * raises.
 */
export function useGraviewIfAny<S extends AnySchema>(): GraviewContextValue<S> | null {
  return (useContext(GraviewContext) as GraviewContextValue<S> | null) ?? null;
}

/**
 * Subscribes to the graph, as this seat is served it. Re-renders on every
 * diff the served store hears, whoever caused it — so an agent's edit
 * updates the interface through exactly the path a human edit does.
 *
 * The snapshot is CACHED between diffs. `allNodes()` builds a fresh array
 * every call, and `useSyncExternalStore` compares snapshots by identity: a
 * new array each read is an infinite render loop, which is exactly what this
 * hook did before the cache existed.
 */
export function useGraph<S extends AnySchema>(): readonly NodeOfSchema<S>[] {
  const { store } = useGraview<S>();
  const cache = useRef<readonly NodeOfSchema<S>[] | null>(null);
  const owner = useRef<Store<S> | null>(null);

  const read = useCallback(() => {
    if (owner.current !== store) {
      owner.current = store;
      cache.current = null;
    }
    cache.current ??= store.graph.allNodes();
    return cache.current;
  }, [store]);

  const subscribe = useCallback(
    (listener: () => void) =>
      store.subscribe(() => {
        cache.current = null;
        listener();
      }),
    [store],
  );

  return useSyncExternalStore(subscribe, read, read);
}

/** One node, kept current as the graph changes underneath it. */
export function useNode<S extends AnySchema>(id: string | null): NodeOfSchema<S> | undefined {
  const { store } = useGraview<S>();
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  // A node is a stable object reference between edits, so this needs no cache.
  const read = useCallback(
    () => (id === null ? undefined : store.graph.getNode(id)),
    [store, id],
  );
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * What a seat does not see at a stop. Disabled modules are nobody's; an
 * administered module is kept from a seat that may not run its acts, and
 * from one that may until the stop says `shown` — what the address says is
 * never enough on its own.
 */
function hiddenFor<S extends AnySchema>(
  store: Store<S>,
  principal: Principal,
  shown: readonly string[] | undefined,
): ReadonlySet<string> {
  const hidden = new Set<string>(store.modules.disabledKinds);
  for (const kind of store.kindsKeptFrom(principal)) hidden.add(kind);
  for (const [name, module] of store.modules.administered) {
    if (store.mayAdminister(name, principal) && (shown ?? []).includes(name)) continue;
    for (const kind of module.kinds ?? []) hidden.add(kind);
  }
  return hidden;
}

/** How long a robot stands where it worked before walking home. The activity hold, so the mark and the body agree. */
export const ROBOT_REST_MS = 2600;

/** The robots, one per agent participant. */
export function useRobots(): ReadonlyMap<string, RobotState> {
  return useGraview().robots;
}

/** Where something is drawn right now, from the live frame. See `GraviewContextValue.whereIs`. */
export function useWhereIs(): (id: string) => DrawnBox | null {
  return useGraview().whereIs;
}

const NO_POINT = (): ScenePoint | null => null;

/**
 * The pointer over the scene, in scene coordinates, or null while it is
 * not over the scene. Subscribing is what turns the scene's listener on;
 * a component that stops rendering this turns it off again.
 */
export function useScenePointer(): ScenePoint | null {
  const { pointer } = useGraview();
  return useSyncExternalStore(pointer.subscribe, pointer.snapshot, NO_POINT);
}

/*
 * WHERE A VISIT LANDED (FR-80): `pages.first` picks where a new visit
 * lands, once, and nothing after. A face that took the opening says so,
 * by the views it was drawn with; a face drawn after it — the pages
 * reached by a press on Home from the scene the visit opened on — does
 * not take it again. It did: the review app opened on "This week", and
 * pressing Home went to "This week" again, so its drawn home was nowhere.
 */
const LANDED = new WeakSet<object>();
/** Whether the visit drawn with these views has already landed where `pages.first` says. */
export const hasLanded = (views: object): boolean => LANDED.has(views);
/** The visit drawn with these views has landed: `pages.first` is not taken again. */
export const markLanded = (views: object): void => void LANDED.add(views);

/**
 * THE VIEW A DECLARATION OPENS ON (FR-80): `pages.first` as the registry
 * holds it, resolved against the places beside it — a place is its kind's
 * picture by that name, a kind is its district, and the home (or nothing)
 * is the app's own default. Undefined when there is nothing to say.
 */
export function openingView(
  views: { places(): readonly Place[]; arrangement?(): PagesArrangement | undefined },
  schema: AnySchema,
): ViewState | undefined {
  const opening = openingOf(views.arrangement?.()?.first, schema, views.places());
  if (!opening || opening.to === "home") return undefined;
  if (opening.to === "place") return { ...EMPTY_VIEW, focusId: aggregateId(opening.place.kind), within: { view: opening.place.as } };
  return { ...EMPTY_VIEW, focusId: aggregateId(opening.kind) };
}
