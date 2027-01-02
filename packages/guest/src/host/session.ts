import type { ViewProblem } from "./problems.js";
import { HOST_ADDRESS, TOUCHED_FIELDS, chainOf, personOf, choiceWords, isLinkVisitor, citedFieldsOf, dayZoneFor, holdsValue, InvalidArguments, isRepeat, isRoomAct, isSharedSeat, isSystem, isVisitorSeat, listSeenBy, profileOf, occurrences, repeatedBy, sightMayKeep, isoToday, localeFor, offersTouches, PermissionDeniedError, roomsOpenToPrincipal, sentenceToSeat, timeZoneFor, unseated, zoneFor, type AnySchema, type LinkedReader, type Policy, type Principal, type Store, touchesSaid, valuesSaid, type ViewItem, type GraphDiff } from "@graview/core";
import { madeByFor } from "@graview/core/view-host";
import type { GuestPictureLimits } from "./pictures.js";
import type { Arrival, Destination } from "./links.js";
import type { Mine } from "./mine.js";
import type { ComputedOn } from "./manifest.js";
import { anyText, composed, isPlain, MOST_ACT, plainCopy } from "./plain.js";
import { beingAsked } from "./asked.js";
import { signedOut, sightIsTotal } from "./total.js";
import { unseenOf } from "./unseen.js";
import { computedRead, cutAllToFieldsRead, cutToFieldsRead, fieldsListed, listsFields, readsField, sealedReads, type ReadsFields } from "./reads-fields.js";
/* The links' judging — a filter held to the kind's fields — fetched with the first navigate, so a frame's host carries none of it before. */
/** What a view asks that moves where the page stands: nothing of it while the person is asked about a change. */
const MOVES_THE_PAGE = new Set(["navigate", "full-screen", "deck", "leave"]);
const linksChunk = () => import("./links.js");
/** What a frame asks its host to do for it (`onAsk`). */
const ASKS = new Set(["open", "open-form", "submit-form", "file", "scroll"]);
import type { GuestAct, GuestAnswer, GuestCount, GuestDeck, GuestEdge, GuestKindPage, GuestMorePage, GuestFileHanded, GuestFormSent, GuestLinked, GuestNotDrawn, GuestOpened, GuestNode, GuestPlace, GuestProps, GuestRefusal, GuestTheme, HostMessage } from "../protocol.js";
import { MOST_SLIDES } from "../protocol.js";
import { hereRefusal } from "../here.js";

/**
 * What the host knows of the place a guest view is drawn: `ViewProps` as
 * the framework hands any view, by id. The host reads every record again
 * from the store as the viewer sees it, so an id here the viewer may not
 * see goes no further.
 */
export interface GuestViewInput {
  readonly node?: { readonly id: string };
  readonly nodes?: readonly { readonly id: string }[];
  readonly label?: string;
  readonly fidelity?: GuestProps["fidelity"];
  readonly cardinality?: GuestProps["cardinality"];
  readonly mode?: GuestProps["mode"];
  readonly selected?: boolean;
  readonly implicated?: readonly string[];
  readonly flagged?: readonly string[];
}

/** How much of the app's files a frame is handed (`guest.file`, HQ feature:f-frame-view-window-open-form-file). */
export interface GuestAskLimits {
  /** The most bytes one file may hold. 10 000 000 by default. */
  readonly fileBytes?: number;
  /** The most bytes of files a frame is handed in any one minute. 40 000 000 by default. */
  readonly filesBytes?: number;
}

/** How much a frame may ask, per frame. Past either, the host stops listening until the window moves. */
export interface GuestLimits extends GuestPictureLimits, GuestAskLimits {
  /** Acts a frame may ask for in `actWindowMs`. 30 by default. */
  readonly acts?: number;
  /** 60 000 (a minute) by default. */
  readonly actWindowMs?: number;
  /** Messages of any kind a frame may send in `messageWindowMs`; the rest are dropped unread. 120 by default. */
  readonly messages?: number;
  /** 1 000 by default. */
  readonly messageWindowMs?: number;
  /** The tallest a guest may ask to be, in CSS pixels. 4 000 by default. */
  readonly maxHeight?: number;
  /** How long a frame has to say it is ready before it is said not to have drawn (`data-guest-view-failed="silent"`, FR-188). 8 000 by default. */
  readonly readyMs?: number;
}

/** The other kinds and the edges a guest is shown, beyond what it is drawn over (FR-85, FR-91). */
export interface GuestReads {
  readonly kinds?: readonly string[];
  readonly edges?: readonly string[];
  /** Of a kind, the only fields its records are handed with (`reads.fields`, reads-fields.ts). */
  readonly fields?: Readonly<Record<string, readonly string[]>>;
}

/**
 * WHAT A GUEST READS ACROSS KINDS, AS THE VIEWER SEES IT (FR-85, FR-91):
 * every record of the kinds it reads that is not already among `shown`,
 * and every edge of the kinds it reads between two records it is handed.
 * `graph` is the viewer's own (`seenBy`), so an unseen record is in
 * neither. One rule for a frame guest and a worker view alike.
 */
export function readAcross(graph: { nodesOfKind(kind: never): readonly { readonly id: string }[]; outEdges(id: string): readonly { readonly kind: string; readonly from: string; readonly to: string }[] }, shown: ReadonlySet<string>, reads: GuestReads | undefined): { readonly nodes: readonly unknown[]; readonly edges: readonly GuestEdge[] } {
  const read = new Map<string, unknown>();
  for (const kind of reads?.kinds ?? []) for (const node of graph.nodesOfKind(kind as never)) if (!shown.has(node.id)) read.set(node.id, node);
  const all = new Set([...shown, ...read.keys()]);
  const kinds = new Set(reads?.edges ?? []);
  /*
   * LINKED FIRST (W-242): what it reads by an edge it reads to or from what
   * it is drawn over comes before the rest, so a budget spent in order — a
   * view's pictures — is spent on what it draws for its own records first:
   * a station's contact sheet on that camera's detections, not the app's.
   */
  const linked = new Set<string>();
  if (kinds.size > 0 && shown.size > 0) {
    for (const id of shown) for (const edge of graph.outEdges(id)) if (kinds.has(edge.kind) && read.has(edge.to)) linked.add(edge.to);
    for (const id of read.keys()) if (graph.outEdges(id).some((edge) => kinds.has(edge.kind) && shown.has(edge.to))) linked.add(id);
  }
  const nodes = new Map<string, unknown>([...[...read].filter(([id]) => linked.has(id)), ...[...read].filter(([id]) => !linked.has(id))]);
  const edges: GuestEdge[] = [];
  if (kinds.size > 0) {
    for (const id of all) for (const edge of graph.outEdges(id)) if (kinds.has(edge.kind) && all.has(edge.to)) edges.push({ kind: edge.kind, from: edge.from, to: edge.to });
  }
  return { nodes: [...nodes.values()], edges };
}

/** A reader that has read nothing: what a record's computed values walk a link through when no reader was handed for its own seat. linked-handed.ts says it too: importing it here would put that module in every guest host. */
const NOT_READ: LinkedReader = () => ({ unread: true });

