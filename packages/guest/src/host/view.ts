import type { ViewProblem, ViewProblemSaid } from "./problems.js";
import { imageRefusedWords } from "./open-judge.js";
import { keepClicked } from "./clicked.js";
import { guestPlacesOf } from "./links-words.js";
import { listSeenBy, whenFilled, type AnySchema, type AppVideo, type FileValue, type HostFiles, type HostForms, type LinkedReader, type PagesArrangement, type Principal, type ViewItem, type SignIn, type Store, type ViewerState } from "@graview/core";
import { readsOnlyUnseen, unseenOf, viewKinds } from "./unseen.js";
import { beingAsked } from "./asked.js";
import { confirmsWith } from "./confirming.js";
import { createMine, keptForTheVisit, viewerOf, visitOf } from "./mine.js";
import { storedFilesOf } from "./marks.js";
import { retryingImport } from "@graview/core/retry";
import type { GuestDeck, GuestDomEvent, GuestNode, GuestPlace, GuestProps, GuestTheme } from "../protocol.js";
import { cutToFieldsRead } from "./reads-fields.js";
import { hereRefusal, SEAT_PLACE } from "../here.js";
import { keepsApart, keptUnder, sightIsTotal, signedOut, kindsRead } from "./total.js";
import { changeReaches } from "./reaches.js";
import { PART_SHARE } from "../part.js";
import { createViewRecords } from "./view-records.js";
import { checkManifest, checkProposedManifest, edgesReadWithoutTheirKindsProblems, handedAs, readsComputed, VIEW_RECORDS_MOST, workerViewPage, workerViewProps, type ComputedOn, type WorkerViewFrom, type WorkerViewManifest, type WorkerViewPage } from "./manifest.js";
import { createKindReads } from "./kind-reads.js";
import { createMorePages } from "./more.js";
import type { OpenDrawing, ViewRefusal } from "./open-draw.js";
import { createGuestHost, createGuestLimiter, type GuestHost, type GuestLimits, type GuestStats, type GuestViewInput } from "./session.js";
import { startWorker, type GuestWorkerSource, type StartedWorker } from "./worker-start.js";
import { mintNonce } from "./nonce.js";
import { judgeCodeAct, type DropGrant, type Press } from "./writes.js";
import { createDrawBudget } from "./draw-budget.js";
import { PACE_CEILING, fitBudget, keepStart, paceOf } from "./device-pace.js";
import { checkSharedViewSource, checkViewSource, SHARED_SCRIPT_SAID } from "./view-source.js";
import { viewScript } from "./view-script.js";
import { createLinks, listsOf, placeVocabulary, type Arrival, type Destination } from "./links.js";
import { addressAt, arriveAt } from "./arrive-at.js";
import type { GoTo } from "@graview/react/provider";
import type { GuestPictureHand, PictureServedAt } from "./pictures.js";
import type { EmbedHost } from "./embeds.js";
import type { GuestMedia } from "./media.js";
import type { GuestDrops } from "./drop.js";
import type { GuestGestures } from "./gestures.js";
import type { GuestSections } from "./sections.js";
import type { FormPresses } from "./form-press.js";
import { sendsForm } from "./pressable.js";
import type { RefusalNotes } from "./refused-note.js";
import { createGuestLogo, readTheme, themeWithBrand, watchTheme, type GuestBrand } from "./theme.js";

import { codeOf, type SharedViewCode, type SharedViewLoad, type WorkerViewCode, type WorkerViewLoad } from "./code-of.js";
import { followInPanel } from "./in-panel.js";
export type { SharedViewCode, SharedViewLoad, WorkerViewCode, WorkerViewLoad } from "./code-of.js";

/**
 * Why a worker view is not shown (FR-94). Past any limit the host stops
 * the worker, draws the plain face of what the view was shown in its place
 * (or the host's own `fallback`), and says why.
 */
/* The host's drawing and press reader, asked for again with URLs of their own when they did not arrive (FR-139). */
const openDrawChunk = retryingImport(() => import("./open-draw.js"));
const pressChunk = retryingImport(() => import("./press.js"));
/* The pictures' host (FR-175), fetched only for a view whose manifest asks for pictures. */
const picturesChunk = retryingImport(() => import("./pictures.js"));
/* What loads them as they come into sight (Graview HQ f-view-pictures-lazy), a worker view's alone, fetched beside it. */
const inSightChunk = retryingImport(() => import("./pictures-in-sight.js"));
/* A record's video placed by a view, and the full-screen viewer (0.1.37), fetched with the first view that places one. */
const mediaChunk = retryingImport(() => import("./media.js"));
/* The faces the app lends its views, fetched with the first view a brand that lends any dresses. */
const fontsChunk = retryingImport(() => import("./fonts.js"));
/* How many worker views this page has mounted: each one's own name for the faces it declares is its count and a few random letters. */
let viewsMounted = 0;
/* Files dropped on what the view drew (FR-193), fetched with the first `data-drop` a view whose manifest accepts files draws. */
const dropChunk = retryingImport(() => import("./drop.js"));
/* A wheel, a drag and a pinch over what the view drew (0.1.42), fetched only for a view whose manifest says gestures and that listens for one. */
const gesturesChunk = retryingImport(() => import("./gestures.js"));
/* A record's computed values (Roadmap f-computed-in-views), fetched only for a view whose kinds have them, before it starts. */
const computedChunk = retryingImport(() => import("./computed.js"));
/* A jump, what is in sight and a record's file (Roadmap f-views-scroll-and-anchors), fetched with the first view that draws one. */
const formPressChunk = retryingImport(() => import("./form-press.js"));
const sectionsChunk = retryingImport(() => import("./sections.js"));
/* Why a press was refused, said beside it (Roadmap f-views-work-end-to-end), fetched with the first refusal no view said itself. */
const refusedChunk = retryingImport(() => import("./refused-note.js"));
/** What `sections.ts` does something with: worth fetching it once one is drawn. */
const WANTS_SECTIONS = 'a[href^="#"], [data-sight], [data-file]';

export type WorkerViewFailure =
  /** Its manifest names a kind, an edge or an act the app does not declare (FR-91): it was never started. */
  | "manifest"
  /** Its code is longer than `maxSourceBytes`: it was never started. */
  | "source"
  /**
   * It never started (FR-102): the page's policy refused the worker (its
   * Content-Security-Policy needs `worker-src blob:`), it failed before it
   * said ready, or it did not say ready in `readyMs`. The sentence says which.
   */
  | "start"
  /** It threw, once started, before it drew anything. */
  | "error"
  /** It said ready, then its runtime went `silentMs` without answering the host's heartbeat. */
  | "silent"
  /** It sent more than `messages` messages in `messageWindowMs`. */
  | "flood"
  /**
   * It took longer than `pushMs`, fitted to the device, to draw what it was
   * shown — or what it sent took the host's page more than `drawMs` of one
   * second to draw. The sentence names the clock that stopped it.
   */
  | "slow";

/**
 * WHAT A STOP MEASURED (HQ feature:f-view-push-clock-charges-view-time),
 * handed to `onFailure` beside the reason and the sentence, so a host can
 * tell a view that was slow from a page that was put away. Every stop says
 * how long the page had been open and whether it was hidden; a stop by the
 * push clock also says how long the push waited, the view's own time over
 * it and the budget it was held to.
 */
export interface WorkerViewFailureFacts {
  /** How long the page had been open when the view was stopped (`performance.now()`), in ms. */
  readonly sinceLoadMs: number;
  /**
   * Whether the page was hidden or frozen (`document.visibilityState`, the
   * `freeze` event) while the push it was stopped over waited, or, for a
   * stop no push was waiting on, at any time since the view was mounted.
   */
  readonly hidden: boolean;
  /** From when the host sent the push to when the view answered it, or to the stop when it never did, in ms. */
  readonly waitedMs?: number;
  /** The view's own time over that push, as its runtime measured it: absent when it never answered. */
  readonly viewMs?: number;
  /** How much of that wait the page was hidden or frozen, in ms. Only what it slept (frozen, or a gap of more than ten seconds in its slowed timers) is taken off the view's own time; on the push clock, time hidden is held to the longer budget instead. */
  readonly awayMs?: number;
  /** The budget the push was held to, in ms: `pushMs` as fitted to the device, or the longer one a hidden page allows. */
  readonly limitMs?: number;
  /** How long the page had been shown again, since it was last hidden or frozen, when the view was stopped, in ms: absent when the page is hidden now or never was. */
  readonly shownMs?: number;
  /**
   * THE STOP BEFORE THIS ONE (Graview HQ feature:f-view-stopped-after-phone-wakes):
   * a view its clocks stopped within `RETRY_WITHIN_MS` of its page being
   * shown again is started once more before the plain face is drawn, and a
   * stop of the view started again says the first one here, its reason and
   * what it measured. Absent when the view was started once.
   */
  readonly retried?: WorkerViewRetried;
}

/** The stop a view was started again after: its reason, and what it measured. */
export interface WorkerViewRetried extends Omit<WorkerViewFailureFacts, "retried"> {
  readonly reason: WorkerViewFailure;
}

/** A time as a stop says it: to the hundredth of a millisecond. */
const exact = (ms: number) => Math.round(ms * 100) / 100;

/**
 * HOW LONG A PUSH MAY WAIT WHILE THE PAGE IS HIDDEN. A hidden page's timers
 * are slowed and a frozen one runs nothing, so the push clock does not hold
 * a view to `pushMs` there; it starts each waiting push afresh when the page
 * is shown again. A view stuck in a loop never answers at all, so the host
 * keeps a clock of its own while the page is hidden, this long.
 */
const AWAY_MS = 60_000;
/* A gap between a hidden page's ticks longer than this is the page asleep: only this much of it is counted. */
const ASLEEP_MS = 10_000;
/*
 * STARTED ONCE MORE, SOON AFTER THE PAGE CAME BACK (Graview HQ
 * feature:f-view-stopped-after-phone-wakes). A phone that wakes a page
 * after hours gives it everything at once: what changed meanwhile, its
 * network, its caches, other apps waking beside it. A view stopped by its
 * clocks (`slow`, `silent`) this soon after its page was shown again is
 * started once more, in a worker of its own, before the plain face is
 * drawn: once, and the second stop is final. A view stuck in a loop is
 * stopped twice, a budget apart.
 */
const RETRY_WITHIN_MS = 30_000;
const RETRIED: ReadonlySet<WorkerViewFailure> = new Set(["slow", "silent"]);

export interface WorkerViewLimits extends GuestLimits {
  /** The longest a view's code may be, in bytes as UTF-8, its own alone: the app's shared script is not counted. 256 000 by default. */
  readonly maxSourceBytes?: number;
  /** The longest the app's shared view script may be, in bytes as UTF-8. 256 000 by default. */
  readonly maxSharedBytes?: number;
  /** The most nodes the view may draw at once: past them, what fits stays drawn, the rest is left out and a notice says so (the problem `view-too-large`); the view is not stopped. 25 000 by default. */
  readonly maxNodes?: number;
  /** How long it has to say ready, in milliseconds. 5 000 by default. */
  readonly readyMs?: number;
  /** How long its runtime may go without answering the host's heartbeat, once ready. 5 000 by default. */
  readonly silentMs?: number;
  /**
   * How long the view may take over one push of what it is shown — its
   * listeners' own time, as its runtime measures it, and the time until the
   * runtime says it has drawn, as the host measures it — in milliseconds,
   * on a fast device. 1 000 by default. Time the host's own page was held
   * up is not counted, nor time it was hidden or frozen: a push waiting
   * then is timed afresh once the page is shown again, held meanwhile only
   * to the minute a hidden page allows. FITTED TO THE DEVICE (Roadmap
   * f-view-budget-fits-device): the page measures how long its first view's
   * worker took to start, once, and every view's `pushMs` and `drawMs` are
   * this base times that pace — 1 for a start of 60 ms or under, up to 4.
   * The sentence a stopped view is given names the budget it was held to.
   */
  readonly pushMs?: number;
  /**
   * THE MOST RECORDS A VIEW IS HANDED AT ONCE (Graview HQ
   * feature:f-guest-views-know-the-cut): of its own kind's members and the
   * kinds it reads, in the order it is handed them. Past it, the view is
   * told `cut`, the total, and a cursor it asks `graview.more` with.
   * `VIEW_RECORDS_MOST` (20 000, as many as an app holds by default) by
   * default.
   */
  readonly records?: number;
  /** The most records one `graview.more` hands. 500 by default. */
  readonly moreRecords?: number;
  /**
   * The most of any one second the host's page may spend drawing what the
   * view sent, in milliseconds, on a fast device: past it the batch is left
   * undrawn and the view is stopped as slow. 100 by default; fitted to the
   * device as `pushMs` is. `messages`, `maxNodes` and the byte limits are
   * never fitted: a flood is a flood on any device.
   */
  readonly drawMs?: number;
}

/** The app's shared view script was refused, or never arrived: said as the shared script's, with the failure it is. */
class SharedRefused extends Error {
  constructor(
    readonly reason: WorkerViewFailure,
    message?: string,
  ) {
    super(message);
  }
}

/** What each limit is, said to a person. */
function why(reason: WorkerViewFailure, limits: Required<Pick<WorkerViewLimits, "maxSourceBytes" | "maxNodes" | "messages" | "messageWindowMs" | "pushMs" | "silentMs">>, detail?: string): string {
  switch (reason) {
    case "manifest":
      return detail ?? "Its manifest names something this app does not have.";
    case "source":
      return detail ?? `Its code is longer than the ${limits.maxSourceBytes.toLocaleString("en-US")} bytes a view may be.`;
    case "start":
      return `It could not start${detail ? `: ${detail}.` : "."}`;
    case "error":
      return `It failed before it drew anything${detail ? `: ${detail}` : "."}`;
    case "silent":
      return `It stopped answering for ${limits.silentMs.toLocaleString("en-US")} ms.`;
    case "flood":
      return `It sent more than ${limits.messages} messages in ${limits.messageWindowMs.toLocaleString("en-US")} ms.`;
    case "slow":
      return detail ?? `It took longer than ${limits.pushMs.toLocaleString("en-US")} ms to draw what it was shown.`;
  }
}

export interface MountWorkerViewOptions<S extends AnySchema> {
  /** What the view is and may touch (FR-91): its name, title, what it attaches to, what it reads, what it may ask. */
  readonly manifest: WorkerViewManifest;
  /**
   * The view's code. `{ source }` is a plain script against the `graview`
   * global, with no imports and no build (FR-96): the host puts the runtime
   * in front of it. `{ script }` or `{ url }` is a whole worker script
   * already, its runtime first (`@graview/guest/worker/view`).
   */
  readonly worker: WorkerViewCode | WorkerViewLoad;
  /**
   * THE APP'S SHARED VIEW SCRIPT (HQ feature:f-views-share-derived-logic):
   * one plain script the host runs before the view's own `{ source }`, in
   * the same worker and against the same `graview` global, so the view may
   * call what it declares. Held to what a view's source is held to, and to
   * `maxSharedBytes` of its own. A host hands the same one to every view of
   * the app; a new one is a new drawing. A view handed as a whole script
   * (`{ script }`, `{ url }`) is joined to it already (`viewScript(source,
   * shared)`), and this is not read.
   */
  readonly shared?: SharedViewCode | SharedViewLoad;
  readonly store: Store<S>;
  /** The viewer: what is pushed is what they may see, and what is asked for is applied as them. */
  readonly principal: Principal;
  /** Where the view is drawn: the record, or the members, the face hands it. */
  readonly input?: () => GuestViewInput;
  /**
   * HOW RECORDS OF OTHER APPS ARE READ FOR THIS VIEWER (HQ
   * feature:f-linked-records-in-views), read on every push: the page's
   * reader for `principal` (the provider's `linkedReads.read`). The far
   * records a relation to another app it reads links are handed through it,
   * and pushed again as each answer arrives (the store reads again).
   */
  readonly linked?: () => LinkedReader | undefined;
  /**
   * The view asked to go to a record, a named place or a kind's list of
   * this app — by a link it drew (`<a data-record>`, `<a data-place>`) or
   * from its code — narrowed (`filter`, in the address's words) and to a
   * section, as it asked. Only a record the viewer may see, a place
   * `places` lists and a kind the viewer sees get here, with a filter held
   * to the kind's fields; a worker view has no way to an address outside
   * the app (FR-93).
   */
  readonly onNavigate?: (to: Arrival) => void;
  /**
   * The address a destination arrives at, as this host writes it — a path
   * on the page's own origin, `/a/<app>/threats/threat:x` — which an
   * `<a data-record>` or `<a data-place>` the view drew carries as its
   * `href`, so it opens in a new tab and is copied as a link is (0.1.47).
   * Where neither this nor `goTo`'s `href` gives one, the link has no
   * address and is given the keyboard and a link's role instead.
   */
  readonly hrefOf?: (to: Arrival) => string | undefined;
  /** The face's own way of going (`useGoTo`), read when the view goes: where `onNavigate` is not given, the arrival is gone to by it, and its `href` is a link's address. */
  readonly goTo?: () => GoTo | undefined;
  /**
   * The app's named places — the registry's pictures, each over a kind —
   * which the host reads through the one vocabulary (`placeVocabulary`,
   * FR-235): with the Scene (`overview`), the home and each kind's list
   * the viewer sees, it is what the view is told of (`props.places`) and
   * may link to by slug. None handed, the vocabulary still names the
   * Scene, the home and the lists.
   */
  readonly places?: () => readonly GuestPlace[];
  /** The app's arrangement (`views.arrangement()`), for the vocabulary's names of its places. */
  readonly arrangement?: () => PagesArrangement | undefined;
  /** The app's views (`views.items()`): which roles each kind's own list is drawn for. */
  readonly items?: () => readonly ViewItem[];
  /**
   * The app's look now. Read off the region by default: the `--graview-*`
   * tokens it inherits, and the scheme of the nearest `data-graview-scheme`
   * (the embed's), else its `color-scheme`.
   */
  readonly theme?: () => GuestTheme;
  /**
   * The app's brand (FR-127): its name, and its logo as a `blob:` URL of
   * this page the host made — from an inline SVG, or an address on the
   * page's own origin it fetched — or a `data:` image where the page's
   * policy refuses `blob:` images. Pushed again when it changes (`update`).
   */
  readonly brand?: () => GuestBrand | undefined;
  /**
   * THE APP'S OWN VIDEO (HQ f-view-names-app-video): the reel the host
   * keeps for the whole app. Its facts reach the view in `props.theme.reel`
   * — never its address — and the host plays it where the view places
   * `<graview-video data-app="reel">`. Unhanded, that element draws nothing
   * and `onProblem` says why. Read at each push (`update`).
   */
  readonly reel?: () => AppVideo | undefined;
  /** How the page sends the app's visitor forms, for the buttons the view marks `data-form` (HQ feature:f-frame-view-window-open-form-file). Without it, such a press is refused in a sentence. */
  readonly hostForms?: () => HostForms | undefined;
  readonly limits?: WorkerViewLimits;
  /** The view is not going to be shown, and why: the reason, and a sentence saying it. */
  readonly onFailure?: (reason: WorkerViewFailure, detail?: string, facts?: WorkerViewFailureFacts) => void;
  /**
   * Something the view did went nowhere, and why, as a sentence for the
   * host's problems: a link or `graview.navigate` to no record the viewer
   * may see and no place of the app, naming the places there are. The
   * view's console is told the same. Beside the sentence, what it is: a
   * code from `VIEW_PROBLEM_CODES` that stays when the words change, and the
   * part's name where a part failed (`ViewProblem`).
   */
  readonly onProblem?: ViewProblemSaid;
  /**
   * What is drawn in the view's place when it fails. By default the host
   * draws the plain face of what the view was shown — its title, each
   * record's label, and why the view was stopped — in the region; `false`
   * leaves the region empty for a host that draws its own (the React
   * registrations draw the kind's own face).
   */
  readonly fallback?: false | ((region: HTMLElement, reason: WorkerViewFailure, detail: string) => void);
  /** The page's origin, for a `blob:` image of its own. `location.origin` by default. */
  readonly origin?: string;
  /**
   * Where an image the app holds (`/graview/assets/<sha256>.<ext>`) is
   * loaded from, so a view may draw it by that path: a host serving the app
   * under a base answers `base + path`. Without it, such an image is refused.
   */
  readonly asset?: (path: string) => string | undefined;
  /**
   * Where the page fetches a record's file (`FileValue.href`) for the
   * pictures a view whose manifest asks for them is handed (FR-175): a host
   * serving the app under a base answers `base + href`. The href resolved
   * against the page by default — the page's own root for `/graview/files/…`.
   * A picture its host did not answer for says what it answered, and names
   * this option, in the view's console and to `onProblem`.
   */
  readonly file?: (href: string) => string | undefined;
  /**
   * WHERE THE HOST SERVES A PICTURE SMALLER, FOR DRAWING IT (Graview HQ
   * f-view-pictures-budget-counts-served-copy; `HostFiles.picture`): asked
   * for each picture the view draws, with the width it is fetched at in
   * device pixels (`pictureNeedOf`), and answered with a copy's address and,
   * where known, its bytes, which the pictures budget counts. The
   * full-screen viewer, a file link and a download ask only `file`, so they
   * reach the original. Unsaid, or undefined for a file, `file`'s.
   */
  readonly picture?: PictureServedAt;
  /**
   * WHERE A VIEW'S IMAGES MAY COME FROM BY ADDRESS (2026-10-15): the
   * `https:` origins the host lists (`["https://upload.wikimedia.org"]`).
   * An image on one of them is drawn as the view gave it, asked for with no
   * referrer; any other address is refused, and said once — in the view's
   * console and to `onProblem`. None by default: a view loads nothing.
   */
  readonly images?: { readonly origins: readonly string[] };
  /**
   * WHERE THE FACES THE APP LENDS ITS VIEWS MAY COME FROM BY ADDRESS
   * (`brand.views.fonts`): the `https:` origins the host lists
   * (`["https://fonts.gstatic.com"]`), read as an image's are. A face on one
   * of them is loaded into the page; a face on any other address is refused,
   * and said once. A file the app holds is loaded where `asset` serves it,
   * with no list. Apart from `images`: an origin here admits no image, and
   * one in `images` admits no face. None by default.
   */
  readonly fonts?: { readonly origins: readonly string[] };
  /**
   * WHETHER THE VIEW'S OWN FACES ARE DRAWN (HQ f-host-turns-off-view-faces):
   * `false` for a host that lends its views only the faces it lists
   * (`brand.views.fonts`, from `fonts.origins` or the app's files) and draws
   * none a view's own stylesheet declares as a `data:` font, which the page
   * would otherwise load from their bytes. Each such `@font-face` is refused
   * and said once — in the view's console and to `onProblem`, naming the
   * face and what a view is drawn in instead — and the rest of its sheet is
   * drawn. The faces the app lends still draw. `true` by default.
   */
  readonly ownFaces?: boolean;
  /**
   * WHERE A VIEW'S LINKS MAY GO BEYOND WHAT IT WAS HANDED (2026-10-21): the
   * `https:` origins the host lists (`["https://nvd.nist.gov"]`). A view's
   * `<a href>` is drawn where its address is one a record it was shown
   * holds — a `url` field, a `mailto:`, a `tel:` — and, with this, any
   * `https:` address on one of these origins. Anything else is refused and
   * said once, in the view's console and to `onProblem`. None by default:
   * a view's address is data it can write, so an open list would let it
   * carry what it reads out of the app in a link a person presses.
   */
  readonly links?: { readonly origins: readonly string[] };
  /**
   * WHICH PROVIDERS A VIEW MAY PLAY A VIDEO FROM (HQ f-view-video-embeds),
   * of the closed list `EMBED_PROVIDERS` ("youtube", "vimeo"): both unsaid,
   * so a host whose page plays from one says it alone, and `{ providers: [] }`
   * turns every one off. One turned off is drawn as its link out, alone.
   * Nothing is asked of a provider before a person presses play; the page's
   * own policy must allow its frame (`frame-src` https://www.youtube-nocookie.com
   * https://player.vimeo.com), and where it does not the video says so and
   * keeps its link.
   */
  readonly embeds?: EmbedHost;
  /** Who made it, said under the region (ADR 0007: "Made by Claude for Nick"). Nothing by default. */
  readonly author?: string;
  /**
   * THE PAGE'S HOST'S FILES (FR-163), for a view whose manifest `accepts`
   * files (FR-193): what a file dropped on, or picked for, an element it
   * marked `data-drop` is stored through. Without it, no drop target is
   * offered: this host takes no files.
   */
  readonly files?: () => HostFiles | undefined;
  /**
   * WHERE WHAT THE VIEW KEEPS FOR ITS VIEWER GOES (`graview.mine`): the
   * host's, by the view's name. Without it, for the visit, in this page's
   * memory.
   */
  readonly viewerState?: () => ViewerState | undefined;
  /** Code proposed and not kept (FR-187): what it keeps lasts this drawing, whatever a host keeps and whatever this visit has kept. */
  readonly draft?: boolean;
  /**
   * THE VIEW'S CONTENT HEIGHT (Roadmap f-view-content-height): how tall
   * what it drew is, in CSS pixels, each time that changes — measured by
   * the host on the drawn root, never said by the view — and `undefined`
   * once it stops being drawn. What a face that holds the view to a box
   * (the Scene's preview of a place) sizes it by.
   */
  readonly onContentHeight?: (height: number | undefined) => void;
  /**
   * WHAT A SIGNED-OUT READER COULD GAIN (FR-183): the host's way in, given
   * while the reader is a visitor. Where every kind the view reads is kept
   * from its seat (Roadmap f-view-knows-what-its-seat-cannot-see), the view
   * is not started: the host draws this one line to press in its place —
   * or, with none, says that nothing here is shown to the reader — rather
   * than a part with nothing in it.
   */
  readonly signIn?: () => SignIn | undefined;
  /**
   * THE DECK IT IS DRAWN IN (Graview HQ feature:f-present-mode-view-control):
   * where it stands, handed on every push as `props.deck`, and what the
   * view asks of it (`graview.present`). Read when asked: a view in no
   * deck is told none, and its asks go nowhere.
   */
  readonly deck?: () => { readonly state: GuestDeck; go(presenting: boolean, slide?: number, byView?: boolean): void } | undefined;
  /**
   * WHERE THE VIEW'S OWN PLACE IS KEPT (`graview.here`): the address, on a
   * face that draws the view as a page and keeps addresses (`ViewHere`,
   * `@graview/react`) — what it holds now, handed on every push as
   * `props.here`, and the way to write it, a new entry or in place. Read
   * when asked, and `value` says what was set as soon as `set` returns.
   * Whoever lends it calls `update` as the address moves, its own write
   * included: nothing is pushed here after `set`. A new entry is asked of
   * it only after something a person did in the view since the last one;
   * otherwise in place. A
   * string in the address that is no place a view may keep is handed as
   * none. Without it, or answering undefined, the place is kept here for as
   * long as the view is drawn: handed back the same, in no address.
   */
  readonly here?: () => { readonly value: string | undefined; set(value: string | undefined, how: "push" | "replace"): void } | undefined;
}