export interface GuestHostOptions<S extends AnySchema> {
  /** The store, or the store as the viewer sees it: the host reads it through `seenBy(principal)` either way. */
  readonly store: Store<S>;
  /** The viewer. Every act the guest asks for is applied as them, and only what they may see is pushed. */
  readonly principal: Principal;
  /** The view's registered name. Acts it asks for are recorded `via: "view:<name>"`. */
  readonly view: string;
  /** This frame's nonce. A request without it is dropped. */
  readonly nonce: string;
  /** Where messages to the guest go: the host's end of the frame's port. */
  send(message: HostMessage, transfer?: readonly ArrayBuffer[]): void;
  /** What is drawn where the guest is, read on every push. */
  readonly input?: () => GuestViewInput;
  /**
   * Whether a change to the store reaches what the guest is handed
   * (`changeReaches`): one that does not pushes it nothing. Absent, every
   * change is pushed.
   */
  readonly reaches?: (diff: GraphDiff<never>) => boolean;
  /**
   * The other kinds and the edges the guest is shown, beyond the records it
   * is drawn over (FR-85): each record of those kinds and each edge of
   * those kinds among what it is handed, as the viewer sees them. With
   * none, a guest sees its own records and the edges among them.
   */
  readonly reads?: GuestReads;
  /** The app's look now, pushed as `theme` (FR-86). Read again on every push. */
  readonly theme?: () => GuestTheme;
  /**
   * HOW RECORDS OF OTHER APPS ARE READ, AS THE VIEWER (HQ
   * feature:f-frame-views-get-linked-reader), read on every push: the
   * page's reader for `principal` (the provider's `linkedReads.read`), as a
   * worker view is handed it. Each record of another app that a relation in
   * `reads.edges` links is handed in `props.linked`, with an edge to it, as
   * the reader says it — the record, `denied` or `unread` — and a computed
   * value walks the link through it. Never another seat's: left out, or
   * undefined, every far record is handed as not read.
   */
  readonly linked?: () => LinkedReader | undefined;
  /**
   * What hands the far records its records link, through the reader
   * (`linkedHanded`, linked-handed.ts): given by the frame's host
   * (`mountGuestView`), so a worker guest's host, which builds no props
   * of its own here, carries none of it. Left out, none is handed.
   */
  readonly handLinked?: (schema: AnySchema, records: readonly unknown[], read: ReadonlySet<string>, reader: LinkedReader | undefined, reads?: ReadsFields) => { readonly edges: readonly GuestEdge[]; readonly linked: Readonly<Record<string, GuestLinked>> };
  /**
   * A record's computed values over the viewer's graph (`computedOn`,
   * `@graview/guest/host/computed`), read on every push: handed beside its
   * fields as a worker view's are (Roadmap f-computed-in-views). Undefined
   * while its evaluator is fetched: the records are handed without them.
   */
  readonly computed?: () => ComputedOn | undefined;
  /**
   * WHAT A FRAME ASKS ITS HOST TO DO FOR IT (HQ
   * feature:f-frame-view-window-open-form-file, asks.ts): open what a
   * record holds, open or send a visitor form, hand a file. `by.record` is
   * a record the guest was last handed, as the viewer sees it now, and
   * undefined for every other. `answer` goes to this session's guest alone.
   * Without it each is dropped unread.
   */
  readonly onAsk?: (ask: { readonly type: string; readonly [key: string]: unknown }, by: { readonly record: (id: string) => Readonly<Record<string, unknown>> | undefined; readonly signal: AbortSignal }) => Promise<GuestOpened | GuestFormSent | GuestFileHanded>;
  /** Whether the host holds the guest's height itself, so what it asks for is only its word that it has drawn: never judged by the growth guard. */
  readonly fits?: boolean;
  /** The guest asked to go to a record the viewer may see. */
  readonly onNavigate?: (id: string) => void;
  /** The guest asked for a height, and was not held (`onHeld`). */
  readonly onSize?: (height: number) => void;
  /**
   * A frame said which records it marks and where (`records`, Graview HQ
   * feature:f-one-face-lines-from-frame-views): what it said, as it said
   * it, for the host to judge (`judgeRecordBoxes`). Without it, `records`
   * is dropped unread.
   */
  readonly onRecords?: (boxes: unknown, shows: unknown) => void;
  /**
   * The frame asked for what this browser could not draw it (Graview HQ
   * feature:f-frame-view-poster-for-pictures): a WebGL context, `["webgl"]`.
   * Told once a session; without it, `not-drawn` is dropped unread.
   */
  readonly onNotDrawn?: (asked: readonly GuestNotDrawn[]) => void;
  /**
   * A frame that presents said which slide it shows, from 0, and of how many
   * (`slide`, Graview HQ feature:f-frame-view-present): whole numbers, the
   * count at most `MOST_SLIDES` and the slide within it. Without it, `slide`
   * is dropped unread.
   */
  readonly onSlide?: (at: number, count: number) => void;
  /** Escape was pressed in a frame that presents (`leave`). Without it, `leave` is dropped unread. */
  readonly onLeave?: () => void;
  /** F was pressed in a frame that presents (`full-screen`). Without it, `full-screen` is dropped unread. */
  readonly onFullScreen?: () => void;
  /**
   * A view that presents asked for its deck (`deck`, Graview HQ
   * feature:f-present-mode-view-control): open, at a slide from 0 (a whole
   * number under `MOST_SLIDES`) or where it stood, or left. Without it,
   * `deck` is dropped unread.
   */
  readonly onDeck?: (presenting: boolean, slide?: number) => void;
  /** The deck the view is drawn in, put on every push as `props.deck`: undefined where it is in none. */
  readonly deck?: () => GuestDeck | undefined;
  /**
   * A worker view asked to keep its own place in the address (`here`,
   * `graview.here`): the string, held to `hereRefusal`, or `undefined` for
   * none (`null` or nothing asked), as a new entry (`"push"`) or in place
   * (`"replace"`). What it is handed back is its host's to put in the props
   * it builds (`props.here`). Without it, `here` is dropped unread: a
   * frame's host keeps no place.
   */
  readonly onHere?: (value: string | undefined, how: "push" | "replace") => void;
  /** A place the view asked to keep was refused, no string or longer than it may be: the sentence saying why. */
  readonly onHereRefused?: (said: string) => void;
  /**
   * THE GROWTH GUARD (Roadmap f-guest-growth-guard): the guest's height was
   * held, because each height it asked for tracked the one it was last
   * given — a page sized by its own frame (`100vh`) grows with it to the
   * cap. Said once, in a sentence, with the height it is held at, and what
   * it is (`{ code: "held-by-growth-guard" }`, which stays when the words
   * change).
   */
  readonly onHeld?: (said: string, height: number, problem: ViewProblem) => void;
  /**
   * The guest asked to be taller than `limits.maxHeight` (Graview HQ
   * f-frame-view-autosize-short-on-desk): it is given that height, its foot
   * cut, and that is said once, in a sentence, with what it is
   * (`{ code: "taller-than-allowed" }`).
   */
  readonly onProblem?: (said: string, problem: ViewProblem) => void;
  /** The guest asked to go to a named place of the app, one `places` lists (FR-93). */
  readonly onNavigatePlace?: (as: string) => void;
  /**
   * WHERE THE GUEST ASKED TO GO, JUDGED (FR-93): a record the viewer may
   * see, a place `placesShown` lists or a kind's list the viewer sees —
   * narrowed by `where`, held to the kind's fields, and to a `section`.
   * Given, it is told every navigate in place of `onNavigate` and
   * `onNavigatePlace`; what goes nowhere is `onLost`'s, in a sentence.
   */
  readonly onArrive?: (to: Arrival) => void;
  /** A navigate went nowhere: the sentence saying why. */
  readonly onLost?: (said: string) => void;
  /** The app's named places, by slug: where a guest may ask to go besides a record. */
  readonly places?: () => readonly string[];
  /** The app's named places as a guest is told of them (`props.places`), when the host builds the props. */
  readonly placesShown?: () => readonly GuestPlace[];
  /** The app's views (`views.items()`): whom each kind's own list is drawn for, so a navigate lands on no list the seat is not drawn (`listSeenBy`). */
  readonly items?: () => readonly ViewItem[] | undefined;
  /**
   * A worker guest's drawing (FR-68): its Remote DOM mutation records, for
   * the kit's renderer to draw what the kit allows of. Without it, a
   * `render` is dropped unread: a frame guest draws in its own document.
   */
  /** What it drew; `heard`, where its runtime says it, is how many of the events sent to it it had been told of when it drew. */
  readonly onRender?: (records: readonly unknown[], heard?: number) => void;
  /** An open-kit view's stylesheets, every one it gave, in order (FR-90). Without it, a `style` is dropped unread. */
  readonly onStyle?: (sheets: readonly string[]) => void;
  /** An open-kit view's runtime has drawn a push (FR-94). Without it, a `pushed` is dropped unread. */
  readonly onPushed?: (push: number, ms: number) => void;
  /**
   * ONE PUSH IN THE VIEW'S HANDS AT A TIME (Graview HQ
   * feature:f-view-stopped-after-phone-wakes), for a guest whose runtime
   * answers every push (`pushed`): what changes while it draws one is
   * pushed once it has answered, as it stands then. A worker draws one push
   * after another, so many changes come at once (a page taking in what
   * changed while it was away) were many pushes, each waiting on the ones
   * before it, that wait charged to the view's clock. Absent, every change
   * that reaches it is pushed at once.
   */
  readonly oneAtATime?: boolean;
  /** A message came past the allowance: the host stops a view that floods, rather than reading on (FR-94). */
  readonly onFlood?: () => void;
  /** A worker view said the events its `graview.on` listens for (FR-193). Without it, a `hears` is dropped unread. */
  readonly onHears?: (events: readonly string[]) => void;
  /** A worker view said where it listens for a wheel, a drag or a pinch (0.1.42): the first 32, as it said them, for the host's gestures to read (gestures.ts). Without it, a `gestures` is dropped unread. */
  readonly onGestures?: (bound: readonly unknown[]) => void;
  /** Where a worker view hears a click, every selector, each time it moves (0.1.48). */
  readonly onClicks?: (selectors: readonly string[], acted: readonly string[]) => void;
  readonly limits?: GuestLimits;
  /**
   * The frame's limiter, when the frame outlives this session: a guest
   * that says it is ready again gets a new nonce, not a new allowance.
   */
  readonly limiter?: GuestLimiter;
  /** The clock, for tests. */
  readonly now?: () => number;
  /**
   * What the guest is handed, when the host builds it another way: a worker
   * view's, cut to its manifest (FR-91). The viewer's sight, from the input,
   * by default.
   */
  readonly props?: () => GuestProps;
  /** What is done to the props before they are pushed: the files on them handed as pictures (FR-175). */
  readonly hand?: (props: GuestProps) => GuestProps;
  /**
   * The rules an act the guest asks for from its own code is held to before
   * the store is asked: a worker view's manifest and write rules (FR-92).
   * Its answer names the act to apply and the arguments, or a refusal.
   */
  readonly judgeAct?: (name: string, args: Readonly<Record<string, unknown>>) => { readonly ok: true; readonly name: string; readonly args: Record<string, unknown> } | { readonly ok: false; readonly reason: GuestRefusal; readonly message: string };
  /**
   * ASK THE PERSON WHETHER AN ACT APPLIES, for a guest with no `judgeAct`
   * (a frame, a kit worker), where the app's sight is not total
   * (`sightIsTotal`): the host sees no press in a frame, so it shows what
   * would be written and the act applies once the person says so. Answers
   * whether they did. Without it, an act there is refused `press-only`.
   * Where sight is total it is never asked.
   */
  readonly confirm?: (calls: readonly { readonly name: string; readonly args: Readonly<Record<string, unknown>> }[], signal: AbortSignal, pressed?: boolean) => Promise<ConfirmAnswer>;
  /**
   * THE ACTS ITS HOST ANSWERS (Graview HQ feature:f-frame-host-acts-hook,
   * `MountGuestViewOptions.hostActs`): each act a frame asks for that the
   * host takes is judged here as any is — named, within the allowance, put
   * to the person where it would be — and then answered by the host, in its
   * own time, in place of the store applying it as the viewer. The frame is
   * told what the host answered. Never the frame's or its manifest's to say.
   */
  readonly hostActs?: HostActs;
  /**
   * THE ACTS A FRAME MAY RUN FOR SOMEBODY WHO HAS NOT JOINED (Graview HQ
   * feature:f-frame-host-acts-hook, `FrameViewManifest.visitorActs`): given,
   * a signed-out visitor's act is refused unless it is one of these, and
   * runs only from a person's press in the frame (`pressed`), or their word
   * in the host's dialog. Left out, a visitor's act is judged as anybody's.
   */
  readonly visitorActs?: readonly string[];
  /** Whether a person has just pressed in the frame, taking the press (`watchFramePress`). Without it, nothing is pressed. */
  readonly pressed?: () => Promise<"yes" | "unsure" | "no">;
  /** The kinds of the records this view is drawn from, kept by its host for as long as it is mounted. */
  readonly kindsHanded?: Set<string>;
  /** What a worker view keeps for its viewer (`graview.mine`, mine.ts). Without it, a `mine` is dropped unread. */
  readonly mine?: Pick<Mine, "get" | "set">;
  /** The next page of a view of many that was cut (`graview.more`, more.ts), by the cursor its props handed. Without it, a `more` is answered that this view is handed no more. */
  readonly more?: (cursor: unknown) => { readonly ok: true; readonly page: GuestMorePage } | { readonly ok: false; readonly sentence: string };
  /** A page of a kind the view reads, as its seat sees it (`graview.kind`, kind-reads.ts). Without it, a `kind` is answered that this view reads no kind a page at a time. */
  readonly kind?: (kind: unknown, ask: unknown) => { readonly ok: true; readonly page: GuestKindPage } | { readonly ok: false; readonly sentence: string };
  /** How many of a kind the view reads its seat sees (`graview.count`, kind-reads.ts). */
  readonly count?: (kind: unknown, ask: unknown) => { readonly ok: true; readonly count: GuestCount } | { readonly ok: false; readonly sentence: string };
}

/** One act a frame asked for, as its host is handed it: by name, with arguments of plain values. */
export interface HostActCall {
  readonly name: string;
  readonly args: Readonly<Record<string, unknown>>;
}

/** Whom and what the host answers a frame's act for (`HostActs.run`). */
export interface HostActBy {
  /** The view's registered name: what the act came through (`via: "view:<name>"`). */
  readonly view: string;
  /** The seat the frame is drawn for: the host's own, which neither the frame nor its manifest can say. */
  readonly principal: Principal;
  /** Whether the page saw the person press in the frame for it, or they said yes in the host's dialog. */
  readonly pressed: boolean;
  /** Aborted once the view is gone, or off the page: what the host answers then is told nobody. */
  readonly signal: AbortSignal;
}

/** What the host says became of a frame's act: applied, with what it did in words, or refused, with why. */
export type HostActAnswer = { readonly ok: true; readonly intent?: string } | { readonly ok: false; readonly reason?: GuestRefusal; readonly message: string };

/**
 * A HOST THAT ANSWERS A FRAME'S ACTS ITSELF (Graview HQ
 * feature:f-frame-host-acts-hook): a signed-out visitor's press sent
 * through the host's own door — its tickets, its bot check, its limits —
 * rather than applied to the page's store as whoever is at the keyboard.
 */
export interface HostActs {
  /** Whether it answers this act, by its name: one it does not take is applied by the store as ever. Said for every act, so no act goes to the host unnamed. */
  readonly takes: (name: string) => boolean;
  /** Answer the calls, as one change. A promise that rejects is said to the frame as an act that could not be applied. */
  /** Its calls are the frame's: judged by the store as the seat first, but a host that acts as somebody else reads them as asked by the frame, not by the host. */
  run(calls: readonly HostActCall[], by: HostActBy): Promise<HostActAnswer>;
}

/** Whether the host answers an act: only one `takes` names, and none where it throws. */
function hostTakes(host: HostActs, name: string): boolean {
  try {
    return host.takes(name) === true;
  } catch {
    return false;
  }
}

/** The most acts the host is answering for one frame at once: one more is refused, rate-limited. */
export const MOST_HOST_ACTS_WAITING = 4;

const GUEST_REFUSALS: ReadonlySet<string> = new Set(["refused", "rate-limited", "unknown-act", "malformed", "failed", "undeclared", "press-only", "declined", "untyped", "unbound"]);

/** What the person said of an act a frame asked for: yes, no, or it could not be asked now and why. */
export type ConfirmAnswer = boolean | { readonly refused: string };

/** How much one frame may still ask: each call spends one, and says whether there was one to spend. */
export interface GuestLimiter {
  act(): boolean;
  message(): boolean;
  /** Where its records are, said (`records`): 60 a second, apart from `message`. */
  records?(): boolean;
}

/** What a frame has been refused, for a host that wants to show or log it. */
export interface GuestStats {
  /** Acts applied. */
  applied: number;
  /** Acts asked for and not applied, for any reason. */
  refused: number;
  /** Messages dropped unread: a wrong nonce, a shape the protocol does not know, or past the message limit. */
  dropped: number;
}

/** How a guest off the page is kept: whether it is still handed what changes, and what is asked at each change first (false: it has been let go). */
export interface GuestRest {
  readonly push: boolean;
  readonly moved: () => boolean;
}

export interface GuestHost {
  /** Whether a change it asked for is put to the person now. */
  readonly asking?: boolean;
  /**
   * Off the page, to be gone back to (Graview HQ f-custom-pages-do-not-flash),
   * or on it again (undefined). Off it, an act it asks for is refused, and it
   * goes nowhere.
   */
  rest(how: GuestRest | undefined): void;
  /** Hand the host one message from the frame's port. */
  receive(data: unknown): void;
  /**
   * An act a press asked for, already judged by the host's write rules
   * (FR-92): applied as the viewer, through the view, under the view's
   * allowance, in the press's own handler.
   */
  pressed(judged: { readonly ok: true; readonly name: string; readonly args: Record<string, unknown> } | { readonly ok: false; readonly reason: GuestRefusal; readonly message: string }): { readonly ok: true; readonly intent: string } | { readonly ok: false; readonly reason: GuestRefusal; readonly message: string };
  /**
   * As `pressed`, for a press whose values the person is shown first
   * (`Judged.ask`): put to them in the host's dialog, and applied once they
   * say so.
   */
  asked(judged: Parameters<GuestHost["pressed"]>[0]): Promise<ReturnType<GuestHost["pressed"]>>;
  /**
   * A change the host itself made of what the viewer did (FR-193: a record
   * per file dropped): applied as the viewer, through the view, under its
   * allowance, as one change that one undo takes back.
   */
  change(calls: readonly { readonly name: string; readonly args: Record<string, unknown> }[], intent?: string): { readonly ok: true; readonly intent: string } | { readonly ok: false; readonly reason: GuestRefusal; readonly message: string };
  /** Push what the viewer sees now. Called on every change to the store, and by a host when the view's input moves. */
  push(): void;
  /** The records the guest was last handed: the one it is drawn over and every one it reads. */
  readonly handed: ReadonlySet<string>;
  readonly stats: Readonly<GuestStats>;
  dispose(): void;
}

/** A count over a sliding window: true while under the limit. */
function windowed(limit: number, span: number, now: () => number): () => boolean {
  const times: number[] = [];
  return () => {
    const at = now();
    while (times.length > 0 && times[0]! <= at - span) times.shift();
    if (times.length >= limit) return false;
    times.push(at);
    return true;
  };
}

/** How often a frame may say where its records are: once an animation frame, and no more. */
export const RECORDS_A_SECOND = 60;