export interface WorkerView {
  /** The region the host owns: the view is drawn in its shadow root. */
  readonly element: HTMLElement;
  readonly shadow: ShadowRoot;
  /** The worker, until it is stopped. */
  readonly worker: Worker | undefined;
  /** Push again: the view's input, or the app's look, moved. */
  update(): void;
  /**
   * OFF THE PAGE, TO BE GONE BACK TO (Graview HQ f-custom-pages-do-not-flash):
   * the region is taken out of the document with its worker kept, the view
   * handed nothing meanwhile, an act it asks for refused and a navigate of
   * its dropped. False where it has not drawn, failed, or is taking a file:
   * the host disposes of it as ever. `gone` is called where it shows a record
   * its seat may no longer see: the host disposes of it then.
   */
  rest(gone: () => void): boolean;
  /**
   * BACK ON THE PAGE, in this element, as it stood: what a person typed and
   * where it was scrolled as they were, and, where what it shows has changed,
   * pushed at once and a press made before that is drawn waiting for it.
   * Undefined where it stands with something its seat is no longer shown: the
   * host disposes of it and draws it anew. Else what puts the keyboard back
   * in the field it was in, for the host to call once its page has arrived.
   */
  wake(onto: HTMLElement): (() => void) | undefined;
  readonly stats: Readonly<GuestStats>;
  /** What of the view's drawing and stylesheet was refused. */
  readonly refused: readonly ViewRefusal[];
  /** How tall what it drew is, in CSS pixels, as the host last measured it (`onContentHeight`); `undefined` before it draws. */
  readonly contentHeight: number | undefined;
  /** The view's stylesheets as drawn, one after another (Roadmap f-make-this-section-better: what a revision is compared by). */
  readonly css: string;
  /**
   * How many times a fast device's time this page's views are given
   * (Roadmap f-view-budget-fits-device): 1 on a fast page, up to 4; what
   * the page measured once from its first worker's start, and `undefined`
   * until this view's worker has said ready.
   */
  readonly pace: number | undefined;
  dispose(): void;
}

export { readTheme };

/** What a person does in a view that allows it a new entry in the browser's history (`graview.here`): never what a view can bring about itself, as a section coming into sight or a video ending is. */
const PERSONS_ACTS: ReadonlySet<string> = new Set(["click", "keydown", "input", "change", "drop"]);

/**
 * MOUNT A WORKER VIEW ON THE OPEN KIT (FR-90), AS A PLACE WITH A MANIFEST
 * (FR-91).
 *
 * The view runs in a classic, hardened worker (FR-68–FR-71) and draws
 * plain HTML, SVG and one stylesheet; the host draws them into a shadow
 * root inside a region of its own — contained (`contain: layout paint
 * style`), isolated, clipped — keeping only what the open kit allows. What
 * could fetch or escape is not drawn, and is written down in `refused`.
 * What it is handed is the viewer's sight cut to its manifest, with the
 * app's look, pushed again when the app's scheme changes. A manifest that
 * names what the app does not declare is refused before a worker starts.
 * The sanitizer is fetched the first time a view draws, so a page that
 * mounts none loads none of it.
 */
export function mountWorkerView<S extends AnySchema>(element: HTMLElement, options: MountWorkerViewOptions<S>): WorkerView {
  /* The view as it is drawn now: the first, or the one started again after a stop soon after its page was shown again (`RETRY_WITHIN_MS`). */
  let current: WorkerView;
  current = mountOnce(element, options, (first) => {
    current = mountOnce(element, options, undefined, first);
  });
  return {
    get element() {
      return current.element;
    },
    get shadow() {
      return current.shadow;
    },
    get worker() {
      return current.worker;
    },
    update: () => current.update(),
    rest: (gone) => current.rest(gone),
    wake: (onto) => current.wake(onto),
    get stats() {
      return current.stats;
    },
    get refused() {
      return current.refused;
    },
    get contentHeight() {
      return current.contentHeight;
    },
    get css() {
      return current.css;
    },
    get pace() {
      return current.pace;
    },
    dispose: () => current.dispose(),
  };
}