/** One frame's allowance, per `GuestLimits`. */
export function createGuestLimiter(limits: GuestLimits = {}, now: () => number = Date.now): GuestLimiter {
  return {
    act: windowed(limits.acts ?? 30, limits.actWindowMs ?? 60_000, now),
    message: windowed(limits.messages ?? 120, limits.messageWindowMs ?? 1_000, now),
    records: windowed(RECORDS_A_SECOND, 1_000, now),
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The `choices` a view is handed: each option of the handed records' kinds' choices, by its label (Roadmap f-option-labels); nothing when they have none. */
export function choicesOf(schema: AnySchema, nodes: readonly unknown[]): Pick<GuestProps, "choices"> {
  const kinds = nodes.flatMap((node) => (isRecord(node) && typeof node["kind"] === "string" ? [node["kind"]] : []));
  const choices = choiceWords(schema as never, kinds);
  return Object.keys(choices).length > 0 ? { choices } : {};
}

/** How far either side of today a repeating date's occurrences are handed: a month back, three ahead. */
const OCCURRENCES_BACK = 31;
const OCCURRENCES_AHEAD = 92;
/** The most occurrences one series is handed in that window (a daily one has about 124 in it). */
const OCCURRENCES_MOST = 200;

const plusDays = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * THE DAYS EACH REPEATING DATE FALLS ON (HQ feature:f-views-share-derived-logic):
 * for each record whose date repeats (`startsAt` beside `startsAtRepeat`),
 * the occurrences core works out — the calendar's own — from a month before
 * today to three months after, skipped and detached days left out. Nothing
 * when no record repeats.
 */
export function occurrencesFor(nodes: readonly unknown[], today: string): Pick<GuestProps, "occurrences"> {
  const from = plusDays(today, -OCCURRENCES_BACK);
  const to = plusDays(today, OCCURRENCES_AHEAD);
  const out: Record<string, Record<string, readonly string[]>> = {};
  for (const node of nodes) {
    if (!isRecord(node) || typeof node["id"] !== "string") continue;
    for (const [key, rule] of Object.entries(node)) {
      const field = repeatedBy(key);
      const start = field === undefined ? undefined : node[field];
      if (field === undefined || typeof start !== "string" || !isRepeat(rule)) continue;
      (out[node["id"]] ??= {})[field] = occurrences(start, rule, { from, to, limit: OCCURRENCES_MOST });
    }
  }
  return Object.keys(out).length > 0 ? { occurrences: out } : {};
}

/**
 * WHAT CITES WHAT, AND WHAT IS UNCITED (Roadmap f-field-cites-marker): for
 * the handed records' kinds, each cited field and the field or relation
 * that cites it (`cites`), and each handed record's cited fields holding a
 * value with nothing cited (`uncited`), judged over the viewer's graph,
 * whose links the view may not be handed. A link to a record set aside
 * cites nothing; a citing field some sight may keep from this seat is not
 * judged, so a value is never called uncited for what the seat cannot see.
 * Nothing when no kind cites.
 */
export function citesFor(
  store: { readonly schema: AnySchema; readonly policy?: Policy | undefined; readonly graph: { out(id: string, kind?: string): readonly unknown[] } },
  principal: Principal,
  nodes: readonly unknown[],
): Pick<GuestProps, "cites" | "uncited"> {
  const narrowed = !isSystem(principal);
  const holds = holdsValue;
  const cites: Record<string, Record<string, { readonly by: string; readonly relation: boolean }>> = {};
  const uncited: Record<string, string[]> = {};
  for (const node of nodes) {
    if (!isRecord(node) || typeof node["kind"] !== "string" || typeof node["id"] !== "string") continue;
    const kind = node["kind"];
    if (!(kind in cites)) {
      const edges = (store.schema.tryDefinition(kind) as { readonly edges?: Readonly<Record<string, unknown>> } | undefined)?.edges ?? {};
      cites[kind] = Object.fromEntries(Object.entries(citedFieldsOf(store.schema, kind)).map(([field, by]) => [field, { by, relation: Object.prototype.hasOwnProperty.call(edges, by) }]));
    }
    for (const [field, { by, relation }] of Object.entries(cites[kind]!)) {
      if (!holds(node[field]) || (!relation && narrowed && sightMayKeep(store.policy, kind, by))) continue;
      if (relation ? store.graph.out(node["id"], by).length > 0 : holds(node[by])) continue;
      (uncited[node["id"]] ??= []).push(field);
    }
  }
  for (const kind of Object.keys(cites)) if (Object.keys(cites[kind]!).length === 0) delete cites[kind];
  return { ...(Object.keys(cites).length > 0 ? { cites } : {}), ...(Object.keys(uncited).length > 0 ? { uncited } : {}) };
}

/**
 * A record as a guest is handed it: plain data, with its `label` as the host
 * labels it (the kind's own `label`, else its label field, else its id) —
 * the field `GuestNode` always promised and a guest had to work out itself.
 */
export function plainNode<S extends AnySchema>(store: Store<S>, node: unknown): GuestNode {
  /*
   * COPIED ONCE FOR EACH STATE OF THE RECORD (HQ
   * feature:f-large-app-lists-and-views-quick). A view of the home that reads
   * every kind is handed every record again on each change, and copying each
   * was most of what a change elsewhere cost an open page on an app of some
   * 2,000 records. A record is replaced, never changed in place, when it is
   * written, so the copy made of it stands until it is; each caller is handed
   * a copy of its own (what it holds, a list or a file, frozen and shared),
   * and the label is said again on another day or in another locale or zone.
   */
  if (typeof node !== "object" || node === null) return said(store, structuredClone(unseated(node)) as GuestNode & Record<string, unknown>);
  let copies = PLAIN.get(store.schema);
  if (!copies) PLAIN.set(store.schema, (copies = new WeakMap()));
  // Said in the page's locale and zone, on the app's day, which a label's template may read (a date that repeats reads as its next one).
  const locale = `${localeFor()}|${zoneFor() ?? ""}|${dayZoneFor() ?? ""}|${isoToday(dayZoneFor())}`;
  let copy = copies.get(node);
  // Never the seat a person is bound to: an account's id, the host's alone (Roadmap f-invite-binds-existing-person).
  if (copy?.locale !== locale) copies.set(node, (copy = { locale, plain: frozenWithin(said(store, structuredClone(unseated(node)) as GuestNode & Record<string, unknown>)) }));
  return { ...copy.plain };
}

/**
 * WHO IS LOOKING, AS A VIEW IS HANDED THEM (`props.me`, as `$me` reads
 * them), one rule for a worker view and a frame (HQ feature:f-frame-props-me):
 * a profile's person by the profile's name, with the id of their record of
 * the people kind once the app has one; else the seat's own record of the
 * people kind, in its sight; else, for a person signed in with no such
 * record, only their own name. Never an account's or a seat's id: a
 * signed-out visitor, a form's visitor and a system seat are handed none.
 */
export function whoIsLooking<S extends AnySchema>(store: Store<S>, principal: Principal, graph: { getNode(id: string): unknown } = store.seenBy(principal).graph, reads?: ReadsFields): GuestProps["me"] {
  if (isSharedSeat(principal) || isVisitorSeat(principal) || isSystem(principal)) return undefined;
  const profile = profileOf(principal);
  const myId = store.personOf(principal);
  const hasPeople = () => store.schema.definitions.some((definition) => (definition as { people?: boolean }).people);
  // The person at the end of the chain of agents, however deep.
  const person = personOf(principal);
  if (!person) return undefined;
  // As a view is told who made a record: a host that says an account's id or an email as a name has said no name.
  const said = (given: string | undefined) => {
    const name = typeof given === "string" ? given.trim().slice(0, MOST_NAME) : "";
    if (name === person.id || name === principal.id || (person.id !== undefined && NOBODY.has(person.id)) || /[^\s@]+@[^\s@]+/.test(name)) return undefined;
    // A name somebody could read: spaces, zero-width and control characters alone say nothing.
    return /[^\s\p{Z}\p{Cf}\p{Cc}]/u.test(name) ? name : undefined;
  };
  if (profile) {
    const id = hasPeople() && myId !== undefined ? { id: myId } : {};
    const name = said(profile.name);
    return name !== undefined ? { ...id, name } : "id" in id ? id : undefined;
  }
  const myRecord = myId !== undefined ? (graph.getNode(myId) as { readonly id: string; readonly kind: string } | undefined) : undefined;
  if (myRecord && (store.schema.tryDefinition(myRecord.kind) as { people?: boolean } | undefined)?.people) return { id: myRecord.id, name: labelAsRead(store, reads, myRecord) ?? myRecord.id };
  const name = person.kind === "human" ? said(person.name) : undefined;
  return name !== undefined ? { name } : undefined;
}

/** The longest name a view is handed as who is looking, as a profile's is held (`profileOf`). */
const MOST_NAME = 200;

/** The seats a host says somebody withheld as: nobody a view is handed the name of. */
const NOBODY = new Set(["someone", "withheld"]);

/** Each record's plain copy, labeled in the page's locale, by the record as the graph holds it, for each schema. */
const PLAIN = new WeakMap<object, WeakMap<object, { readonly locale: string; readonly plain: GuestNode }>>();

/** What a kept copy holds, frozen: the lists and records in its fields are handed to every caller after. */
function frozenWithin(plain: GuestNode): GuestNode {
  const freeze = (value: unknown): void => {
    if (value === null || typeof value !== "object" || Object.isFrozen(value)) return;
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  };
  Object.values(plain).forEach(freeze);
  return plain;
}

/** A plain copy with its `label` as the host labels it. */
function said<S extends AnySchema>(store: Store<S>, copy: GuestNode & Record<string, unknown>): GuestNode {
  /* `labelOf`'s rule, said here: core's module for it carries zod, which a page drawing guests need not load. */
  const definition = store.schema.tryDefinition(copy.kind) as { label?: (node: never) => string } | undefined;
  const own = copy["label"];
  return { ...copy, label: definition?.label ? definition.label(copy as never) : typeof own === "string" && own.length > 0 ? own : copy.id };
}

/**
 * A RECORD'S NAME AS A VIEW THAT LISTS ITS KIND'S FIELDS READS IT
 * (`reads.fields`): worked out by the kind's own label from the fields the
 * view lists alone, as it is from the fields a seat is served, so a name
 * says nothing the view is not handed. A field it does not list reads as
 * one the record does not hold. The name every view is handed
 * (`plainNode`) where it lists none of the kind's fields, or the kind has
 * no label of its own.
 */
export function labelAsRead<S extends AnySchema>(store: Store<S>, reads: ReadsFields | undefined, node: unknown, plain: GuestNode = touchesSaid(store)(plainNode(store, node))): string | undefined {
  const listed = fieldsListed(reads, String(plain.kind));
  const definition = store.schema.tryDefinition(plain.kind) as { label?: (node: never) => string } | undefined;
  if (listed === undefined || !definition?.label || typeof node !== "object" || node === null) return plain.label;
  // Each field as the view is handed it, who made or touched it said as a view is told it; a field called `label` as the record holds it, which its handed name stands in for.
  const held = unseated(node) as Readonly<Record<string, unknown>>;
  const read: Record<string, unknown> = { id: plain.id, kind: plain.kind };
  for (const field of listed) {
    const from = field === "label" ? held : (plain as Readonly<Record<string, unknown>>);
    if (field !== "id" && field !== "kind" && Object.hasOwn(from, field)) read[field] = from[field];
  }
  // A label written in code may not expect a field to be missing: one that cannot name the record so names it by its id.
  let named: unknown;
  try {
    named = definition.label(read as never);
  } catch {
    named = undefined;
  }
  return typeof named === "string" && named.trim() !== "" ? named : plain.id;
}

/** A far record a computed value names (`@nick/org/person:p1`, or the host's `@~host/app:a1`): the kind its fields are listed under, and its id there. */
function farNamed(value: { readonly id: string; readonly kind: string }): { readonly listedAs: string; readonly id: string } | undefined {
  if (!value.kind.startsWith("@") || !value.id.startsWith(`${value.kind}:`)) return undefined;
  const id = value.id.slice(value.kind.length + 1);
  const host = `@${HOST_ADDRESS}/`;
  return { listedAs: value.kind.startsWith(host) ? value.kind.slice(host.length) : value.kind, id };
}

/** A record a computed value names, as `computedValues` says one: its id, kind and name, and nothing else. */
const isNamedRecord = (value: unknown): value is { readonly id: string; readonly kind: string; readonly label: string } =>
  typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).length === 3 && typeof (value as { id?: unknown }).id === "string" && typeof (value as { kind?: unknown }).kind === "string" && typeof (value as { label?: unknown }).label === "string";

/** A record as a view that lists its kind's fields is handed it: cut to them (`cutToFieldsRead`), and named from them (`labelAsRead`). */
export function handedAsRead<S extends AnySchema>(store: Store<S>, reads: ReadsFields | undefined, node: unknown, handed: GuestNode): GuestNode {
  const cut = cutToFieldsRead(reads, handed);
  if (!listsFields(reads) || fieldsListed(reads, String(handed.kind)) === undefined) return cut;
  return { ...cut, label: labelAsRead(store, reads, node, handed) };
}

/**
 * A RECORD'S COMPUTED VALUES AS A VIEW THAT LISTS FIELDS IS HANDED THEM:
 * each record a value names, of a kind whose fields the view lists, named
 * from those fields (`labelAsRead`), read as the seat is served it
 * (`graph`), or by its id where the seat is not served it. Only computed
 * values: what a record stores is handed as it holds it.
 */
export function computedNamedAsRead<S extends AnySchema, V extends Readonly<Record<string, unknown>>>(store: Store<S>, reads: ReadsFields | undefined, graph: { getNode(id: string): unknown }, values: V): V {
  if (!listsFields(reads)) return values;
  let touches: ReturnType<typeof touchesSaid> | undefined;
  const renamed = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.some((one) => isNamedRecord(one) || Array.isArray(one)) ? value.map(renamed) : value;
    if (!isNamedRecord(value)) return value;
    // A far record (another app's, or the host's): named as its app names it only where the view lists `label` of its kind, else by its id there (`linkedHanded`).
    const far = farNamed(value);
    if (far) {
      // A far kind the view lists nothing for is handed by its id alone.
      const listed = fieldsListed(reads, far.listedAs);
      return listed?.has("label") ? value : { id: value.id, kind: value.kind, label: far.id };
    }
    if (fieldsListed(reads, value.kind) === undefined) return value;
    const held = graph.getNode(value.id);
    return { id: value.id, kind: value.kind, label: held ? (labelAsRead(store, reads, held, (touches ??= touchesSaid(store))(plainNode(store, held))) ?? value.id) : value.id };
  };
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [name, renamed(value)])) as V;
}

/** How many heights in a row may track the one last given, after the first that set the pattern, before a guest is held. */
export const GROWTH_ROUNDS = 3;

/**
 * THE GROWTH GUARD (Roadmap f-guest-growth-guard). A frame takes the height
 * its guest asks for, up to `maxHeight`; a guest whose page is sized by its
 * own frame (`height: 100vh`, and a margin) asks for a little more than the
 * frame each time it is made taller, and so grows with it to the cap — Cloud
 * lets a frame of many views be 20,000px. Each height is set against the one
 * last given: where it is more by the same number of pixels, or by the same
 * share, `GROWTH_ROUNDS` times running with nothing pushed between, it may
 * be tracking its own height rather than its content — or it may be a
 * gallery whose pictures of one height arrive one by one.
 *
 * REFUSED, THEN ASKED AGAIN. The height that looks like it is refused, for
 * `GROWTH_QUIET_MS`. Content that grows meanwhile asks another height of its
 * own accord, which is taken, and the guard starts over. Asked nothing new,
 * the guest is given what it asked for after all (`apply`), and watched for
 * as long again: a page sized by its frame asks once more, by the same step,
 * as soon as its frame has moved, and only then is it held — at the height it
 * was last given, the host told why. Content that had finished asks nothing,
 * and the guard starts over, having said nothing. While held, the height it
 * was refused is refused again; another one, and any lower one, is taken.
 */
export function growthGuard(
  view: string,
  hooks: {
    /** The guest is held: why, in a sentence, and the height it is held at. */
    readonly say: (said: string, height: number) => void;
    /** A height refused a moment ago is the guest's after all. */
    readonly apply: (height: number) => void;
    /** The clock, for tests. */
    readonly later?: (then: () => void, ms: number) => () => void;
  },
): { takes(height: number): boolean; pushed(): void; dispose(): void } {
  const later =
    hooks.later ??
    ((then: () => void, ms: number) => {
      const timer = setTimeout(then, ms);
      return () => clearTimeout(timer);
    });
  type Step = { readonly over: number; readonly ratio: number };
  const tracks = (height: number, from: number, step: Step) => Math.abs(height - from - step.over) <= 1 || Math.abs(height / from - step.ratio) <= 0.002;
  let given: number | undefined;
  let step: Step | undefined;
  let rounds = 0;
  /* Refused a moment ago, and what happens if nothing new is asked: it is given after all. */
  let refusing: { readonly refused: number; readonly cancel: () => void } | undefined;
  /* Given after all, and watched for a guest that asks again by the same step. */
  let watching: { readonly step: Step; readonly times: number; readonly cancel: () => void } | undefined;
  /* Held: the height it was refused. */
  let held: number | undefined;
  const reset = () => {
    refusing?.cancel();
    watching?.cancel();
    refusing = undefined;
    watching = undefined;
    held = undefined;
    step = undefined;
    rounds = 0;
  };
  const take = (height: number) => {
    given = height;
    return true;
  };
  const same = (a: number, b: number) => Math.abs(a - b) <= 1;
  return {
    takes(height) {
      if (given === undefined || given <= 0 || height <= given) {
        reset();
        return take(height);
      }
      if (held !== undefined) {
        if (same(height, held)) return false;
        /* Another height of its own accord: its content grew. */
        reset();
        return take(height);
      }
      if (refusing) {
        if (same(height, refusing.refused)) return false;
        reset();
        return take(height);
      }
      if (watching) {
        const asked = watching;
        watching.cancel();
        watching = undefined;
        if (tracks(height, given, asked.step)) {
          /* Its frame moved, and it asked for more by the same step at once: it is sized by its frame. */
          held = height;
          hooks.say(`The view "${view}" asked to be ${asked.step.over}px taller than its frame each time its frame was made taller, ${asked.times} times running, so it is held at ${given}px: a page sized by its own frame (100vh) grows with it. Size the page by its content, or ask for a height (guest.size).`, given);
          return false;
        }
        reset();
        return take(height);
      }
      const now = { over: height - given, ratio: height / given };
      rounds = step && tracks(height, given, step) ? rounds + 1 : 0;
      step = now;
      if (rounds < GROWTH_ROUNDS) return take(height);
      const times = rounds + 2;
      refusing = {
        refused: height,
        cancel: later(() => {
          refusing = undefined;
          given = height;
          watching = {
            step: now,
            times,
            cancel: later(() => {
              /* Nothing more: its content had finished. Start over, having said nothing. */
              watching = undefined;
              step = undefined;
              rounds = 0;
            }, GROWTH_QUIET_MS),
          };
          /* Watched before it is given: a guest may answer before this returns. */
          hooks.apply(height);
        }, GROWTH_QUIET_MS),
      };
      return false;
    },
    pushed() {
      if (refusing || watching || held !== undefined) return;
      step = undefined;
      rounds = 0;
    },
    dispose() {
      refusing?.cancel();
      watching?.cancel();
    },
  };
}

/** How long a refused height waits for content that grows on its own, and a height given after all waits for a guest that asks again. */
export const GROWTH_QUIET_MS = 600;

/**
 * THE HOST'S HALF OF ONE FRAME, without the DOM: what to push, and what to
 * make of what comes back. `mountGuestView` wires it to an iframe; a test
 * can drive it with plain objects.
 */