/** One worker's drawing of the view. `again`, where it may be started once more; `retried`, the stop it was started again after. */
function mountOnce<S extends AnySchema>(element: HTMLElement, options: MountWorkerViewOptions<S>, again?: (first: WorkerViewRetried) => void, retried?: WorkerViewRetried): WorkerView {
  const document = element.ownerDocument;
  const window = document.defaultView! as Window & typeof globalThis;
  const { manifest } = options;
  const region = document.createElement("div");
  region.className = "graview-worker-view";
  region.setAttribute("role", "region");
  region.setAttribute("aria-label", manifest.title ?? manifest.name);
  region.setAttribute("data-worker-view", manifest.name);
  /* Contained, isolated, clipped: nothing the view draws paints outside the region or stacks above the app (FR-90). */
  region.style.cssText = "display:block;position:relative;contain:layout paint style;isolation:isolate;overflow:clip;min-width:0";
  element.appendChild(region);
  const shadow = region.attachShadow({ mode: "open" });
  const author = options.author ? document.createElement("p") : undefined;
  if (author) {
    author.className = "graview-worker-view-author";
    author.setAttribute("data-worker-view-author", manifest.name);
    author.style.cssText = "margin:4px 0 0;font-size:0.75rem;color:var(--graview-ink-muted, inherit)";
    author.textContent = options.author!;
    element.appendChild(author);
  }

  const stats: GuestStats = { applied: 0, refused: 0, dropped: 0 };
  const limiter = createGuestLimiter(options.limits);
  const confirms = confirmsWith(() => region.parentElement ?? element, { store: options.store, principal: options.principal, view: options.manifest.name, title: options.manifest.title ?? options.manifest.name });
  /*
   * THE LIMITS, AS GIVEN: `pushMs` and `drawMs` are the host's base — its
   * own numbers, else the defaults — and are fitted to the device once the
   * worker has said ready (device-pace.ts), so `limits` names the budget the
   * view is actually held to, in its sentence as in its timers. The counts
   * and the bytes stay as given.
   */
  const limits = {
    maxSourceBytes: options.limits?.maxSourceBytes ?? 256_000,
    maxSharedBytes: options.limits?.maxSharedBytes ?? 256_000,
    maxNodes: options.limits?.maxNodes ?? 25_000,
    messages: options.limits?.messages ?? 120,
    messageWindowMs: options.limits?.messageWindowMs ?? 1_000,
    pushMs: options.limits?.pushMs ?? 1_000,
    silentMs: options.limits?.silentMs ?? 5_000,
    drawMs: options.limits?.drawMs ?? 100,
  };
  const base = { pushMs: limits.pushMs, drawMs: limits.drawMs };
  /* The page's pace, once this view's worker has started: what its time budgets were fitted by. */
  let pace: number | undefined;
  /* What the runtime stamps on a part it hands on failed (`graview.part`): a mark the view writes itself is not honored (parts.ts). */
  const partMark = mintNonce();
  /* What the view was last shown: the plain face drawn in its place, if it fails. */
  let lastProps: GuestProps | undefined;
  /* What works out its records' computed values, once fetched (below). */
  let computed: ComputedOn | undefined;
  let session: GuestHost | undefined;
  let started: StartedWorker | undefined;
  let drawing: OpenDrawing | undefined;
  let failed = false;
  /* Off the page, to be gone back to: what it stood as, and how it is let go of (`rest`). */
  let resting: { readonly scrolled: readonly (readonly [Element, number, number])[]; readonly field: HTMLElement | undefined; readonly said: string; readonly kept: string } | undefined;
  /*
   * WHERE IN ITSELF IT IS (`graview.here`): the address's, where a face
   * lends one; else kept here while it is drawn. Only a string a view may
   * keep is handed back, whatever somebody typed into the address.
   */
  let hereKept: string | undefined;
  /* Whether what it keeps is its own or its seat's (total.ts). */
  const apart = keepsApart(options.store, manifest);
  let forOneSeat = !sightIsTotal(options.store, kindsRead(manifest));
  const hereNow = (): string | undefined => {
    const lent = options.here?.();
    let said = lent ? lent.value : hereKept;
    if (typeof said === "string" && said.startsWith(SEAT_PLACE)) {
      if (apart) return undefined;
      said = said.slice(SEAT_PLACE.length);
      forOneSeat = true;
    }
    return typeof said === "string" && said !== "" && hereRefusal(said) === undefined ? said : undefined;
  };
  /* Back on the page with something changed since: a press waits for the push that answers it (`wake`). */
  let refreshing = false;
  let heldPresses: (() => void)[] = [];
  /*
   * WHERE ITS RECORDS ARE (Graview HQ feature:f-one-face-lines-from-frame-views,
   * view-records.ts): each element it drew marked with `data-record`, of a
   * record it was handed as its seat sees it. A page that draws lines to
   * records (the one face) reads it off the region (`RECORD_BOXES`), since
   * what the view drew is in a shadow root the page's own reading does not
   * reach. Nothing of it goes to the view.
   */
  let seenFor: GuestProps | undefined;
  const seenNow = new Map<string, boolean>();
  const seesHere = (id: string) => {
    if (seenFor !== lastProps) {
      seenNow.clear();
      seenFor = lastProps;
    }
    let one = seenNow.get(id);
    if (one === undefined) seenNow.set(id, (one = seesNow(id)));
    return one;
  };
  const records = createViewRecords(region, shadow, (id) => !failed && shown.has(id) && seesHere(id));
  const recordsMoved = () => records.moved();
  let counted: GuestStats = { applied: 0, refused: 0, dropped: 0 };
  /* What came before the drawing's module did: drawn, in order, once it has. */
  /* Each batch says whether it came as the view's first drawing, before it answered its first push (below), and a render what it heard. */
  const waiting: (["render", unknown, boolean, number?] | ["style", readonly string[], boolean])[] = [];
  const tally = () => {
    if (!session) return;
    const now = session.stats;
    stats.applied += now.applied - counted.applied;
    stats.refused += now.refused - counted.refused;
    stats.dropped += now.dropped - counted.dropped;
    counted = { ...now };
  };
  let unwatch = () => {};
  /*
   * THE CONTENT HEIGHT (Roadmap f-view-content-height): the drawn root's
   * own height, watched — the root is a block formatting context
   * (`REGION_CSS`), so its height holds its children's margins — kept on
   * the region (`data-graview-content-height`) and told to the face. The
   * size the layout gave it, not its drawn box: a Scene's plane scales the
   * box, never what the view drew.
   */
  let contentHeight: number | undefined;
  let heights: ResizeObserver | undefined;
  /* Whether the page it is drawn on is the one face's panel, carried onto its root (in-panel.ts). */
  let unfollowPanel = () => {};
  const watchHeight = () => {
    const root = shadow.querySelector<HTMLElement>("[data-graview-view-root]");
    const Observer = window.ResizeObserver;
    if (heights || !root || typeof Observer !== "function") return;
    heights = new Observer((entries) => {
      if (resting) return;
      const box = entries[entries.length - 1]?.borderBoxSize?.[0];
      const height = Math.ceil(box ? box.blockSize : root.offsetHeight);
      if (height === contentHeight) return;
      contentHeight = height;
      region.setAttribute("data-graview-content-height", String(height));
      options.onContentHeight?.(height);
    });
    heights.observe(root);
  };
  const unwatchHeight = () => {
    if (!heights) return;
    heights.disconnect();
    heights = undefined;
    contentHeight = undefined;
    region.removeAttribute("data-graview-content-height");
    options.onContentHeight?.(undefined);
  };
  /* The interval that times each push (FR-94), once the view is ready. */
  let timing = 0;
  /*
   * THE PAGE PUT AWAY (HQ feature:f-view-push-clock-charges-view-time). A
   * hidden page's timers are slowed and a frozen one runs nothing, worker
   * and host alike, so the push clock does not hold a view to `pushMs`
   * while its page is hidden or frozen: it starts each waiting push afresh
   * when the page is shown again. Each push the view has not answered keeps
   * when it was sent, the moment its shown clock counts from, how long of
   * its wait the page was away, how long of that the page slept (frozen, or
   * a gap of more than ten seconds in its ticks), how much its hidden
   * clock has counted across every hidden spell, and whether it was hidden.
   */
  type Waiting = { readonly sentAt: number; since: number; away: number; asleep: number; counted: number; hidden: boolean };
  const pending = new Map<number, Waiting>();
  let frozen = false;
  const awayNow = () => frozen || document.visibilityState === "hidden";
  let awaySince: number | undefined = awayNow() ? window.performance.now() : undefined;
  let frozenSince: number | undefined;
  let wentAway = awaySince !== undefined;
  /* When the page was last shown again after it was hidden or frozen. */
  let shownAgain: number | undefined;
  let ticked = window.performance.now();
  const overlap = (from: number | undefined, one: Waiting, at: number) => (from === undefined ? 0 : Math.max(0, at - Math.max(from, one.sentAt)));
  const awayOf = (one: Waiting, at: number) => one.away + overlap(awaySince, one, at);
  const asleepOf = (one: Waiting, at: number) => one.asleep + overlap(frozenSince, one, at);
  const awayChanged = () => {
    const at = window.performance.now();
    if (awayNow()) {
      if (awaySince !== undefined) return;
      awaySince = at;
      wentAway = true;
      for (const one of pending.values()) one.hidden = true;
      return;
    }
    if (awaySince === undefined) return;
    /* Shown again from now, a stop this very moment included. */
    shownAgain = at;
    /* What its hidden clock has not counted since its last tick is counted now, as a tick would: a spell with no tick in it counts too. */
    const over = countHidden(at);
    if (over) return hiddenTooLong(over, at);
    for (const one of pending.values()) {
      one.away = awayOf(one, at);
      one.since = at;
    }
    awaySince = undefined;
    ticked = at;
  };
  /*
   * THE HIDDEN CLOCK, from its last tick to `at`, for each waiting push:
   * what passed counts, up to `ASLEEP_MS` of any one gap; the rest of a gap
   * that long is the page asleep (or its timers throttled hard), taken off
   * the runtime's measure. Summed over every hidden spell of the push.
   */
  const countHidden = (at: number): Waiting | undefined => {
    if (awaySince === undefined) return undefined;
    for (const one of pending.values()) {
      const passed = Math.max(0, at - Math.max(ticked, awaySince, one.sentAt));
      one.counted += Math.min(passed, ASLEEP_MS);
      one.asleep += Math.max(0, passed - ASLEEP_MS);
      if (one.counted >= hiddenAllowed()) return one;
    }
    return undefined;
  };
  const hiddenAllowed = () => Math.max(AWAY_MS, limits.pushMs);
  /* A stop by the hidden clock: the view had its whole minute while away, and is not started again for it. */
  let byHiddenClock = false;
  const hiddenTooLong = (one: Waiting, at: number): void => {
    byHiddenClock = true;
    fail("slow", `It took longer than the ${hiddenAllowed().toLocaleString("en-US")} ms a view may take while its page is hidden to draw what it was shown.`, {
      waitedMs: exact(at - one.sentAt),
      awayMs: exact(awayOf(one, at)),
      hidden: true,
      limitMs: hiddenAllowed(),
    });
  };
  const froze = () => {
    const at = window.performance.now();
    /* Hidden already, what passed since its last tick is counted before it sleeps. */
    const over = frozenSince === undefined ? countHidden(at) : undefined;
    if (over) return void hiddenTooLong(over, at);
    if (awaySince !== undefined) ticked = at;
    frozen = true;
    frozenSince ??= at;
    awayChanged();
  };
  const resumed = () => {
    const at = window.performance.now();
    if (frozenSince !== undefined) {
      for (const one of pending.values()) one.asleep = asleepOf(one, at);
      /* What it slept through is counted here, not again as a late tick. */
      ticked = at;
    }
    frozen = false;
    frozenSince = undefined;
    awayChanged();
  };
  document.addEventListener("visibilitychange", awayChanged);
  document.addEventListener("freeze", froze);
  document.addEventListener("resume", resumed);
  const unwatchAway = () => {
    document.removeEventListener("visibilitychange", awayChanged);
    document.removeEventListener("freeze", froze);
    document.removeEventListener("resume", resumed);
  };
  /* What the person typed into a field saved as it is typed and not yet saved (FR-191, press.ts): saved as the view goes. */
  let flushSaves = () => {};
  /* The same, with the view staying: its page is being left, to be gone back to (`rest`). */
  let saveNow = () => {};
  /* This drawing has gone: what it asked the host to keep still lands. */
  let letGoOfMine = () => {};
  /* A jump, what is in sight and a record's file (sections.ts); why a press was refused, beside it (refused-note.ts). */
  let sections: GuestSections | undefined;
  let sectionsAsked: Promise<GuestSections | undefined> | undefined;
  let notes: RefusalNotes | undefined;
  /* Where the view hears `acted`: a refused press there is its own to say. */
  let actedAt: readonly string[] = [];
  /* A visitor form a press sends (form-press.ts): what it was waiting on the person for is asked no longer once the view goes or rests. */
  let formPresses: FormPresses | undefined;
  let formsStop = new AbortController();
  const stop = () => {
    flushSaves();
    formsStop.abort();
    flushSaves = () => {};
    letGoOfMine();
    sections?.dispose();
    tally();
    session?.dispose();
    session = undefined;
    started?.stop();
    unwatch();
    window.clearInterval(timing);
    unwatchAway();
  };
  const fail = (reason: WorkerViewFailure, detail?: string, measured?: Omit<WorkerViewFailureFacts, "sinceLoadMs" | "hidden"> & { readonly hidden?: boolean }) => {
    if (failed) return;
    const now = window.performance.now();
    const shownMs = shownAgain !== undefined && !awayNow() ? now - shownAgain : undefined;
    const facts: WorkerViewFailureFacts = {
      ...measured,
      sinceLoadMs: Math.round(now),
      hidden: measured?.hidden ?? (wentAway || awayNow()),
      ...(shownMs !== undefined ? { shownMs: exact(shownMs) } : {}),
      ...(retried ? { retried } : {}),
    };
    failed = true;
    stop();
    /* Stopped by its clocks soon after its page was shown again: started once more, in a worker of its own, the plain face not drawn. */
    /* Not one resting off its page: that one is let go, as ever, and drawn anew where its page is gone back to. */
    if (again && !resting && !byHiddenClock && RETRIED.has(reason) && shownMs !== undefined && shownMs <= RETRY_WITHIN_MS) {
      heights?.disconnect();
      unfollowPanel();
      drawing?.dispose();
      records.dispose();
      region.remove();
      author?.remove();
      return again({ reason, ...facts });
    }
    unwatchHeight();
    unfollowPanel();
    drawing?.dispose();
    const said = why(reason, limits, detail);
    region.removeAttribute("data-worker-view-drawn");
    region.setAttribute("data-worker-view-failed", reason);
    if (options.fallback !== false) (options.fallback ?? plainFace)(region, reason, said);
    recordsMoved();
    options.onFailure?.(reason, said, facts);
  };
  /**
   * THE PLAIN FACE, drawn by the host from what the view was shown and
   * nothing of the view's: its title, each record by its label, and why it
   * was stopped. What a reader sees in place of a view that went past its
   * limits.
   */
  const plainFace = (_: HTMLElement, reason: WorkerViewFailure, said: string) => {
    const props = lastProps ?? (() => {
      try {
        return workerViewProps(options.store, options.principal, { manifest, ...(options.input ? { input: options.input() } : {}), ...(options.linked?.() ? { linked: options.linked()! } : {}), ...(computed ? { computed } : {}) });
      } catch {
        return undefined;
      }
    })();
    const face = document.createElement("div");
    face.setAttribute("data-graview-fallback", reason);
    face.style.cssText = "padding:12px;display:grid;gap:6px;color:var(--graview-ink, inherit);font-family:var(--graview-font-body, inherit)";
    const title = document.createElement("strong");
    title.textContent = manifest.title ?? manifest.name;
    const list = document.createElement("ul");
    list.style.cssText = "margin:0;padding-left:1.2em";
    for (const node of [...(props?.node ? [props.node] : []), ...(props?.nodes ?? [])]) {
      const item = document.createElement("li");
      item.textContent = node.label ?? node.id;
      list.appendChild(item);
    }
    const note = document.createElement("p");
    note.style.cssText = "margin:0;font-size:0.8125rem;color:var(--graview-ink-muted, inherit)";
    note.textContent = `This view was stopped. ${said}`;
    face.append(title, list, note);
    shadow.replaceChildren(face);
  };

  /**
   * A VIEW TOO LARGE KEEPS THE PAGE (HQ f-worker-view-draws-25000-nodes):
   * past `maxNodes` the view is not stopped. What it drew up to them stays
   * drawn and usable, what it drew past them is left out, and a notice above
   * it says so, until everything it draws fits again. What keeps a large
   * view from holding the page up is its time (`pushMs`, `drawMs`).
   */
  const tooLarge = (() => {
    let notice: HTMLElement | undefined;
    return {
      show() {
        if (notice || failed) return;
        const said = `This view is too large to show in full, so only what fits is shown: a view may draw ${limits.maxNodes.toLocaleString("en-US")} things at once.`;
        notice = document.createElement("p");
        notice.setAttribute("data-graview-too-large", "");
        notice.setAttribute("role", "status");
        notice.style.cssText = "margin:0 0 8px;padding:6px 10px;border-radius:6px;font-size:0.8125rem;font-family:var(--graview-font-body, inherit);color:var(--graview-ink, inherit);background:var(--graview-surface-sunken, rgba(127,127,127,0.12))";
        notice.textContent = said;
        shadow.prepend(notice);
        options.onProblem?.(said, { code: "view-too-large" });
      },
      hide() {
        notice?.remove();
        notice = undefined;
      },
    };
  })();

  /* A draft, proposed and not kept, is refused a relation whose far kind it is never handed as well (HQ f-view-check-refuses-unread-relation-kind): a view kept already is drawn, and the fault said. */
  const findings = options.draft ? checkProposedManifest(manifest, options.store) : checkManifest(manifest, options.store);
  if (findings.length > 0) {
    queueMicrotask(() => fail("manifest", findings.join(" ")));
    return handle();
  }
  /* A relation it reads whose far kind it is never handed (Roadmap f-view-authoring-friction-2026-11): drawn, and said to the host, as `graview view check` says it. */
  /* With the key a host files it by once, the same in every version of the app (`farKindKey`). */
  for (const { says, key } of edgesReadWithoutTheirKindsProblems(options.store, manifest)) queueMicrotask(() => options.onProblem?.(says, { code: "far-kind-not-handed", key }));
  /* Its code is longer than it may be, or its own source loads something (FR-96): refused before it runs, with why. */
  const refusedCode = (code: WorkerViewCode): [WorkerViewFailure, string?] | undefined => {
    const bytes = "source" in code ? new TextEncoder().encode(code.source).length : "script" in code ? new TextEncoder().encode(code.script).length : 0;
    if (bytes > limits.maxSourceBytes) return ["source"];
    const unloadable = "source" in code ? checkViewSource(code.source) : [];
    return unloadable.length > 0 ? ["source", unloadable.join(" ")] : undefined;
  };
  /* The app's shared script, held to what a view's source is and to a budget of its own, and named in what is said. */
  const refusedShared = (code: SharedViewCode): [WorkerViewFailure, string?] | undefined => {
    if (typeof code?.source !== "string") return ["source", `${SHARED_SCRIPT_SAID} is text.`];
    if (new TextEncoder().encode(code.source).length > limits.maxSharedBytes) return ["source", `${SHARED_SCRIPT_SAID} is longer than the ${limits.maxSharedBytes.toLocaleString("en-US")} bytes it may be.`];
    const unloadable = checkSharedViewSource(code.source);
    return unloadable.length > 0 ? ["source", unloadable.join(" ")] : undefined;
  };
  const shared = options.shared;
  const given = options.worker;
  /* The shared script is read only for a view handed as its `{ source }`: a whole script carries its own. */
  const refusedNow = typeof given === "function" ? undefined : (refusedCode(given) ?? ("source" in given && shared !== undefined && typeof shared !== "function" ? refusedShared(shared) : undefined));
  if (refusedNow) {
    queueMicrotask(() => fail(...refusedNow));
    return handle();
  }
  /*
   * NOTHING IT READS IS THE SEAT'S TO SEE (Roadmap
   * f-view-knows-what-its-seat-cannot-see): not started, and in its place
   * the line a reader with no acts is given (FR-183) — the host's way in for
   * a visitor — never a part with nothing in it.
   */
  const reads = viewKinds(manifest);
  if (readsOnlyUnseen(reads, unseenOf(options.store, options.principal, reads))) {
    drawKept(shadow, region, options.signIn?.());
    return handle();
  }

  /*
   * THE APP'S LOOK, KEPT UP. The tokens reach the view's stylesheet by
   * inheritance, so its CSS restyles itself; what the view computes from
   * `props.theme` needs a push, so the host watches for the app's toggle
   * (the embed stamps `data-graview-scheme`, a page `data-theme`) and the
   * system's preference, and pushes when the look it reads has changed.
   */
  const logo = createGuestLogo(window, () => looked(), "blob");
  const theme = () => themeWithBrand(() => options.theme?.() ?? readTheme(region), options.brand, logo, options.reel);
  /*
   * ONE THEME FOR EVERY VIEW (Roadmap f-app-wide-view-theme): the brand's
   * stylesheet for its views and its fade between records, drawn by the
   * host in the region — never handed to the view — and dressed again on
   * every push, which is how a brand the host changes reaches it.
   */
  let lent = "[[],null]";
  let toldOfTheme = "";
  let lending = 0;
  let giveFontsBack: (() => void) | undefined;
  const dress = () => {
    const views = options.brand?.()?.views;
    /* A stylesheet for its views that draws nothing at all is said once: the part of one the open kit leaves out is the checker's to say (brand-views-css). */
    if (drawing && !drawing.theme(views?.css) && toldOfTheme !== views?.css) {
      toldOfTheme = views?.css ?? "";
      const said = "The app's stylesheet for its views draws nothing: the open kit leaves all of it out, so views are drawn without it. graview check says which part (brand-views-css).";
      port?.postMessage({ type: "notice", text: said });
      options.onProblem?.(said, { code: "views-stylesheet-draws-nothing" });
    }
    drawing?.motion(views?.motion ?? "none");
    /* The faces the app lends its views (Roadmap f-view-authoring-friction-2026-11), loaded into the page by the host as their brand changes (fonts.ts). */
    const fonts = views?.fonts ?? [];
    /* And as the brand's own stacks change, since a face may not take one of their names. */
    const typography = options.brand?.()?.typography;
    const lendingNow = JSON.stringify([fonts, typography ?? null]);
    if (lendingNow === lent) return;
    lent = lendingNow;
    /* A face of the view's own may not take a name the brand now lends: its sheets are judged again against it. */
    if (drawing && sheetsGiven) {
      drawing.style(sheetsGiven, lentFamilies());
      lendOwn();
    }
    lending += 1;
    const asked = lending;
    if (fonts.length === 0) {
      giveFontsBack?.();
      giveFontsBack = undefined;
      return;
    }
    void fontsChunk().then(({ loadViewFonts }) => {
      if (asked !== lending) return;
      /* The new ones first, the last given back as they are held, so a face both brands lend is never let go between them (fonts.ts). */
      giveFontsBack = loadViewFonts(document, fonts, { ...(options.asset ? { asset: options.asset } : {}), ...(options.fonts ? { origins: options.fonts.origins } : {}), ...(typography ? { typography } : {}) }, (said, problem) => {
        port?.postMessage({ type: "notice", text: said });
        options.onProblem?.(said, problem);
      }, giveFontsBack);
    });
  };
  /*
   * THE FACES THE VIEW'S OWN STYLESHEETS DECLARE (HQ f-view-font-face-data):
   * `data:` fonts the open kit judged, loaded into the page from their bytes
   * under this view's own name for them (`faceScope`), so they draw here and
   * nowhere else on the page, as the view's sheets change or the faces the
   * brand lends (whose names a view's own may not take), and what the open
   * kit refused of them said once each (fonts.ts).
   */
  const faceScope = `graview-view-${(viewsMounted += 1).toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  let sheetsGiven: readonly string[] | undefined;
  const lentFamilies = () => (options.brand?.()?.views?.fonts ?? []).map((font) => font.family);
  let owning = 0;
  let giveOwnBack: (() => void) | undefined;
  const toldFaces = new Set<string>();
  const sayFace = (said: string, problem: ViewProblem) => {
    if (toldFaces.has(said)) return;
    toldFaces.add(said);
    port?.postMessage({ type: "notice", text: said });
    options.onProblem?.(said, problem);
  };
  const lendOwn = () => {
    const faces = drawing?.faces ?? [];
    const refused = (drawing?.refused ?? []).flatMap((one) => (one.reason === "css" && one.css?.reason === "font-face" ? [one.css] : []));
    owning += 1;
    const asked = owning;
    if (faces.length === 0 && refused.length === 0) {
      giveOwnBack?.();
      giveOwnBack = undefined;
      return;
    }
    void fontsChunk().then(({ loadViewFaces, viewFaceRefusedWords }) => {
      if (asked !== owning) return;
      for (const one of refused) sayFace(viewFaceRefusedWords(one), { code: "own-face-refused" });
      giveOwnBack = loadViewFaces(document, faces, { scope: faceScope }, sayFace, giveOwnBack);
    });
  };
  let pushed = "";
  const push = () => {
    if (resting) return;
    pushed = JSON.stringify(theme());
    dress();
    session?.push();
    /* The app's reel may have moved with the theme (HQ f-view-names-app-video): its player is drawn again whether or not the view draws again. */
    media?.refresh(shadow);
  };
  const looked = () => {
    if (session && !resting && JSON.stringify(theme()) !== pushed) push();
  };
  const unwatchTheme = watchTheme(document, looked);
  /*
   * THE PICTURES ON WHAT IT IS HANDED (FR-175), where its manifest asks:
   * fetched here as the reader, made into `blob:` URLs of this page, and
   * pushed again as each is ready. What is left out is said in its console
   * and to the host. The worker starts once their host has arrived, so the
   * view is never handed a record's path to a picture.
   */
  let pictures: GuestPictureHand | undefined;
  /* Its records' computed values, beside their fields (Roadmap f-computed-in-views): the worker starts once they can be worked out. */
  const computedReady: Promise<unknown> = readsComputed(options.store, manifest)
    ? computedChunk().then(({ computedOn }) => {
        computed = computedOn(options.store.schema, { timeZone: options.store.appTimeZone, today: () => options.store.today() });
      })
    : Promise.resolve();
  /* What is dropped on what it draws (FR-193): below, with the drawing. */
  let drops: GuestDrops | undefined;
  const picturesReady: Promise<unknown> = manifest.pictures
    ? Promise.all([picturesChunk(), inSightChunk()]).then(([{ createGuestPictures }, { inSight }]) => {
        if (failed) return;
        pictures = createGuestPictures(window, {
          as: "blob",
          view: `"${manifest.title ?? manifest.name}"`,
          pictures: manifest.pictures!,
          ...(options.limits ? { limits: options.limits } : {}),
          ...(options.file ? { file: options.file } : {}),
          ...(options.picture ? { picture: options.picture } : {}),
          moved: () => session?.push(),
          /* Fetched as they come into sight (Graview HQ f-view-pictures-lazy): what is drawn is marked again as each lands. */
          lazy: { within: region, settled: () => void mark(), inSight },
          onLeft: (said, problem) => {
            port?.postMessage({ type: "notice", text: said });
            options.onProblem?.(said, problem);
          },
        });
      })
    : Promise.resolve();
  unwatch = () => {
    unwatchTheme();
    logo.dispose();
    pictures?.dispose();
    media?.dispose();
    drops?.dispose();
    gestures?.dispose();
    lending += 1;
    giveFontsBack?.();
    giveFontsBack = undefined;
    owning += 1;
    giveOwnBack?.();
    giveOwnBack = undefined;
  };

  let port: MessagePort | undefined;
  /*
   * WHAT THE PERSON TYPED SINCE THE VIEW LAST HEARD IS THEIRS, in a view
   * that keeps its place (`graview.here`). Every event sent to the view is
   * counted, and its runtime says with each drawing how many it had been
   * told of (`heard`). A drawing made before the person's last keystroke in
   * a field does not change what that field holds: a view that draws a
   * field from what was typed (a search kept in its place) is a beat behind
   * fast typing, and would put letters back. Once a drawing comes that was
   * made after the view heard them, the field holds what the view says, as
   * it always did. A view that keeps no place is drawn as it was before.
   *
   * A NEW ENTRY FOLLOWS SOMETHING A PERSON DID. A click, a key, something
   * typed or dropped in the view allows it one new entry in the browser's
   * history; the next asked for before the person does anything more is
   * written in place, as a browser itself treats entries a page adds with
   * nobody touching it. A view cannot fill a person's history on a timer,
   * one press is one entry, and Back is never held on its page by entries
   * nobody made.
   */
  let eventsSent = 0;
  const typedAt = new Map<string, number>();
  let drawnHeard: number | undefined;
  let keepsPlace = false;
  const typedKept = new Set<Element>();
  /* Told a field holds what the view set, no longer what the person typed (the press reader's, once it is here). */
  let viewSet: ((field: Element) => void) | undefined;
  let personActed = false;
  const send = (message: GuestDomEvent) => {
    if (!port) return;
    eventsSent += 1;
    if (PERSONS_ACTS.has(message.event)) personActed = true;
    if (message.event === "input") {
      typedAt.delete(message.target);
      typedAt.set(message.target, eventsSent);
      if (typedAt.size > 64) typedAt.delete(typedAt.keys().next().value!);
    }
    port.postMessage(message);
  };
  /** The fields left as typed take what the view says, once a drawing comes that it made after hearing them. */
  const settleTyped = (heard: number, live: OpenDrawing) => {
    for (const field of typedKept) {
      const id = live.renderer.idOf(field);
      if (id !== undefined && field.isConnected && (typedAt.get(id) ?? 0) > heard) continue;
      typedKept.delete(field);
      const says = field.getAttribute("value") ?? "";
      if (id === undefined || !field.isConnected || (field as HTMLInputElement).value === says) continue;
      (field as HTMLInputElement).value = says;
      viewSet?.(field);
    }
  };
  /* Anything drawn yet: a view that throws after it drew goes on; one that throws before has failed. */
  let drew = false;
  /*
   * DRAWN, AND NOTHING ON ITS WAY (FR-188): the region says
   * `data-worker-view-drawn` once the view has answered what it was last
   * shown, the host has drawn all it sent, and no picture it was handed is
   * still being fetched — so a page that says it has drawn (the embed's
   * `data-graview-drawn`) can wait for it. A view that fails says
   * `data-worker-view-failed` instead, its plain face drawn.
   */
  let answered = false;
  /* Its videos' player is on its way: what it stands in is not drawn yet. */
  let mediaWaits = false;
  const mark = () => region.toggleAttribute("data-worker-view-drawn", !failed && answered && drawing !== undefined && waiting.length === 0 && pending.size === 0 && !mediaWaits && !pictures?.waiting() && !(drops?.waiting ?? 0));

  /*
   * TIME PER PUSH (FR-94). Each push of what the view is shown is timed
   * from when the host sends it to when the runtime says it has drawn it,
   * and the runtime says how long the view's own listeners took. Past
   * `pushMs` either way, the view is stopped as slow. A view that spins in
   * its listener never says it has drawn; the host's own page being held
   * up, hidden or frozen is not the view's time (`awayChanged`, above).
   */
  const clock = window.performance;
  const startTiming = () => {
    if (timing) return;
    /* A quarter of the budget as it was fitted, between 10 and 250 ms. */
    const every = Math.max(10, Math.min(250, Math.floor(limits.pushMs / 4)));
    ticked = clock.now();
    timing = window.setInterval(() => {
      const at = clock.now();
      if (awaySince !== undefined) {
        /* HIDDEN, its timers slowed: the hidden clock counts, against the longer budget a hidden page allows (`countHidden`). */
        const over = countHidden(at);
        ticked = at;
        if (over) hiddenTooLong(over, at);
        return;
      }
      const gap = at - ticked;
      ticked = at;
      /*
       * SHOWN, a tick later than two intervals is the page held up, not the
       * view: from when the tick was due, or from when a push was sent in
       * that time, to now. A push sent as the page let go is not given the
       * time it was held before it was sent.
       */
      const heldFrom = gap > every * 2 ? at - gap + every : at;
      for (const one of pending.values()) {
        one.since += Math.max(0, at - Math.max(heldFrom, one.since));
        if (at - one.since >= limits.pushMs)
          return fail("slow", undefined, { waitedMs: exact(at - one.sentAt), awayMs: exact(awayOf(one, at)), hidden: one.hidden, limitMs: limits.pushMs });
      }
    }, every);
  };
  /*
   * THE FIRST DRAWING MAY TAKE THE CEILING'S BUDGET. The pace is read off
   * the worker's start, a thread of its own, and the host draws on the
   * page's main thread, which can be slower than that start says: a long
   * list's first drawing was stopped where a slower start would have kept
   * it. Until the view has answered its first push, what it draws is the
   * page asking it to show what it holds, its size held by `maxNodes`, and
   * it may take the base times the ceiling, as on the slowest device; after
   * that, the budget as fitted. A batch is first by when it came, not when
   * it is drawn (it may wait for the drawing's code while the view answers),
   * and the first drawing has a budget of its own, so what it spent is not
   * charged to what the view draws next.
   */
  const firstAllowed = () => Math.max(limits.drawMs, base.drawMs * PACE_CEILING);
  const firstBudget = createDrawBudget(firstAllowed, () => clock.now());
  /* The host's own time drawing the view, at most `drawMs` of any second (draw-budget.ts), as fitted to the device: past it, the view is slow. */
  const budget = createDrawBudget(() => limits.drawMs, () => clock.now());
  /* The draw clock, said as itself (Roadmap f-view-budget-fair-to-visitors): a view it stopped is not told a push took too long. */
  const drawnTooLong = (first: boolean) =>
    first
      ? `What it first drew took this page longer than the ${Math.round(firstAllowed()).toLocaleString("en-US")} ms a view's first drawing may take.`
      : `What it drew took this page longer than the ${Math.round(limits.drawMs).toLocaleString("en-US")} ms of any one second a view may take to draw.`;
  /* The fields the view marked `data-prefill`, filled by the host from the record after each batch it draws (FR-150, press.ts). */
  let refill = () => {};
  /*
   * WHAT ONE BATCH IS JUDGED BY (Roadmap f-visitor-link-check-off-the-draw-clock):
   * what the seat is kept from, the app's lists and places, and which records
   * it sees, worked out once while the host draws one batch and links what it
   * drew. Nothing commits while a batch is drawn; the next batch asks again.
   */
  let batch: { kept?: ReadonlySet<string>; lists?: ReturnType<typeof listsOf>; vocabulary?: ReturnType<typeof placeVocabulary>; seen?: Map<string, boolean> } | undefined;
  const inOneBatch = (run: () => void) => {
    if (batch) return run();
    batch = {};
    try {
      run();
    } finally {
      batch = undefined;
    }
  };
  const draw = (one: ["render", unknown, boolean, number?] | ["style", readonly string[], boolean]) =>
    inOneBatch(() => {
      if (failed) return;
      if (!drawing) return void waiting.push(one);
      const live = drawing;
      if (one[0] === "style") sheetsGiven = one[1];
      drawnHeard = one[0] === "render" ? one[3] : undefined;
      let within: boolean;
      try {
        within = (one[2] ? firstBudget : budget).draw((spent) => (one[0] === "render" ? live.apply(one[1], spent) : (live.style(one[1], lentFamilies()), true)));
      } finally {
        drawnHeard = undefined;
      }
      if (!within) return fail("slow", drawnTooLong(one[2]));
      if (one[0] === "render" && one[3] !== undefined && typedKept.size > 0) settleTyped(one[3], live);
      if (one[0] === "render") refill();
      else lendOwn();
    });
  /* Links stay in the app (FR-93): a record the viewer may see, or a place the app has. */
  const keptNow = () => new Set([...options.store.kindsKeptFrom(options.principal), ...options.store.modules.disabledKinds]);
  const kept = () => (batch ? (batch.kept ??= keptNow()) : keptNow());
  /* A kind's list said for roles this seat holds none of is no link's end (Graview HQ feature:f-kind-list-roles-every-door): its records still are. */
  const listOffered = (kind: string) => listSeenBy(options.items?.(), kind, options.principal);
  const listsNow = () => listsOf(options.store.schema, kept(), listOffered);
  const lists = () => (batch ? (batch.lists ??= listsNow()) : listsNow());
  /* The one vocabulary (FR-235): the Scene, the home, each kind's list and each titled place, as the headless check reads them. */
  const vocabularyNow = () => placeVocabulary(options.store.schema, options.places?.() ?? [], { kept: kept(), listOffered, ...(options.arrangement ? { pages: options.arrangement() } : {}) });
  const vocabulary = () => (batch ? (batch.vocabulary ??= vocabularyNow()) : vocabularyNow());
  const seesNow = (id: string) => options.store.seenBy(options.principal).graph.has(id);
  const sees = (id: string) => {
    if (!batch) return seesNow(id);
    const seen = (batch.seen ??= new Map());
    let one = seen.get(id);
    if (one === undefined) seen.set(id, (one = seesNow(id)));
    return one;
  };
  const links = createLinks({
    sees,
    places: vocabulary,
    lists,
    schema: options.store.schema,
    ...(options.onNavigate ? { onNavigate: options.onNavigate } : options.goTo ? { onNavigate: (to: Arrival) => arriveAt(options.goTo!(), to) } : {}),
    /* A link's address: the host's own, or the face's where the face is how the view goes (0.1.47). */
    ...(options.hrefOf ? { hrefOf: options.hrefOf } : !options.onNavigate && options.goTo ? { hrefOf: (to: Arrival) => addressAt(options.goTo!(), to) } : {}),
    /* Said in the view's console, and to the host. */
    onLost: (said, problem) => {
      port?.postMessage({ type: "notice", text: said });
      options.onProblem?.(said, problem);
    },
  });

  /* The records the view was last shown: a press may be bound to one of these, and to nothing else (FR-92). */
  let shown: ReadonlySet<string> = new Set();
  /* The image addresses already said to be refused: each is said once. */
  const toldImages = new Set<string>();
  /*
   * A RECORD'S VIDEO AND THE FULL-SCREEN VIEWER (0.1.37, media.ts): fetched
   * the first time the view places a `<graview-video>` or a `data-lightbox`,
   * drawn from what the view was last shown, and drawn again after each
   * batch it draws.
   */
  let media: GuestMedia | undefined;
  let mediaAsked = false;
  let mediaTurn = 0;
  let mediaMissed = false;
  /* Nothing is fetched for a view at rest: what it placed is marked again as it is gone back to. */
  const wantMedia = (waits: boolean) => {
    if (resting) return;
    if (waits && !media && !mediaMissed) mediaWaits = true;
    if (mediaAsked) return;
    mediaAsked = true;
    const turn = (mediaTurn += 1);
    void mediaChunk().then(
      ({ createGuestMedia }) => {
        if (failed || turn !== mediaTurn) return;
        media = createGuestMedia(window, {
          view: `"${manifest.title ?? manifest.name}"`,
          pictures: manifest.pictures !== undefined,
          shown: () => lastProps,
          ...(options.reel ? { reel: options.reel } : {}),
          ...(options.embeds ? { embeds: options.embeds } : {}),
          ...(options.file ? { file: options.file } : {}),
          onProblem: (said, problem) => {
            port?.postMessage({ type: "notice", text: said });
            options.onProblem?.(said, problem);
          },
          /* A video it placed ended (HQ f-view-video-autoplay-playlist): the view hears `ended` on its <graview-video>, with which of its list it was. */
          onEnded: (element, ended) => {
            const target = drawing?.renderer.idOf(element);
            if (target !== undefined) send({ type: "dom-event", target, event: "ended", index: ended.index, last: ended.last });
          },
        });
        media.refresh(shadow);
        mediaWaits = false;
        mark();
      },
      () => {
        if (turn !== mediaTurn) return;
        /* Asked for again as the view next draws. */
        mediaWaits = mediaAsked = false;
        const said = mediaMissed;
        mediaMissed = true;
        mark();
        if (!said) options.onProblem?.(`The view "${manifest.title ?? manifest.name}" places a video or a full-screen viewer, and the host's player could not be loaded.`, { code: "host-part-not-loaded" });
      },
    );
  };
  /*
   * FILES DROPPED ON WHAT IT DREW (FR-193, drop.ts): fetched the first time
   * a view whose manifest accepts files draws a `data-drop`, and looked at
   * again after each batch it draws. What the host stores is handed to the
   * view, and may come back in an act's argument (writes.ts); a view that
   * hears `drop` is left the drop.
   */
  let dropsAsked = false;
  let hearsDrop = false;
  const handed = new Map<string, { readonly file: FileValue; readonly drop: DropGrant }>();
  const wantDrops = () => {
    if (dropsAsked || !manifest.accepts?.length) return;
    dropsAsked = true;
    void dropChunk().then(
      ({ createGuestDrops }) => {
        if (failed) return;
        drops = createGuestDrops(window, {
          shadow,
          manifest,
          store: options.store,
          principal: options.principal,
          files: () => options.files?.(),
          shown: () => shown,
          hears: () => hearsDrop,
          idOf: (one) => drawing?.renderer.idOf(one),
          send,
          change: (calls, intent) => {
            if (!session) return { ok: false, reason: "refused", message: "The view has gone." };
            const outcome = session.change(calls, intent);
            tally();
            return outcome;
          },
          handed: (file, drop) => handed.set(file.href, { file, drop }),
          onProblem: (said, problem) => {
            port?.postMessage({ type: "notice", text: said });
            options.onProblem?.(said, problem);
          },
          onBusy: () => mark(),
        });
        drops.refresh();
      },
      () => options.onProblem?.(`The view "${manifest.title ?? manifest.name}" takes files, and the host's drop could not be loaded.`, { code: "host-part-not-loaded" }),
    );
  };
  /*
   * A WHEEL, A DRAG AND A PINCH (0.1.42, gestures.ts): fetched the first
   * time the view says it listens for one, and told again wherever it moves
   * where it listens. Only a view whose manifest says gestures hears one; any
   * other is told why, in its console and to the host. A host whose gestures
   * did not arrive forwards none, and the page scrolls as it would.
   */
  let gestures: GuestGestures | undefined;
  let gesturesBound: readonly unknown[] = [];
  let gesturesAsked = false;
  const bindGestures = (bound: readonly unknown[]) => {
    gesturesBound = bound;
    gestures?.bind(bound);
    if (gesturesAsked || bound.length === 0) return;
    gesturesAsked = true;
    void gesturesChunk().then(
      ({ createGuestGestures, unheardWords }) => {
        if (failed) return;
        if (manifest.gestures !== true) {
          const said = unheardWords(manifest.title ?? manifest.name);
          port?.postMessage({ type: "notice", text: said });
          return options.onProblem?.(said, { code: "gestures-not-declared" });
        }
        gestures = createGuestGestures(shadow, { root: () => shadow.querySelector("[data-graview-view-root]") ?? undefined, idOf: (one) => drawing?.renderer.idOf(one), send });
        gestures.bind(gesturesBound);
      },
      () => {},
    );
  };
  /* A file on a record the view was shown, as the record keeps it: one it may hand back to an act. */
  const fileOnShown = (href: string): FileValue | undefined => {
    const graph = options.store.seenBy(options.principal).graph;
    for (const id of shown) {
      // Of a field the view reads alone (`reads.fields`).
      const node = graph.getNode(id) as GuestNode | undefined;
      for (const value of Object.values(node ? cutToFieldsRead(options.manifest.reads, node) : {})) for (const file of storedFilesOf(value)) if (file.href === href) return file;
    }
    return undefined;
  };
  /* Fetched with the first jump, section to watch or file link the view draws, and looked at again after each batch it draws. */
  const wantSections = (): Promise<GuestSections | undefined> =>
    (sectionsAsked ??= sectionsChunk().then(
      ({ createGuestSections }) => {
        if (failed) return undefined;
        sections = createGuestSections(window, {
          shadow,
          idOf: (one) => drawing?.renderer.idOf(one),
          send,
          // A record as the view reads it: of a kind whose fields it lists, only those (`reads.fields`).
          record: (id) => {
            const found = shown.has(id) ? (options.store.seenBy(options.principal).graph.getNode(id) as GuestNode | undefined) : undefined;
            return found ? (cutToFieldsRead(options.manifest.reads, found) as Readonly<Record<string, unknown>>) : undefined;
          },
          ...(options.file ? { file: options.file } : {}),
          onProblem: (said, problem) => {
            port?.postMessage({ type: "notice", text: said });
            options.onProblem?.(said, problem);
          },
        });
        sections.refresh();
        return sections;
      },
      () => {
        options.onProblem?.(`The view "${manifest.title ?? manifest.name}" draws a jump or a file link, and the host's part of it could not be loaded.`, { code: "host-part-not-loaded" });
        return undefined;
      },
    ));
  /* Its players and its full-screen viewer, let go with its page; drawn again as it is gone back to. */
  const letGoOfMedia = () => {
    media?.dispose();
    media = undefined;
    mediaAsked = mediaWaits = false;
    mediaTurn += 1;
  };
  const marksMedia = (element: Element) => {
    if (element.localName === "graview-video") return wantMedia(element.hasAttribute("data-provider") || element.hasAttribute("data-watch"));
    if (!element.hasAttribute("data-lightbox")) return;
    /* It opens the host's viewer: said so to assistive technology. */
    element.setAttribute("aria-haspopup", "dialog");
    wantMedia(false);
  };
  void Promise.all([openDrawChunk(), pressChunk()]).then(([{ createOpenDrawing, createPartFallbacks, handedLinks, judgeLink, linkRefusedWords }, { createPressReader, createSaver, fillPrefills, holdBounds, judgePress, markPresses, prefillOf, quietPictures, selectPrefillOf }]) => {
    if (failed) return;
    const reader = createPressReader();
    viewSet = (field) => reader.filled(field);
    /* Whether the view hears `acted` on this control, or on something around it: then what became of it is the view's to say. */
    const hearsActed = (bound: Element) =>
      actedAt.some((selector) => {
        try {
          for (let at: Element | null = bound; at && at.getRootNode() === shadow && !at.hasAttribute("data-graview-view-root"); at = at.parentElement) if (at.matches(selector)) return true;
        } catch {
          /* A selector the page cannot read hears nothing. */
        }
        return false;
      });
    /*
     * The view hears what became of an act a press or a save asked for as `acted` on the element bound to it (FR-191);
     * one refused where the view does not listen is said beside the control by the host (Roadmap f-views-work-end-to-end).
     */
    const acted = (bound: Element, pressed: NonNullable<GuestDomEvent["pressed"]>, form = false) => {
      const target = drawing?.renderer.idOf(bound);
      if (target !== undefined) send({ type: "dom-event", target, event: "acted", pressed });
      if (pressed.ok && !form) return notes?.clear(bound);
      if (hearsActed(bound)) return;
      void refusedChunk().then(
        ({ createRefusalNotes }) => {
          if (failed || !bound.isConnected) return;
          notes ??= createRefusalNotes(shadow);
          if (pressed.ok) notes.done(bound, pressed.intent ?? "");
          else notes.say(bound, pressed.message ?? "That was not applied.");
        },
        () => options.onProblem?.(`A press in the view "${manifest.title ?? manifest.name}" was refused: ${pressed.message ?? pressed.reason ?? "not applied"}`, { code: "press-refused" }),
      );
    };
    /*
     * A PRESS JUDGED, APPLIED: at once, or, where the person is shown its
     * values first (`Judged.ask`), once they say so. `then` hears what became
     * of it; whether it has yet is what this answers.
     */
    const applies = (press: Press, then: (pressed: NonNullable<GuestDomEvent["pressed"]>) => void): boolean => {
      const judged = judgePress(options.store, options.principal, manifest, shown, press);
      if (!judged.ok || !judged.ask) {
        const outcome = session!.pressed(judged);
        tally();
        then({ as: press.as, ...outcome });
        return true;
      }
      void session!.asked(judged).then((outcome) => {
        if (failed) return;
        tally();
        then({ as: press.as, ...outcome });
      });
      return false;
    };
    const sendForm = (button: Element, root: Element) => {
      const form = button.getAttribute("data-form")!;
      const fields = reader.fields(button, root);
      const { signal } = formsStop;
      const told = (pressed: NonNullable<GuestDomEvent["pressed"]>) => {
        if (failed || signal.aborted) return;
        tally();
        acted(button, pressed, true);
      };
      notes?.clear(button);
      void formPressChunk()
        .then(({ createFormPresses, formValues }) => {
          formPresses ??= createFormPresses({
            window,
            schema: options.store.schema as AnySchema,
            view: manifest.name,
            title: manifest.title ?? manifest.name,
            forms: manifest.forms!,
            ...(options.hostForms ? { hostForms: options.hostForms } : {}),
            confirm: (said, signal, pressed) => confirms([], signal, pressed, said),
            act: limiter.act,
          });
          const { values, theirs } = formValues(button, root, fields);
          /* Where what the view is handed is not what every member reads, a member is shown an answer that holds anything they did not type. */
          return formPresses.send(form, values, { shown: !theirs && !signedOut(options.principal) && !sightIsTotal(options.store, kindsRead(manifest)), signal });
        })
        .then(
          (answer) => told({ as: form, ...answer }),
          () => told({ as: form, ok: false, reason: "failed", message: "The form could not be sent. Try again in a moment." }),
        );
    };
    /* A field saved as the person types (FR-191): judged and applied as a press is. */
    const saver = createSaver({
      reader,
      save: (press, field) => {
        if (!session) return;
        applies(press, (pressed) => acted(field, pressed));
      },
    });
    const leaving = () => saver.flush();
    window.addEventListener("pagehide", leaving);
    saveNow = leaving;
    flushSaves = () => {
      window.removeEventListener("pagehide", leaving);
      saver.flush();
    };
    const prefilled = new WeakSet<Element>();
    /* The records whose text still on its way a prefilled field asked for (`fillPrefills`' waiting). */
    const asking = new Set<string>();
    /* A part that threw or took too long (`graview.part`): the host's note in its place, and why said (parts.ts). */
    const parts = createPartFallbacks(shadow, { view: `"${manifest.title ?? manifest.name}"`, mark: partMark, ...(options.onProblem ? { onProblem: options.onProblem } : {}) });
    refill = () => {
      recordsMoved();
      parts.refresh();
      /* A card bound to a record is a link once it is drawn whole: whether it holds a field is known only then (pressable.ts). */
      links.refresh(shadow);
      markPresses(shadow);
      holdBounds(shadow, options.store, manifest, reader);
      quietPictures(shadow);
      /* A record's picture on an element the view took away is let go. */
      pictures?.refresh?.();
      fillPrefills(
        shadow,
        reader,
        prefilled,
        (asked) => prefillOf(options.store, options.principal, manifest, shown, asked),
        (asked) => selectPrefillOf(options.store, options.principal, manifest, shown, asked),
        (asked) => {
          if (!shown.has(asked.record) || !options.store.isDeferred?.(asked.record, asked.field)) return false;
          // Asked for once; filled whole, and made writable, once it is here (a fetch that failed leaves it waiting).
          if (!asking.has(asked.record)) {
            asking.add(asked.record);
            void whenFilled(options.store, [asked.record]).then(() => {
              if (options.store.isDeferred?.(asked.record, asked.field)) return;
              asking.delete(asked.record);
              refill();
            });
          }
          return true;
        },
      );
      if (media) media.refresh(shadow);
      else if (mediaMissed) wantMedia(false);
      drops?.refresh();
      notes?.refresh();
      if (sections) sections.refresh();
      else if (shadow.querySelector(WANTS_SECTIONS)) void wantSections();
    };
    /* The addresses a link out may go to: what the records the view was last shown hold, worked out once a push. */
    let handedFor: GuestProps | undefined;
    let handedNow: ReadonlySet<string> = new Set();
    const handed = () => {
      if (handedFor !== lastProps) [handedFor, handedNow] = [lastProps, handedLinks(lastProps)];
      return handedNow;
    };
    const toldLinks = new Set<string>();
    drawing = createOpenDrawing(shadow, {
      origin: options.origin ?? window.location.origin,
      faceScope,
      ...(options.ownFaces === false ? { ownFaces: false } : {}),
      link: (value) => judgeLink(value, { handed: handed(), ...(options.links ? { origins: options.links.origins } : {}) }),
      ...(options.asset ? { asset: options.asset } : {}),
      ...(options.images ? { imageOrigins: options.images.origins } : {}),
      /* A record's picture the host handed is drawn as handed, at any size (FR-192). */
      ...(manifest.pictures ? { picture: (value: string) => pictures?.drawn(value), onPicture: (element: Element, name: string, value: string | null) => pictures?.seen?.(element, name, value) } : {}),
      /* An image's address refused is said once, with why and what would do — not left to be found in `refused`. */
      onRefused: (refusal) => {
        /* A link out refused is said once, with why and what a view links to. */
        if (refusal.reason === "url" && refusal.element === "a" && refusal.address !== undefined && !toldLinks.has(refusal.address)) {
          toldLinks.add(refusal.address);
          const said = linkRefusedWords(refusal.address, options.links?.origins);
          port?.postMessage({ type: "notice", text: said });
          return options.onProblem?.(said, { code: "link-refused" });
        }
        if (refusal.reason !== "url" || (refusal.element !== "img" && refusal.element !== "graview-video") || refusal.address === undefined || toldImages.has(refusal.address)) return;
        toldImages.add(refusal.address);
        const said = imageRefusedWords(refusal.address, { ...(options.images ? { origins: options.images.origins } : {}), assets: options.asset !== undefined }, refusal.length);
        port?.postMessage({ type: "notice", text: said });
        options.onProblem?.(said, { code: "image-refused" });
      },
      ...(options.limits?.maxNodes !== undefined ? { maxNodes: options.limits.maxNodes } : {}),
      onOverBudget: () => tooLarge.show(),
      onWithinBudget: () => tooLarge.hide(),
      send,
      onFieldSet: (field) => reader.filled(field),
      keepsTyped: (field) => {
        const id = !keepsPlace || drawnHeard === undefined ? undefined : drawing?.renderer.idOf(field);
        if (id === undefined || (typedAt.get(id) ?? 0) <= drawnHeard!) return false;
        typedKept.add(field);
        return true;
      },
      onAttribute: (element, name) => {
        if (name === "data-record" || name === "data-place") links.link(element);
        if (name === "data-lightbox") marksMedia(element);
        if (name === "data-drop") wantDrops();
      },
      decorate: (element) => {
        if (element.hasAttribute("data-record") || element.hasAttribute("data-place")) links.link(element);
        marksMedia(element);
        if (element.hasAttribute("data-drop")) wantDrops();
      },
      /*
       * THE VIEWER'S PRESS, IN ITS OWN HANDLER (FR-92). A trusted click on
       * an element bound to an act is judged and applied here, before the
       * view hears of it; the view is told what became of it.
       */
      before: (event, at, root) => {
        reader.heard(event, at);
        saver.heard(event, at, root);
        /* A link the view drew — an <a>, a card, a row — goes where it says, if that is a record or a place of this app: on a click, a tap or Enter, from anywhere inside it but a press of its own. */
        links.pressed(event, at, root);
        /* A link out opens in its own tab, as the browser opens it: the face around the view does not also take the press for one on the card. */
        const out = at.closest("a[href]");
        if (out && root.contains(out) && !out.hasAttribute("data-graview-link") && event.type === "click") event.stopPropagation();
        /* The viewer's own press opens the host's full-screen viewer: a click, or Enter or Space on what is not a button (which clicks of itself). */
        const lightbox = at.closest("[data-lightbox]");
        const key = event.type === "keydown" ? (event as KeyboardEvent).key : undefined;
        if (lightbox && root.contains(lightbox) && event.isTrusted && (event.type === "click" || ((key === "Enter" || key === " ") && lightbox.localName !== "button"))) {
          event.preventDefault();
          event.stopPropagation();
          media?.open(lightbox);
        }
        /* A tap on a drop target on a phone, or Enter on one, opens the host's picker (FR-193): the host's, not the view's. */
        if (drops?.before(event, at, root)) return false;
        /* A jump within the view (`<a href="#eras">`, Roadmap f-views-scroll-and-anchors): the host scrolls there, and the page's address stays; the view hears the click. */
        const jump = event.type === "click" && event.isTrusted ? at.closest('a[href^="#"]') : null;
        if (jump && root.contains(jump)) {
          event.preventDefault();
          if (sections) sections.jump(at, root);
          else void wantSections().then((loaded) => loaded?.jump(at, root));
        }
        /* A visitor form's button (`data-form`): the press sends the fields in its scope, and the view hears what became of it as `acted`. */
        const sends = manifest.forms?.length && event.type === "click" && event.isTrusted && session ? at.closest("[data-form]") : null;
        if (sends && root.contains(sends) && sendsForm(sends)) {
          event.preventDefault();
          event.stopPropagation();
          return sendForm(sends, root);
        }
        const press = reader.press(event, at, root);
        if (!press || !session) return;
        event.stopPropagation();
        const bound = at.closest("[data-act]")!;
        notes?.clear(bound);
        /* Space on a press is the press, never the page scrolling under it. */
        if (event.type === "keydown") event.preventDefault();
        /*
         * GONE BACK TO, AND NOT YET UP TO DATE: a press waits until what
         * changed since has been drawn, and is then read again on what stands
         * — applied where the control asks exactly what it asked. Where it is
         * gone, or asks something else (a row drawn over for another record),
         * the press was for what no longer stands, and does nothing.
         */
        /* Told later than the click itself: with the press's outcome, then as `acted`. */
        const told = (pressed: NonNullable<GuestDomEvent["pressed"]>) => {
          const target = drawing?.renderer.idOf(at);
          if (target !== undefined) send({ type: "dom-event", target, event: event.type, pressed });
          acted(bound, pressed);
        };
        if (refreshing) {
          const meant = JSON.stringify(press);
          heldPresses.push(() => {
            if (failed || !session || !bound.isConnected || !at.isConnected) return;
            const now = reader.press(event, at, root);
            /* Not what was pressed any more: said beside the control, and nothing done. */
            if (!now || JSON.stringify(now) !== meant) return acted(bound, { as: press.as, ok: false, reason: "refused", message: "This changed as you pressed it, so nothing was done." });
            applies(now, told);
          });
          return false;
        }
        /* Told with the click, and then as `acted`, the one event a view hears every act's outcome by. */
        let pressed: NonNullable<GuestDomEvent["pressed"]> | undefined;
        let late = false;
        const now = applies(press, (one) => {
          if (late) return told(one);
          pressed = one;
          queueMicrotask(() => acted(bound, one));
        });
        late = true;
        return now ? { pressed: pressed! } : false;
      },
    });
    dress();
    for (const one of waiting.splice(0)) draw(one);
    watchHeight();
    unfollowPanel();
    unfollowPanel = followInPanel(region, () => shadow.querySelector("[data-graview-view-root]"));
    mark();
  },
  // The drawing did not arrive (the network away as it was drawn): the plain face says so, and it is asked for again as the view is drawn again (FR-139).
  () => fail("start", "the view's drawing could not be loaded"));

  /*
   * WHAT IT KEEPS FOR ITS VIEWER (`graview.mine`), read as the worker starts,
   * so its first draw has it. By its registered name, the host's to say; a
   * problem says no value. Never the graph's.
   */
  const hostState = options.draft ? undefined : options.viewerState?.();
  const viewer = viewerOf(options.principal);
  const mine = createMine({
    view: keptUnder(options.store, manifest),
    viewer,
    /* A draft's is its own, for as long as it is drawn: nothing the view it would replace keeps is its to read or write. */
    state: hostState ?? (options.draft ? keptForTheVisit() : visitOf(options.store, viewer)),
    onRefused: (sentence) => {
      options.onProblem?.(sentence, { code: "viewer-state-refused" });
      if (session) port?.postMessage({ type: "notice", text: sentence });
    },
    onLate: () => session?.push(),
  });
  letGoOfMine = () => mine.dispose();
  /*
   * WHAT IT IS HANDED, A PAGE AT A TIME (Graview HQ
   * feature:f-guest-views-know-the-cut, more.ts): the first `records`, told
   * the total and the cut, and the next page by a cursor minted for this
   * view and its seat, read through the seat's sight as the first was.
   */
  const pageNow = (most: number, from?: WorkerViewFrom) =>
    workerViewPage(options.store, options.principal, { manifest, ...(options.input ? { input: options.input() } : {}), ...(options.linked?.() ? { linked: options.linked()! } : {}), theme: theme(), places: guestPlacesOf(vocabulary()), kept: kept(), ...(computed ? { computed } : {}), records: most, ...(from ? { from } : {}) });
  /* The records the pages it asked for since its last push handed it. */
  let paged: GuestProps["nodes"] & object = [];
  const pages = createMorePages({
    seat: () => viewerOf(options.principal),
    inputKey: () => {
      const given = options.input?.().nodes;
      return given ? given.map((one) => one.id).join(" ") : "";
    },
    seq: () => options.store.servedSeq,
    records: options.limits?.records ?? VIEW_RECORDS_MOST,
    ...(options.limits?.moreRecords !== undefined ? { moreRecords: options.limits.moreRecords } : {}),
    page: (most, from) => {
      let made: WorkerViewPage | undefined;
      inOneBatch(() => (made = pageNow(most, from)));
      return made!;
    },
  });
  /* A kind it reads, a page at a time, as its seat sees it (`graview.kind`, `graview.count`, kind-reads.ts). */
  const kindReads = createKindReads({
    store: options.store,
    principal: () => options.principal,
    seat: () => viewerOf(options.principal),
    manifest,
    plain: () => handedAs(options.store, options.principal, { ...(computed ? { computed } : {}), ...(options.linked?.() ? { linked: options.linked()! } : {}) }, undefined, manifest.reads),
  });
  const inBatch = <T,>(read: () => T): T => {
    let made: T | undefined;
    inOneBatch(() => (made = read()));
    return made!;
  };
  /* What it is shown now, as its seat sees it: one answer to what the seat is kept from, for its places and what it is told it cannot see (`batch.kept`). */
  /* `read`: what it would be handed now, for a host that compares, with nothing of its pages moved. */
  const propsNow = (read = false): GuestProps => {
    let made: GuestProps | undefined;
    inOneBatch(() => {
      made = pages.props(read);
    });
    const here = hereNow();
    const its = mine.values();
    /* Kept under its own name, for this seat: a place it keeps from here on is this seat's too. */
    if (!apart && Object.keys(its).length > 0) forOneSeat = true;
    return { ...made!, mine: its, ...(here !== undefined ? { here } : {}) };
  };
  const begin = (source: GuestWorkerSource) => (started = startWorker(window, {
    source,
    name: manifest.name,
    limiter,
    readyMs: options.limits?.readyMs ?? 5_000,
    silentMs: options.limits?.silentMs ?? 5_000,
    onDropped: () => (stats.dropped += 1),
    onStop: (reason, detail) => fail(reason, detail),
    onError: (detail) => {
      if (!drew) fail("error", detail);
    },
    onReady: (nonce, given, startMs) => {
      port = given;
      /*
       * THE BUDGET FITS THE DEVICE (Roadmap f-view-budget-fits-device): the
       * page keeps its first worker's start, and the host's base — its own
       * numbers, else the defaults — is given that many times over, up to
       * four, before the first push is timed. A fast page keeps today's
       * guard; the counts never move. The page keeps whatever it shows — the
       * drawing before this one, or nothing — until the view draws or this
       * budget runs out: nothing is drawn in its place and then swapped.
       */
      pace = paceOf(keepStart(window, startMs));
      Object.assign(limits, fitBudget(base, pace));
      startTiming();
      /* A change that reaches nothing it is handed pushes it nothing (HQ feature:f-hq-feels-laggy). */
      const reaching = options.draft ? undefined : changeReaches(options.store, manifest, { needed: readsComputed(options.store, manifest), on: computed });
      const live = createGuestHost({
        store: options.store,
        principal: options.principal,
        view: manifest.name,
        ...(reaching ? { reaches: reaching } : {}),
        /* Its runtime answers every push: one in its hands at a time, so a push never waits on another and the clock below times the view's own drawing. */
        oneAtATime: true,
        nonce,
        send: (message) => {
          if (message.type === "props" && typeof message.push === "number") {
            const at = clock.now();
            pending.set(message.push, { sentAt: at, since: at, away: 0, asleep: 0, counted: 0, hidden: awayNow() });
            mark();
          }
          /* With the most one part of it may take (`graview.part`), a quarter of the push's time as fitted, and the mark a part it hands on failed carries. */
          given.postMessage(message.type === "props" ? { ...message, partMs: limits.pushMs / PART_SHARE, partMark } : message);
        },
        mine,
        more: (cursor) => {
          const answer = pages.more(cursor);
          if (!answer.ok) return answer;
          /* A page's records are handed as its props' are: shown, for its links, presses and files, and its files as its pictures say, beside every record it holds. */
          paged = [...paged, ...answer.page.nodes];
          shown = new Set([...shown, ...answer.page.nodes.map((node) => node.id)]);
          if (!pictures || !lastProps) return answer;
          const all = pictures.hand({ ...lastProps, nodes: [...(lastProps.nodes ?? []), ...paged] }).nodes ?? [];
          return { ok: true, page: { ...answer.page, nodes: all.slice(all.length - answer.page.nodes.length) } };
        },
        kind: (kind, ask) => {
          const answer = inBatch(() => kindReads.kind(kind, ask));
          if (!answer.ok) return answer;
          /* A page's records are handed as `more`'s are: shown, for its links, presses and files, and its files as its pictures say. */
          shown = new Set([...shown, ...answer.page.nodes.map((node) => node.id)]);
          if (!pictures || !lastProps) return answer;
          const all = pictures.hand({ ...lastProps, nodes: [...(lastProps.nodes ?? []), ...paged, ...answer.page.nodes] }).nodes ?? [];
          return { ok: true, page: { ...answer.page, nodes: all.slice(all.length - answer.page.nodes.length) } };
        },
        count: (kind, ask) => inBatch(() => kindReads.count(kind, ask)),
        props: () => {
          paged = [];
          const props = propsNow();
          const was = shown;
          shown = new Set([...(props.node ? [props.node.id] : []), ...(props.nodes ?? []).map((node) => node.id)]);
          /* The record it shows changed (Roadmap f-app-wide-view-theme): under the brand's "fade", what is drawn goes before the new one comes. */
          if (lastProps && (was.size !== shown.size || [...shown].some((id) => !was.has(id)))) drawing?.fade();
          lastProps = props;
          return props;
        },
        ...(pictures ? { hand: pictures.hand } : {}),
        /* A press whose values the person is shown first. */
        confirm: (calls, signal, pressed) => confirms(calls, signal, pressed),
        judgeAct: (name, args) => {
          const judged = judgeCodeAct(options.store, manifest, name, args, { shown, file: (href) => handed.get(href)?.file ?? fileOnShown(href), dropped: (href) => handed.get(href)?.drop });
          /* A dropped file goes in one act, once (FR-193): what this act spent the host hands to none again. */
          if (judged.ok) for (const href of judged.spent ?? []) handed.delete(href);
          return judged;
        },
        /* A view that hears `drop` is left the drop (FR-193). */
        onHears: (events) => {
          if (events.includes("drop")) hearsDrop = true;
        },
        /* Where it listens for a gesture (0.1.42): heard only where its manifest says gestures. */
        onGestures: bindGestures,
        /* Where it hears a click (0.1.48), kept on the region for an audit of the page to read. */
        onClicks: (selectors, acted) => {
          keepClicked(region, selectors);
          actedAt = acted;
        },
        onRender: (records, heard) => {
          drew = true;
          draw(["render", records, !answered, heard]);
        },
        onPushed: (push, ms) => {
          const pushWait = pending.get(push);
          pending.delete(push);
          /*
           * The view's own time, as its runtime measured it, less what the
           * page slept while the push waited: a freeze is not the view's. A
           * hidden page's worker runs at its pace, so hidden time is charged.
           */
          const at = clock.now();
          const asleep = pushWait ? Math.min(ms, asleepOf(pushWait, at)) : 0;
          if (ms - asleep >= limits.pushMs)
            return fail("slow", undefined, { ...(pushWait ? { waitedMs: exact(at - pushWait.sentAt), awayMs: exact(awayOf(pushWait, at)), hidden: pushWait.hidden } : {}), viewMs: exact(ms), limitMs: limits.pushMs });
          answered = true;
          mark();
          /* Brought up to date since its page was gone back to: a press made meanwhile is read now, on what stands now. */
          if (refreshing && pending.size === 0) {
            refreshing = false;
            for (const press of heldPresses.splice(0)) press();
          }
        },
        /* Past the message allowance, a view is stopped, not read on (FR-94). */
        onFlood: () => fail("flood"),
        onStyle: (sheets) => draw(["style", sheets, !answered]),
        /* The deck it is drawn in (Graview HQ feature:f-present-mode-view-control): told where it stands, and asked for. */
        ...(options.deck
          ? {
              deck: () => options.deck?.()?.state,
              onDeck: (presenting: boolean, slide?: number) => {
                if (!failed) options.deck?.()?.go(presenting, slide, true);
              },
            }
          : {}),
        /* Its own place (`graview.here`): written where a face lends an address, which pushes as it moves; else kept for this drawing and pushed back. */
        onHere: (value, asked) => {
          keepsPlace = true;
          if (failed) return;
          /* A new entry follows something a person did in the view; asked for with nothing done since the last, it is written in place (`send`). */
          const how = asked === "push" && personActed ? "push" : "replace";
          if (how === "push") personActed = false;
          const lent = options.here?.();
          if (lent) return lent.set(value !== undefined && forOneSeat ? `${SEAT_PLACE}${value}` : value, how);
          if (value === hereKept) return;
          hereKept = value;
          push();
        },
        onHereRefused: (said) => {
          keepsPlace = true;
          options.onProblem?.(said, { code: "place-not-kept" });
          given.postMessage({ type: "notice", text: said });
        },
        places: () => [...new Set([...vocabulary().map((place) => place.as), ...lists().map((list) => list.slug)])],
        ...(options.limits ? { limits: options.limits } : {}),
        limiter,
      });
      session = live;
      given.onmessage = ({ data }) => {
        if (started?.answer(data)) return;
        live.receive(data);
        tally();
        /* Where the view asked to go is the links' to judge, so one that goes nowhere says why (FR-93); one that names no string is refused unsaid. */
        if (!failed && !resting && !beingAsked() && data?.nonce === nonce && data.type === "navigate") {
          /* Narrowed and to a section, as it asked: the links hold the filter to the kind's fields. */
          const also = { ...(data.where !== undefined ? { where: data.where } : {}), ...(data.section !== undefined ? { section: data.section } : {}) };
          const to: Destination | false = typeof data.place === "string" ? { place: data.place, ...also } : typeof data.to === "string" && { record: data.to, ...also };
          if (to) links.go(to);
        }
      };
      push();
    },
  }));
  /* What the worker waits for before it starts: the pictures' host, and what works out computed values, where the view needs them. */
  const waits = manifest.pictures !== undefined || readsComputed(options.store, manifest) || hostState !== undefined;
  const ready = (): Promise<unknown> =>
    Promise.all([
      mine.ready,
      picturesReady.catch(() => Promise.reject(new Error("the view's pictures could not be loaded"))),
      computedReady.catch(() => Promise.reject(new Error("the view's computed values could not be worked out"))),
    ]);
  /* The shared script's text, once it has arrived and been judged: undefined where the app has none. */
  const sharedSource = (): Promise<string | undefined> =>
    shared === undefined
      ? Promise.resolve(undefined)
      : (typeof shared === "function" ? codeOf<SharedViewCode>(shared).catch((error: unknown) => Promise.reject(new SharedRefused("source", `${SHARED_SCRIPT_SAID} did not arrive${error instanceof Error && error.message ? `: ${error.message}` : ""}.`))) : Promise.resolve(shared)).then((code) => {
          const refused = refusedShared(code);
          if (refused) throw new SharedRefused(...refused);
          return code.source;
        });
  const run = (code: WorkerViewCode) => {
    if ("source" in code) {
      const made = sharedSource().then((joined) => viewScript(code.source, joined));
      void (waits ? Promise.all([made, ready()]).then(([script]) => script) : made).then(
        (script) => {
          if (!failed) begin({ script });
        },
        (error: unknown) =>
          error instanceof SharedRefused ? fail(error.reason, error.message) : fail("start", error instanceof Error && error.message.startsWith("the view's") ? error.message : "the view's runtime could not be loaded"),
      );
    } else if (!waits) begin(code);
    else
      void ready().then(
        () => {
          if (!failed) begin(code);
        },
        (error: unknown) => fail("start", error instanceof Error ? error.message : "the view's pictures could not be loaded"),
      );
  };
  /*
   * CODE FETCHED WHEN THE VIEW IS DRAWN (Roadmap f-heavy-apps-fast): a host
   * hands `worker` as a function, asked once per function however often the
   * view is drawn, and again after it rejected. Judged as handed code is
   * once it arrives; one that never does is refused `source` in words.
   */
  if (typeof given === "function")
    void codeOf(given).then(
      (code) => {
        if (failed) return;
        const refused = refusedCode(code);
        if (refused) fail(...refused);
        else run(code);
      },
      (error: unknown) => fail("source", `Its code did not arrive${error instanceof Error && error.message ? `: ${error.message}` : ""}.`),
    );
  else run(given);

  return handle();

  /** What its seat is kept from of the app's kinds, as one string. */
  function keptSaid(): string {
    return [...keptNow()].sort().join(" ");
  }

  /** Off the page, to be gone back to: `WorkerView.rest`. */
  function rest(gone: () => void): boolean {
    if (failed || resting || !drawing || !session || !answered || waiting.length > 0 || !lastProps || (drops?.waiting ?? 0) > 0 || region.style.display === "none") return false;
    /* What the person typed into a field saved as it is typed is saved as its page is left, as it was when the view went with it. */
    saveNow();
    if (failed || !session) return false;
    const at = shadow.activeElement;
    resting = {
      scrolled: [...shadow.querySelectorAll("*")].flatMap((one) => (one.scrollTop !== 0 || one.scrollLeft !== 0 ? [[one, one.scrollTop, one.scrollLeft] as const] : [])),
      field: at && /^(input|textarea|select)$/.test(at.localName) ? (at as HTMLElement) : undefined,
      said: JSON.stringify(lastProps),
      kept: keptSaid(),
    };
    letGoOfMedia();
    heldPresses = [];
    formsStop.abort();
    formsStop = new AbortController();
    const was = resting;
    session.rest({
      push: false,
      /* A record it shows gone from its seat's sight, or a kind kept from the seat: let go at once. */
      moved: () => {
        /*
         * A record of another app it was handed, now not the seat's to open
         * (HQ feature:f-linked-records-in-views-follow-ups): asked only where
         * it was handed one. One not read is judged as it is gone back to
         * (`lost`): a far change has it asked again, and read in a moment.
         */
        if (keptSaid() === was.kept && [...shown].every(seesNow) && !(lastProps && readsLinked(lastProps) && linkedLost(lastProps, propsNow(true), true))) return true;
        gone();
        return false;
      },
    });
    unfollowPanel();
    unfollowPanel = () => {};
    region.remove();
    author?.remove();
    return true;
  }

  /** Back on the page, in `onto`: `WorkerView.wake`. */
  function wake(onto: HTMLElement): (() => void) | undefined {
    const was = resting;
    if (failed || !was || !session || !lastProps) return undefined;
    onto.append(region, ...(author ? [author] : []));
    const now = propsNow(true);
    const changed = JSON.stringify(now) !== was.said;
    /* Anything it stands with that its seat is no longer shown, or text of a record's it was given to edit that may have moved: drawn anew. */
    if (changed && (keptSaid() !== was.kept || lost(lastProps, now) || (shadow.querySelector("[data-prefill]") && recordsSaid(lastProps) !== recordsSaid(now)))) {
      region.remove();
      author?.remove();
      return undefined;
    }
    resting = undefined;
    session.rest(undefined);
    unfollowPanel = followInPanel(region, () => shadow.querySelector("[data-graview-view-root]"));
    /* Where it was scrolled, before the page is painted. */
    for (const [one, top, left] of was.scrolled) {
      one.scrollTop = top;
      one.scrollLeft = left;
    }
    /* An entrance it played as it was first drawn is not played again; what runs forever, or with a scroll, runs on. */
    for (const one of shadow.getAnimations?.() ?? []) {
      if (one.timeline !== document.timeline || one.effect?.getComputedTiming().endTime === Infinity) continue;
      one.finish();
    }
    for (const one of shadow.querySelectorAll("graview-video, [data-lightbox]")) marksMedia(one);
    recordsMoved();
    /* What another of the viewer's devices kept meanwhile. */
    if (hostState) mine.reread();
    refreshing = changed || pending.size > 0;
    options.onContentHeight?.(contentHeight);
    /* Pushed whether or not its records moved: its pictures, the app's stylesheet and its faces may have (`dress`). */
    push();
    return () => {
      const field = was.field;
      const on = document.activeElement;
      /* The keyboard back in the field it was in, unless the person has put it in another since: a page arrived at puts it on its heading. */
      if (field?.isConnected && (!on || on === document.body || on.getAttribute("tabindex") === "-1")) field.focus({ preventScroll: true });
    };
  }

  function handle(): WorkerView {
    return {
      element: region,
      shadow,
      get worker() {
        return started?.worker;
      },
      update: () => {
        if (session) push();
      },
      rest,
      wake,
      get stats() {
        tally();
        return stats;
      },
      get refused() {
        return drawing?.refused ?? [];
      },
      get contentHeight() {
        return contentHeight;
      },
      get css() {
        return drawing?.css ?? "";
      },
      get pace() {
        return pace;
      },
      dispose() {
        failed = true;
        stop();
        heights?.disconnect();
        unfollowPanel();
        drawing?.dispose();
        records.dispose();
        region.remove();
        author?.remove();
      },
    };
  }
}