export function createGuestHost<S extends AnySchema>(given: GuestHostOptions<S>): GuestHost {
  // What the frame reads, judged once: a `fields` naming no kind of the app, or no plain object, cuts every kind (`sealedReads`).
  const options: GuestHostOptions<S> = given.reads?.fields === undefined ? given : { ...given, reads: sealedReads(given.store.schema as never, given.reads) };
  /*
   * Somebody who has not joined — a signed-out visitor, the seat they share,
   * or an agent for either; a person on the link is a member's guest — and
   * the acts a frame may run for them: only a list of names counts, and a
   * host that answers acts itself lists none unless it says so.
   */
  const notJoined = ((): boolean => {
    if (signedOut(options.principal)) return true;
    /* Down the whole chain of agents acting for somebody: a person on the link anywhere in it is a member's guest. A chain deeper than any host builds has not joined. */
    const chain = chainOf(options.principal);
    if (!chain) return true;
    if (chain.some((seat) => seat.linkVisitor === true)) return false;
    return chain.some((seat) => (seat as { readonly shared?: unknown }).shared === true || seat.kind === "visitor");
  })();
  const visitorActs = Array.isArray(options.visitorActs) ? options.visitorActs.filter((one): one is string => typeof one === "string") : options.hostActs ? [] : undefined;
  const limiter = options.limiter ?? createGuestLimiter(options.limits, options.now);
  const recordsAllowed = limiter.records ?? windowed(RECORDS_A_SECOND, 1_000, options.now ?? Date.now);
  /* What a frame says of its records reaches the host as the latest it said: a line is never left where it was. */
  let laterRecords: { boxes: unknown; shows: unknown } | undefined;
  let laterTimer: ReturnType<typeof setTimeout> | undefined;
  const records = (data: Record<string, unknown>) => {
    if (recordsAllowed()) {
      laterRecords = undefined;
      return options.onRecords?.(data.boxes, data.shows);
    }
    laterRecords = { boxes: data.boxes, shows: data.shows };
    laterTimer ??= setTimeout(function again() {
      laterTimer = undefined;
      if (disposed || !laterRecords) return;
      if (!recordsAllowed()) return void (laterTimer = setTimeout(again, 1_000 / RECORDS_A_SECOND));
      const latest = laterRecords;
      laterRecords = undefined;
      options.onRecords?.(latest.boxes, latest.shows);
    }, 1_000 / RECORDS_A_SECOND);
  };
  const maxHeight = options.limits?.maxHeight ?? 4_000;
  const via = `view:${options.view}` as const;
  const stats: GuestStats = { applied: 0, refused: 0, dropped: 0 };
  /* Read through the viewer's sight every time: the store moves, and what they may see moves with it. */
  const seen = () => options.store.seenBy(options.principal);

  /* The kinds of those its own `reads` names that the seat sees none of, and nothing more: a frame is somebody else's code (Roadmap f-view-knows-what-its-seat-cannot-see). */
  const unseenFor = (kinds: readonly string[]): Pick<GuestProps, "unseen"> => {
    const unseen = unseenOf(options.store, options.principal, [...new Set(kinds)], undefined, true);
    return unseen ? { unseen } : {};
  };

  const props = (): GuestProps => {
    if (options.props) return options.props();
    const store = seen();
    const graph = store.graph;
    const input = options.input?.() ?? {};
    const node = input.node ? graph.getNode(input.node.id) : undefined;
    const nodes = input.nodes?.flatMap((member) => {
      const found = graph.getNode(member.id);
      return found ? [found] : [];
    });
    const shown = new Set([...(node ? [node.id] : []), ...(nodes ?? []).map((member) => member.id)]);
    const edges: GuestEdge[] = [];
    for (const id of shown) {
      for (const edge of graph.outEdges(id)) {
        if (shown.has(edge.to)) edges.push({ kind: edge.kind, from: edge.from, to: edge.to });
      }
    }
    /* What it reads across kinds, as the viewer sees it, beside its own (FR-85). */
    const read = readAcross(graph, shown, options.reads);
    const said = new Set(edges.map((edge) => `${edge.kind} ${edge.from} ${edge.to}`));
    for (const edge of read.edges) if (!said.has(`${edge.kind} ${edge.from} ${edge.to}`)) edges.push(edge);
    const listed = read.nodes.length > 0 ? [...(nodes ?? []), ...read.nodes] : nodes;
    /*
     * THE RECORDS OF OTHER APPS THEY LINK (HQ feature:f-frame-views-get-linked-reader),
     * by a relation to another app it reads, as the viewer's reader says them,
     * and each record's computed values walking a link through that reader
     * alone: never the graph's registered one, which may be another seat's.
     */
    const reader = options.linked?.();
    // A relation to another app's kind is a field: one the frame does not read hands nothing (`reads.fields`).
    const far = options.handLinked?.(options.store.schema, cutAllToFieldsRead(options.reads, [...(node ? [node] : []), ...(listed ?? [])] as GuestNode[]), new Set(options.reads?.edges ?? []), reader, options.reads) ?? { edges: [], linked: {} };
    edges.push(...far.edges);
    const computed = options.computed?.();
    /* Which records the viewer made, and who made each where the seat is told its maker as Activity tells it (HQ feature:f-views-know-who-made-a-record). */
    const made = madeByFor(options.store, options.principal);
    // Who made or touched each, as a view is told it: a person's record, or a word, never an account (`touchesSaid`).
    const touches = touchesSaid(options.store);
    const values = valuesSaid(options.store);
    const plain = (one: unknown): GuestNode => {
      const node = touches(plainNode(options.store, one));
      // Of a kind whose fields the manifest lists, only those (Graview HQ feature:f-view-declares-what-it-reads).
      return handedAsRead(options.store, options.reads, one, { ...node, ...(computed ? computedNamedAsRead(options.store, options.reads, graph, computedRead(options.reads, options.store.schema, computed.says, String(node.kind), values(computed(graph, one, reader ?? NOT_READ)))) : {}), ...made(node) });
    };
    const visible = (ids: readonly string[] | undefined) => ids?.filter((id) => graph.has(id));
    // Who is looking, as a worker view is handed them (`whoIsLooking`): no seat or account id.
    const me = () => {
      const one = whoIsLooking(options.store, options.principal, graph, options.reads);
      return one ? { me: one } : {};
    };
    // A room act only where a room admits the seat (`roomsOpenToPrincipal`): never a button the store refuses.
    const roomed = roomsOpenToPrincipal(store.schema, options.principal).length > 0;
    /* Somebody who has not joined is told only of the acts the frame may run for them (`visitorActs`). */
    const listed0 = visitorActs !== undefined && notJoined ? new Set(visitorActs) : undefined;
    const acts: GuestAct[] = store.permittedMutations(options.principal).filter((mutation) => (roomed || !isRoomAct(mutation)) && (!listed0 || listed0.has(mutation.name))).map((mutation) => ({
      name: mutation.name,
      title: mutation.title ?? mutation.name,
      ...(mutation.description !== undefined ? { description: mutation.description } : {}),
      ...(mutation.subject ? { subject: { kinds: mutation.subject.kinds as readonly string[] | "*", arg: mutation.subject.arg } } : {}),
    }));
    return {
      view: options.view,
      ...(node ? { node: plain(node) } : {}),
      ...(listed ? { nodes: listed.map(plain) } : {}),
      edges,
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(input.fidelity !== undefined ? { fidelity: input.fidelity } : {}),
      ...(input.cardinality !== undefined ? { cardinality: input.cardinality } : {}),
      ...(input.mode !== undefined ? { mode: input.mode } : {}),
      ...(input.selected !== undefined ? { selected: input.selected } : {}),
      ...(input.implicated ? { implicated: visible(input.implicated) } : {}),
      ...(input.flagged ? { flagged: visible(input.flagged) } : {}),
      acts,
      ...me(),
      ...(options.theme ? { theme: options.theme() } : {}),
      // The locale and the clock every other surface says a day and a time in (Roadmap f-app-time-zone).
      locale: localeFor(),
      timeZone: timeZoneFor(),
      // The app's today, as its rules read it: a view never pins one (Roadmap f-views-know-today).
      today: options.store.today() ?? isoToday(),
      // Each option of the handed records' choices, by its label (Roadmap f-option-labels).
      ...choicesOf(options.store.schema, [...(node ? [node] : []), ...(listed ?? [])]),
      // What cites what, and which handed records hold a value with nothing cited (Roadmap f-field-cites-marker).
      ...citesFor(store, options.principal, cutAllToFieldsRead(options.reads, [...(node ? [node] : []), ...(listed ?? [])] as GuestNode[])),
      ...(options.placesShown ?{ places: options.placesShown().map(({ as, title, kind }) => ({ as, title, kind })) } : {}),
      ...unseenFor(options.reads?.kinds ?? []),
      ...(Object.keys(far.linked).length > 0 ? { linked: far.linked } : {}),
      /* What its face handed it is what it is told of, uncut, as of the seq it was read at (Graview HQ feature:f-guest-views-know-the-cut). */
      total: { count: listed?.length ?? 0, exact: true },
      cut: false,
      asOf: options.store.servedSeq,
    };
  };

  const growth = growthGuard(options.view, { say: (said, height) => options.onHeld?.(said, height, { code: "held-by-growth-guard" }), apply: (height) => !disposed && options.onSize?.(height) });
  let disposed = false;
  /* Said once: the guest asked to be taller than it may be. */
  let saidTaller = false;
  let pushes = 0;
  /*
   * THE PUSHES NOT YET ANSWERED (FR-207). A view's `pushed` for a push the
   * host sent is the answer the host asked for, so it is not charged to the
   * view's message allowance: the host decides how often it pushes, and a
   * view drawing what it was handed is not flooding. Each push is answered
   * free once; a second answer, or one for a push never sent, is charged
   * as any message. The last 100 are kept, for a guest that never answers.
   */
  const unanswered = new Set<number>();
  let handed: ReadonlySet<string> = new Set();
  /* The kinds of every record it has been handed, beside those it reads: what `sightIsTotal` is asked of. */
  const kindsHanded = options.kindsHanded ?? new Set<string>();
  for (const kind of options.reads?.kinds ?? []) kindsHanded.add(kind);
  /* Off the page for now (`rest`). */
  let resting: GuestRest | undefined;
  let restedSize: number | undefined;
  /* How many places the view has asked to keep (`here`), kept or not: said with each push, so its runtime knows a push made before its latest. */
  let heres = 0;
  /* The push in its hands, not yet answered, and whether something has changed since it was sent (`oneAtATime`). */
  let inHand: number | undefined;
  let owed = false;
  const push = () => {
    if (disposed || (resting && !resting.push)) return;
    if (options.oneAtATime && inHand !== undefined) {
      owed = true;
      return;
    }
    owed = false;
    pushes += 1;
    /* What it is handed now may really be taller: a height asked for after a push is judged afresh. */
    growth.pushed();
    unanswered.add(pushes);
    if (unanswered.size > 100) unanswered.delete(unanswered.values().next().value!);
    const given = props();
    const deck = options.deck?.();
    const now = deck ? { ...given, deck: { presenting: deck.presenting, slide: deck.slide, slides: deck.slides } } : given;
    handed = new Set([...(now.node ? [now.node.id] : []), ...(now.nodes ?? []).map((node) => node.id)]);
    for (const node of [...(now.node ? [now.node] : []), ...(now.nodes ?? [])]) kindsHanded.add(node.kind);
    options.send({ type: "props", props: options.hand ? options.hand(now) : now, push: pushes, ...(heres > 0 ? { heres } : {}) });
    /* In its hands once sent: a push that could not be made leaves the next change free to push. */
    if (options.oneAtATime) inHand = pushes;
  };

  /* A change to a record it was handed, or to one of a kind it has been handed, whatever its manifest says it reads: a face may hand it more. */
  const namesHanded = (diff: GraphDiff<never>): boolean =>
    [...(diff.addedNodes as readonly { readonly id: string; readonly kind: string }[]), ...(diff.removedNodes as readonly { readonly id: string; readonly kind: string }[]), ...(diff.changedNodes as readonly { readonly after: { readonly id: string; readonly kind: string } }[]).map((change) => change.after)].some((node) => handed.has(node.id) || kindsHanded.has(node.kind));
  /* Every change to the store that reaches what it is handed is a push, coalesced: a batch of five ops is one message, not five. */
  let pending = false;
  const off = options.store.subscribe((diff) => {
    if (pending || (options.reaches && !options.reaches(diff as GraphDiff<never>) && !namesHanded(diff as GraphDiff<never>))) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      /* Off the page: what keeps it is asked first, and lets it go where it shows what its seat may no longer see. */
      if (resting && !disposed && !resting.moved()) return;
      push();
    });
  });

  /** What became of an act, applied or not: the one place an act is applied, from code or from a press. */
  type Outcome = { readonly ok: true; readonly intent: string } | { readonly ok: false; readonly reason: GuestRefusal; readonly message: string };
  const refused = (reason: GuestRefusal, message: string): Extract<Outcome, { ok: false }> => {
    stats.refused += 1;
    return { ok: false, reason, message };
  };
  type Judge = (name: string, args: Readonly<Record<string, unknown>>) => { readonly ok: true; readonly name: string; readonly args: Record<string, unknown> } | { readonly ok: false; readonly reason: GuestRefusal; readonly message: string };
  const run = (name: string, args: Record<string, unknown>, judged?: Judge): Outcome => runAll([{ name, args }], judged);
  /* Several calls are one change, one undo, and one act of the allowance (FR-193). */
  const runAll = (asked: readonly { readonly name: string; readonly args: Record<string, unknown> }[], judged?: Judge, intent?: string): Outcome => {
    const calls = judgeAll(asked, judged);
    return "ok" in calls ? calls : applyCalls(calls, intent);
  };
  /* One of the allowance spent, and each call judged before the store is asked. */
  const judgeAll = (asked: readonly { readonly name: string; readonly args: Record<string, unknown> }[], judged?: Judge): Extract<Outcome, { ok: false }> | { name: string; args: Record<string, unknown> }[] => {
    if (resting) return refused("refused", "The page this view is on has been left.");
    if (!limiter.act()) return refused("rate-limited", "Too many acts asked for at once; this one was not applied.");
    const calls: { name: string; args: Record<string, unknown> }[] = [];
    for (let { name, args } of asked) {
      /* A worker view's manifest and its write rules (FR-92), before the store is asked. */
      if (judged) {
        const said = judged(name, args);
        if (!said.ok) return refused(said.reason, said.message);
        name = said.name;
        args = said.args;
      }
      if (!options.store.allMutations().some((mutation) => mutation.name === name)) return refused("unknown-act", "There is no act by that name here.");
      calls.push({ name, args });
    }
    return calls;
  };
  /* An act's title, as the person reads it. */
  const titleOf = (name: string): string => {
    try {
      return options.store.mutation(name).title ?? name;
    } catch {
      return name;
    }
  };
  /*
   * WHAT AN ACT SAYS IT DID, TO A VIEW THAT LISTS THE FIELDS IT READS: its
   * own sentence may quote any field of a record it read to word it, so
   * where one of those is of a kind whose fields the view lists some of,
   * the view is told the act's title instead (`reads.fields`).
   */
  const intentSaid = (said: string, ops: readonly { readonly described?: readonly string[] }[], calls: readonly { readonly name: string }[]): string => {
    if (!listsFields(options.reads)) return said;
    const quotes = ops.some((op) =>
      (op.described ?? []).some((entry) => {
        const at = entry.lastIndexOf("#");
        const kind = (options.store.graph.getNode(at > 0 ? entry.slice(0, at) : entry) as { readonly kind?: unknown } | undefined)?.kind;
        // A record gone since is read as one whose fields it leaves some out of.
        if (typeof kind !== "string") return true;
        const listed = fieldsListed(options.reads, kind);
        // An entry that names the field it read is judged by that field alone.
        if (at > 0) return listed !== undefined && !readsField(options.reads, kind, entry.slice(at + 1));
        // Who made or last changed a record is a field to list like any (`TOUCHED_FIELDS`).
        const stored = [...Object.keys(((options.store.schema.tryDefinition(kind as never) as { readonly fields?: { readonly shape?: object } } | undefined)?.fields?.shape ?? {}) as object), ...TOUCHED_FIELDS];
        return listed !== undefined && stored.some((field) => !readsField(options.reads, kind, field));
      }),
    );
    return quotes ? titleOf(calls[0]?.name ?? "") : said;
  };
  /* `rehearse`: whether the store would take them, nothing applied. */
  const applyCalls = (calls: readonly { name: string; args: Record<string, unknown> }[], intent?: string, rehearse = false): Outcome => {
    try {
      /*
       * THE VIEWER'S CLICK, NOT THE GUEST'S: the store judges the viewer's
       * principal, refuses a record they may not see before any grant is
       * read, and the op says it came through this view.
       */
      if (rehearse) {
        const rehearsed = options.store.previewAll(calls, { author: options.principal, via });
        return { ok: true, intent: intentSaid(rehearsed.intent, rehearsed.ops, calls) };
      }
      const result = options.store.applyAll(calls, { author: options.principal, via, ...(intent ? { intent } : {}) });
      stats.applied += 1;
      return { ok: true, intent: intentSaid(result.intent, result.ops, calls) };
    } catch (error) {
      /* A refusal, and a change over the app's limits, in the words every surface tells a seat (`sentenceToSeat`). */
      if (error instanceof PermissionDeniedError) return refused("refused", sentenceToSeat(error));
      if (error instanceof Error && error.name === "LimitError") return refused("failed", sentenceToSeat(error));
      /* Arguments the act's own schema refused name only what was sent, never what was read: said, so a press that sent the wrong thing says what (Roadmap f-views-work-end-to-end). */
      if (error instanceof InvalidArguments) return refused("failed", argumentsRefused(error));
      /* An act's own error can name what it read; the guest is told only that it did not happen. */
      return refused("failed", "The act could not be applied.");
    }
  };

  const act = (id: string | number, name: unknown, sent: unknown) => {
    /* Several of one act, as one change: a list of 1 to 100 argument objects (FR-193). */
    const several = Array.isArray(sent);
    const copy = typeof name === "string" && (several ? sent.length > 0 && sent.length <= 100 && sent.every(isPlain) : isPlain(sent)) ? plainCopy(sent, MOST_ACT) : undefined;
    if (typeof name !== "string" || !copy || (several && !(copy.value as unknown[]).every(isPlain))) {
      stats.refused += 1;
      return options.send({ type: "answer", id, ok: false, reason: "malformed", message: "An act is asked for by name, with its arguments as an object of plain values, or a list of 1 to 100 of them for several as one change, and no more of them than a record holds." } satisfies GuestAnswer);
    }
    const args = copy.value;
    const asked = (several ? (args as Record<string, unknown>[]) : [args as Record<string, unknown>]).map((one) => ({ name, args: one }));
    const tell = (outcome: Outcome) => options.send(outcome.ok ? ({ type: "answer", id, ok: true, intent: outcome.intent } satisfies GuestAnswer) : ({ type: "answer", id, ok: false, reason: outcome.reason, message: outcome.message } satisfies GuestAnswer));
    /* For somebody who has not joined, only what the manifest lists, from a press; and what the host answers, the host's. */
    const visitor = !options.judgeAct && visitorActs !== undefined && notJoined;
    const host = !options.judgeAct && options.hostActs && hostTakes(options.hostActs, name) ? options.hostActs : undefined;
    if (visitor || host) {
      void answeredAsked(name, asked, visitor, host).then((outcome) => {
        if (!disposed) tell(outcome);
      });
      return;
    }
    if (options.judgeAct || sightIsTotal(options.store, [...kindsHanded])) return tell(runAll(asked, options.judgeAct));
    /* What the store would refuse is refused unasked; its text composed, so what is shown is what is written. */
    const ids = seen().graph;
    /* A record's id is written as it is; one that would be shown otherwise than it is written is not put to the person. */
    if (asked.some((one) => anyText(one.args, (text) => text !== text.normalize("NFC") && ids.has(text)))) return tell(refused("malformed", "This change names a record in a way that would not be shown as it is written, so it was not put to you."));
    const calls = judgeAll(asked.map((one) => ({ name: one.name, args: composed(one.args) })));
    if ("ok" in calls) return tell(calls);
    if (asking) return tell(refused("rate-limited", "Another change this view asked for is waiting for an answer; this one was not applied."));
    const would = applyCalls(calls, undefined, true);
    if (!would.ok) return tell(would);
    if (!options.confirm) return tell(refused("press-only", "In this app some records are read only by some members, so a view's act applies only when you confirm it, and this page has no way to ask."));
    void confirmed(calls, options.confirm).then((outcome) => {
      if (!disposed) tell(outcome);
    });
  };

  /*
   * A FRAME'S ACT WHERE THE APP'S SIGHT IS NOT TOTAL is put to the person,
   * one change at a time, and applied once they say so — judged by the store
   * again then, since what they may do may have moved while it stood.
   */
  let asking = false;
  /* Whether what the browser could not draw it has been said: once a session. */
  let notDrawnSaid = false;
  let leaving = new AbortController();
  const confirmed = async (calls: readonly { name: string; args: Record<string, unknown> }[], confirm: NonNullable<GuestHostOptions<S>["confirm"]>, pressed?: boolean, apply: () => Outcome | Promise<Outcome> = () => applyCalls(calls)): Promise<Outcome> => {
    asking = true;
    let said: ConfirmAnswer;
    try {
      said = await confirm(calls, leaving.signal, pressed);
    } catch {
      return refused("failed", "The change could not be put to you, so it was not applied.");
    } finally {
      asking = false;
    }
    if (disposed || resting) return refused("refused", "The page this view is on has been left.");
    if (said === true) return apply();
    return refused("declined", said === false ? "You chose not to make this change." : said.refused);
  };

  /*
   * A VISITOR'S ACT, OR ONE ITS HOST ANSWERS (Graview HQ
   * feature:f-frame-host-acts-hook). Judged as any act is — named, within
   * the allowance — and for somebody who has not joined, only from a press
   * in the frame: none refuses it, and one the page cannot place is put to
   * them in the host's dialog, as an act is wherever what members read
   * differs. Then applied by the store as the viewer, or answered by the
   * host in its own time: a few at once at most, and told nobody once the
   * view is gone or off the page.
   */
  let hostWaiting = 0;
  const left = () => refused("refused", "The page this view is on has been left.");
  /* Whoever is looking and has not joined as a member: a signed-out visitor, or a person on the link. */
  const stranger = notJoined || isLinkVisitor(options.principal);
  const answeredAsked = async (name: string, asked: readonly { readonly name: string; readonly args: Record<string, unknown> }[], visitor: boolean, host: HostActs | undefined): Promise<Outcome> => {
    const total = sightIsTotal(options.store, [...kindsHanded]);
    const calls = judgeAll(total ? asked : asked.map((one) => ({ name: one.name, args: composed(one.args) })));
    if ("ok" in calls) return calls;
    if (visitor && !visitorActs!.includes(name)) return refused("undeclared", `This view may not run “${name.length > 60 ? `${name.slice(0, 59)}…` : name}” for somebody who has not joined: its manifest lists the acts it may (visitorActs).`);
    /* What the host answers is still only what this seat may do: its grants are read here, before the host is asked. */
    if (host && !options.store.permittedMutations(options.principal).some((mutation) => mutation.name === name)) return refused("refused", "You may not do this here.");
    const ids = seen().graph;
    if (!total && asked.some((one) => anyText(one.args, (text) => text !== text.normalize("NFC") && ids.has(text)))) return refused("malformed", "This change names a record in a way that would not be shown as it is written, so it was not put to you.");
    /* Judged by the store as this seat — its grants, its sight, the act's own arguments — before the person or the host is asked: the host is handed only what the seat could have asked of the store itself. */
    const would = applyCalls(calls, undefined, true);
    if (!would.ok) return would;
    /* A visitor's act the store answers waits on a press too, so it is held to the same cap as one the host answers. */
    const waits = host !== undefined || visitor;
    if (asking || (waits && hostWaiting >= MOST_HOST_ACTS_WAITING)) return refused("rate-limited", "Another change this view asked for is waiting for an answer; this one was not applied.");
    /* Counted as waiting from here, so several asked at once wait their turn. */
    if (waits) hostWaiting += 1;
    try {
      const needsPress = visitor || (host !== undefined && stranger);
      let pressed = !needsPress;
      let sure = false;
      if (needsPress) {
        const said = options.pressed ? await options.pressed() : "no";
        if (disposed || resting) return left();
        if (said === "no") return refused("press-only", "Nothing was pressed in the view, so this was not done.");
        pressed = sure = said === "yes";
        if (asking) return refused("rate-limited", "Another change this view asked for is waiting for an answer; this one was not applied.");
      }
      /* Judged again at the moment it is handed on: what the seat may do can change while the person is asked, or the press is waited for. */
      const judgedNow = (): Outcome | undefined => {
        if (!options.store.permittedMutations(options.principal).some((mutation) => mutation.name === name)) return refused("refused", "You may not do this here.");
        const again = applyCalls(calls, undefined, true);
        return again.ok ? undefined : again;
      };
      const handed = (sure: boolean): Outcome | Promise<Outcome> => judgedNow() ?? hostRun(host!, calls, sure);
      const apply = (): Outcome | Promise<Outcome> => (host ? handed(true) : applyCalls(calls));
      if (total && pressed) return host ? await handed(needsPress) : applyCalls(calls);
      if (!options.confirm) return refused("press-only", "This change is confirmed before it applies, and this page has no way to ask.");
      return await confirmed(calls, options.confirm, needsPress && sure ? true : undefined, apply);
    } finally {
      if (waits) hostWaiting -= 1;
    }
  };
  const hostRun = async (host: HostActs, calls: readonly { name: string; args: Record<string, unknown> }[], pressed: boolean): Promise<Outcome> => {
    const signal = leaving.signal;
    let answer: HostActAnswer;
    try {
      answer = await host.run(calls.map(({ name, args }) => ({ name, args })), { view: options.view, principal: options.principal, pressed, signal });
    } catch {
      return refused("failed", "The act could not be applied.");
    }
    /* Done is said as done to a frame still there to hear it, back on the page or not, so it never asks again for what was applied. */
    if (disposed) return left();
    if (answer?.ok === true) {
      stats.applied += 1;
      // A host's own sentence may read any field: to a view that lists the fields it reads, the act's title.
      return { ok: true, intent: listsFields(options.reads) ? titleOf(calls[0]!.name) : typeof answer.intent === "string" && answer.intent !== "" ? answer.intent.slice(0, 300) : calls[0]!.name };
    }
    if (resting || signal.aborted) return left();
    const reason = typeof answer?.reason === "string" && GUEST_REFUSALS.has(answer.reason) ? answer.reason : "refused";
    return refused(reason, typeof answer?.message === "string" && answer.message.trim() !== "" ? answer.message.slice(0, 500) : "This was not done.");
  };

  return {
    receive(data) {
      if (disposed) return;
      const answers = isRecord(data) && data.nonce === options.nonce && data.type === "pushed" && typeof data.push === "number" && unanswered.delete(data.push);
      /* Where its records are: its own allowance, never the one its acts and its height are asked with. */
      if (isRecord(data) && data.type === "records" && options.onRecords) {
        if (data.nonce !== options.nonce) stats.dropped += 1;
        else records(data);
        return;
      }
      if (!answers && !limiter.message()) {
        stats.dropped += 1;
        options.onFlood?.();
        return;
      }
      if (!isRecord(data) || data.nonce !== options.nonce) {
        stats.dropped += 1;
        return;
      }
      /* A height past the most it may be is not refused unsaid: it is given the most, and told to the host (Graview HQ f-frame-view-autosize-short-on-desk). */
      if (data.type === "size" && typeof data.height === "number" && Number.isFinite(data.height) && Math.round(data.height) > maxHeight && !saidTaller) {
        saidTaller = true;
        options.onProblem?.(`The view "${options.view}" asked to be ${Math.round(data.height)}px tall, more than the ${maxHeight}px it may be here, so it is ${maxHeight}px tall and what it drew below that is cut off.`, { code: "taller-than-allowed" });
      }
      if (data.type === "act" && (typeof data.id === "string" || typeof data.id === "number")) return act(data.id, data.name, data.args);
      if (ASKS.has(data.type as string) && options.onAsk && (typeof data.id === "string" || typeof data.id === "number")) {
        const { id, type } = data as { id: string | number; type: string };
        const tell = (answer: GuestOpened | GuestFormSent | GuestFileHanded) => {
          if (disposed) return;
          if (!answer.ok) stats.refused += 1;
          options.send({ type: "asked", id, answer }, "data" in answer ? [answer.data] : []);
        };
        if (resting) tell({ ok: false, reason: "refused", message: "The page this view is on has been left." });
        else if (type !== "file" && (asking || beingAsked())) tell({ ok: false, reason: "rate-limited", message: "Something is waiting for your answer, so this was not done." });
        else {
          // A record as the frame reads it: of a kind whose fields its manifest lists, only those (`reads.fields`).
          const record = (id: string) => {
            const found = handed.has(id) ? (seen().graph.getNode(id) as GuestNode | undefined) : undefined;
            return found ? (cutToFieldsRead(options.reads, found) as Readonly<Record<string, unknown>>) : undefined;
          };
          void options.onAsk(data as { type: string }, { record, signal: leaving.signal }).then(tell, () => tell({ ok: false, reason: "failed", message: "This could not be done." }));
        }
        return;
      }
      /* While the person is asked about a change, no view moves where the page stands. */
      if (MOVES_THE_PAGE.has(data.type as string) && (asking || beingAsked())) {
        stats.dropped += 1;
        return;
      }
      /* Off the page, it goes nowhere. */
      if (resting && data.type === "navigate") {
        stats.dropped += 1;
        return;
      }
      if (data.type === "navigate" && options.onArrive && (typeof data.place === "string" || typeof data.to === "string")) {
        const also = { ...(data.where !== undefined ? { where: data.where } : {}), ...(data.section !== undefined ? { section: data.section } : {}) };
        const to: Destination = typeof data.place === "string" ? { place: data.place, ...also } : { record: data.to as string, ...also };
        const arrive = options.onArrive;
        void linksChunk().then(({ judgeDestination, listsOf, placeVocabulary }) => {
          if (disposed || resting || asking || beingAsked()) return;
          const kept = new Set([...options.store.kindsKeptFrom(options.principal), ...options.store.modules.disabledKinds]);
          /* The one vocabulary (FR-235): the Scene, the home, each kind's list and each titled place, as a worker view's host and the headless check read them. */
          /* A kind's list said for roles this seat holds none of is no navigate's end (Graview HQ feature:f-kind-list-roles-last-doors): its records still are. */
          const arranged = options.items?.();
          const listOffered = (kind: string) => listSeenBy(arranged, kind, options.principal);
          const judged = judgeDestination(to, { sees: (id) => seen().graph.has(id), places: placeVocabulary(options.store.schema, options.placesShown?.() ?? [], { kept, listOffered }), lists: listsOf(options.store.schema, kept, listOffered), schema: options.store.schema, touched: offersTouches(seen()) });
          if (judged.ok) arrive(judged.arrival);
          else {
            stats.dropped += 1;
            options.onLost?.(judged.says);
          }
        });
        return;
      }
      if (data.type === "navigate" && typeof data.place === "string") {
        if (options.places?.().includes(data.place)) options.onNavigatePlace?.(data.place);
        else stats.dropped += 1;
        return;
      }
      if (data.type === "navigate" && typeof data.to === "string") {
        if (seen().graph.has(data.to)) options.onNavigate?.(data.to);
        else stats.dropped += 1;
        return;
      }
      if (data.type === "mine" && (typeof data.id === "string" || typeof data.id === "number") && options.mine) {
        const id = data.id;
        const told = (answer: { readonly ok: boolean; readonly value?: string | null; readonly sentence?: string }) => {
          if (!disposed) options.send({ type: "mine-answer", id, ...answer });
        };
        if (data.op === "set" && resting) told({ ok: false, sentence: "The page this view is on has been left, so this value was not kept." });
        else if (data.op === "set") void options.mine.set(data.key, data.value).then(told);
        else if (typeof data.key === "string") void options.mine.get(data.key).then(told);
        else told({ ok: true, value: null });
        return;
      }
      if (data.type === "more" && (typeof data.id === "string" || typeof data.id === "number")) {
        const id = data.id;
        const answer = resting ? { ok: false as const, sentence: "The page this view is on has been left, so no more was read." } : (options.more?.(data.cursor) ?? { ok: false as const, sentence: "This view is handed no more than its props." });
        /* What a page hands is handed: a file or a link on one of its records is the view's to ask for, as on its props'. */
        if (answer.ok) handed = new Set([...handed, ...answer.page.nodes.map((node) => node.id)]);
        if (!answer.ok) stats.refused += 1;
        options.send({ type: "more-answer", id, ...answer });
        return;
      }
      /* A kind read a page at a time, or counted (kind-reads.ts): the view's host answers, and what a page hands is handed, as `more`'s is. */
      if ((data.type === "kind" || data.type === "count") && (typeof data.id === "string" || typeof data.id === "number")) {
        const answer = (resting ? undefined : options[data.type]?.(data.kind, data.ask)) ?? { ok: false as const, sentence: resting ? "The page this view is on has been left, so nothing was read." : "This view reads no kind here." };
        if (answer.ok && "page" in answer) handed = new Set([...handed, ...answer.page.nodes.map((node) => node.id)]);
        if (!answer.ok) stats.refused += 1;
        options.send({ type: `${data.type}-answer`, id: data.id, ...answer } as HostMessage);
        return;
      }
      if (data.type === "render" && Array.isArray(data.records) && options.onRender) {
        options.onRender(data.records, typeof data.heard === "number" ? data.heard : undefined);
        return;
      }
      if (data.type === "style" && Array.isArray(data.sheets) && data.sheets.every((one) => typeof one === "string") && options.onStyle) {
        options.onStyle(data.sheets);
        return;
      }
      if (data.type === "hears" && Array.isArray(data.events) && options.onHears) {
        options.onHears(data.events.filter((one): one is string => typeof one === "string").slice(0, 20));
        return;
      }
      if (data.type === "clicks" && Array.isArray(data.selectors)) {
        const said = (list: unknown) => (Array.isArray(list) ? list : []).filter((one): one is string => typeof one === "string" && one.length <= 500).slice(0, 200);
        options.onClicks?.(said(data.selectors), said((data as { acted?: unknown }).acted));
        return;
      }
      if (data.type === "gestures" && Array.isArray(data.bound) && options.onGestures) {
        options.onGestures(data.bound.slice(0, 32));
        return;
      }
      /* What changed while it drew this one goes now, before the answer is heard: it is not drawn until that is answered too. */
      if (answers && data.push === inHand) {
        inHand = undefined;
        if (owed) push();
      }
      if (data.type === "pushed" && typeof data.push === "number" && typeof data.ms === "number" && options.onPushed) {
        options.onPushed(data.push, data.ms);
        return;
      }
      if (data.type === "not-drawn" && options.onNotDrawn) {
        const asked = Array.isArray(data.asked) && data.asked.includes("webgl") ? (["webgl"] as const) : [];
        if (asked.length === 0 || notDrawnSaid) stats.dropped += 1;
        else {
          notDrawnSaid = true;
          options.onNotDrawn(asked);
        }
        return;
      }
      if (data.type === "slide" && options.onSlide) {
        const { at, count } = data as { at?: unknown; count?: unknown };
        if (Number.isInteger(count) && Number.isInteger(at) && (count as number) >= 0 && (count as number) <= MOST_SLIDES && (at as number) >= 0 && (at as number) < Math.max(1, count as number)) options.onSlide(at as number, count as number);
        else stats.dropped += 1;
        return;
      }
      if (data.type === "leave" && options.onLeave) {
        if (resting) stats.dropped += 1;
        else options.onLeave();
        return;
      }
      if (data.type === "full-screen" && options.onFullScreen) {
        if (resting) stats.dropped += 1;
        else options.onFullScreen();
        return;
      }
      if (data.type === "deck" && options.onDeck) {
        const { presenting, slide } = data as { presenting?: unknown; slide?: unknown };
        const fits = slide === undefined || (Number.isInteger(slide) && (slide as number) >= 0 && (slide as number) < MOST_SLIDES);
        if (resting || typeof presenting !== "boolean" || !fits) stats.dropped += 1;
        else options.onDeck(presenting, slide as number | undefined);
        return;
      }
      if (data.type === "here" && options.onHere) {
        const { value, replace } = data as { value?: unknown; replace?: unknown };
        const refusal = hereRefusal(value);
        /* Heard, whatever becomes of it: every push from here on is one the host made knowing of it. */
        heres += 1;
        /* Off the page, it stands nowhere: the address is another page's by now. */
        if (resting) stats.dropped += 1;
        else if (refusal !== undefined) {
          stats.refused += 1;
          options.onHereRefused?.(refusal);
          /* Its runtime may have handed it the place it asked for: handed again where it stands. */
          push();
        } else options.onHere(typeof value === "string" && value !== "" ? value : undefined, replace === true ? "replace" : "push");
        return;
      }
      if (data.type === "size" && typeof data.height === "number" && Number.isFinite(data.height)) {
        const height = Math.max(0, Math.min(maxHeight, Math.round(data.height)));
        /* Off the page: the height it last asked for is judged as it is back on it. */
        if (options.fits) options.onSize?.(height);
        else if (resting) restedSize = height;
        else if (growth.takes(height)) options.onSize?.(height);
        return;
      }
      stats.dropped += 1;
    },
    push,
    rest(how) {
      resting = how;
      /* Off the page, what it asked for is asked no longer. */
      if (how) {
        leaving.abort();
        leaving = new AbortController();
      }
      const height = restedSize;
      if (resting || height === undefined) return;
      restedSize = undefined;
      if (growth.takes(height)) options.onSize?.(height);
    },
    get handed() {
      return handed;
    },
    pressed(judged) {
      if (disposed) return { ok: false, reason: "refused", message: "The view has gone." };
      if (!judged.ok) {
        stats.refused += 1;
        return judged;
      }
      return run(judged.name, judged.args);
    },
    async asked(judged) {
      if (!judged.ok) {
        stats.refused += 1;
        return judged;
      }
      if (disposed) return { ok: false, reason: "refused", message: "The view has gone." };
      const calls = judgeAll([{ name: judged.name, args: judged.args }]);
      if ("ok" in calls) return calls;
      if (asking) return refused("rate-limited", "Another change this view asked for is waiting for an answer; this one was not applied.");
      const would = applyCalls(calls, undefined, true);
      if (!would.ok) return would;
      if (!options.confirm) return refused("press-only", "This change is confirmed before it applies, and this page has no way to ask.");
      return confirmed(calls, options.confirm, true);
    },
    change(calls, intent) {
      if (disposed) return { ok: false, reason: "refused", message: "The view has gone." };
      return runAll(calls, undefined, intent);
    },
    get stats() {
      return stats;
    },
    get asking() {
      return asking;
    },
    dispose() {
      disposed = true;
      leaving.abort();
      clearTimeout(laterTimer);
      growth.dispose();
      off();
    },
  };
}