/** The records a view was shown, as one string. */
const recordsSaid = (props: GuestProps) => JSON.stringify([props.node, props.nodes]);

/** Whether a view was handed a record of another app to read: one the seat's reader answered. */
const readsLinked = (props: GuestProps): boolean => Object.values(props.linked ?? {}).some((one) => "label" in one);

/**
 * Whether a record of another app a view was handed to read is now denied,
 * not read, or not handed at all (HQ
 * feature:f-linked-records-in-views-follow-ups); with `denied`, only denied.
 */
function linkedLost(was: GuestProps, now: GuestProps, denied = false): boolean {
  return Object.entries(was.linked ?? {}).some(([key, one]) => {
    if (!("label" in one)) return false;
    const here = now.linked && Object.hasOwn(now.linked, key) ? now.linked[key] : undefined;
    return denied ? here !== undefined && "denied" in here : !here || !("label" in here);
  });
}

/** Whether what a view was shown holds anything it would not be shown now: a record, a field of one, a computed value, a link, a record of another app. */
function lost(was: GuestProps, now: GuestProps): boolean {
  if (JSON.stringify(was.unseen) !== JSON.stringify(now.unseen)) return true;
  if (linkedLost(was, now)) return true;
  const of = (props: GuestProps) => [...(props.node ? [props.node] : []), ...(props.nodes ?? [])];
  const by = new Map(of(now).map((node) => [node.id, node as unknown as Record<string, unknown>]));
  const ties = new Set(now.edges?.map((edge) => JSON.stringify(edge)));
  if (was.edges?.some((edge) => !ties.has(JSON.stringify(edge)))) return true;
  return of(was).some((node) => {
    const here = by.get(node.id);
    return !here || Object.entries(node).some(([field, value]) => value !== undefined && value !== null && here[field] === undefined);
  });
}

/** The line drawn where every kind a view reads is kept from its seat: the host's way in, or that nothing here is shown. */
function drawKept(shadow: ShadowRoot, region: HTMLElement, signIn: SignIn | undefined): void {
  const document = region.ownerDocument;
  region.setAttribute("data-worker-view-unseen", "");
  const line = document.createElement("p");
  line.setAttribute("data-graview-unseen", "");
  line.style.cssText = "margin:0;padding:12px;color:var(--graview-ink-muted, inherit);font-family:var(--graview-font-body, inherit)";
  if (signIn) {
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("data-testid", "sign-in");
    button.textContent = signIn.label;
    button.style.cssText = "font:inherit;color:var(--graview-accent, inherit);background:none;border:1px solid currentColor;border-radius:var(--graview-radius, 8px);padding:6px 12px;cursor:pointer";
    button.addEventListener("click", () => signIn.run());
    line.appendChild(button);
  } else line.textContent = "Nothing here is shown to you.";
  shadow.replaceChildren(line);
}