/** A JavaScript type as a sentence says it: "a number", "a string". */
const typeWords = (type: string) => ({ number: "a number", string: "text", boolean: "yes or no", date: "a date", array: "a list", object: "a set of values" } as Record<string, string>)[type.toLowerCase()] ?? `a ${type}`;

/**
 * WHY AN ACT'S OWN SCHEMA REFUSED WHAT A PRESS SENT (Roadmap
 * f-views-work-end-to-end), in a sentence a view's author and its person
 * can read: `Not applied: “fixedFee” expects a number.` Each issue names an
 * argument and what it expects, never a value the act read, so it is said
 * where "The act could not be applied." said nothing.
 */
export function argumentsRefused(error: { readonly issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[] }): string {
  return `Not applied: ${argumentsSaid(error)}.`;
}

/** What an act's schema refused, as a clause: `“fixedFee” expects a number`. */
export function argumentsSaid(error: { readonly issues: readonly { readonly path: readonly PropertyKey[]; readonly message: string }[] }): string {
  const said = error.issues.slice(0, 4).map((issue) => {
    const name = issue.path.map(String).join(".");
    const expected = /expected (\w+)/i.exec(issue.message)?.[1];
    if (!name) return issue.message;
    if (expected && /^invalid (input|type)/i.test(issue.message)) return `“${name}” expects ${typeWords(expected)}`;
    return `“${name}”: ${issue.message.charAt(0).toLowerCase()}${issue.message.slice(1)}`;
  });
  return said.join("; ") || "its arguments did not fit";
}
