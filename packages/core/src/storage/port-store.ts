import "../field-sight.js";
import type { GraviewApp } from "../app.js";
import { listed } from "../capital.js";
import { COUNT_BUDGET } from "../count-seen.js";
import { fieldsKept, partialKinds } from "../field-sight.js";
import { isArchived, type ArchivedOption } from "../graph/archived.js";
import { CREATED_BY, isTouchedField, TOUCHED_FIELDS, untouched, UPDATED_BY } from "../graph/touched.js";
import type { Timeline } from "../ops/served.js";
import { COPY_EVERY, forgetStep, HISTORY_AT, HISTORY_FROM, type KeptCopy, type KeptMoment } from "./history-kept.js";
import { PERSON_SEAT } from "../graph/archived.js";
import { namesUnseen, redact, type SeatLens } from "../ops/withheld.js";
import { visitorsApart } from "../visitors-apart.js";
import { seatsKept, unseated } from "../binding-served.js";
import { edgeId, type AnyGraphNode, type GraphEdge, type GraphSnapshot } from "../graph/types.js";
import type { Operation, Via } from "../ops/types.js";
import type { MutationCall } from "../mutations/types.js";
import { actingAs, askersServed, boundedRefusal, boundPersonOf, grantsTo, isBounded, isSharedSeat, isSystem, ownAccountOf, seatedIn, seatsOf } from "../permissions/policy.js";
import { SIGHT_CONDITIONS } from "../permissions/conditions/index.js";
import { admitsSeat, FIELD_SIGHT, heldAsOwner, keptOnEveryRecord, readsSightClock, sees, type SeesOptions } from "../permissions/sight.js";
import { PermissionDeniedError, type Principal, type Sight, type SightTest } from "../permissions/types.js";
import { flipOf } from "../permissions/conditions/time.js";
import { dayZoneOf } from "../store/day-zone.js";
import { fieldOf, isTimeTest, testsOf, type Joined } from "../permissions/conditions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { hidesFrom, seesEveryRecord, toldTouches } from "../seen.js";
import { own } from "../own.js";
import { MESSAGE_KIND } from "../rooms/shape.js";
import { anyBound, everBound, SOMEONE } from "../touches-said.js";
import type { TakenIds } from "../mutations/define-mutation.js";
import { Store, type CompactOptions, type StoreOptions } from "../store.js";
import { UNDO_METHODS } from "../store/undo.js";
import { UndoBlockedError } from "../ops/undo.js";
import { VOTE_SUGGESTION, VOTING, type SuggestionAnswerOptions, type Vote } from "../mutations/vote-suggestion.js";
import { findTargetsIn, goOnWithGesture, holdBehind, opById, suggestionOps, suggestionsOf, waitingLike } from "./suggestions-kept.js";
import { actSpelledAs } from "../mutations/act-spelling.js";
import { isAutomated, isTidyingActor } from "../ops/tidying.js";
import { PROPOSE_CHANGES } from "../mutations/propose-changes.js";
import { resolveModules } from "../modules.js";
import { readsPublished } from "../publish.js";
import { bytesWords, DEFAULT_LIMITS, jsonBytes, LimitError, limitsOf, type AppLimits, type LimitsUsage } from "../limits.js";
import { PORT_SEARCH, touchWeights } from "../search.js";
import { FIND_BUDGET, keysIn, POSTINGS_MOST, portSearchReader, type PortFindAsk, type PortFound, type PortHistoryArchive, type PortHistoryAsk, type PortHistoryPage } from "./port-find.js";
import { isPlaceless } from "../rooms/kind.js";
import { WORDS_SAID } from "../words-said.js";
import { EMPTY_GRAPH } from "../document/template.js";
import type { ArrangeGraph } from "../arrangement.js";
import type { Archived } from "../graph/archived.js";
import { describeArg } from "../mutations/arg-shape.js";
import { declarationPrint, holdMigration, holdOpening, MIGRATED_KEY, MIGRATION_KEY, migratedOf } from "./migration-hold.js";
import { passedStoreOptions, refusedStoreOption, talkedApp, type PortStoreOptionsPassed } from "./port-store-options.js";
import { relationWithin, uniqueKeyOf, type UniqueAsk } from "../unique.js";
import { compareKeys, decodeKey, decodeNumber, encodeKey, prefixRange, stringPrefixRange, type Bytes, type Key, type KeyPart, type KeyRange } from "./key.js";
import { json, namedBatchKey, WORDS_KEY, wroteGoneKey, boundBeforeKey, decodeRecord, decodeTotals, writerBefore, writerNow, totalsIn, hexOf, MODULES_KEY, SHAPE_KEY, EVERY_SEAT, EVERY_UNKEPT, formatWrites, goneKey, idShaped, KEPT_INDEXES, makerKey, namesCountKey, namesRange, parsed, Pending, seatRange, text, writeOp, type KeptRecord, type KeptShape, type Naming, type Wrote } from "./kept.js";
import { isUnset, splicedRecord } from "../graph/primitives.js";
import { indexedFields, indexedPart, leadingTest, onlyWhere, scopedField, scopedOf } from "./field-index.js";
import { reachOf, type RankedReach, type ReachContext } from "./sight-reach.js";
import { formatPathOf, notReady } from "./format-steps.js";
import { comparePortShapes, type PortShapeCompared } from "./port-shape.js";
import { INDEX_FORMATS as layoutFormats, layout, type IndexedValue, type IndexName, type LinkDirection } from "./layouts.js";
import { formatsOf, keptHead, type ScanRange, type StoragePort, type Write } from "./port.js";
import { checkedAsk, logStartOf, modulesStep, pinningStep, pinsKept, trimStep, type LogHeldBy, type LogStart, type LogTrimAsk, type LogTrimmed } from "./log-horizon.js";
import { keptDeclinesOf } from "./declines-kept.js";
import { beginFill, CHECKPOINT_KEY, FILLING_KEY, fillingOf, fillStep, gapsOf as checkpointGapsOf, gapWords, keptCheckpointOf, type CheckpointFillAsk, type CheckpointFilled, type KeptCheckpoint } from "./from-checkpoint.js";
import type { KeptDecline } from "../ops/tidying.js";
import { arrangedPage, declaredListOf, type SeatPageGroup } from "./arranged-page.js";
import { isoToday } from "../days.js";
import { cursorAfter, cursorKey, type Count, type Cursor, type EdgeRef, type Page, type PagedAsk, type SeamAsk, type StorageSeams } from "./windows.js";
import { mayRun, type MayRunAnswer, type MayRunAsk } from "../may-run.js";
import { mayRefusedBy, previewSaid, previewTouched, type PortMayRun, type PortPreview, type PreviewedLink, type PreviewedRecord } from "./port-preview.js";

/*
 * AN APP SERVED THROUGH ITS STORAGE PORT (docs/larger-apps.md, D1 to D7;
 * Graview HQ feature:f-tracer-bullet-one-kind-at-a-million, 0.4.0's tracer
 * bullet). Opt-in: today's `Store` holds the app in memory and is every
 * app's default; `openPortStore` is a host's choice for an app it says is
 * large (D14), and answers the surfaces this slice converts:
 *
 *   - the seams (`scanKind`, `countKind`, `edgesOf`, `logPage`), each call
 *     counted by its reason;
 *   - a seat's list page and count, led by the seat's sight (D3);
 *   - acts, in groups committed as one batch held to the head (D4);
 *   - list windows a commit's index writes are matched against, and a
 *     catch-up from a seq (D7).
 *
 * The open reads the head and the formats, and nothing whole. What is read
 * is held in a working set the store lets go least recently used by bytes.
 * An act runs on a working set of its own: the records it names, their
 * links and the records at their ends, and the seat's own, opened as a
 * `Store` of that size, so the op it writes is the op the store's own code
 * writes. An act that reads further is run again with what it read loaded,
 * up to `MOST_RUNS` runs, and one that lists a kind it does not hold whole is
 * refused and says so: it is never judged on part of the app.
 */

/** What an act is asked with on the port. */
export interface PortAct {
  readonly name: string;
  readonly args: Readonly<Record<string, unknown>>;
  /** Refused unless no record the act names changed after this seq (D4). */
  readonly ifUnchangedSince?: number;
}

/** What an answer to a suggestion through the port takes besides who answers, as the memory store's `ApplyOptions` say them: the gesture's words, where it came from, and the batch it joins. */
export interface PortAnswerOptions {
  readonly author: Principal;
  readonly intent?: string;
  readonly via?: Via;
  readonly batch?: string;
}

/** A suggestion answered on the store an act runs on: the suggestions whose reading it needs, read by key, and what it does there. */
interface Answering<S extends AnySchema> {
  readonly suggestions: readonly string[];
  readonly answer: (store: Store<S>) => { readonly ops: readonly Operation[] };
}

/** An act asked by a seat, as a group takes it. */
export interface PortActAsked {
  readonly act: PortAct;
  readonly author: Principal;
}

/** Acts asked by one seat as one gesture (`PortStore.applyAll`): the first, and the rest after it. */
interface GestureAsked extends PortActAsked {
  readonly also?: readonly PortAct[];
  /** The batch its asker names for it (`PortGestureOptions.batch`): kept by name, so the same gesture asked again is answered as it was made. */
  readonly batch?: string;
  /** What it came through, the host's word, recorded on each op (`ApplyOptions.via`). */
  readonly via?: Via;
  /** The instant the gesture is made at (`ApplyOptions.at`): what its acts' `$today`, `$now` and a following kind's values read. Unsaid, the clock as its first run begins. */
  readonly at?: number;
}

/** Every act a gesture asks, in order. */
const actsOf = (asked: GestureAsked): readonly PortAct[] => [asked.act, ...(asked.also ?? [])];

/** How a record is served beside the seat's sight (`served`): who wrote each field's value, as of the moment it is served at, and whether what a sight keeps of its fields is taken off here or by the lens it is served through (`lensKeeping`). */
interface ServedHow {
  readonly writer?: (field: string) => string | undefined;
  readonly fieldsKept?: false;
}

/** The port as a gesture leaves it, which a record is served over in a preview: its graph, whether the seat sees an id, and who made a record. */
interface ServedOver {
  readonly graph: unknown;
  readonly seesId: (id: string) => boolean;
  readonly makerOf: (id: string) => string | undefined;
}

/**
 * HOW A GESTURE IS ASKED THROUGH THE PORT besides who asks: when, what it
 * came through, and the batch its asker names for it. A page names the
 * batch, so the same gesture sent again after its answer was lost is
 * answered with what it made the first time (`PortStore.namedBatch`),
 * never made twice.
 */
export interface PortGestureOptions {
  readonly author: Principal;
  readonly at?: number;
  readonly via?: Via;
  /** The batch the gesture lands in, named by its asker; refused where it names one the port holds already. */
  readonly batch?: string;
}

/** A batch an asker named, as the port keeps it: who made it, and the ops it holds that the log still keeps (none once it was trimmed past them). */
export interface NamedBatch {
  readonly author: Operation["author"];
  readonly ops: readonly Operation[];
}

/** The longest batch name the port keeps by name. */
const MOST_NAMED_BATCH = 256;

/** What one act of a group came to: the ops it committed, or why it was refused. */
export type PortActResult = { readonly ok: true; readonly ops: readonly Operation[]; readonly seq: number } | { readonly ok: false; readonly error: Error };

/** A list page as a seat is served it (D3, D5). */
export interface SeatPage {
  readonly kind: string;
  /** The records, as the seat is served them, in rank order. */
  readonly items: readonly AnyGraphNode[];
  /** Where the page ended, when more may follow. */
  readonly cursor?: Cursor;
  /** How many records of the kind the seat sees: exact, or "at least" (D3). */
  readonly count: Count;
  readonly asOf: number;
  /** An op touched the kind after the cursor this page was asked from (D5). */
  readonly moved?: boolean;
  /** The page was cut under its budget: more the seat sees may lie past it. */
  readonly partly?: boolean;
  /** Which index the seat's sight led with. */
  readonly led: Lead["by"];
  /** The arrangement the page was read in (`SeatPageAsk.arrangement`), where it was asked for one. */
  readonly arranged?: "declared";
  /** An arranged list's page asked from a cursor that names no place on it as it is arranged now (its declaration changed since): it holds nothing and has no cursor, and the list is read again from its start. */
  readonly lost?: true;
  /** An arranged list's groups in their order (`SeatPageAsk.arrangement`), where its declaration groups it: the page's records are in them, in turn. */
  readonly groups?: readonly SeatPageGroup[];
  /** An arranged list whose declared sort reads a value the port cannot work out for the seat (a computed field, a far end's label): its records are not sorted by it. */
  readonly unsorted?: true;
  /** An arranged list whose declared grouping reads a value the port cannot work out for the seat: its records are not grouped by it. */
  readonly ungrouped?: true;
}

/** A list page asked for. */
export interface SeatPageAsk {
  readonly kind: string;
  readonly limit: number;
  readonly after?: Cursor;
  /**
   * `"declared"`: the kind's list in the order and groups its app declares
   * (`views.items`, `kindListOf`), as the memory store's list page draws it
   * (`shownList`): the lifecycle's horizon, the declared sort, the declared
   * groups in their order and the closed ones shut. Rank order, the whole
   * kind, when unsaid.
   */
  readonly arrangement?: "declared";
}

/** What a window is told when a commit reaches it, and what a catch-up answers (D7). */
export interface WindowUpdate {
  readonly window: string;
  readonly asOf: number;
  /** Records now in the window that were not. */
  readonly entered: readonly AnyGraphNode[];
  /** Records in the window before and now, as they are served now, where they changed. */
  readonly changed: readonly AnyGraphNode[];
  /** Ids no longer in the window. */
  readonly left: readonly string[];
  readonly count: Count;
  /** An arranged list's (`SeatPageAsk.arrangement`): every record on its page now, in the page's order, since a change may move a record within it. */
  readonly order?: readonly string[];
  /** An arranged list's groups now, where its declaration groups it. */
  readonly groups?: readonly SeatPageGroup[];
  /** An arranged list whose cursor names no place on it now (`SeatPage.lost`). */
  readonly lost?: true;
}

/** A window open on the port. What it holds is shared with the windows that hold the same, and with what they are told: read it, never change it in place. */
export interface PortWindow {
  readonly id: string;
  readonly seat: Principal;
  readonly ask: SeatPageAsk;
  /** The page as last read. */
  page: SeatPage;
  /** The key ranges it was read from, and the keys of the records it draws (D7). */
  ranges: readonly KeyRange[];
  drawn: ReadonlySet<string>;
  /** The seat's own records, where its sight is led by them: a commit that writes one reads the page again, whatever it was or becomes. */
  selves: readonly string[];
  /** The keys only its count was read from: a commit that writes one counts it again, and reads no page. */
  counted: readonly KeyRange[];
  /** Every id the records it draws name, in any field: a commit that writes one serves its page again, since a field naming a record the seat may not see is cleared. */
  named: ReadonlySet<string>;
  /** Whether what the seat sees of a record may turn on other records (a sight that is its own, `via` or carries more than a `where`): then the records its drawn records name are judged again on every commit. */
  wide: boolean;
  /** Where it is wide: each record its drawn records name that is kept, and whether the seat sees it; one that turns reads the page again. */
  seen: ReadonlyMap<string, boolean>;
}

/** A record window asked for: a record, and at most `neighbors` of each relation's links, each way. */
export interface RecordWindowAsk {
  readonly id: string;
  readonly neighbors: number;
}

/** One relation's links of a record one way, as a seat is served them: the first records at their far ends it sees, in link rank, and how many it sees in all. */
export interface RecordLinks {
  readonly relation: string;
  readonly direction: LinkDirection;
  /** The far ends the window holds, at most its `neighbors`, in link rank. */
  readonly ids: readonly string[];
  /** How many links of it reach a record the seat sees: exact, or at least `count` where the read stopped under its budget. More than `ids` is the "+n" a page says. */
  readonly count: Count;
}

/**
 * A RECORD WINDOW'S PAGE (D1): the record as the seat is served it, the
 * records its links reach that the seat sees, and each relation's links.
 * A record the seat may not see and one that does not exist are answered
 * alike: no record, no links, counted exactly none.
 */
export interface RecordPage {
  readonly id: string;
  readonly record?: AnyGraphNode;
  /** The records at the far ends of `links`' ids, each once, as the seat is served them; never the record itself. */
  readonly neighbors: readonly AnyGraphNode[];
  /** Each relation one way that reaches a record the seat sees: every relation out, then every relation in, each in the relations' order. */
  readonly links: readonly RecordLinks[];
  /** One where the seat is served the record, none where it is not. */
  readonly count: Count;
  readonly asOf: number;
  /** A relation's links were read no further under the budget: more the seat sees may lie past them. */
  readonly partly?: true;
}

/** A record window open on the port. Its page is replaced, never changed in place. */
export interface PortRecordWindow {
  readonly id: string;
  readonly seat: Principal;
  readonly ask: RecordWindowAsk;
  page: RecordPage;
}

/** What a record window is told when a change reaches it: the records that entered, changed and left it (the record and its neighbors alike), and its links and count as they are now. */
export interface RecordWindowUpdate {
  readonly window: string;
  readonly asOf: number;
  readonly entered: readonly AnyGraphNode[];
  readonly changed: readonly AnyGraphNode[];
  readonly left: readonly string[];
  readonly links: readonly RecordLinks[];
  readonly count: Count;
  readonly partly?: true;
}

/** What a host says of a record window beyond its seat: the kinds no sight names it shows the seat whole (`WindowConnectOptions.heldKinds`), from its own sign-in. */
export interface RecordWindowOptions {
  readonly heldKinds?: Iterable<string>;
}

/** What a record window holds: its page, the ids a change to which may move it, and what its seat's sight turns on. */
interface RecordHeld {
  readonly seat: Principal;
  readonly ask: RecordWindowAsk;
  readonly heldKinds: ReadonlySet<string>;
  readonly page: RecordPage;
  /** The record, every far end its read judged, and every id the records it serves name: a commit that writes one reads it again. */
  readonly watched: ReadonlySet<string>;
  /** Whether what the seat sees of a record it watched may turn on other records (`seesThroughOthers`, over the kinds of the records it watched): then any kind's change reads it again. */
  readonly wide: boolean;
  /** Whether what it shows may turn on the sight clock: then it is read again at every other instant. */
  readonly timed: boolean;
  readonly clock: number | undefined;
}

/** The most links of one relation one way a record window's read judges: past it, its count is "at least". */
const MOST_LINKS_JUDGED = 2_000;
/** About how many links of every relation together one record window's read judges: each relation one way is given its share, by the declaration alone, at least 64. */
const MOST_LINKS_READ = 8_000;
/** The most neighbors of a relation the store itself serves a record window: a door holds it lower (`AppLimits.recordNeighbors`). */
const MOST_NEIGHBORS = 500;

/**
 * WHAT A WINDOW HOLDS: its seat and ask, its page as last read, what a
 * commit is matched against, and the sight clock's instant it was read at.
 * Never changed in place: windows that hold the same one are judged once.
 */
interface Held extends Pick<PortWindow, "seat" | "ask" | "page" | "ranges" | "counted" | "drawn" | "selves" | "named" | "wide" | "seen"> {
  readonly clock: number | undefined;
  /** The day an arranged list was read on: once the day turns, it is read again. */
  readonly day?: string;
  /**
   * The first instant past `clock` at which a judgment it was read by may
   * flip (`flipOf`, over every record its reads and matches loaded).
   * Infinity where none will; `clock` where it cannot be said. Noted only:
   * when a window is read again for the clock turns on `timed` and the
   * instant, since a record the seat is not shown flips too.
   */
  readonly flipAt: number;
  /** Whether what it shows may turn on the sight clock, as the declaration says for its seat and kind alone: read again at every other instant where it may, never for the clock where it may not. */
  readonly timed: boolean;
  /** Where its page was read from entries a record's own values place (`Entries`): a commit that moves only those is placed from the records it wrote. */
  readonly entries?: Entries;
  /** What each record it draws names, by id: `named` is all of them. */
  readonly names: ReadonlyMap<string, readonly string[]>;
}

/**
 * THE ENTRIES A PAGE WAS READ FROM, where a record's place among them is
 * its own: K's, where the kind is read whole, and F's, where a `where` leads
 * and F's counts are the count. Each range is one stream's, in the lead's
 * order, from the page's start to its end; a record is on the page exactly
 * when its entry is in one of them and the seat is shown it. `spent` is
 * how many entries the read judged, so a page placed again stays as far
 * inside its budget as a fresh read would.
 */
interface Entries {
  readonly lead: Extract<Lead, { by: "K" } | { by: "F" }>;
  readonly ranges: readonly KeyRange[];
  readonly spent: number;
  /** Each record's K key, as the page's items are ordered. */
  readonly keys: readonly Key[];
}

/** What a commit makes of a state a window holds: the state it holds now, and what its windows are told, if anything. */
interface Outcome {
  readonly held: Held;
  readonly told?: Omit<WindowUpdate, "window">;
}

/** What one commit's match works out once, for every window it reaches. */
interface MatchContext {
  readonly records: ReadonlySet<string>;
  readonly rest: readonly Key[];
  readonly anyKindChanged: boolean;
  readonly rebound: boolean;
  readonly clock: number | undefined;
  /** A window brought to the present on its own (`followWindow`): read again, whatever it was read at. */
  readonly follow?: true;
  /** By seat: whether it sees each named record now. */
  readonly seen: Map<string, Map<string, boolean | null>>;
  /** By seat and record: a written record as the seat is served it now. */
  readonly served: Map<string, AnyGraphNode | undefined>;
  /** By seat and ask: what a read again holds. */
  readonly readAgain: Map<string, Held>;
  /** By seat and kind: a count read again. */
  readonly recounted: Map<string, Read>;
  /** The last record of a kind each seat is shown, by its K key (`lastShown`), once a commit for each seat and kind. */
  readonly beyond: Map<string, Key | null | undefined>;
  /** What the commit wrote in the whole of each seat's streams of a kind (`wroteIn`). */
  readonly wrote: Map<string, ReturnType<PortStore<AnySchema>["wroteIn"]>>;
  /** The kinds the commit changed (`N.changed`). */
  readonly changedKinds: ReadonlySet<string>;
  /** By record: what it names. */
  readonly named: Map<string, readonly string[]>;
  /** By field (or K) and record: its entry now, as a page's streams are matched against it. */
  readonly entries: Map<string, Key | null>;
  /** A seat as text, once a seat a commit. */
  readonly seatKey: (seat: Principal) => string;
  /** By record as served: its JSON, what tells a record served otherwise. */
  readonly said: WeakMap<AnyGraphNode, string>;
}

/** A memo's value for a key, made once. */
function memoOf<K, V>(memo: { has(key: K): boolean; get(key: K): V | undefined; set(key: K, value: V): unknown }, key: K, make: () => V): V {
  if (memo.has(key)) return memo.get(key)!;
  const value = make();
  memo.set(key, value);
  return value;
}

/** What a read answers, with the key ranges its page was read from and those only its count was. */
interface Read {
  readonly page: SeatPage;
  /** The day an arranged list was read on (`readArranged`): what its horizon and dates read. */
  readonly day?: string;
  readonly ranges: readonly KeyRange[];
  readonly counted?: readonly KeyRange[];
  readonly entries?: Entries;
}

/** What an app served through its port is opened with: its port, its declaration, every store option the memory store takes that the port passes (`port-store-options.ts`), and the port's own. */
export interface PortStoreOptions<S extends AnySchema = AnySchema> extends PortStoreOptionsPassed<S> {
  readonly port: StoragePort;
  readonly app: Pick<GraviewApp<S>, "schema" | "mutations" | "invariants" | "policy" | "viewItems">;
  readonly now?: () => string;
  readonly ids?: () => string;
  readonly batchIds?: StoreOptions<S>["batchIds"];
  readonly seatMarks?: StoreOptions<S>["seatMarks"];
  /**
   * The sight clock, in milliseconds. A window opened, or brought to the
   * present (`followWindow`), at another instant than it was read at is
   * read again, and so is one whose seat's sights read the clock, followed
   * (`followClock`) or matched to a commit at another instant, so a host that hands a clock moving in whole seconds or
   * minutes reads windows again that often at most, and a record leaves a
   * seat's sight on the instant after its time passes.
   */
  readonly sightClock?: () => number;
  readonly invariantOptions?: StoreOptions<S>["invariantOptions"];
  /** How many records a read may judge before it answers "at least" or `partly`: `COUNT_BUDGET` unless the host says. Never a seat's to set. */
  readonly budget?: number;
  /** The most bytes of records the working set holds before it lets the least recently used go: 16 MB unless said. */
  readonly workingSetBytes?: number;
  /** The most acts one group commits; the rest wait for the next (D4). */
  readonly mostInAGroup?: number;
  /** The most bytes one act reads from the port into its working set, over all its runs: 16 MB unless said. Past it the act is run no further, and answered only where what it read settles it. Never a seat's to set. */
  readonly actBytes?: number;
  /** How far back an undo reaches (`PortStore.undo`): where `store.checkpoint` puts core's undo horizon, the last 1,000 ops or the last 90 days, whichever keeps more, unless said. */
  readonly undoHorizon?: Pick<CompactOptions, "keepOps" | "keepDays">;
}

/** How many reads of a kind's budget an arranged list reads on through before it is arranged within what it read (`readArranged`). */
const ARRANGED_READS = 16;

/** How a seat's read of a kind starts (D3). */
export type Lead =
  | { readonly by: "K" }
  | { readonly by: "K, judged"; readonly why: string }
  | { readonly by: "C and E"; readonly me: readonly string[]; readonly own: boolean; readonly vias: readonly string[]; readonly maker: string | undefined }
  /** F: the entries of each value a `where` sight may show, merged in rank order; `counted` where F's counts are the sights' count (`onlyWhere`, one field). */
  | { readonly by: "F"; readonly field: readonly { readonly field: string; readonly value: IndexedValue }[]; readonly counted: boolean }
  | { readonly by: "nothing" };

/** An act read past its working set and could not be judged on it: refused rather than judged on part of the app. */
export class ReadsPastItsWorkingSet extends Error {
  constructor(
    readonly act: string,
    readonly kinds: readonly string[],
    /** The most bytes one act may read (`PortStoreOptions.actBytes`), where it needed more of what it may see before it was done; a host may raise it. */
    readonly actBytes?: number,
  ) {
    super(
      kinds.length === 0 && actBytes !== undefined
        ? `“${act}” reads more of the app than the ${bytesWords(actBytes)} one act may read; it was refused and nothing changed. The host serving the app can raise that (actBytes).`
        : `“${act}” reads ${kinds.length > 0 ? `every ${kinds.join(", ")}` : "the whole app"}, which an app served through its port does not hold in memory yet; it was refused and nothing changed.`,
    );
    this.name = "ReadsPastItsWorkingSet";
  }
}

/** A gesture that names a batch the port will not land it in: one made already, or a name it does not keep. Nothing landed. */
export class BatchNamedRefused extends Error {
  readonly reason = "invalid" as const;
  constructor(message: string) {
    super(message);
    this.name = "BatchNamedRefused";
  }
}

/** An act that said `ifUnchangedSince` named a record changed after that seq (D4). */
export class ChangedSince extends Error {
  constructor(
    readonly id: string,
    readonly since: number,
    readonly changedAt: number,
  ) {
    super("Somebody changed this since it was read, so nothing changed. Look at it again and try once more.");
    this.name = "ChangedSince";
  }
}

/** A port that counts the rows it read and wrote: what D6 measures a host by. */
/** Whether a kind's field may be left off a record, as the memory store's seat lens asks it (`seen.ts`): declared optional, or not declared at all. */
function optionalIn(schema: { tryDefinition(kind: string): { readonly fields?: unknown } | undefined } | undefined): (kind: string, field: string) => boolean {
  const known = new Map<string, boolean>();
  return (kind, field) => {
    const key = `${kind}\u0000${field}`;
    let optional = known.get(key);
    if (optional === undefined) {
      const shape = (schema?.tryDefinition(kind)?.fields as { shape?: Record<string, { safeParse?(value: unknown): { success: boolean } }> } | undefined)?.shape;
      const declared = own(shape, field);
      optional = shape !== undefined && (declared === undefined || declared.safeParse?.(undefined).success === true);
      known.set(key, optional);
    }
    return optional;
  };
}

/** A field's choices (`z.enum`), or a list's where its items are choices, under optional, default and nullable; undefined where it holds none. */
function choicesIn(field: unknown): ReadonlySet<string> | undefined {
  type Def = { readonly type?: string; readonly innerType?: unknown; readonly element?: unknown; readonly entries?: Record<string, unknown> };
  const defOf = (one: unknown): Def | undefined => (one as { _zod?: { def?: Def } } | undefined)?._zod?.def;
  let at = defOf(field);
  for (let depth = 0; depth < 8 && at !== undefined; depth++) {
    if (at.type === "enum" && at.entries) return new Set(Object.values(at.entries).map(String));
    const next = at.innerType ?? (at.type === "array" ? at.element : undefined);
    if (next === undefined) return undefined;
    at = defOf(next);
  }
  return undefined;
}

/** @internal What the kept indexes read of an app's declaration, as a store opened under it reads it: what `portShapeOf` says. */
export function keptShapeOf(app: { readonly schema: AnySchema; readonly policy?: unknown }): KeptShape {
  const optional = optionalIn(app.schema as never);
  return shapeOf(app.schema, app.policy as { readonly sees?: readonly Sight[] } | undefined, (kind, field) => !optional(kind, field));
}

/** What the kept indexes read of an app's declaration (`KeptShape`). */
function shapeOf(schema: AnySchema, policy: { readonly sees?: readonly Sight[] } | undefined, required: (kind: string, field: string) => boolean): KeptShape {
  type Definition = { readonly fields?: { readonly shape?: Record<string, unknown> }; readonly people?: boolean };
  const definitionOf = (kind: string) => (schema as unknown as { tryDefinition(kind: string): Definition | undefined }).tryDefinition(kind);
  const known = new Map<string, ReadonlySet<string> | undefined>();
  const choices = (kind: string, field: string): ReadonlySet<string> | undefined => {
    const key = `${kind}\u0000${field}`;
    if (!known.has(key)) known.set(key, choicesIn(own(definitionOf(kind)?.fields?.shape, field)));
    return known.get(key);
  };
  // Each choice a required field is held to, to the kinds that hold it: a record whose id is one is named by strings the names index does not keep.
  const byChoice = new Map<string, Set<string>>();
  const said: unknown[] = [];
  for (const kind of [...(schema.kinds as readonly string[])].sort()) {
    const fields = Object.keys(definitionOf(kind)?.fields?.shape ?? {}).sort();
    said.push([kind, definitionOf(kind)?.people === true, fields.filter((field) => required(kind, field)).map((field) => [field, [...(choices(kind, field) ?? [])].sort()])]);
    for (const field of fields) if (required(kind, field)) for (const choice of choices(kind, field) ?? []) byChoice.set(choice, (byChoice.get(choice) ?? new Set()).add(kind));
  }
  // The fields F keeps (a `where` sight's, a `unique` field's): what a port keeps turns on them, so they are said with the rest, where there are any.
  const indexed = indexedFields(policy, schema as never);
  if (indexed.size > 0) said.push(["F", [...indexed]]);
  return {
    said: JSON.stringify(said),
    required,
    choices,
    people: (kind) => definitionOf(kind)?.people === true,
    indexed: (kind) => indexed.get(kind) ?? [],
    scopes: new Set([...indexed.values()].flat().flatMap((name) => scopedOf(name)?.relation ?? [])),
    unkeptBy: (id) => (!idShaped(id) ? ["*"] : byChoice.has(id) ? [...byChoice.get(id)!].sort() : undefined),
    words: (node) => PORT_SEARCH.wordsOfRecord(schema.tryDefinition(node.kind) as never, node as never),
    wordsSaid: wordsPrintOf(schema),
  };
}

/** How the words a record is found by are read (`wordsOfRecord`): bumped when that changes, so every port's T is built again. */
const WORDS_READ = 1;

/**
 * WHAT THE WORDS A RECORD IS FOUND BY TURN ON, as one text: each kind's
 * name, how its records read (its label, its display, each field and the
 * kind of value it holds). A port whose T was written under another is read
 * as though it kept none, and built again (`FORMAT_PATHS.T[1]`).
 */
function wordsPrintOf(schema: AnySchema): string {
  const said = (value: unknown): string => JSON.stringify(value, (_key, one: unknown) => (typeof one === "function" ? String(one) : one instanceof RegExp ? String(one) : one));
  const kinds = [...(schema.kinds as readonly string[])].sort().map((kind) => {
    const definition = schema.tryDefinition(kind) as { readonly label?: unknown; readonly display?: unknown; readonly fields?: { readonly shape?: Record<string, unknown> } } | undefined;
    const fields = Object.entries(definition?.fields?.shape ?? {}).map(([field, declared]) => [field, said(describeArg(declared as never))]);
    // A compiled kind says what its records are read by (`WORDS_SAID`); a kind written in code, its label and display as written.
    const compiled = definition ? WORDS_SAID.get(definition) : undefined;
    return compiled !== undefined ? [kind, compiled] : [kind, String(definition?.label ?? ""), said(definition?.display ?? null), fields];
  });
  return JSON.stringify([WORDS_READ, kinds]);
}

/** What a count leaves out of a kind for a seat (`leftOut`). */
interface LeftOut {
  /** Records judged withheld from the seat, each with who made it. */
  readonly ids: ReadonlyMap<string, string | undefined>;
  /** Records that may be withheld, past the budget, unjudged: a count leaves each out. */
  readonly unread: number;
  readonly exact: boolean;
  /** False where a record may be withheld for a string the names index does not keep: the count judges each record instead. */
  readonly trusted: boolean;
  readonly ranges: readonly KeyRange[];
}

/** A record a seat is shown, with the node it is served. */
interface Shown {
  readonly record: KeptRecord;
  readonly node: AnyGraphNode;
}

export interface CountedRows {
  read: number;
  written: number;
}

function counting(port: StoragePort, rows: CountedRows): StoragePort {
  return {
    get(keys) {
      const found = port.get(keys);
      for (const one of found) if (one !== undefined) rows.read++;
      return found;
    },
    *scan(range: ScanRange) {
      for (const entry of port.scan(range)) {
        rows.read++;
        yield entry;
      }
    },
    batch(writes: readonly Write[], expect) {
      port.batch(writes, expect);
      rows.written += writes.length;
    },
    formats: () => port.formats(),
  };
}

const MOST_WORKING_SET = 16 * 1024 * 1024;
/** What a port that keeps no totals says when it is asked to hold an app to its limits. */
const PORT_KEEPS_NO_TOTALS = "This port keeps N in format 1, written by an earlier version of Graview, without the app's totals its limits are judged by; build the port again from the app's log to hold it to limits.";
/** The most bytes one act reads into its working set, over every run, unless the host says (`actBytes`). */
const MOST_ACT_BYTES = 16 * 1024 * 1024;
/** How many of one record's links an act reads at a time, so a record with many reads no more than its budget leaves. */
const LINKS_PAGE = 256;
/** How many links of one relation one way a record's links are read with before anything walks them: more are read only once a run walks them. */
const LINKS_READ_UNASKED = 64;
/** How many of the strings an act carries are read as the records they may name before any run reads them. */
const SEEDS_UNASKED = 64;
/** The most bytes of links one act reads ahead of any run for each record no run has read yet, of the first `SEEDS_UNASKED` it starts from. */
const MOST_READ_AHEAD = 64 * 1024;
/** How many records, and how many bytes, one act reads on along each relation its runs walk, past what they walked (`ActReads.links`). */
const MOST_CHAINED = 128;
/** How many of an act's first reads of links start chains: the first holds no walk yet, so the walks of its first two runs. */
const CHAINED_RUNS = 3;
const MOST_CHAINED_BYTES = 1024 * 1024;
/** How many times one act runs, each with what the run before read past its working set: a record seen down a chain of `follows` or `reachedFrom` is reached a link a run. */
const MOST_RUNS = 64;
const NO_KINDS: ReadonlySet<string> = new Set();
/** How far back from the head the port pages the app's history (`historyPage`): a page judged along the log is read back from now. */
const HISTORY_REACH = 10_000;
/** The most rows one page of the history reads (`historyPage`), beside `HISTORY_READS_A_CHANGE` for each record and link its changes touch: past them it is refused, whatever it held. */
const MOST_HISTORY_READS = 20_000;
/** And for each record and link the seat sees, as many as rebuilding one as it stood may read (`COPY_EVERY` changes back to a copy of it), and a few. */
const HISTORY_READS_A_CHANGE = 64 + COPY_EVERY;
/** The rows judging the seat's sight of a record or link a change touches may read, whether the seat sees it or not. */
const HISTORY_SIGHT_READS = 4;

/**
 * The rows one page of the history has read, held to what its changes may read: a page never reads the whole log.
 * What it may read is counted from the page's changes: many rows for each record and link the seat sees, whose moments it reads, and a few for any other, whose sight alone is judged; the refusal says no number.
 */
class HistoryReads {
  private readonly start: number;
  private readonly most: number;
  constructor(
    private readonly rows: CountedRows,
    page: readonly Operation[],
    sees: (id: string) => boolean,
  ) {
    let touched = page.length;
    for (const op of page)
      for (const primitive of op.primitives) {
        const ids = primitive.op === "add-node" || primitive.op === "remove-node" ? [primitive.node.id] : primitive.op === "patch-node" || primitive.op === "splice-text" ? [primitive.id] : primitive.op === "add-edge" || primitive.op === "remove-edge" ? [primitive.edge.from, primitive.edge.to] : [];
        if (ids.some(sees)) touched++;
      }
    // And a few for each record and link any change touches, as the seat's sight is judged of each, seen or not.
    const all = page.reduce((sum, op) => sum + op.primitives.length + 1, 0);
    this.most = MOST_HISTORY_READS + HISTORY_READS_A_CHANGE * touched + HISTORY_SIGHT_READS * all;
    // What judging sight read of each record its changes touch is the page's own, as the memory store's is: counted from here.
    this.start = rows.read;
  }
  /** Each record as it stood at a seq, rebuilt once a page: kept for the page alone, never across pages or seats. */
  readonly rebuilt = new Map<string, Map<number, { readonly node?: AnyGraphNode; readonly wrote?: Wrote }>>();
  /** How many rows more it may read, and one: a scan asks no more of the port than that. */
  left(): number {
    return Math.max(1, this.most - (this.rows.read - this.start) + 1);
  }
  /** Called as the page reads: refused once it has read more than it may. */
  spend(): void {
    if (this.rows.read - this.start > this.most) throw new RangeError("This page of the history reads more than a page may read; ask for fewer changes at a time.");
  }
}

/** How much further back than a page the walk reads first, for the changes an undo on the page took back. */
const UNDO_LOOKBACK = 64;
/** How many of the last ops a find weighs what was touched lately by (`touchWeights` reads as many of the memory store's). */
const TOUCH_WINDOW = 512;
/** What `boundAtHorizon` and `everBound` ask a graph for its people by: answered from the port's bindings (`run`). */
const PEOPLE_ASKED_BY = "allNodes";
const exactly = (key: Key): KeyRange => ({ from: key, to: Uint8Array.from([...key, 0]) });
const within = (key: Key, range: KeyRange): boolean => compareKeys(key, range.from) >= 0 && compareKeys(key, range.to) < 0;
/** The first key past every key that begins with `key`. */
const past = (key: Key): Key => Uint8Array.from([...key, 0xff]);

/** Every string an act's arguments hold, at any depth: the ids it may name. */
/** How many changes back an act's `ifUnchangedSince` is judged: past it, the act is asked to look again. */
const SINCE_REACH = 1_000;

/** A value as text with its keys in order, so two records alike read alike. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, one: unknown) => (one && typeof one === "object" && !Array.isArray(one) ? Object.fromEntries(Object.entries(one as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : one));
}

function stringsIn(value: unknown, into: Set<string>): Set<string> {
  if (typeof value === "string") into.add(value);
  else if (Array.isArray(value)) for (const one of value) stringsIn(one, into);
  else if (value && typeof value === "object") for (const one of Object.values(value)) stringsIn(one, into);
  return into;
}

/** The records the ops of these batches name, and the changes at the root of each one's undo chain the log holds: where an undo's working set starts. */
function namedBy(log: readonly Operation[], batches: readonly string[]): Set<string> {
  const targets = new Set(batches);
  const byId = new Map(log.map((op) => [op.id, op]));
  const named = new Set<string>();
  for (const target of log) {
    if (!targets.has(target.batch)) continue;
    for (let op: Operation | undefined = target; op !== undefined; op = op.undoes === undefined ? undefined : byId.get(op.undoes)) {
      for (const id of [...op.writes, ...op.reads]) named.add(id);
      for (const primitive of op.primitives) {
        if (primitive.op === "add-node" || primitive.op === "remove-node") named.add(primitive.node.id);
        else if (primitive.op === "add-edge" || primitive.op === "remove-edge") named.add(primitive.edge.from).add(primitive.edge.to);
        else if ("id" in primitive) named.add(primitive.id);
      }
      stringsIn(op.mutation?.args, named);
    }
  }
  return named;
}

/** Acts taken in turns by seat, each seat's in the order it asked (D4). */
function inTurns(asked: readonly PortActAsked[]): number[] {
  const bySeat = new Map<string, number[]>();
  asked.forEach((one, at) => {
    const seat = JSON.stringify([one.author.kind, one.author.id ?? ""]);
    bySeat.set(seat, [...(bySeat.get(seat) ?? []), at]);
  });
  const order: number[] = [];
  for (let round = 0; order.length < asked.length; round++) for (const queue of bySeat.values()) if (round < queue.length) order.push(queue[round]!);
  return order;
}

/** What a store opened on a port before it was filled from a checkpoint says. */
const FILLED_SINCE = "This port was filled from a checkpoint after this store opened on it; open the port afresh (`openPortStore`) to serve it. Nothing was read or changed.";

/**
 * THE STORE OVER A PORT. `openPortStore` reads the head and the formats;
 * every other read is a page, a record or a count.
 */
/** The batch a change to the app's declaration commits its ops in (`migration:v<version>`), and its undo's (`…:undo`). */
const MIGRATION_BATCH = /^migration:v\d+(:undo)?$/;

export class PortStore<S extends AnySchema = AnySchema> implements StorageSeams {
  readonly rows: CountedRows = { read: 0, written: 0 };
  readonly port: StoragePort;
  /** Each seam's calls, by the reason each named: the reads left over a whole kind, counted (section 7, item 4). */
  readonly census = new Map<string, number>();
  private readonly cache = new Map<string, { readonly record: KeptRecord | null; readonly bytes: number }>();
  private cachedBytes = 0;
  private optional?: (kind: string, field: string) => boolean;
  /** The kind each id asked of was when taken out, or null for an id never taken out: read once, and again only after a commit takes it out or adds it back. */
  private readonly gone = new Map<string, string | null>();
  /** The person each seat asked of is bound to, and whether any seat is: read once, and again after the next commit, the only writer of the port. */
  private readonly boundTo = new Map<string, string | undefined>();
  /** The whole of each stream a lead reads (`wholeOf`). */
  private readonly wholes = new WeakMap<Entries["lead"], readonly KeyRange[]>();
  /** Where each seat's read of a kind starts, until a commit binds a seat. */
  private readonly leads = new Map<string, Lead>();
  private anySeats?: boolean;
  private readonly windows = new Map<string, PortWindow>();
  /** What each open window holds, by its id; shared by windows that hold the same. */
  private readonly held = new Map<string, Held>();
  /** The reads the windows opened at one head and instant share. */
  private opened?: { readonly head: number; readonly held: Map<string, Held> };
  /** While a window is read or a commit matched under a sight clock: the instant, and the first flip of a judgment any record loaded may make after it. */
  private flips?: { readonly at: number; next: number };
  /** The time tests of every sight, by the kind they judge; null where a sight carries another condition that reads the clock, whose flips cannot be said. */
  private timeTests?: Map<string, readonly (Extract<SightTest, { after: string }> | Extract<SightTest, { before: string }>)[]> | null;
  private readsClock?: boolean;
  /** Whether windows are being told of a commit, and the keys of commits their listeners made meanwhile. */
  private matching = false;
  /** The records each seat is served of a kind for its arranged lists, read once a head and an instant (`readArranged`). */
  private arrangedReads: { readonly head: number; readonly instant: number; readonly held: Map<string, { readonly shown: readonly { readonly node: AnyGraphNode; readonly key: Key }[]; readonly ranges: readonly KeyRange[]; readonly led: Lead["by"]; readonly cut: boolean }> } | undefined;
  private readonly queued: (readonly Key[])[] = [];
  private readonly listeners = new Set<(update: WindowUpdate) => void>();
  private readonly matchedListeners = new Set<() => void>();
  /** The sight clock's instant each window was opened or last brought to the present at (`followWindow`), whatever a change read it at since. */
  private readonly followedAt = new Map<string, number | undefined>();
  private windowsOpened = 0;
  /** The record windows open (`openRecordWindow`), and what each holds, by id. */
  private readonly recordWindows = new Map<string, PortRecordWindow>();
  private readonly recordHeld = new Map<string, RecordHeld>();
  private readonly recordListeners = new Set<(update: RecordWindowUpdate) => void>();
  private recordWindowsOpened = 0;
  private kept: number;
  private readonly budget: number;
  private readonly most: number;
  private readonly mostInAGroup: number;
  private readonly actBytes: number;
  /** The limits a change is held to (`StoreOptions.limits`), against the app's totals the port keeps; none where the host gave none. */
  private readonly limits: AppLimits | undefined;
  private readonly policy: StoreOptions<S>["policy"];
  /** The modules the log last said are on, read up to `at`, and the kinds that leaves off (`turnedOff`). */
  private modulesSaid?: { readonly said: readonly string[] | undefined; readonly off: ReadonlySet<string> };
  /** The log an undo last read back, newest first, and the head it was read at (`undoHistory`). */
  private undoRead?: { readonly head: number; readonly from: number; readonly back: Operation[] };
  /** The last change to the app that flipped the port, as it stood when this store opened: one after it, and the store reads and writes nothing more. */
  private readonly migrated: string | undefined;
  /** Whether the port was being filled from a checkpoint when this store opened (`fillFromCheckpoint`): nothing but the fill is served until it is done. */
  private filling: boolean;
  /** Whether the port was filled from a checkpoint after this store opened on it, by it or another: it serves nothing, and the port is opened afresh. */
  private stale = false;
  /** What the port keeps of the checkpoint it was filled from, where it was. */
  private checkpointKept: KeptCheckpoint | undefined;

  constructor(private readonly options: PortStoreOptions<S>) {
    this.migrated = migratedOf(options.port);
    // Read before the port's reads are counted: what the port says of a fill, once.
    this.filling = fillingOf(options.port) !== undefined;
    this.checkpointKept = keptCheckpointOf(options.port);
    this.port = counting(options.port, this.rows);
    this.kept = keptHead(this.port);
    this.budget = Math.max(0, Math.floor(options.budget ?? COUNT_BUDGET));
    this.most = options.workingSetBytes ?? MOST_WORKING_SET;
    this.mostInAGroup = Math.max(1, options.mostInAGroup ?? 64);
    this.actBytes = Math.max(0, Math.floor(options.actBytes ?? MOST_ACT_BYTES));
    this.limits = options.limits ? limitsOf(options.limits) : undefined;
    const refused = refusedStoreOption(options);
    if (refused) throw new TypeError(refused);
    // The host's rooms folded in once, where it supplied talk: what the port reads, sights included, is the app every act runs on.
    this.options = { ...options, app: talkedApp(options.app, options.talk) };
    this.policy = this.options.app.policy as StoreOptions<S>["policy"];
  }

  /** Refuses a seat served what was published (`StoreOptions.publishing`): the port keeps the head alone, and a reader is never served it. */
  private servable(seat: Principal): void {
    this.filled();
    if (readsPublished(this.options.publishing, seat)) throw new Error("This app's readers are served what was published, which an app served through its storage port does not keep yet; nothing was read or changed.");
  }

  /** The kinds whose module is off, as the log last said (`setEnabledModules`, FR-12) or as the host opened it: kept from every seat but the system, as the memory store keeps them. */
  private turnedOff(): ReadonlySet<string> {
    const { modules } = this.options;
    if (!modules) return NO_KINDS;
    if (!this.modulesSaid) {
      const kept = this.port.get([MODULES_KEY])[0];
      let said = kept === undefined ? undefined : (parsed<readonly string[] | null>(kept) ?? undefined);
      // A port written before the set was kept under its key: the last op of its log that said one, read back once.
      if (kept === undefined)
        for (const [, value] of this.port.scan({ ...layout.log.between(this.horizon, this.head), reverse: true, limit: Number.MAX_SAFE_INTEGER })) {
          said = parsed<Operation>(value).enabledModules;
          if (said !== undefined) break;
        }
      this.modulesSaid = { said, off: resolveModules(modules, said ?? this.options.enabledModules).disabledKinds };
    }
    return this.modulesSaid.off;
  }

  /** Refuses a port written under another declaration than this one, as the kept indexes read it (`SHAPE_KEY`), naming what differs (`comparePortShapes`). */
  holdShape(): void {
    const [kept, migration, migrated] = this.port.get([SHAPE_KEY, MIGRATION_KEY, MIGRATED_KEY]);
    // While a change to the app runs, until its flip, the port opens under the declaration it is changing from alone; after it, never under that one.
    holdOpening(migration, migrated, { shape: this.shape.said, print: this.print });
    if (kept === undefined && this.head > 0) throw new RangeError("This port was written by an earlier version of Graview, which kept no record of its declaration. Build the port again from the app's log.");
    if (kept === undefined) return;
    // Compared as `comparePortShapes` compares two declarations, so the refusal names what differs and the way the port opens again.
    let compared: PortShapeCompared;
    try {
      compared = comparePortShapes(text(kept), this.shape.said);
    } catch {
      // A shape this version cannot read: not this one's, whatever it differs in.
      throw new RangeError(`This port was written under a declaration whose ${EVERY_SHAPE_PART} differ from this one's: what it keeps turns on them. Build the port again from the app's log.`);
    }
    if (compared.opens) return;
    const differ = `This port was written under a declaration whose ${compared.changes.length > 0 ? listed(compared.changes) : EVERY_SHAPE_PART} differ from this one's: what it keeps turns on them.`;
    // A port filled from a checkpoint has no log behind it to build from: what a host does is fill a fresh port from a checkpoint the store makes under this declaration.
    const filled = this.port.get([FILLING_KEY, CHECKPOINT_KEY]).some((one) => one !== undefined);
    if (filled) throw new RangeError(`${differ} It was filled from a checkpoint, so its log begins there: ${compared.fieldIndexAlone ? "build its field index again (`rebuildFieldIndex`), or " : ""}fill a fresh port from a checkpoint made under this declaration.`);
    throw new RangeError(`${differ} Build the port again from the app's log${compared.fieldIndexAlone ? ", or build its field index again alone (`rebuildFieldIndex`)" : ""}.`);
  }

  /** The seq the next op takes: what every answer is as of (D5). */
  get head(): number {
    return this.kept;
  }


  /**
   * THE SEQ THE PORT'S LOG BEGINS AT, its horizon: 0 until the host trims it
   * (`trimLog`), as a compacted memory store's `store.log.horizon` says it.
   * `logPage` says it with each page.
   */
  get horizon(): number {
    // Read each time: a trim moves no head another store on the port would see.
    return logStartOf(this.port).seq;
  }

  /** The bytes of records the working set holds now. */
  get workingSet(): { readonly records: number; readonly bytes: number } {
    return { records: this.cache.size, bytes: this.cachedBytes };
  }

  formats(): Record<string, number> {
    const formats = formatsOf(this.port);
    // A port written before T was kept says nothing of it, and keeps T as its format 1 would have, which no version wrote: none (`FORMAT_PATHS.T[1]`). One whose T was written under other words than this declaration's reads is read so too, and built again.
    return formats["T"] === undefined && formats["records"] !== undefined ? { ...formats, T: 1 } : formats;
  }

  /** @internal Whether T, kept in this version's format, was written under other words than this declaration's records read (`KeptShape.wordsSaid`): then it is read as though it kept none, and built again in steps. */
  wordsStale(): boolean {
    if (this.shape.wordsSaid === undefined) return false;
    // Read once, and again once a step or a change to the app may have built T anew (`formatsMoved`).
    if (this.wordsKept === undefined) {
      const kept = this.port.get([WORDS_KEY])[0];
      this.wordsKept = kept === undefined ? null : text(kept);
    }
    return this.wordsKept !== this.shape.wordsSaid;
  }

  /** @internal Whether T holds every record's words as this declaration reads them: what find reads by, rather than the records themselves. */
  wordsBuilt(): boolean {
    return this.formats()["T"] === layoutFormats.T && !this.wordsStale();
  }

  // ------------------------------------------------------------ records

  /** A record as the port keeps it, through the working set. */
  recordOf(id: string): KeptRecord | undefined {
    const held = this.cache.get(id);
    if (held) {
      this.cache.delete(id);
      this.cache.set(id, held);
      if (this.flips && held.record) this.noteFlips(held.record.node);
      return held.record ?? undefined;
    }
    return this.load([id])[0];
  }

  /** Records by id, read in one `get` for those the working set does not hold: answered from what was read, so a record let go of to make room is still answered. */
  load(ids: readonly string[]): (KeptRecord | undefined)[] {
    this.filled();
    const read = new Map<string, KeptRecord | null>();
    for (const id of ids) {
      const held = this.cache.get(id);
      if (!held || read.has(id)) continue;
      this.cache.delete(id);
      this.cache.set(id, held);
      read.set(id, held.record);
    }
    const missing = [...new Set(ids.filter((id) => !read.has(id)))];
    if (missing.length > 0) {
      const values = this.port.get(missing.map((id) => layout.records.entry(id)));
      missing.forEach((id, at) => read.set(id, this.hold(id, values[at])));
    }
    if (this.flips) for (const record of read.values()) if (record) this.noteFlips(record.node);
    return ids.map((id) => read.get(id) ?? undefined);
  }

  private hold(id: string, value: Bytes | undefined): KeptRecord | null {
    const bytes = (value?.length ?? 0) * 2 + id.length * 2 + 64;
    const record = value === undefined ? null : decodeRecord(value);
    this.cache.set(id, { record, bytes });
    this.cachedBytes += bytes;
    while (this.cachedBytes > this.most && this.cache.size > 1) {
      const [oldest, held] = this.cache.entries().next().value!;
      this.cache.delete(oldest);
      this.cachedBytes -= held.bytes;
    }
    return record;
  }

  private forget(id: string): void {
    const held = this.cache.get(id);
    if (!held) return;
    this.cache.delete(id);
    this.cachedBytes -= held.bytes;
  }

  node(id: string): AnyGraphNode | undefined {
    this.holdReads();
    return this.recordOf(id)?.node;
  }

  /** Refuses a read while a change to the app applies (`PortNotReady`), read from the port as it is, unseen by the rows a read counts: how far along it is for an owner alone. */
  private holdReads(seat?: Principal): void {
    holdMigration(this.options.port, "read", this.migrated, seat);
  }

  /** Refuses a write while a change to the app holds writes (`PortNotReady`), or once one has flipped the port since this store opened. */
  private holdWrites(seat?: Principal): void {
    holdMigration(this.options.port, "write", this.migrated, seat);
  }

  makerOf(id: string): string | undefined {
    const value = this.port.get([makerKey(id)])[0];
    return value === undefined ? undefined : text(value);
  }

  private number(key: Key): number {
    const value = this.port.get([key])[0];
    return value === undefined ? 0 : decodeNumber(value);
  }

  // -------------------------------------------------------------- seams

  private seam(reason: string): void {
    this.filled();
    this.census.set(reason, (this.census.get(reason) ?? 0) + 1);
  }

  scanKind(kind: string, ask: PagedAsk): Page<string> {
    this.holdReads();
    this.seam(ask.reason);
    const range = layout.K.ofKind(kind);
    const from = ask.after ? past(cursorKey(ask.after, range)) : range.from;
    const asOf = this.head;
    const found = [...this.port.scan({ from, to: range.to, limit: ask.limit + 1 })];
    const items = found.slice(0, ask.limit).map(([key]) => decodeKey(key)[3] as string);
    const last = found[Math.min(ask.limit, found.length) - 1];
    return {
      items,
      asOf,
      ...(found.length > ask.limit && last ? { cursor: cursorAfter(last[0], asOf) } : {}),
      ...(ask.after && this.movedSince(kind, ask.after.asOf) ? { moved: true } : {}),
    };
  }

  countKind(kind: string, ask: SeamAsk): Count {
    this.holdReads();
    this.seam(ask.reason);
    return { count: this.number(layout.N.kind(kind)), exact: true, asOf: this.head };
  }

  edgesOf(id: string, ask: PagedAsk & { readonly direction: LinkDirection; readonly relation?: string }): Page<EdgeRef> {
    this.holdReads();
    this.seam(ask.reason);
    const asOf = this.head;
    const range = ask.relation ? layout.E.of(id, ask.relation, ask.direction) : layout.E.ofRecord(id);
    // Past the cursor's link rank: a record's links of every relation are read whole and put in link rank, as one relation's already are.
    const afterRank = ask.after ? (decodeKey(cursorKey(ask.after, range))[4] as string) : undefined;
    const links = this.linksOf(range, ask.direction).filter((link) => afterRank === undefined || link.rank > afterRank);
    const items = links.slice(0, ask.limit);
    const last = items.at(-1);
    return {
      items: items.map(({ relation, direction, other }) => ({ relation, direction, other })),
      asOf,
      ...(links.length > ask.limit && last ? { cursor: cursorAfter(layout.E.entry(id, last.relation, last.direction, last.rank, last.other), asOf) } : {}),
    };
  }

  /** The links in a range of E one way, in link rank, each with its edge. */
  private linksOf(range: KeyRange, direction: LinkDirection): { readonly relation: string; readonly direction: LinkDirection; readonly rank: string; readonly other: string; readonly edge: GraphEdge }[] {
    const out: { relation: string; direction: LinkDirection; rank: string; other: string; edge: GraphEdge }[] = [];
    for (const [key, value] of this.port.scan({ ...range, limit: Number.MAX_SAFE_INTEGER })) {
      const [, , relation, way, rank, other] = decodeKey(key) as [string, string, string, LinkDirection, string, string];
      if (way === direction) out.push({ relation, direction: way, rank, other, edge: parsed<GraphEdge>(value) });
    }
    return out.sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0));
  }

  logPage(ask: SeamAsk & { readonly from: number; readonly limit: number }): Page<Operation> {
    this.holdReads();
    this.seam(ask.reason);
    const asOf = this.head;
    // From the horizon when asked from before it: what lies before it is the host's archive's, and an op S keeps there is read by key, never paged.
    const horizon = this.horizon;
    const from = Math.max(ask.from, horizon);
    const to = Math.min(asOf, from + ask.limit);
    const items = [...this.port.scan({ ...layout.log.between(from, to), limit: ask.limit })].map(([, value]) => parsed<Operation>(value));
    return { items, asOf, horizon, ...(to < asOf ? { cursor: { after: String(to), asOf } } : {}) };
  }

  /**
   * WORDS FOUND AS A SEAT SEES THEM (Graview HQ feature:f-port-words-search):
   * the memory store's `search`, over the port, read by the words index T
   * where it is built (`port-find.ts`). A record the seat may not see, and
   * a field its sight keeps, match nothing, rank nothing and count nothing,
   * as in memory; a kind it sees none of is never looked in. Where T is not
   * built the kinds' records are read themselves, under the same budget.
   * The rules are not judged here: `is:flagged` reads `flagged` as the host
   * says it, none by default. A host's ranker and the acts on a record
   * (`rank`, `subject`) are the memory store's alone.
   */
  find(seat: Principal, query: string, ask: PortFindAsk = {}): PortFound {
    this.holdReads(seat);
    this.servable(seat);
    this.seam("find");
    const asOf = this.head;
    const schema = this.options.app.schema as AnySchema;
    const seated = seatedIn(this.judging as never, seat);
    const off = isSystem(seated) ? NO_KINDS : this.turnedOff();
    const keeps = (kind: string) => isPlaceless(schema.tryDefinition(kind)) || off.has(kind) || this.leadFor(seat, kind).by === "nothing";
    const budget = Math.max(1, Math.floor(ask.budget !== undefined && Number.isFinite(ask.budget) ? ask.budget : FIND_BUDGET));
    let spent = 0;
    let readOfT = 0;
    const purse = {
      spend: () => readOfT <= POSTINGS_MOST && ++spent <= budget,
      read: () => ++readOfT <= POSTINGS_MOST,
      get out() {
        return spent > budget || readOfT > POSTINGS_MOST;
      },
    };
    const built = this.wordsBuilt();
    // T is read for a kind only where nothing of it is kept from the seat: every record (K leads), and every field.
    const partial = isSystem(seated) ? NO_KINDS : partialKinds(this.policy);
    const byWords = (kind: string): boolean => built && !partial.has(kind) && this.leadFor(seat, kind).by === "K";
    const ids = (kind: string, archived: Archived): Iterable<string> => {
      const ranges = archived === false || !this.keepsAside() ? [layout.K.ofKind(kind)] : archived === true ? [layout.K.asideOfKind(kind)] : [layout.K.ofKind(kind), layout.K.asideOfKind(kind)];
      const scan = (range: KeyRange, limit: number) => this.port.scan({ ...range, limit });
      return (function* () {
        for (const range of ranges) for (const key of keysIn(scan, range)) yield decodeKey(key).at(-1) as string;
      })();
    };
    const servedOf = (record: KeptRecord): AnyGraphNode | undefined => (this.seesId(seat, record.node.id) ? this.served(seat, record.node, record.wrote) : undefined);
    const shownOf = (id: string): AnyGraphNode | undefined => {
      const record = this.recordOf(id);
      return record ? servedOf(record) : undefined;
    };
    const live = (nodes: readonly AnyGraphNode[]) => nodes.flatMap((node) => {
      const shown = shownOf(node.id);
      return shown ? [shown] : [];
    });
    const conditionGraph: ArrangeGraph = {
      // A condition reads a record and its links, never every record.
      ...EMPTY_GRAPH,
      getNode: (id) => shownOf(id) as never,
      out: (id, kind) => (shownOf(id) ? (live(this.ends(id, "out", kind)) as never) : []),
      in: (id, kind) => (shownOf(id) ? (live(this.ends(id, "in", kind)) as never) : []),
    };
    const reader = portSearchReader(
      {
        schema,
        keeps,
        told: this.toldHere(seated),
        keptOnEveryRecord: (kind, field) => keptOnEveryRecord(this.policy, seated, kind, field),
        byWords,
        scan: (range, limit) => this.port.scan({ ...range, limit }),
        load: (asked) => this.load(asked),
        served: servedOf,
        ids,
        // A link reaches a record the seat is shown: what a hit one link from where the person is ranks by.
        neighbors: (id) => [...this.edges(id, "out"), ...this.edges(id, "in")].map((edge) => ({ id: edge.from === id ? edge.to : edge.from })),
        touched: () => this.touchedLately(),
        invariants: () => [],
        conditionGraph: () => conditionGraph,
        ...(this.options.appTimeZone ? { timeZone: this.options.appTimeZone } : {}),
      },
      purse,
    );
    // The records the person is on, only where the seat is shown them: a link from one it may not see ranks nothing.
    const from = (ask.from ?? []).filter((id) => shownOf(id) !== undefined);
    const { later: _later, ...found } = PORT_SEARCH.searchThrough(reader, query, {
      ...(ask.kinds ? { kinds: ask.kinds } : {}),
      ...(ask.limit !== undefined ? { limit: ask.limit } : {}),
      ...(ask.inKind !== undefined ? { inKind: ask.inKind } : {}),
      ...(ask.archived !== undefined ? { archived: ask.archived } : {}),
      ...(ask.near !== undefined ? { near: ask.near } : {}),
      ...(ask.today !== undefined ? { today: ask.today } : {}),
      ...(ask.everyCondition !== undefined ? { everyCondition: ask.everyCondition } : {}),
      ...(ask.everyRecord !== undefined ? { everyRecord: ask.everyRecord } : {}),
      ...(ask.basePath !== undefined ? { basePath: ask.basePath } : {}),
      ...(ask.places ? { places: ask.places } : {}),
      // The host's judgment of the rules, only of records the seat is shown.
      flagged: new Set([...(ask.flagged ?? [])].filter((id) => shownOf(id) !== undefined)),
      from,
      more: () => purse.spend(),
    });
    return { ...found, asOf, byWords: built && /[\p{L}\p{N}]/u.test(found.words) && found.searched.kinds.some(byWords) };
  }

  /**
   * ONE PAGE OF THE APP'S HISTORY AS A SEAT IS SERVED IT (Graview HQ
   * feature:f-page-opens-on-windows, piece 4, and
   * feature:f-port-log-page-for-a-seat): the changes before `before` (the
   * head, unasked), or from `from` on, at most the app's `historyPage`, in
   * log order, each as the memory store's log serves the seat it
   * (`logSeenBy`): every change in its place, those it may not see withheld,
   * no id it may not see and no field its sight keeps in any of them, each
   * judged where it stood along the log back from now.
   *
   * AT ANY DEPTH, IN A FEW READS A RECORD. Where the port keeps the log's
   * moments (`layout.H`, from `HISTORY_FROM` on), a change is judged on the
   * records it touched as they stood just before it, their links then, and
   * whether any version of each since names what the seat may not see, each
   * read by key: the log between the page and the head is never read. An
   * undo is judged with the change it took back, read by its id. A port
   * written before it kept them pages back `HISTORY_REACH` changes from the
   * head, walking the log to the page, and no further.
   *
   * BEHIND THE HORIZON, from the host's archive: `archive` answers the ops
   * the port no longer holds, by seq, as `HistoryHost.archived` keeps them,
   * and the page is judged as the seat's view of the whole history judges
   * it (`archivedSeenBy`), back to where the moments begin. Without it, the
   * page stops at the horizon.
   *
   * WHAT A PAGE SAYS IS ITS SEQS: every change in its place, so a page is
   * as long as asked wherever the log holds it, whatever is kept from the
   * seat; `earlier` and `later` are seqs. Each page reads at most
   * `MOST_HISTORY_READS` rows and `HISTORY_READS_A_CHANGE` a record or
   * link its changes touch, and is refused past them. Nothing is kept
   * between pages or across seats.
   */
  historyPage(seat: Principal, ask: PortHistoryAsk = {}): PortHistoryPage {
    this.holdReads(seat);
    this.servable(seat);
    this.seam("history");
    const head = this.head;
    const horizon = this.horizon;
    const momentsFrom = this.momentsFrom();
    const archive = ask.archive;
    // Where pages judged on the moments reach: never behind the horizon, since a trim takes the moments with the log, nor before they begin.
    const deep = Math.max(momentsFrom, horizon);
    // Further back pages as far as the walk may read: behind the horizon only from the host's archive.
    const floor = Math.min(deep, Math.max(archive ? 0 : horizon, head - HISTORY_REACH));
    const asked = (value: number | undefined, unasked: number): number => (value !== undefined && Number.isFinite(value) ? Math.floor(value) : unasked);
    const most = Math.max(1, Math.min(asked(ask.limit, this.limitsHeld.historyPage), this.limitsHeld.historyPage));
    let from: number;
    let to: number;
    if (ask.from !== undefined) {
      from = Math.min(head, Math.max(floor, asked(ask.from, floor)));
      to = Math.min(head, from + most);
    } else {
      to = Math.max(floor, Math.min(head, asked(ask.before, head)));
      from = Math.max(floor, to - most);
    }
    const done = (ops: readonly Operation[]): PortHistoryPage => ({ ops, asOf: head, horizon, reached: floor, ...(from > floor ? { earlier: from } : {}), ...(to < head ? { later: to } : {}) });
    if (from >= to) return done([]);
    const opsOf = (start: number, end: number): Operation[] => (start >= horizon ? this.opsBetween(start, end) : [...this.archivedBetween(archive!, start, Math.min(end, horizon)), ...this.opsBetween(horizon, end)]);
    const seated = seatedIn(this.judging as never, seat);
    const judged = this.judged as Parameters<typeof hidesFrom>[0];
    /*
     * A seat from whom nothing is kept is served each change as it is (FR-67), but which visitor did what.
     * Whether a message was ever said, or a seat ever bound, is the whole log's to say, which the port does not hold:
     * where the app has talk or people, each change is judged, as a seat from whom something may be kept.
     */
    if (!hidesFrom(judged, seated) && !this.mayHaveKept()) return done(visitorsApart(seat, opsOf(from, to)));
    const page = from >= deep ? opsOf(from, to) : [];
    // An undo on the page whose change the moments cannot place, from before they began, is judged along the log where the walk reaches it.
    const placed = from < deep || from < Math.max(horizon, head - HISTORY_REACH) || this.undoesPlaced(page, momentsFrom);
    if (from >= deep && placed) {
      const sight = new Map<string, boolean>();
      const sees = (id: string): boolean => {
        let one = sight.get(id);
        if (one === undefined) sight.set(id, (one = this.seesId(seat, id)));
        return one;
      };
      const reads = new HistoryReads(this.rows, page, sees);
      const timeline = this.momentsTimeline(to, page, reads, sees);
      const lens = this.lensAlong(seat, seated, timeline, head);
      const served = visitorsApart(seat, redact(page, lens));
      reads.spend();
      return done(served);
    }
    /*
     * ALONG THE LOG BACK FROM NOW (`serveAlong`): each change judged where it
     * stood, so the walk reads from the page's first change to the head; and
     * from further back where an undo on it names the change it took back,
     * so an undo is judged with what it undid, as the whole log judges it.
     */
    let walkFrom = Math.max(floor, from - UNDO_LOOKBACK);
    let walked = opsOf(walkFrom, head);
    for (;;) {
      const byId = new Map(walked.map((op) => [op.id, op]));
      // Down the chain an undo takes back, as `undoesFollow` walks it.
      const reaches = (op: Operation): boolean => {
        for (let at = op.undoes, hops = 0; at !== undefined && hops < walked.length; hops++) {
          const target = byId.get(at);
          if (!target) return false;
          at = target.undoes;
        }
        return true;
      };
      const missing = walked.slice(from - walkFrom, to - walkFrom).some((op) => !reaches(op));
      if (!missing || walkFrom === floor) break;
      const back = Math.max(floor, walkFrom - UNDO_LOOKBACK * 4);
      walked = [...opsOf(back, walkFrom), ...walked];
      walkFrom = back;
    }
    const lens = this.historyLens(seat, seated, walked, head);
    // The page's changes judged, the walk read along the timeline behind them.
    return done(visitorsApart(seat, redact(walked.slice(from - walkFrom, to - walkFrom), lens)));
  }

  /** Whether every change each undo on a page takes back, down its chain, is on the page or kept by its id from where the moments begin. */
  private undoesPlaced(page: readonly Operation[], momentsFrom: number): boolean {
    const byId = new Map(page.map((op) => [op.id, op]));
    for (const op of page)
      for (let at = op.undoes, hops = 0; at !== undefined && hops < UNDO_LOOKBACK; hops++) {
        const near = byId.get(at);
        if (near) {
          at = near.undoes;
          continue;
        }
        const kept = this.port.get([layout.H.op(at)])[0];
        if (kept === undefined || decodeNumber(kept) < momentsFrom) return false;
        const value = decodeNumber(kept) >= this.horizon ? this.port.get([layout.log.entry(decodeNumber(kept))])[0] : undefined;
        at = value === undefined ? undefined : parsed<Operation>(value).undoes;
      }
    return true;
  }

  /** The first seq from which the port keeps every moment of the log (`layout.H`): the head, where it keeps none yet. */
  momentsFrom(): number {
    const [kept, at] = this.port.get([HISTORY_FROM, HISTORY_AT]);
    // Whole only up to the head: where a change was written without them, none may be judged on them until the next change begins them again.
    const head = this.head;
    return kept === undefined || at === undefined || decodeNumber(at) !== head ? head : decodeNumber(kept);
  }

  /** The ops the host's archive answers from `from` to `to`, behind the horizon: each in its place, or the page is refused. */
  private archivedBetween(archive: PortHistoryArchive, from: number, to: number): Operation[] {
    if (to <= from) return [];
    const ops = archive.ops(from, to);
    const placed = Array.isArray(ops) && ops.length === to - from && ops.every((op, at) => op !== null && typeof op === "object" && op.seq === from + at && typeof op.id === "string");
    if (!placed) throw new RangeError(`The archive did not answer every change from seq ${from} to seq ${to}, each in its place: a page behind the horizon is judged on all of them.`);
    return [...ops];
  }

  /**
   * THE LOG'S MOMENT JUST BEFORE OP `seq`, for one page (`historyPage`):
   * the graph as the memory store's walk back from the head finds it there,
   * read by key from the moments the port keeps (`layout.H`), with `log`
   * the ops the page judges, ending just before `seq`. What the walk reads
   * past them is asked of the moments too (`Timeline.around`, `find`,
   * `namesSince`).
   */
  private momentsTimeline(seq: number, log: readonly Operation[], reads: HistoryReads, sees: (id: string) => boolean): Timeline {
    // A record the seat may not see is served at no moment, nor any link at it: neither its versions nor its links are read.
    const sight = new Map<string, boolean>();
    const seen = (id: string): boolean => {
      let one = sight.get(id);
      if (one === undefined) sight.set(id, (one = sees(id)));
      return one;
    };
    const nodes = new Map<string, AnyGraphNode | undefined>();
    const links = new Map<string, GraphEdge[]>();
    const found = new Map<string, Operation | null>();
    const getNode = (id: string): AnyGraphNode | undefined => {
      if (!nodes.has(id)) nodes.set(id, seen(id) ? this.nodeAt(id, seq, reads) : undefined);
      return nodes.get(id);
    };
    const outEdges = (id: string): GraphEdge[] => {
      let held = links.get(id);
      if (!held) links.set(id, (held = seen(id) ? this.linksAt(id, seq, reads) : []));
      return held;
    };
    const find = (id: string): Operation | undefined => {
      if (!found.has(id)) found.set(id, this.opById(id, reads) ?? null);
      return found.get(id) ?? undefined;
    };
    return {
      present: { getNode, outEdges, inEdges: () => [] },
      log: { all: () => log, length: seq },
      // Who wrote a field of a record the seat may not see is asked of nothing: such a record is served at no moment.
      writers: { writerAt: (id, field, at) => (seen(id) ? this.writerAt(id, field, at, reads) : undefined) },
      // A change the page does not hold, judged at its own moment: only one read from the log by its id.
      around: (op) => (find(op.id) === op ? this.momentsTimeline(op.seq + 1, [op], reads, seen) : undefined),
      find,
      namesSince: (id, from, names) => this.namesSince(id, from, names, reads),
    };
  }

  /**
   * The record as it stood just before op `seq`, and who had written each field: rebuilt back from the nearest copy of it
   * kept since (`layout.H.copy`), or from the record now, each change to it between taken back newest first, as the
   * memory store's walk back takes it back. At most `COPY_EVERY` changes are read.
   */
  private recordAt(id: string, seq: number, reads: HistoryReads): { readonly node?: AnyGraphNode; readonly wrote?: Wrote } {
    const known = reads.rebuilt.get(id) ?? new Map<number, { readonly node?: AnyGraphNode; readonly wrote?: Wrote }>();
    reads.rebuilt.set(id, known);
    const held = known.get(seq);
    if (held) return held;
    // From the nearest of a state this page rebuilt already at or after `seq`, a copy kept at or after it, or the record now: never more than a copy's worth of changes back.
    const [copied] = [...this.port.scan({ ...layout.H.copiesFrom(id, seq), limit: 1 })];
    reads.spend();
    const copyAt = copied ? (decodeKey(copied[0])[2] as number) : undefined;
    let nearest: number | undefined;
    for (const at of known.keys()) if (at >= seq && (copyAt === undefined || at <= copyAt) && (nearest === undefined || at < nearest)) nearest = at;
    const from = nearest !== undefined ? known.get(nearest)! : undefined;
    const copy = from === undefined && copied ? parsed<KeptCopy>(copied[1]) : undefined;
    const now = from === undefined && !copy ? this.recordOf(id) : undefined;
    const start = from ? { n: from.node, w: from.wrote } : copy ? { n: copy.n, w: copy.w } : { n: now?.node, w: now?.wrote };
    let node: Record<string, unknown> | undefined = start.n ? { ...start.n } : undefined;
    const wrote: Record<string, Wrote[string]> = { ...(start.w ?? {}) };
    const until = nearest ?? copyAt;
    const changes = until !== undefined ? layout.H.momentsBetween(id, seq, until) : layout.H.momentsFrom(id, seq);
    for (const [, value] of this.port.scan({ ...changes, reverse: true, limit: reads.left() })) {
      reads.spend();
      const moment = parsed<KeptMoment>(value);
      for (let at = moment.p.length - 1; at >= 0; at--) {
        const change = moment.p[at]!;
        if (change[0] === "a") node = undefined;
        else if (change[0] === "r") node = { ...change[1] };
        else if (change[0] === "p") {
          if (node)
            for (const [field, before] of Object.entries(change[1])) {
              if (isUnset(before)) delete node[field];
              else node[field] = before;
            }
        } else if (node) node = splicedRecord(node, { op: "splice-text", id, field: change[1], at: change[2], removed: change[3], inserted: change[4] }, true);
      }
      if (moment.W) {
        for (const field of Object.keys(wrote)) delete wrote[field];
        Object.assign(wrote, moment.W);
      }
      for (const [field, entry] of Object.entries(moment.w ?? {})) {
        if (entry === 0) delete wrote[field];
        else wrote[field] = entry;
      }
    }
    const rebuilt = { ...(node ? { node: node as AnyGraphNode } : {}), ...(Object.keys(wrote).length > 0 ? { wrote } : {}) };
    known.set(seq, rebuilt);
    return rebuilt;
  }

  /** The record as the memory store's walk back from the head finds it just before op `seq`: as it stood, with when and by whom it was made and touched as the walk carries them back. */
  private nodeAt(id: string, seq: number, reads: HistoryReads): AnyGraphNode | undefined {
    const now = this.recordOf(id);
    const at = this.recordAt(id, seq, reads).node;
    if (!at) return undefined;
    /*
     * The four stamps are written by the fold, never by a primitive, so the
     * walk back carries the record's stamps now — or, where a removal after
     * `seq` took it out, the stamps that removal held — onto every version
     * before it (`touched.ts`).
     */
    const [removed] = [...this.port.scan({ ...layout.H.removedFrom(id, seq), limit: 1 })];
    reads.spend();
    const stamps: Record<string, unknown> = removed ? parsed<Record<string, unknown>>(removed[1]) : now ? Object.fromEntries(TOUCHED_FIELDS.filter((field) => (now.node as Record<string, unknown>)[field] !== undefined).map((field) => [field, (now.node as Record<string, unknown>)[field]])) : {};
    const node: Record<string, unknown> = { ...at };
    for (const field of TOUCHED_FIELDS) {
      if (stamps[field] === undefined) delete node[field];
      else node[field] = stamps[field];
    }
    return node as AnyGraphNode;
  }

  /**
   * A record's links just before op `seq`, as the walk back finds them:
   * those it has now that no change since made or broke, then each that a
   * change since broke or made and that stood then, the one changed last
   * first, as the walk meets them.
   */
  private linksAt(id: string, seq: number, reads: HistoryReads): GraphEdge[] {
    const now = [...this.edges(id, "out"), ...this.edges(id, "in")];
    reads.spend();
    const first = new Map<string, { readonly e: GraphEdge; readonly b: 0 | 1 }>();
    const last = new Map<string, readonly [number, number]>();
    for (const [key, value] of this.port.scan({ ...layout.H.linksFrom(id, seq), limit: reads.left() })) {
      reads.spend();
      const [, , at, edge] = decodeKey(key) as [string, string, number, string];
      const event = parsed<{ e: GraphEdge; b: 0 | 1; i?: number }>(value);
      if (!first.has(edge)) first.set(edge, event);
      last.set(edge, [at, event.i ?? 0]);
    }
    const kept = now.filter((edge) => !first.has(edgeId(edge)));
    // Last changed first, as the walk back meets them: by the op, then by their place in it.
    const changed = [...first].filter(([, event]) => event.b === 1).sort(([a], [b]) => last.get(b)![0] - last.get(a)![0] || last.get(b)![1] - last.get(a)![1]);
    return [...kept, ...changed.map(([, event]) => event.e)];
  }

  /** Who wrote the value a record's field held just before op `seq`: as the record kept its writers then. */
  private writerAt(id: string, field: string, seq: number, reads: HistoryReads): string | undefined {
    return this.recordAt(id, seq, reads).wrote?.[field]?.e.at(-1)?.[1] ?? undefined;
  }

  /** The change an id names, read by key, where the log holds it from the horizon on. */
  private opById(id: string, reads: HistoryReads): Operation | undefined {
    const kept = this.port.get([layout.H.op(id)])[0];
    reads.spend();
    if (kept === undefined) return undefined;
    const seq = decodeNumber(kept);
    // A change before the moments began, or behind the horizon, cannot be judged where it stood on them.
    if (seq < this.horizon || seq < this.momentsFrom()) return undefined;
    const value = this.port.get([layout.log.entry(seq)])[0];
    const op = value === undefined ? undefined : parsed<Operation>(value);
    reads.spend();
    return op?.id === id ? op : undefined;
  }

  /** Whether any version of a record from op `seq` on — what a primitive said of it, or the record now — says what `names` asks, or a change since spliced its text. */
  private namesSince(id: string, seq: number, names: (value: unknown) => boolean, reads: HistoryReads): boolean {
    const now = this.recordOf(id);
    if (now && names(now.node)) return true;
    const spliced = this.port.get([layout.H.spliced(id)])[0];
    reads.spend();
    if (spliced !== undefined && decodeNumber(spliced) >= seq) return true;
    for (const [key, value] of this.port.scan({ ...layout.H.namedBy(id), limit: reads.left() })) {
      reads.spend();
      if (decodeNumber(value) < seq) continue;
      const said = decodeKey(key)[2] as string;
      // A string that is not shaped as an id is kept as "": only a port filled from a checkpoint with no record of what was taken out may judge one, by the kind it begins with (`unplaced`).
      if (said === "" ? this.checkpointKept?.gaps?.includes("removed") === true : names(said)) return true;
    }
    return false;
  }

  /** Whether the app has talk or people: then whether anything was ever kept from a seat is the whole log's to say, which the port does not hold. */
  private mayHaveKept(): boolean {
    const definitions = (this.options.app.schema as AnySchema).definitions as readonly { readonly kind: string; readonly people?: boolean }[];
    return definitions.some((definition) => definition.people === true || definition.kind === MESSAGE_KIND);
  }

  /** Whether a seat is told when each record was made and last touched, and by whom (`toldTouches`): where the log may have kept something from it, only a seat that sees every record is. */
  private toldHere(seated: Principal): boolean {
    if (!toldTouches(this.judged, seated)) return false;
    return isSystem(seated) || !this.mayHaveKept() || seesEveryRecord(this.judged, seated)();
  }

  /** The log's changes from `from` to `to`, in order. */
  private opsBetween(from: number, to: number): Operation[] {
    if (to <= from) return [];
    return [...this.port.scan({ ...layout.log.between(from, to), limit: to - from })].map(([, value]) => parsed<Operation>(value));
  }

  /**
   * A SEAT'S LENS OVER THE PORT, for one reading of the log: the memory
   * store's (`seatLens`), each judgment read from the port as it stands
   * and kept for the reading. Whether it sees an id judges a record taken
   * out as the kind it was (`seesId`); who wrote a field's value at a
   * change is read from what each record keeps of its writers, by the
   * changes the walk holds; what its sight keeps of a record's fields is
   * taken off as the memory store's field sight takes it (`lensKeeping`).
   */
  private historyLens(seat: Principal, seated: Principal, walked: readonly Operation[], head: number): SeatLens {
    return this.lensAlong(seat, seated, this.walkedTimeline(walked, head), head);
  }

  /** The graph now and the log read back from it to a page (`historyPage`'s walk): who wrote a field's value at a change is read from what each record keeps of its writers, by the changes the walk holds. */
  private walkedTimeline(walked: readonly Operation[], head: number): Timeline {
    const seqOf = new Map(walked.map((op) => [op.id, op.seq]));
    const wroteOf = (id: string): KeptRecord["wrote"] => {
      const record = this.recordOf(id);
      if (record) return record.wrote;
      const gone = this.port.get([wroteGoneKey(id)])[0];
      return gone === undefined ? undefined : parsed<NonNullable<KeptRecord["wrote"]>>(gone);
    };
    const writers = {
      // Who wrote the value a field held just before change `seq`: the last writer the record keeps of it from before then; none where the port let that go.
      writerAt: (id: string, field: string, seq: number): string | undefined => {
        const written = wroteOf(id)?.[field];
        if (!written) return undefined;
        let by: string | undefined;
        let any = false;
        for (const [op, who] of written.e) {
          const at = seqOf.get(op);
          // A change behind the walk ran before every change in it.
          if (at !== undefined && at >= seq) break;
          by = who ?? undefined;
          any = true;
        }
        // Kept from before then, or none kept at all: who wrote it then, or nobody this port knows.
        return any ? by : undefined;
      },
    };
    return {
      present: {
        getNode: (id) => this.recordOf(id)?.node,
        outEdges: (id) => this.edges(id, "out"),
        inEdges: (id) => this.edges(id, "in"),
      },
      log: { all: () => walked, length: head },
      writers,
    };
  }

  /** A seat's lens for one reading of the log along `timeline`: what `historyLens` says of it, on any timeline. */
  private lensAlong(seat: Principal, seated: Principal, timeline: Timeline, head: number): SeatLens {
    const sight = new Map<string, boolean>();
    const sees = (id: string): boolean => {
      let seen = sight.get(id);
      if (seen === undefined) sight.set(id, (seen = this.seesId(seat, id)));
      return seen;
    };
    const writers = timeline.writers!;
    const kindOf = (id: string): string | undefined => {
      const record = this.recordOf(id);
      if (record) return record.node.kind;
      const gone = this.port.get([goneKey(id)])[0];
      return gone === undefined ? this.unplaced(id) : text(gone);
    };
    const servedAt = (node: AnyGraphNode, writer: (field: string) => string | undefined): AnyGraphNode | undefined => (sees(node.id) ? this.served(seat, node, undefined, undefined, { writer, fieldsKept: false }) : undefined);
    const shownAt = new Map<string, boolean>();
    const actor = isSystem(seat) || isBounded(seat) || isSharedSeat(seat) ? undefined : actingAs(seat).id;
    const told = this.toldHere(seated);
    const keepsSeat = seatsKept(seated);
    const base: SeatLens = {
      sees,
      shows: (id) => {
        let shown = shownAt.get(id);
        if (shown === undefined) {
          const record = this.recordOf(id);
          shownAt.set(id, (shown = sees(id) && (!record || servedAt(record.node, (field) => writerNow(record, field)) !== undefined)));
        }
        return shown;
      },
      served: ((node: AnyGraphNode) => servedAt(node, (field) => writers.writerAt(node.id, field, head))) as SeatLens["served"],
      servedWith: ((node: AnyGraphNode, writer: (field: string) => string | undefined) => servedAt(node, writer)) as SeatLens["servedWith"],
      optional: this.optionalField,
      kindOf,
      ...(actor !== undefined ? { actor } : {}),
      timeline,
      hides: () => true,
      toldTouches: () => told,
      reboundTouches: <N extends object>(node: N): N => {
        if (!told) return node;
        const record = node as Record<string, unknown>;
        const rebound = [CREATED_BY, UPDATED_BY].flatMap((field) => {
          const person = typeof record[field] === "string" ? this.reboundSeat(record[field] as string, keepsSeat) : undefined;
          return person === undefined || person === record[field] ? [] : [[field, person] as const];
        });
        return rebound.length > 0 ? ({ ...node, ...Object.fromEntries(rebound) } as N) : node;
      },
      keepsSeat,
    };
    const lens: SeatLens = { ...base, pin: () => lens };
    if (isSystem(seated) || partialKinds(this.policy).size === 0) return lens;
    // What a sight keeps of each record's fields, as `served` reads it; bounded by another seat's sight, what either keeps.
    const maker = { creatorOf: (id: string) => this.makerOf(id) };
    const kept = (node: { readonly id: string; readonly kind: string }) => {
      const each = (isBounded(seated) ? seatsOf(seated) : [seated]).flatMap((one) => fieldsKept(this.policy, one, node as AnyGraphNode, this.judging as never, maker, false, false, this.seesOptions()) ?? []);
      return each.length === 0 ? undefined : (field: string) => each.some((keeps) => keeps(field));
    };
    const keeping = FIELD_SIGHT.keeping!(lens, kept, (id) => this.recordOf(id)?.node);
    return { ...keeping, pin: () => keeping };
  }

  /** What the log wrote lately, as `touchWeights` weighs the memory store's: its last ops, read once a head. */
  private touchedLately(): ReadonlyMap<string, number> {
    const head = this.head;
    if (this.touchedAt?.head !== head) {
      const from = Math.max(this.horizon, head - TOUCH_WINDOW);
      const ops = [...this.port.scan({ ...layout.log.between(from, head), limit: TOUCH_WINDOW })].map(([, value]) => parsed<Operation>(value));
      this.touchedAt = { head, weights: touchWeights(ops) };
    }
    return this.touchedAt.weights;
  }
  private touchedAt?: { readonly head: number; readonly weights: ReadonlyMap<string, number> };

  /** Whether an op touched the kind after `seq` (N keeps the last change per kind, D5). */
  movedSince(kind: string, seq: number): boolean {
    const value = this.port.get([layout.N.changed(kind)])[0];
    return value !== undefined && decodeNumber(value) >= seq;
  }

  // ----------------------------------------------- sight, as `sees` reads

  /** A record's links one way, through E, every relation or one. */
  edges(id: string, direction: LinkDirection, relation?: string): GraphEdge[] {
    return this.linksOf(relation ? layout.E.of(id, relation, direction) : layout.E.ofRecord(id), direction).map((link) => link.edge);
  }

  /** The records at the far ends of a record's links one way, live unless asked otherwise. */
  private ends(id: string, direction: LinkDirection, relation: string | undefined, options?: ArchivedOption): AnyGraphNode[] {
    const edges = this.edges(id, direction, relation);
    const nodes = this.load(edges.map((edge) => (direction === "out" ? edge.to : edge.from)));
    const archived = options?.archived ?? false;
    return nodes.flatMap((record) => (record && (archived === "all" || isArchived(record.node) === archived) ? [record.node] : []));
  }

  /** The graph a judgment of sight reads (`Joined`, `Judged["graph"]`), answered from the port. */
  readonly judging = {
    getNode: (id: string): AnyGraphNode | undefined => this.recordOf(id)?.node,
    out: (id: string, relation?: string, options?: ArchivedOption) => this.ends(id, "out", relation, options),
    in: (id: string, relation?: string, options?: ArchivedOption) => this.ends(id, "in", relation, options),
    outEdges: (id: string, relation?: string) => this.edges(id, "out", relation),
    inEdges: (id: string, relation?: string) => this.edges(id, "in", relation),
    personBoundTo: (seat: string): string | undefined => {
      if (this.boundTo.has(seat)) return this.boundTo.get(seat);
      const found = [...this.port.scan({ ...seatRange(seat), limit: 2 })];
      const person = found.length === 1 ? (decodeKey(found[0]![0])[3] as string) : undefined;
      if (this.boundTo.size > 10_000) this.boundTo.clear();
      this.boundTo.set(seat, person);
      return person;
    },
    hasPersonSeats: (): boolean => (this.anySeats ??= [...this.port.scan({ ...EVERY_SEAT, limit: 1 })].length > 0),
    count: (kind: string): number => this.number(layout.N.kind(kind)),
    // What the declaration says, as the memory store's graph says it: whether a kind declares a relation of a name, and the kinds it reaches (`namedBy`, `follows`).
    schema: { tryDefinition: (kind: string) => (this.options.app.schema as NonNullable<Joined["schema"]>).tryDefinition(kind) },
  };

  /** The store as a judgment of sight reads it: its policy, the graph above, no log held in memory. */
  private get judged() {
    const head = this.head;
    return { policy: this.policy, schema: this.options.app.schema, modules: { disabledKinds: this.turnedOff() }, graph: this.judging, log: { all: () => [] as Operation[], length: head }, sightClock: () => ({ now: this.wallNow(), epoch: 0, ...this.zoneSaid() }) } as never;
  }

  /**
   * THE ZONE A SIGHT'S DAY IS JUDGED IN: the memory store's own
   * (`Store.dayTimeZone`), from the same options (`dayZoneOf`), so a seat
   * served through the port is shown, around the app's midnight, what the
   * same seat in memory is.
   */
  private zoneSaid(): { readonly timeZone?: string } {
    const zone = dayZoneOf(this.options);
    return zone === undefined ? {} : { timeZone: zone };
  }

  /**
   * The instant the sight clock reads, as the memory store's wall clock
   * reads it (`Store.wallClock`): the host's clock, else the machine's, and
   * the machine's where the host's says no instant. A window read or matched
   * under the clock is judged at its one instant throughout, as the memory
   * store judges a read at one.
   */
  private wallNow(): number {
    if (this.flips) return this.flips.at;
    const at = (this.options.sightClock ?? Date.now)();
    return Number.isFinite(at) ? at : Date.now();
  }

  /** The sight clock as a judgment reads it here: the instant and the zone a day is read in. */
  private clockOptions(): Pick<SeesOptions, "now" | "timeZone"> {
    return { now: this.wallNow(), ...this.zoneSaid() };
  }

  private seesOptions(): SeesOptions {
    return { records: { creatorOf: (id) => this.makerOf(id) }, judged: true, linksJudged: false, ...this.clockOptions() };
  }

  /** Whether a seat sees a record, judged as the store judges it (`sees`), the kinds turned off aside. */
  seesRecord(seat: Principal, node: AnyGraphNode): boolean {
    this.servable(seat);
    if (isArchived(node)) return false;
    if (!isSystem(seat) && this.turnedOff().has(node.kind)) return false;
    const seated = seatedIn(this.judging as never, seat);
    return sees(this.policy, seated, node, this.judging as never, this.seesOptions());
  }

  /** The graph a judgment of sight reads, as a group has written the port so far: what an act's judgment of a record past its working set reads. */
  private judgingOver(pending: Pending) {
    const node = (id: string): AnyGraphNode | undefined => pending.record(id)?.node;
    const edges = (id: string, direction: LinkDirection, relation?: string): GraphEdge[] => {
      const found: { readonly rank: string; readonly edge: GraphEdge }[] = [];
      for (const [key, value] of pending.scan(relation ? layout.E.of(id, relation, direction) : layout.E.ofRecord(id))) {
        const [, , , way, rank] = decodeKey(key) as [string, string, string, LinkDirection, string];
        if (way === direction) found.push({ rank, edge: parsed<GraphEdge>(value) });
      }
      return found.sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0)).map((one) => one.edge);
    };
    const ends = (id: string, direction: LinkDirection, relation: string | undefined, options?: ArchivedOption): AnyGraphNode[] => {
      const archived = options?.archived ?? false;
      return edges(id, direction, relation).flatMap((edge) => {
        const end = node(direction === "out" ? edge.to : edge.from);
        return end && (archived === "all" || isArchived(end) === archived) ? [end] : [];
      });
    };
    return {
      getNode: node,
      out: (id: string, relation?: string, options?: ArchivedOption) => ends(id, "out", relation, options),
      in: (id: string, relation?: string, options?: ArchivedOption) => ends(id, "in", relation, options),
      outEdges: (id: string, relation?: string) => edges(id, "out", relation),
      inEdges: (id: string, relation?: string) => edges(id, "in", relation),
      personBoundTo: (seat: string): string | undefined => {
        const found = pending.scanSome(seatRange(seat), 2);
        return found.length === 1 ? (decodeKey(found[0]![0])[3] as string) : undefined;
      },
      hasPersonSeats: (): boolean => pending.scanSome(EVERY_SEAT, 1).length > 0,
      count: (kind: string): number => pending.number(layout.N.kind(kind)),
      schema: this.options.app.schema as NonNullable<Joined["schema"]>,
    };
  }

  /**
   * EVERY ID UNDER ONE A MINT STARTS FROM (`TakenIds`), as the group has
   * written it so far: `own`, `own-2`, `own-3` and on, each that a record
   * holds or was taken out of, read as point reads together, a read of
   * a page of ids at a time until one is free — never a read a step,
   * nor a run of the act again for each, and nothing another id that only
   * begins alike holds (`task:x-2-ray`). Under a seat's own mark
   * (`limited`), who made each is read with it, and whether `author` sees
   * each is judged only for the ids a mint asks of.
   */
  private takenUnder(pending: Pending, own: string, author: Principal, limited: boolean): TakenIds {
    const held = new Set<string>();
    const records = new Map<string, Bytes>();
    const makers = new Map<string, string>();
    // A first page of a few, since most labels are held once or never; then pages of `TAKEN_PAGE`.
    for (let from = 1, size = FIRST_TAKEN_PAGE; ; from += size, size = TAKEN_PAGE) {
      const ids = Array.from({ length: size }, (_, at) => (from + at === 1 ? own : `${own}-${from + at}`));
      const keys = ids.flatMap((id) => [layout.records.entry(id), goneKey(id), ...(limited ? [makerKey(id)] : [])]);
      const found = pending.getMany(keys);
      const each = limited ? 3 : 2;
      ids.forEach((id, at) => {
        const [record, gone, maker] = found.slice(at * each, at * each + each);
        if (record !== undefined) records.set(id, record);
        if (maker !== undefined) makers.set(id, text(maker));
        if (record !== undefined || gone !== undefined) held.add(id);
      });
      if (!ids.every((id) => held.has(id))) break;
    }
    let judge: ((id: string) => boolean) | undefined;
    return { held, sees: (id) => records.has(id) && (judge ??= this.seesFor(pending, author, records, makers))(id) };
  }

  /** Whether `author` sees a record, by id, as the group has written it so far: those `read` already, and who made them, taken from what was read. */
  private seesFor(pending: Pending, author: Principal, read: ReadonlyMap<string, Bytes>, makers: ReadonlyMap<string, string>): (id: string) => boolean {
    const graph = this.judgingOver(pending);
    const seated = seatedIn(graph as never, author);
    const nodeOf = (id: string): AnyGraphNode | undefined => {
      const bytes = read.get(id);
      return bytes === undefined ? pending.record(id)?.node : decodeRecord(bytes).node;
    };
    if (isSystem(seated)) return (id) => nodeOf(id) !== undefined;
    const off = this.turnedOff();
    if (!(this.policy?.sees?.length ?? 0)) return (id) => nodeOf(id) !== undefined && !off.has(nodeOf(id)!.kind);
    const maker = {
      creatorOf: (id: string): string | undefined => {
        if (makers.has(id) || read.has(id)) return makers.get(id);
        const value = pending.get(makerKey(id));
        return value === undefined ? undefined : text(value);
      },
    };
    const options: SeesOptions = { records: maker, judged: true, linksJudged: false, ...this.clockOptions() };
    return (id) => {
      const node = nodeOf(id);
      return node !== undefined && !off.has(node.kind) && sees(this.policy, seated, node, graph as never, options);
    };
  }

  /**
   * WHETHER A RECORD PAST AN ACT'S WORKING SET HOLDS A VALUE HELD WITHIN
   * THE WRITER'S SIGHT (`unique: { within: "sight" }`): a record of the
   * kind holding it that the writer sees, with the field in sight, judged
   * as the seat's list judges a record (`seesRecord`, `served`) on the port
   * as the group has written it so far. The holders are read a page at a
   * time beside where the seat's reads start (`leadFor`): beside the values
   * its `where` sight shows, or what it made, a step from each to the next
   * entry both hold, so the records off its reads are passed in ranges.
   * A seat whose sights no one index leads (several roles, a condition, a
   * sight that follows another record or shows its credential) is read
   * from the parts of each sight an index answers (`reachOf`), beside the
   * holders whole, a step of each in turn. The first holder it sees
   * answers.
   */
  private heldInSight(pending: Pending, ask: UniqueAsk, held: ReadonlySet<string>, author: Principal): boolean {
    const graph = this.judgingOver(pending);
    const seated = seatedIn(graph as never, author);
    if (!(this.policy?.sees?.length ?? 0) || isSystem(seated)) return heldBeyond(pending, ask, held);
    const maker = {
      creatorOf: (id: string): string | undefined => {
        const value = pending.get(makerKey(id));
        return value === undefined ? undefined : text(value);
      },
    };
    const options: SeesOptions = { records: maker, judged: true, linksJudged: false, ...this.clockOptions() };
    const seats = isBounded(seated) ? seatsOf(seated) : [seated];
    const counts = (id: string): boolean => {
      if (id === ask.id || held.has(id)) return false;
      const node = pending.record(id)?.node;
      if (!node || isArchived(node) || node.kind !== ask.kind || uniqueKeyOf((node as Record<string, unknown>)[ask.field], ask.asWritten) !== ask.key) return false;
      if (!sees(this.policy, seated, node, graph as never, options)) return false;
      return !seats.some((one) => fieldsKept(this.policy, one, node, graph as never, maker, false, false, options)?.(ask.field) === true);
    };
    const lead = this.leadFor(author, ask.kind);
    if (lead.by === "nothing") return false;
    // Each record judged once, however many of the reads below reach it.
    const answers = new Map<string, boolean>();
    const judged = (id: string): boolean => {
      let answer = answers.get(id);
      if (answer === undefined) answers.set(id, (answer = counts(id)));
      return answer;
    };
    const holders = function* (): Generator<boolean> {
      for (const [key] of holderEntries(pending, ask)) yield judged(decodeKey(key).at(-1) as string);
    };
    if (lead.by === "K") {
      for (const found of holders()) if (found) return true;
      return false;
    }
    if (lead.by === "K, judged") {
      // The parts of each sight an index answers, together: every record the seat may see is among them (`sight-reach.ts`). Bounded by another seat's sight, it sees only what each sees, so the first seat with a reach answers.
      const context: ReachContext = { pending, policy: this.policy, schema: this.options.app.schema as never, turnedOff: this.turnedOff(), keepsAside: this.keepsAside(), paged: (range) => paged(pending, range) };
      const reach = seats.map((one) => reachOf(context, one, ask.kind)).find((one) => one !== undefined);
      if (reach === undefined) {
        for (const found of holders()) if (found) return true;
        return false;
      }
      // What the seat may reach, and the holders whole beside it once that has read more than a head start: whichever ends first has judged every record that could count, so the reads are the lesser of the two's, and a little more.
      const whole = holders();
      const narrow: Iterator<boolean>[] = [
        stepsAlong(pending, ask, reach.ranked, judged),
        (function* () {
          for (const id of reach.ids()) yield judged(id);
        })(),
      ];
      let reachReads = 0;
      let wholeReads = 0;
      for (;;) {
        const from = pending.read;
        if (reachReads > wholeReads + REACH_HEAD_START) {
          const step = whole.next();
          wholeReads += pending.read - from;
          if (step.done) return false;
          if (step.value) return true;
          continue;
        }
        const one = narrow[0]!.next();
        reachReads += pending.read - from + 1;
        if (one.done) narrow.shift();
        else if (one.value) return true;
        if (narrow.length === 0) return false;
      }
    }
    // Where the seat's reads start, each in rank order: the values its `where` sights show, or what it made.
    const kind = ask.kind;
    const seen: readonly Ranked[] =
      lead.by === "F"
        ? lead.field.map(({ field, value }) => ({ range: layout.F.ofValue(kind, field, value), at: (rank: string, id: string) => layout.F.entry(kind, field, value, rank, id) }))
        : lead.maker !== undefined
          ? [{ range: layout.C.of(lead.maker, kind), at: (rank: string, id: string) => layout.C.entry(lead.maker!, kind, rank, id) }]
          : [];
    if (lead.by === "C and E") {
      // The seat's own records, and what its links reach: each end judged, a page of links at a time.
      // Who the seat is as the group has bound it so far, beside who it was when its lead was read.
      const acting = actingAs(seated);
      const mine = [...new Set([...lead.me, ...[acting.id, boundPersonOf(acting)].filter((id): id is string => id !== undefined)])];
      for (const me of mine) if (judged(me)) return true;
      for (const me of mine) {
        const ranges = lead.own ? [layout.E.ofRecord(me)] : lead.vias.flatMap((relation) => [layout.E.of(me, relation, "in"), layout.E.of(me, relation, "out")]);
        for (const range of ranges) for (const [key] of paged(pending, range)) if (judged(decodeKey(key).at(-1) as string)) return true;
      }
    }
    for (const found of stepsAlong(pending, ask, seen, judged)) if (found) return true;
    return false;
  }

  /**
   * Whether a seat may be told of an id, as the memory store's `seesId`
   * judges it: a record judged by its sight; one taken out judged as a
   * record of the kind it was, with no fields and no links; a string that
   * names neither is no record's name.
   */
  private seesId(seat: Principal, id: string): boolean {
    const record = this.recordOf(id);
    const seated = seatedIn(this.judging as never, seat);
    const off = isSystem(seated) ? NO_KINDS : this.turnedOff();
    if (record && off.has(record.node.kind)) return false;
    if (record) return sees(this.policy, seated, record.node, this.judging as never, this.seesOptions());
    let gone = this.gone.get(id);
    if (gone === undefined) {
      if (this.gone.size > 100_000) this.gone.clear();
      const value = this.port.get([goneKey(id)])[0];
      this.gone.set(id, (gone = value === undefined ? null : text(value)));
    }
    // A port filled from a checkpoint that kept no record of what was taken out before it judges a string it cannot place as core's store opened on one judges it (FR-199): a record of the kind it begins with, taken out.
    if (gone === null) gone = this.unplaced(id) ?? null;
    if (gone === null) return true;
    if (off.has(gone)) return false;
    return sees(this.policy, seated, { id, kind: gone } as AnyGraphNode, { out: () => [], in: () => [] } as never, this.seesOptions());
  }

  /** The kind an id the port cannot place may be of, where the checkpoint it was filled from kept no record of what was taken out before it: the declared kind it begins with (`kind:…`). */
  private unplaced(id: string): string | undefined {
    if (!this.checkpointKept?.gaps?.includes("removed")) return undefined;
    const colon = id.indexOf(":");
    if (colon <= 0) return undefined;
    const kind = id.slice(0, colon);
    return this.options.app.schema.tryDefinition(kind) ? kind : undefined;
  }

  /** Whom a seat was bound to before the checkpoint the port was filled from, kept apart from the bindings its records hold; read once a seat. */
  private boundBefore(seat: string): string | undefined {
    if (!this.boundBeforeRead.has(seat)) {
      const value = this.port.get([boundBeforeKey(seat)])[0];
      this.boundBeforeRead.set(seat, value === undefined ? undefined : parsed<string>(value));
    }
    return this.boundBeforeRead.get(seat);
  }
  private readonly boundBeforeRead = new Map<string, string | undefined>();

  /** The person a seat was bound to, as a reader told who touched a record is told it (`touchesRebound`): the person, `Someone` for an account whose profile is bound, or undefined. */
  private reboundSeat(seat: string, keepsSeat: (seat: string) => boolean): string | undefined {
    if (keepsSeat(seat)) return undefined;
    // Whom it was bound to before the checkpoint the port was filled from, where no record binds it now: as the memory store opened on it says it (`everBound`).
    const before = this.checkpointKept ? this.boundBefore(seat) : undefined;
    if (!this.judging.hasPersonSeats() && before === undefined) return undefined;
    const person = this.judging.personBoundTo(seat) ?? before;
    if (person !== undefined) return person;
    const [account, profile] = seat.split("~");
    const nobody = profile !== undefined ? this.judging.personBoundTo(account!) !== undefined : [...this.port.scan({ ...stringPrefixRange(["meta", "seat"], `${seat}~`), limit: 1 })].length > 0;
    return nobody ? SOMEONE.id : undefined;
  }

  /**
   * A RECORD AS A SEAT IS SERVED IT, as the memory store's seat lens serves
   * it (`seatLens`): a field that names a record the seat may not see
   * cleared, or the record withheld (undefined) where it cannot do without
   * the field; the seat a person is bound to only where it is the reader's
   * own; who made and touched it only where nothing is kept from the seat,
   * said as the person a seat is bound to; and no field its sight, or the
   * sight of a seat it is bounded by, keeps. A field the seat wrote itself
   * (`wrote`, the record's writers as the port keeps them) is served as
   * written, as the memory store serves a seat its own words (FR-55).
   */
  served(seat: Principal, given: AnyGraphNode, wrote?: KeptRecord["wrote"], over?: ServedOver, how?: ServedHow): AnyGraphNode | undefined {
    this.servable(seat);
    const writerOf = how?.writer ?? (wrote === undefined ? undefined : (field: string) => wrote[field]?.e.at(-1)?.[1] ?? undefined);
    const judging = over ? over.graph : this.judging;
    const seesNamed = over ? over.seesId : (id: string) => this.seesId(seat, id);
    // A message's asker as it is served and matched (`servedAsker`), whatever form it was kept in, as the memory store's seat lens serves it.
    const node = given.kind === MESSAGE_KIND ? askersServed(given) : given;
    const seated = seatedIn(judging as never, seat);
    const optional = this.optionalField;
    // Whose words are said back as written: never a seat bounded by another's sight, the seat every signed-out visitor shares, or the system (`seatLens`).
    const actor = writerOf === undefined || isSystem(seat) || isBounded(seat) || isSharedSeat(seat) ? undefined : actingAs(seat).id;
    let without: string[] | undefined;
    for (const field in node) {
      if (!Object.hasOwn(node, field) || field === "id" || field === "kind" || isTouchedField(field)) continue;
      if (!namesUnseen((node as Record<string, unknown>)[field], seesNamed)) continue;
      if (actor !== undefined && writerOf?.(field) === actor) continue;
      if (!optional(node.kind, field)) return undefined;
      (without ??= []).push(field);
    }
    const keepsSeat = seatsKept(seated);
    if (Object.hasOwn(node, PERSON_SEAT) && unseated(node, keepsSeat) !== node) (without ??= []).push(PERSON_SEAT);
    let out: AnyGraphNode = node;
    if (!toldTouches(over ? ({ ...(this.judged as object), graph: judging } as never) : this.judged, seated)) out = untouched(out);
    else {
      const record = out as Record<string, unknown>;
      const rebound = [CREATED_BY, UPDATED_BY].flatMap((field) => {
        const person = typeof record[field] === "string" ? this.reboundSeat(record[field] as string, keepsSeat) : undefined;
        return person === undefined || person === record[field] ? [] : [[field, person] as const];
      });
      if (rebound.length > 0) out = { ...out, ...Object.fromEntries(rebound) } as AnyGraphNode;
    }
    // What a sight keeps of a record's fields; bounded by another seat's sight, what either keeps (`keptFrom`).
    const maker = { creatorOf: over ? over.makerOf : (id: string) => this.makerOf(id) };
    const each = how?.fieldsKept === false ? [] : (isBounded(seated) ? seatsOf(seated) : [seated]).flatMap((one) => fieldsKept(this.policy, one, out, judging as never, maker, false, false, this.seesOptions()) ?? []);
    if (without || each.length > 0) out = Object.fromEntries(Object.entries(out).filter(([field]) => field === "id" || field === "kind" || (!without?.includes(field) && !each.some((keeps) => keeps(field))))) as AnyGraphNode;
    return out;
  }

  private get optionalField(): (kind: string, field: string) => boolean {
    return (this.optional ??= optionalIn(this.options.app.schema as never));
  }

  private keptShape?: KeptShape;
  /** What the kept indexes read of the declaration: which fields a record cannot do without, their choices, the people kinds (`kept.ts`). */
  /** @internal What this store's declaration names (`declarationPrint`): its kinds, their fields and relations, its host's rooms folded in. */
  get print(): string {
    return declarationPrint(this.options.app.schema as never);
  }

  /** What the words T keeps were written under (`WORDS_KEY`), as last read; null where none is kept. */
  private wordsKept?: string | null;

  /** What the kept indexes read of this store's declaration (`portShapeOf`). */
  get shape(): KeptShape {
    return (this.keptShape ??= shapeOf(this.options.app.schema, this.policy as { readonly sees?: readonly Sight[] } | undefined, (kind, field) => !this.optionalField(kind, field)));
  }

  /** What the port keeps was built further (`stepIndexRebuild`): what turns on its formats is read again. */
  formatsMoved(): void {
    this.keptAside = undefined;
    this.wordsKept = undefined;
  }

  /**
   * THE RECORDS OF A KIND A COUNT LEAVES OUT FOR A SEAT: those withheld from
   * it, whose required fields name a record it may not see, read from the
   * names index under the budget and no further. The entries past the budget
   * are left out unjudged, as many as the index's count says, so the count
   * never holds a record withheld, and is not exact. Where a record's id is
   * one a string the index does not keep may hold, the index cannot say, and
   * the caller judges each record instead (`trusted: false`).
   */
  private leftOut(seat: Principal, kind: string, budget: number): LeftOut {
    const ranges: KeyRange[] = [namesRange(kind), exactly(namesCountKey(kind)), EVERY_UNKEPT];
    const UNKEPT_READ = 64;
    const unkept = [...this.port.scan({ ...EVERY_UNKEPT, limit: UNKEPT_READ })];
    if (unkept.length === UNKEPT_READ || unkept.some(([, value]) => parsed<readonly string[]>(value).some((one) => one === "*" || one === kind))) return { ids: new Map(), unread: 0, exact: false, trusted: false, ranges };
    const total = this.number(namesCountKey(kind));
    const ids = new Map<string, string | undefined>();
    let read = 0;
    const ownWords = !isSystem(seat) && !isBounded(seat) && !isSharedSeat(seat);
    if (total > 0 && budget > 0)
      for (const [key, value] of this.port.scan({ ...namesRange(kind), limit: Math.min(budget, total) })) {
        read++;
        const naming = parsed<Naming>(value);
        if (!naming.n.some((named) => !this.seesId(seat, named))) continue;
        const id = decodeKey(key)[3] as string;
        // A record holding the seat's own words is judged as it is served (`served`).
        if (ownWords) {
          const record = this.recordOf(id);
          if (record?.wrote && this.served(seat, record.node, record.wrote) !== undefined) continue;
        }
        ids.set(id, naming.m);
      }
    const unread = Math.max(0, total - read);
    // Whether a named record is seen may turn on any kind's records: a window counted this way hears every kind's change (a record's own key is matched as a drawn record, never as a range), and so does one whose budget read none of them, since a read with more room may.
    if (total > 0) for (const one of this.options.app.schema.kinds as readonly string[]) ranges.push(exactly(layout.N.changed(one)));
    return { ids, unread, exact: unread === 0, trusted: true, ranges };
  }

  /** Every kind's last change: what a count that judged records hears, since a sight or a named record may turn on any kind. */
  private everyKindChanged(): KeyRange[] {
    return (this.options.app.schema.kinds as readonly string[]).map((one) => exactly(layout.N.changed(one)));
  }

  /** A record by id as a seat sees and is served it, or undefined where it is not kept, its sight does not reach it or it is withheld: a record it may not see and none at all answered alike. */
  shownTo(seat: Principal, id: string): AnyGraphNode | undefined {
    return this.shown(seat, this.recordOf(id));
  }

  /** The sight clock's instant now, where the app's sights read the clock and the host gave one (`PortStoreOptions.sightClock`); undefined otherwise. */
  get sightInstant(): number | undefined {
    return this.clockNow();
  }

  /** A record a seat sees and is served, as it is served it; undefined where its sight does not reach it or it is withheld. */
  private shown(seat: Principal, record: KeptRecord | undefined): AnyGraphNode | undefined {
    return record && this.seesRecord(seat, record.node) ? this.served(seat, record.node, record.wrote) : undefined;
  }

  /**
   * WHERE A SEAT'S READ OF A KIND STARTS (D3): the kind whole (K, counted
   * by N) where a sight shows the seat every record of it; what the seat
   * made (C) and what its links reach (E) where every sight that shows it
   * the kind is its own or `via` and carries nothing else; otherwise the
   * kind, each record judged, under the budget; F where every sight that
   * shows it the kind carries a `where` F leads (`leadingTest`).
   */
  leadFor(seat: Principal, kind: string): Lead {
    // Once a seat and kind until a commit binds a seat to another person (`afterCommit`).
    const asked = `${kind}\u0000${JSON.stringify(seat)}`;
    let lead = this.leads.get(asked);
    if (!lead) {
      if (this.leads.size > 10_000) this.leads.clear();
      this.leads.set(asked, (lead = this.leadAfresh(seat, kind)));
    }
    return lead;
  }

  private leadAfresh(seat: Principal, kind: string): Lead {
    if (!isSystem(seat) && this.turnedOff().has(kind)) return { by: "nothing" };
    const sights = (this.policy?.sees ?? []) as readonly Sight[];
    if (sights.length === 0) return { by: "K" };
    const seated = seatedIn(this.judging as never, seat);
    if (isSystem(seated)) return { by: "K" };
    if (isBounded(seated)) return { by: "K, judged", why: "a seat bounded by another's sight" };
    const acting = actingAs(seated);
    const granting = sights.filter((sight) => sight.kinds.includes(kind) && grantsTo(sight, acting) && admitsSeat(sight, seat));
    if (granting.length === 0) return { by: "nothing" };
    const bound = heldAsOwner(this.policy, seat, kind);
    const plain = (sight: Sight) => !SIGHT_CONDITIONS.some((condition) => condition.name !== "via-own" && condition.carried(sight));
    if (!bound && seesEveryRecord(this.judged, seated)(kind) && granting.some((sight) => !sight.own && !sight.via && plain(sight))) return { by: "K" };
    if (!bound && granting.every((sight) => (sight.own === true || sight.via !== undefined) && plain(sight))) {
      // A sight that names a relation is read as `via` alone, whatever its `own` says, as the memory store reads it (via-own.ts).
      const ownAlone = (sight: Sight) => sight.own === true && sight.via === undefined;
      const account = ownAccountOf(acting);
      if (account === undefined) return { by: "nothing" };
      const me = [...new Set([account, boundPersonOf(acting)].filter((id): id is string => id !== undefined))];
      const own = granting.some(ownAlone);
      return { by: "C and E", me, own, vias: [...new Set(granting.flatMap((sight) => (sight.via !== undefined ? [sight.via] : [])))], maker: own ? account : undefined };
    }
    // Every record a sight with a `where` shows holds one of its leading test's values: the entries of those values hold all the seat sees.
    const tests = granting.map(leadingTest);
    if (!bound && tests.every((test) => test !== undefined)) {
      const field = new Map<string, { readonly field: string; readonly value: IndexedValue }>();
      for (const test of tests) for (const value of test!.values) field.set(JSON.stringify([test!.field, keyed(value)]), { field: test!.field, value });
      return { by: "F", field: [...field.values()], counted: granting.every(onlyWhere) && new Set(tests.map((test) => test!.field)).size === 1 };
    }
    return { by: "K, judged", why: "a sight with a condition no index leads yet" };
  }

  /** The K key of a record of a kind: what every cursor of a list is, whichever index led. */
  private kindKey(kind: string, record: KeptRecord): Key {
    return layout.K.entry(kind, record.rank, record.node.id);
  }

  /**
   * A SEAT'S LIST PAGE OF A KIND (D3, D5): the first `limit` records it
   * sees past `after`, in rank order, as it is served them, with the count
   * of all it sees and the seq it is as of.
   */
  listPage(seat: Principal, ask: SeatPageAsk): SeatPage {
    this.holdReads(seat);
    return this.read(seat, ask).page;
  }

  /**
   * A SEAT'S PAGE OF A KIND'S LIST IN ITS DECLARED ORDER AND GROUPS
   * (`arranged-page.ts`): every record of the kind the seat is served, read
   * through its own sight-led read under the budget, arranged as the memory
   * store's list page arranges it, and the page past where the last one
   * ended cut from that. A cursor is a key in the kind's K range: the K key
   * of the record a page ended on and the place it stood (its group and what
   * it sorted by), so the next page goes on from that place however the
   * record moved since. Its ranges are the read's and the kind's, and a
   * commit that changes the kind, or a day turning, reads it again (`step`).
   * The records one seat is served of a kind are read once a head and an
   * instant, for every page and window of its list.
   */
  private readArranged(seat: Principal, ask: SeatPageAsk): Read {
    const { kind } = ask;
    if (ask.arrangement !== "declared") throw new TypeError(`A list is arranged as its app declares it ("declared"), or in rank order; not ${JSON.stringify(ask.arrangement)}.`);
    const kindRange = layout.K.ofKind(kind);
    const afterKey = ask.after ? cursorKey(ask.after, kindRange) : undefined;
    const asOf = this.head;
    /*
     * Every record the seat is served, up to the budget of them: a read cut
     * by its budget of rows judged is read on from where it stopped, so
     * which records are arranged turns on the records the seat is served,
     * not on how many it is not that come first. Past `ARRANGED_READS`
     * budgets of rows the list is arranged within what was read.
     */
    const instant = this.wallNow();
    if (this.arrangedReads?.head !== asOf || this.arrangedReads.instant !== instant || this.arrangedReads.held.size >= 256) this.arrangedReads = { head: asOf, instant, held: new Map() };
    const served = memoOf(this.arrangedReads.held, JSON.stringify([seat, kind, this.budget]), () => {
      let whole = this.read(seat, { kind, limit: this.budget });
      const items = [...whole.page.items];
      const ranges = [...whole.ranges, ...(whole.counted ?? [])];
      for (let reads = 1; whole.page.cursor && items.length < this.budget && reads < ARRANGED_READS; reads++) {
        whole = this.read(seat, { kind, limit: this.budget - items.length, after: whole.page.cursor });
        items.push(...whole.page.items);
        ranges.push(...whole.ranges, ...(whole.counted ?? []));
      }
      const records = this.load(items.map((node) => node.id));
      const shown = items.flatMap((node, at) => (records[at] ? [{ node, key: this.kindKey(kind, records[at]!) }] : []));
      return { shown, ranges, led: whole.page.led, cut: whole.page.cursor !== undefined || whole.page.partly === true };
    });
    const zone = dayZoneOf(this.options);
    const today = isoToday(zone, instant);
    // A kind the seat sees none of is answered as a kind the app does not declare: nothing of its list's declaration is said.
    const declared = served.led === "nothing" ? undefined : declaredListOf(this.options.app.viewItems, kind);
    const page = arrangedPage({
      schema: this.options.app.schema,
      kind,
      list: declared,
      shown: served.shown,
      cut: served.cut,
      limit: ask.limit,
      ...(afterKey ? { after: afterKey } : {}),
      today,
      ...(zone !== undefined ? { timeZone: zone } : {}),
      touched: toldTouches(this.judged, seat),
      asOf,
    });
    const moved = ask.after && this.movedSince(kind, ask.after.asOf) ? { moved: true } : {};
    const ranges = served.ranges;
    return {
      day: today,
      page: {
        kind,
        items: page.items.map((one) => one.node),
        ...(page.cursor ? { cursor: cursorAfter(page.cursor, asOf) } : {}),
        count: page.count,
        asOf,
        ...moved,
        ...(page.count.exact ? {} : { partly: true }),
        led: served.led,
        arranged: "declared",
        ...(page.lost ? { lost: true as const } : {}),
        ...(page.groups ? { groups: page.groups } : {}),
        ...(page.unsorted ? { unsorted: true as const } : {}),
        ...(page.ungrouped ? { ungrouped: true as const } : {}),
      },
      ranges: [...ranges, kindRange],
    };
  }

  /** How many records of a kind a seat sees (D3): exact, or at least n where the read was cut. */
  countSeen(seat: Principal, kind: string): Count {
    this.holdReads(seat);
    return this.read(seat, { kind, limit: 0 }).page.count;
  }

  /** A seat's page and count; `pageOnly`, the page alone, for a page placed again that reads on past its end (its count is not read, and says nothing). */
  private read(seat: Principal, ask: SeatPageAsk, pageOnly = false): Read {
    this.servable(seat);
    if (ask.arrangement !== undefined) return this.readArranged(seat, ask);
    const { kind } = ask;
    const limit = Math.max(0, Math.floor(ask.limit));
    const asOf = this.head;
    const kindRange = layout.K.ofKind(kind);
    const afterKey = ask.after ? cursorKey(ask.after, kindRange) : undefined;
    const moved = ask.after && this.movedSince(kind, ask.after.asOf) ? { moved: true } : {};
    const lead = this.leadFor(seat, kind);
    const done = (items: readonly Shown[], more: boolean, count: Count, ranges: KeyRange[], partly = false, cursorAt?: Key): { page: SeatPage; ranges: readonly KeyRange[] } => {
      const last = cursorAt ?? (items.at(-1) ? this.kindKey(kind, items.at(-1)!.record) : undefined);
      return {
        page: {
          kind,
          items: items.map((one) => one.node),
          ...(more && last ? { cursor: cursorAfter(last, asOf) } : {}),
          count,
          asOf,
          ...moved,
          ...(partly ? { partly: true } : {}),
          led: lead.by,
        },
        ranges,
      };
    };
    if (lead.by === "nothing") return done([], false, { count: 0, exact: true, asOf }, []);

    if (lead.by === "K") {
      this.seam("list-page");
      const from = afterKey ? past(afterKey) : kindRange.from;
      // A record withheld from the seat (a field it cannot do without names what it may not see) is passed over: the page reads on until it holds `limit`.
      const found: Shown[] = [];
      let more = false;
      let at = from;
      reading: while (true) {
        const keys = [...this.port.scan({ from: at, to: kindRange.to, limit: limit + 1 })];
        if (keys.length === 0) break;
        const records = this.load(keys.map(([key]) => decodeKey(key)[3] as string));
        for (let i = 0; i < keys.length; i++) {
          const record = records[i];
          const node = record && this.served(seat, record.node, record.wrote);
          if (!record || !node) continue;
          if (found.length === limit) {
            more = true;
            break reading;
          }
          found.push({ record, node });
        }
        if (keys.length <= limit) break;
        at = past(keys.at(-1)![0]);
      }
      const to = more && found.length > 0 ? past(this.kindKey(kind, found.at(-1)!.record)) : kindRange.to;
      const keys = found.map((one) => this.kindKey(kind, one.record));
      if (pageOnly) return { ...done(found, more, { count: 0, exact: false, asOf }, [{ from, to }]), entries: { lead, ranges: [{ from, to }], spent: 0, keys } };
      const out = this.leftOut(seat, kind, this.budget);
      if (!out.trusted) return done(found, more, this.countJudged(seat, kind), [{ from, to }, kindRange, ...out.ranges, ...this.everyKindChanged()]);
      return { ...done(found, more, { count: Math.max(0, this.number(layout.N.kind(kind)) - out.ids.size - out.unread), exact: out.exact, asOf }, [{ from, to }, ...out.ranges]), counted: [exactly(layout.N.kind(kind))], entries: { lead, ranges: [{ from, to }], spent: 0, keys } };
    }

    if (lead.by === "C and E") return this.readOwn(seat, ask, lead, afterKey, done);
    if (lead.by === "F") return this.readField(seat, ask, lead, afterKey, done, pageOnly);

    // The kind, each record judged by the seat's sight, under the budget.
    this.seam("list-page, judged");
    const from = afterKey ? past(afterKey) : kindRange.from;
    const found: Shown[] = [];
    let spent = 0;
    let more = false;
    let cut = false;
    let at = from;
    let lastRead: Key | undefined;
    scanning: while (true) {
      const keys = [...this.port.scan({ from: at, to: kindRange.to, limit: 256 })];
      if (keys.length === 0) break;
      const records = this.load(keys.map(([key]) => decodeKey(key)[3] as string));
      for (let i = 0; i < keys.length; i++) {
        if (spent >= this.budget) {
          cut = true;
          break scanning;
        }
        spent++;
        lastRead = keys[i]![0];
        const record = records[i];
        const node = this.shown(seat, record);
        if (!record || !node) continue;
        if (found.length === limit) {
          more = true;
          break scanning;
        }
        found.push({ record, node });
      }
      at = past(keys.at(-1)![0]);
    }
    const count = this.countJudged(seat, kind);
    // Cut by the budget, the page goes on from the last record read, not the last one found, so a run of records the seat does not see longer than the budget is passed.
    const lastFound = found.at(-1);
    const cursorAt = cut ? (lastRead ?? (afterKey ? afterKey : undefined)) : lastFound ? this.kindKey(kind, lastFound.record) : undefined;
    const to = more && lastFound ? past(this.kindKey(kind, lastFound.record)) : cut && lastRead ? past(lastRead) : kindRange.to;
    // The count read every record of the kind, and a sight with a condition may read another kind's records: every kind's last change reaches it.
    const changes = (this.options.app.schema.kinds as readonly string[]).map((one) => exactly(layout.N.changed(one)));
    return done(found, more || (cut && cursorAt !== undefined), count, [{ from, to }, ...changes], cut, cursorAt);
  }

  /** A kind counted record by record as the seat is served it, under the budget: exact when it finished inside it. */
  private countJudged(seat: Principal, kind: string): Count {
    this.seam("count, judged");
    const range = layout.K.ofKind(kind);
    let count = 0;
    let spent = 0;
    let at = range.from;
    while (true) {
      const keys = [...this.port.scan({ from: at, to: range.to, limit: 256 })];
      if (keys.length === 0) return { count, exact: true, asOf: this.head };
      const records = this.load(keys.map(([key]) => decodeKey(key)[3] as string));
      for (const record of records) {
        if (spent >= this.budget) return { count, exact: false, asOf: this.head };
        spent++;
        if (this.shown(seat, record)) count++;
      }
      at = past(keys.at(-1)![0]);
    }
  }

  /**
   * WHAT THE SEAT MADE (C) AND WHAT ITS LINKS REACH (E), merged in rank
   * order and deduped (D3), each read from the cursor: C by rank, and the
   * links of the seat's own record by the rank of the record at their far
   * end (`layout.E.far`), which a people kind's records keep. Every record C
   * names is the seat's own, which an `own` sight that carries nothing else
   * shows; a record a plain `own` or `via` sight reaches through the seat's
   * own links is one it shows; each is served as the page takes it. The rows
   * a page reads are held to the budget, and a page cut there is `partly`.
   *
   * The count, for an `own` sight over one record of the seat's: C's count,
   * and the live records its links reach that the seat did not make, each
   * read as a kept count, less what is withheld (`leftOut`). Otherwise each
   * record of the streams is read and judged, under the budget.
   */
  private readOwn(
    seat: Principal,
    ask: SeatPageAsk,
    lead: Extract<Lead, { by: "C and E" }>,
    afterKey: Key | undefined,
    done: (items: readonly Shown[], more: boolean, count: Count, ranges: KeyRange[], partly?: boolean, cursorAt?: Key) => { page: SeatPage; ranges: readonly KeyRange[] },
  ): { page: SeatPage; ranges: readonly KeyRange[] } {
    // A link reaches the seat only through its record as it stands: one set aside, or not there, joins it to nothing (the memory store's `out` and `in` pass it over).
    const mine = lead.me.flatMap((me) => {
      const record = this.recordOf(me);
      return record !== undefined && !isArchived(record.node) ? [record] : [];
    });
    if (!mine.every((record) => this.shape.people(record.node.kind)) || !this.keepsFarEnds()) return this.readOwnByLinks(seat, ask, lead, afterKey, done);
    this.seam("list-page, own");
    const { kind } = ask;
    const limit = Math.max(0, Math.floor(ask.limit));
    const ranges: KeyRange[] = [];
    // Who the seat is: its account's and its person's records, and its binding, which a window reads again when they change.
    ranges.push(seatRange(actingAs(seatedIn(this.judging as never, seat)).id ?? ""));
    const after = afterKey ? (decodeKey(afterKey) as [string, string, string, string]) : undefined;
    const streams = this.ownStreams(lead, kind, mine, after);
    let spent = 0;
    const budget = this.budget;
    const merged = merging(streams, () => budget - spent, () => spent++);
    const found: Shown[] = [];
    let more = false;
    let lastRead: Key | undefined;
    for (let next = merged.next(); next !== undefined; next = merged.next()) {
      lastRead = next.key;
      const node = this.ownShown(seat, kind, next);
      if (!node) continue;
      if (found.length === limit) {
        more = true;
        break;
      }
      found.push(node);
    }
    const cut = !more && merged.starved;
    for (const stream of streams) if (stream.range) ranges.push(stream.range);
    if (lead.maker !== undefined) ranges.push(exactly(layout.C.count(lead.maker, kind)));
    // The count: from kept counts where one of the seat's records at most reaches the kind, by every link (`own`) or by one relation (`via`); two that both reach it may reach the same record, and no count holds what they share (D3).
    let count: Count | undefined;
    const via = !lead.own && lead.vias.length === 1 ? lead.vias[0]! : undefined;
    if ((lead.own && lead.maker !== undefined) || via !== undefined) {
      const reachKey = (record: KeptRecord): Key => (via !== undefined ? layout.E.farRelationCount(record.node.id, kind, via) : layout.E.farCount(record.node.id, kind));
      for (const record of mine) ranges.push(exactly(reachKey(record)));
      const reaching = mine.filter((record) => this.number(reachKey(record)) > 0);
      if (reaching.length <= 1) {
        const out = this.leftOut(seat, kind, Math.max(0, budget - spent));
        if (out.trusted) {
          ranges.push(...out.ranges);
          count = via !== undefined ? this.viaCounted(kind, via, reaching[0], out) : this.ownCounted(seat, kind, lead.maker!, reaching[0], mine, out, ranges);
        }
      }
    }
    if (!count) {
      count = this.ownCountedByReading(seat, kind, lead, mine);
      ranges.push(...this.everyKindChanged());
    }
    // A writer that read before the far ends were built again may have put E's format back while this read: then read from the links.
    if (!this.keepsFarEnds()) return this.readOwnByLinks(seat, ask, lead, afterKey, done);
    return done(found, more || (cut && (lastRead ?? afterKey) !== undefined), count, ranges, cut, cut ? (lastRead ?? afterKey) : undefined);
  }

  /** The streams an `own` or `via` read merges, from past the cursor's rank and id: what the seat made, its own record, and its records' links by their far ends. */
  private ownStreams(lead: Extract<Lead, { by: "C and E" }>, kind: string, mine: readonly KeptRecord[], after: readonly [string, string, string, string] | undefined): Stream[] {
    const streams: Stream[] = [];
    const pastCursor = (key: Key): boolean => !after || compareKeys(key, layout.K.entry(kind, after[2], after[3])) > 0;
    if (lead.maker !== undefined) {
      const range = layout.C.of(lead.maker, kind);
      const from = after ? past(layout.C.entry(lead.maker, kind, after[2], after[3])) : range.from;
      streams.push(this.stream(kind, { from, to: range.to }, (tuple) => ({ rank: tuple[3] as string, id: tuple[4] as string, by: "made" })));
    }
    if (lead.own) {
      const own = mine.filter((record) => record.node.kind === kind).map((record) => ({ rank: record.rank, id: record.node.id, by: "self" as const, key: layout.K.entry(kind, record.rank, record.node.id) }));
      streams.push(fixedStream(own.filter((one) => pastCursor(one.key)).sort((a, b) => compareKeys(a.key, b.key))));
    }
    for (const record of mine) {
      const range = layout.E.farOfKind(record.node.id, kind);
      const from = after ? layout.E.farRecord(record.node.id, kind, after[2], after[3]).to : range.from;
      streams.push(this.stream(kind, { from, to: range.to }, (tuple) => (lead.own || lead.vias.includes(tuple[5] as string) ? { rank: tuple[3] as string, id: tuple[4] as string, by: "linked" } : undefined)));
    }
    return streams;
  }

  /** A stream over a range of the port, read in chunks as the merge asks, each key turned into a record of the kind (or passed over). */
  private stream(kind: string, range: KeyRange, pick: (tuple: readonly unknown[]) => { readonly rank: string; readonly id: string; readonly by: Candidate["by"] } | undefined, most = 64): Stream {
    let at = range.from;
    let ended = false;
    const buffer: Candidate[] = [];
    return {
      range,
      ended: () => ended && buffer.length === 0,
      peek: () => buffer[0],
      shift: () => void buffer.shift(),
      fill: (mayRead, read) => {
        while (buffer.length === 0 && !ended) {
          const room = mayRead();
          if (room <= 0) return false;
          const chunk = Math.min(most, room);
          const keys = [...this.port.scan({ from: at, to: range.to, limit: chunk })];
          if (keys.length < chunk) ended = true;
          if (keys.length > 0) at = past(keys.at(-1)![0]);
          for (const [key] of keys) {
            read();
            const one = pick(decodeKey(key));
            if (one) buffer.push({ ...one, key: layout.K.entry(kind, one.rank, one.id) });
          }
        }
        return true;
      },
    };
  }

  /** A record a stream named, as the seat is served it on its list: undefined where it is not there, set aside, of another kind, or withheld. */
  private ownShown(seat: Principal, kind: string, candidate: Candidate): Shown | undefined {
    const record = this.recordOf(candidate.id);
    if (!record || isArchived(record.node) || record.node.kind !== kind || record.rank !== candidate.rank) return undefined;
    // The seat's own record, and a record F names, is judged by its sight; what it made and what its links reach is what its `own` and `via` sight show.
    const node = candidate.by === "self" || candidate.by === "field" ? this.shown(seat, record) : this.served(seat, record.node, record.wrote);
    return node ? { record, node } : undefined;
  }

  /**
   * AN `own` SEAT'S COUNT FROM KEPT COUNTS: what it made (C's count), and
   * the live records the one of its records that reaches the kind links to
   * that it did not make (that record's count by far ends, less the part it
   * made), each of its own records that is of the kind and shown and neither
   * made nor reached, less what is withheld from it.
   */
  private ownCounted(seat: Principal, kind: string, maker: string, me: KeptRecord | undefined, selves: readonly KeptRecord[], out: LeftOut, ranges: KeyRange[]): Count {
    let count = this.number(layout.C.count(maker, kind));
    const linked = (record: KeptRecord): boolean => me !== undefined && [...this.port.scan({ ...layout.E.farRecord(me.node.id, kind, record.rank, record.node.id), limit: 1 })].length > 0;
    if (me) {
      count += this.number(layout.E.farCount(me.node.id, kind)) - this.number(layout.E.farMadeCount(me.node.id, kind, maker));
      ranges.push(exactly(layout.E.farCount(me.node.id, kind)), exactly(layout.E.farMadeCount(me.node.id, kind, maker)));
    }
    for (const self of selves) if (self.node.kind === kind && this.makerOf(self.node.id) !== maker && !linked(self) && this.shown(seat, self)) count++;
    for (const [id, madeBy] of out.ids) {
      if (madeBy === maker) {
        count--;
        continue;
      }
      const record = this.recordOf(id);
      if (record && linked(record)) count--;
    }
    return { count: Math.max(0, count - out.unread), exact: out.exact, asOf: this.head };
  }

  /**
   * A `via` SEAT'S COUNT FROM KEPT COUNTS: the live records of the kind its
   * one relation joins to the one of its records that reaches the kind, less
   * what is withheld from it.
   */
  private viaCounted(kind: string, via: string, me: KeptRecord | undefined, out: LeftOut): Count {
    if (!me) return { count: 0, exact: true, asOf: this.head };
    let count = this.number(layout.E.farRelationCount(me.node.id, kind, via));
    for (const id of out.ids.keys()) {
      const record = this.recordOf(id);
      if (!record || isArchived(record.node) || record.node.kind !== kind) continue;
      if ([...this.port.scan({ ...layout.E.farRecord(me.node.id, kind, record.rank, record.node.id), limit: Number.MAX_SAFE_INTEGER })].some(([key]) => decodeKey(key)[5] === via)) count--;
    }
    return { count: Math.max(0, count - out.unread), exact: out.exact, asOf: this.head };
  }

  /** A count of what the streams reach, each record read and judged as the page judges it, under the budget: exact when it finished inside it. */
  private ownCountedByReading(seat: Principal, kind: string, lead: Extract<Lead, { by: "C and E" }>, mine: readonly KeptRecord[]): Count {
    this.seam("count, own");
    let spent = 0;
    const merged = merging(this.ownStreams(lead, kind, mine, undefined), () => this.budget - spent, () => spent++);
    let count = 0;
    for (let next = merged.next(); next !== undefined; next = merged.next()) if (this.ownShown(seat, kind, next)) count++;
    return { count, exact: !merged.starved, asOf: this.head };
  }

  /**
   * A SEAT WHOSE SIGHT IS A `where` (D3): the F entries of each value its
   * sights may show, merged in rank order and deduped, each read from the
   * cursor, every record judged by the seat's whole sight and served as the
   * page takes it. The rows a page reads are held to the budget, and a page
   * cut there is `partly`.
   *
   * The count, where each sight is one `where` test on one field and
   * nothing else (`counted`): F's count of each value, less what is withheld
   * of them (`leftOut`). Otherwise each record of the entries is read and
   * judged, under the budget.
   */
  private readField(
    seat: Principal,
    ask: SeatPageAsk,
    lead: Extract<Lead, { by: "F" }>,
    afterKey: Key | undefined,
    done: (items: readonly Shown[], more: boolean, count: Count, ranges: KeyRange[], partly?: boolean, cursorAt?: Key) => { page: SeatPage; ranges: readonly KeyRange[] },
    pageOnly = false,
  ): Read {
    this.seam("list-page, F");
    const { kind } = ask;
    const limit = Math.max(0, Math.floor(ask.limit));
    const after = afterKey ? (decodeKey(afterKey) as [string, string, string, string]) : undefined;
    const ranges: KeyRange[] = [];
    // A page reads each value's entries a page and one at a time: one value most often fills it.
    const streams = this.fieldStreams(lead, kind, after, Math.max(1, Math.min(64, limit + 1)));
    let spent = 0;
    const budget = this.budget;
    const merged = merging(streams, () => budget - spent, () => spent++);
    const found: Shown[] = [];
    let more = false;
    let lastRead: Key | undefined;
    // A read of the count alone reads no page.
    if (limit > 0)
      for (let next = merged.next(); next !== undefined; next = merged.next()) {
        lastRead = next.key;
        const node = this.ownShown(seat, kind, next);
        if (!node) continue;
        if (found.length === limit) {
          more = true;
          break;
        }
        found.push(node);
      }
    const cut = !more && merged.starved;
    // Each value's entries from the cursor to where the page ended: a write past the last record it holds changes no record on it, only its count.
    const ended = more ? this.kindKey(kind, found.at(-1)!.record) : cut ? lastRead : undefined;
    const end = ended ? (decodeKey(ended) as [string, string, string, string]) : undefined;
    streams.forEach((stream, at) => {
      if (!stream.range) return;
      const { field, value } = lead.field[at]!;
      ranges.push({ from: stream.range.from, to: end ? past(layout.F.entry(kind, field, value, end[2], end[3])) : stream.range.to });
    });
    const keys = found.map((one) => this.kindKey(kind, one.record));
    if (pageOnly) return { ...done(found, more || (cut && (lastRead ?? afterKey) !== undefined), { count: 0, exact: false, asOf: this.head }, ranges, cut, cut ? (lastRead ?? afterKey) : undefined), ...(lead.counted && !cut ? { entries: { lead, ranges: [...ranges], spent, keys } } : {}) };
    const counted: KeyRange[] = [];
    let count: Count | undefined;
    if (lead.counted) {
      const out = this.leftOut(seat, kind, Math.max(0, budget - spent));
      if (out.trusted) {
        ranges.push(...out.ranges);
        let n = 0;
        for (const { field, value } of lead.field) {
          n += this.number(layout.F.count(kind, field, value));
          counted.push(exactly(layout.F.count(kind, field, value)));
        }
        // What is withheld of them: each record the names index says is, where it holds one of the values.
        const held = new Set(lead.field.map(({ value }) => keyed(value)));
        for (const id of out.ids.keys()) {
          const record = this.recordOf(id);
          if (!record || isArchived(record.node) || record.node.kind !== kind) continue;
          const value = indexedPart((record.node as Record<string, unknown>)[lead.field[0]!.field]);
          if (Object.hasOwn(record.node, lead.field[0]!.field) && value !== undefined && held.has(keyed(value))) n--;
        }
        count = { count: Math.max(0, n - out.unread), exact: out.exact, asOf: this.head };
      }
    }
    const kept = count !== undefined;
    if (!count) {
      this.seam("count, F");
      let read = 0;
      const all = merging(this.fieldStreams(lead, kind, undefined), () => budget - read, () => read++);
      let n = 0;
      for (let next = all.next(); next !== undefined; next = all.next()) if (this.ownShown(seat, kind, next)) n++;
      count = { count: n, exact: !all.starved, asOf: this.head };
      for (const stream of this.fieldStreams(lead, kind, undefined)) if (stream.range) ranges.push(stream.range);
    }
    // A sight with a condition beyond its one `where` may read another kind's records, and so may a count that judged what a page withholds: every kind's last change reaches it.
    if (!lead.counted || !kept) ranges.push(...this.everyKindChanged());
    // Counted from F and read inside the budget: the page is its entries' first records the seat is shown, which the records a commit writes place again.
    const entries: Entries | undefined = kept && !cut ? { lead, ranges: ranges.slice(0, streams.length), spent, keys } : undefined;
    return { ...done(found, more || (cut && (lastRead ?? afterKey) !== undefined), count, ranges, cut, cut ? (lastRead ?? afterKey) : undefined), counted, ...(entries ? { entries } : {}) };
  }

  /** The F entries of each value a `where` lead reads, from past the cursor's rank and id. */
  private fieldStreams(lead: Extract<Lead, { by: "F" }>, kind: string, after: readonly [string, string, string, string] | undefined, most = 64): Stream[] {
    return lead.field.map(({ field, value }) => {
      const range = layout.F.ofValue(kind, field, value);
      const from = after ? past(layout.F.entry(kind, field, value, after[2], after[3])) : range.from;
      return this.stream(kind, { from, to: range.to }, (tuple) => ({ rank: tuple[4] as string, id: tuple[5] as string, by: "field" }), most);
    });
  }

  /**
   * WHAT THE SEAT MADE (C) AND WHAT ITS LINKS REACH (E), FROM EVERY LINK:
   * for a seat whose own record is not a people kind's, which keeps no
   * links in the order of their far ends. Merged in rank order and deduped
   * (D3). The count is C's own count and the records E reaches that the
   * seat did not make: exact when E was read inside the budget.
   */
  private readOwnByLinks(
    seat: Principal,
    ask: SeatPageAsk,
    lead: Extract<Lead, { by: "C and E" }>,
    afterKey: Key | undefined,
    done: (items: readonly Shown[], more: boolean, count: Count, ranges: KeyRange[], partly?: boolean) => { page: SeatPage; ranges: readonly KeyRange[] },
  ): { page: SeatPage; ranges: readonly KeyRange[] } {
    this.seam("list-page, own");
    const { kind } = ask;
    const limit = Math.max(0, Math.floor(ask.limit));
    const asOf = this.head;
    const ranges: KeyRange[] = [];
    // E: every link of the seat's record (own) or of its `via` relations, each end of the kind judged.
    const reached = new Map<string, Shown>();
    let spent = 0;
    let cut = false;
    const streams: KeyRange[] = [];
    // Who the seat is: its account's and its person's records, and its binding, which a window reads again when they change.
    ranges.push(seatRange(actingAs(seatedIn(this.judging as never, seat)).id ?? ""));
    // A link reaches the seat only through its record as it stands: one set aside, or not there, joins it to nothing (the memory store's `out` and `in` pass it over).
    const live = lead.me.filter((me) => {
      const record = this.recordOf(me);
      return record !== undefined && !isArchived(record.node);
    });
    for (const me of live) {
      if (lead.own) streams.push(layout.E.ofRecord(me));
      else for (const relation of lead.vias) streams.push(layout.E.of(me, relation, "in"), layout.E.of(me, relation, "out"));
    }
    reading: for (const range of streams) {
      ranges.push(range);
      const others: string[] = [];
      for (const [key] of this.port.scan({ ...range, limit: Number.MAX_SAFE_INTEGER })) {
        if (spent >= this.budget) {
          cut = true;
          break;
        }
        spent++;
        others.push(decodeKey(key)[5] as string);
      }
      const records = this.load(others);
      // A record a plain `own` or `via` sight reaches through the seat's own links is one it shows: the stream is the judgment, and only a record set aside is left out.
      // Served only once on the page: what the stream reaches is counted by who it is, as the kind's own count is.
      for (const record of records) if (record && record.node.kind === kind && !reached.has(record.node.id) && !isArchived(record.node)) reached.set(record.node.id, { record, node: record.node });
      if (cut) break reading;
    }
    // The seat's own record, where it is of the kind.
    if (lead.own) for (const me of lead.me) {
      const record = this.recordOf(me);
      const node = record && record.node.kind === kind ? this.shown(seat, record) : undefined;
      if (record && node) reached.set(me, { record, node });
    }
    const made = (id: string) => lead.maker !== undefined && this.makerOf(id) === lead.maker;
    const fromE = [...reached.values()].sort((a, b) => compareKeys(this.kindKey(kind, a.record), this.kindKey(kind, b.record)));
    // Left out of the count: what is withheld from the seat, among what it made and what its links reach.
    const out = this.leftOut(seat, kind, Math.max(0, this.budget - spent));
    ranges.push(...out.ranges);
    const madeLeftOut = lead.maker === undefined ? 0 : [...out.ids.values()].filter((maker) => maker === lead.maker).length;
    let count: Count;
    if (!out.trusted) {
      count = this.countJudged(seat, kind);
      ranges.push(layout.K.ofKind(kind), ...this.everyKindChanged());
    } else
      count = {
        count: Math.max(0, (lead.maker !== undefined ? this.number(layout.C.count(lead.maker, kind)) - madeLeftOut : 0) + fromE.filter((one) => !made(one.record.node.id) && !out.ids.has(one.record.node.id)).length - out.unread),
        exact: !cut && out.exact,
        asOf,
      };
    // C from the cursor, merged with E past it, in rank order.
    const found: Shown[] = [];
    let more = false;
    const eAfter = fromE.filter((one) => !afterKey || compareKeys(this.kindKey(kind, one.record), afterKey) > 0);
    let e = 0;
    const cRange = lead.maker !== undefined ? layout.C.of(lead.maker, kind) : undefined;
    let cAt = cRange ? (afterKey ? past(layout.C.entry(lead.maker!, kind, decodeKey(afterKey)[2] as string, decodeKey(afterKey)[3] as string)) : cRange.from) : undefined;
    let cBuffer: Shown[] = [];
    const cFrom = cAt;
    const nextC = (): Shown | undefined => {
      if (!cRange || !cAt) return undefined;
      if (cBuffer.length === 0) {
        const keys = [...this.port.scan({ from: cAt, to: cRange.to, limit: Math.max(16, limit + 1) })];
        if (keys.length === 0) {
          cAt = undefined;
          return undefined;
        }
        cAt = past(keys.at(-1)![0]);
        cBuffer = this.load(keys.map(([key]) => decodeKey(key)[4] as string)).flatMap((record) => (record ? [{ record, node: record.node }] : []));
        if (cBuffer.length === 0) return nextC();
      }
      return cBuffer.shift();
    };
    let c = nextC();
    while (c || e < eAfter.length) {
      const fromC = c && (e >= eAfter.length || compareKeys(this.kindKey(kind, c.record), this.kindKey(kind, eAfter[e]!.record)) <= 0);
      const next = fromC ? c! : eAfter[e]!;
      if (fromC) {
        if (e < eAfter.length && eAfter[e]!.record.node.id === c!.record.node.id) e++;
        c = nextC();
      } else e++;
      // Served as the page takes it: one withheld from the seat is passed over.
      const node = this.served(seat, next.record.node, next.record.wrote);
      if (!node) continue;
      if (found.length === limit) {
        more = true;
        break;
      }
      found.push({ record: next.record, node });
    }
    if (lead.maker !== undefined) ranges.push(exactly(layout.C.count(lead.maker, kind)));
    if (cRange && cFrom) {
      const lastC = found.filter((one) => made(one.record.node.id)).at(-1);
      ranges.push({ from: cFrom, to: more && lastC ? past(layout.C.entry(lead.maker!, kind, lastC.record.rank, lastC.record.node.id)) : cRange.to });
    }
    return done(found, more, count, ranges, cut);
  }

  // --------------------------------------------------------------- acts

  /** One act, committed as a group of one. */
  apply(act: PortAct, by: { readonly author: Principal }): PortActResult {
    return this.commit([{ act, author: by.author }])[0]!;
  }

  /**
   * ACTS THAT ARRIVE TOGETHER (D4): applied in order, seats in turns, each on
   * its working set, and committed in one batch held to the head; one act
   * refused refuses only itself, and each is answered after its group commits.
   * A group holds at most `mostInAGroup` acts; the rest commit in the next.
   */
  commit(asked: readonly PortActAsked[]): PortActResult[] {
    this.holdWrites(asked[0]?.author);
    // Each one act alone: several acts as one gesture are `applyAll`'s.
    return this.committed(asked.map(({ act, author }) => ({ act, author })));
  }

  /**
   * SEVERAL ACTS AS ONE GESTURE, as `Store.applyAll` applies them: one
   * batch, one undo unit, committed as a group of one; one of them refused
   * refuses them all, and nothing changes.
   */
  applyAll(acts: readonly PortAct[], by: PortGestureOptions): PortActResult {
    this.holdWrites(by.author);
    const named = this.batchNamedFree(by.batch);
    if (named) return { ok: false, error: named };
    if (acts.length === 0) {
      // Nothing asked is still asked by its seat: judged as any gesture is before it runs.
      try {
        this.servable(by.author);
        if (isBounded(by.author)) throw new PermissionDeniedError(boundedRefusal("apply"));
      } catch (error) {
        return { ok: false, error: error as Error };
      }
      return { ok: true, ops: [], seq: this.head };
    }
    return this.committed([{ act: acts[0]!, also: acts.slice(1), author: by.author, ...(by.at !== undefined && Number.isFinite(by.at) ? { at: by.at } : {}), ...(by.batch !== undefined ? { batch: by.batch } : {}), ...(by.via !== undefined ? { via: by.via } : {}) }])[0]!;
  }

  /**
   * A BATCH AN ASKER NAMED, as the port keeps it: who made it and the ops
   * of it the log still keeps; nothing where no gesture was made under that
   * name. How a host answers a gesture sent again after its answer was lost
   * with what it made the first time, and refuses one that names somebody
   * else's batch, before anything is run.
   */
  namedBatch(batch: string): NamedBatch | undefined {
    if (typeof batch !== "string" || batch.length === 0 || batch.length > MOST_NAMED_BATCH) return undefined;
    const kept = this.port.get([namedBatchKey(batch)])[0];
    if (kept === undefined) return undefined;
    const { a: author, f: from, t: to } = parsed<{ readonly a: Operation["author"]; readonly f: number; readonly t: number }>(kept);
    const start = Math.max(from, this.horizon);
    const ops = start > to ? [] : [...this.port.scan({ ...layout.log.between(start, to + 1), limit: to + 1 - start })].map(([, value]) => parsed<Operation>(value)).filter((op) => op.batch === batch);
    return { author, ops };
  }

  /** Why a gesture may not land in the batch it names: a name the port does not keep, or one a gesture was made under already. */
  private batchNamedFree(batch: string | undefined): Error | undefined {
    if (batch === undefined) return undefined;
    if (typeof batch !== "string" || batch.length === 0 || batch.length > MOST_NAMED_BATCH) return new BatchNamedRefused(`A batch a change names is a string of 1 to ${MOST_NAMED_BATCH} characters.`);
    if (this.port.get([namedBatchKey(batch)])[0] !== undefined) return new BatchNamedRefused("That batch was made already: a change sent again is answered with what it made (namedBatch), and a new one names a batch of its own.");
    return undefined;
  }

  /**
   * WHICH ACTS A SEAT MAY RUN, THROUGH THE PORT (Graview HQ
   * feature:f-page-opens-on-windows, piece 3): each ask answered as
   * `mayRun` (`@graview/core/seat`) answers it on the memory store, on the
   * working set `apply` would run the act on, read past it as `apply`
   * reads, and nothing written. What the page offers is what this answers,
   * so an act it offers is not then refused for what it was asked of: a
   * record the seat may not see is answered as one that does not exist,
   * and an act that would read past its working set is answered refused,
   * as it would be. `asOf` is the head it was judged at: the page asks
   * again once a record it holds changes, and an act asked with it as
   * `ifUnchangedSince` is refused as a change since rather than run on
   * what the seat was not shown.
   */
  mayRun(seat: Principal, asks: readonly MayRunAsk[]): PortMayRun {
    this.holdReads(seat);
    const asOf = this.head;
    // Writes held by a change to the app: each act is refused as `apply` would refuse it now.
    let held: unknown;
    try {
      this.holdWrites(seat);
    } catch (error) {
      held = error;
    }
    return { asOf, answers: asks.map((ask) => (held !== undefined ? mayRefusedBy(held) : this.mayRunOne(seat, ask))) };
  }

  private mayRunOne(seat: Principal, ask: MayRunAsk): MayRunAnswer {
    const mutations = this.options.app.mutations ?? [];
    const named = actSpelledAs(ask.act, mutations.map((each) => each.name));
    const subject = mutations.find((each) => each.name === named)?.subject?.arg;
    // The working set starts from the record the act is on, under its subject argument, and the records its arguments name.
    const args: Record<string, unknown> = { ...(ask.record !== undefined ? { [subject ?? ""]: ask.record } : {}), ...(ask.args ?? {}) };
    const pending = new Pending(this.port, this.shape);
    const head = this.head;
    if (head === 0) formatWrites(pending, this.shape.said);
    this.targetsFor(pending, head);
    let answer: MayRunAnswer | undefined;
    // A vote reads the suggestion it is on, by key, as `apply` reads it.
    const suggestion = actSpelledAs(ask.act, [VOTE_SUGGESTION]) === VOTE_SUGGESTION && typeof args.suggestion === "string" ? [args.suggestion] : [];
    try {
      this.run(pending, { act: { name: ask.act, args }, author: seat }, undefined, {
        suggestions: suggestion,
        answer: (store) => {
          answer = mayRun(store, seat, ask);
          return { ops: [] };
        },
      });
    } catch (error) {
      return mayRefusedBy(error);
    }
    if (!answer) return mayRefusedBy(new ReadsPastItsWorkingSet(ask.act, []));
    // Held to the app's limits, which `mayRun` does not judge: an act it allows is tried as `apply` writes it, and one over them is refused as `apply` refuses it.
    if (answer.answer === "allowed" && this.limits && this.seesWholeApp(seat)) {
      const trial = new Pending(this.port, this.shape);
      if (head === 0) formatWrites(trial, this.shape.said);
      this.targetsFor(trial, head);
      try {
        this.written(trial, this.run(trial, { act: { name: ask.act, args: { ...(ask.record !== undefined && subject !== undefined ? { [subject]: ask.record } : {}), ...(ask.args ?? {}) } }, author: seat }));
      } catch (error) {
        return mayRefusedBy(error);
      }
    }
    return answer;
  }

  /**
   * WHAT A GESTURE WOULD DO, THROUGH THE PORT (Graview HQ
   * feature:f-page-opens-on-windows, piece 3): the acts run as `applyAll`
   * runs them, on their working set, held to the head and the app's limits,
   * and nothing written or told. Answered as the seat would be served it:
   * each record the gesture changes that the seat sees before it or after
   * it, as it is served it on each side; each link it adds or takes out
   * between two records the seat sees on that side; and a sentence of
   * those alone. A record the seat sees on neither side, a field its sight
   * keeps, and a record whose change is all in such a field are left out
   * and counted nowhere, so a gesture that changes only what the seat may
   * not see is answered as one that changes nothing. Refused as `applyAll`
   * would refuse it.
   */
  preview(acts: readonly PortAct[], by: { readonly author: Principal }): PortPreview {
    try {
      this.holdWrites(by.author);
      this.filled();
      const head = this.head;
      if (acts.length === 0) {
        this.servable(by.author);
        if (isBounded(by.author)) throw new PermissionDeniedError(boundedRefusal("apply"));
        return { ok: true, asOf: head, records: [], links: { added: [], removed: [] }, said: previewSaid([], 0, 0) };
      }
      const pending = new Pending(this.port, this.shape);
      if (head === 0) formatWrites(pending, this.shape.said);
      this.targetsFor(pending, head);
      const ops = this.run(pending, { act: acts[0]!, also: acts.slice(1), author: by.author });
      // Held to the app's limits only for a seat that sees every record and field: whether a gesture is over them turns on what the app holds, so for any other seat it is `apply` alone that says so.
      this.written(pending, ops, this.seesWholeApp(by.author));
      return this.previewed(pending, ops, by.author, head);
    } catch (error) {
      return { ok: false, error: error as Error };
    }
  }

  /**
   * Whether a seat sees every record of every kind and every field of them:
   * the system, or a seat whose sights show it each kind whole and keep no
   * field. Only such a seat is told, before it acts, that a gesture would
   * take the app past its limits, which count what any other seat may not see.
   */
  private seesWholeApp(seat: Principal): boolean {
    if (isSystem(seat)) return true;
    if (isBounded(seat)) return false;
    const seated = seatedIn(this.judging as never, seat);
    const every = seesEveryRecord(this.judged, seated);
    if (!(this.options.app.schema.kinds as readonly string[]).every((kind) => every(kind))) return false;
    const acting = actingAs(seated);
    return !((this.policy?.sees ?? []) as readonly Sight[]).some((sight) => grantsTo(sight, acting) && (sight as { readonly fields?: unknown }).fields !== undefined);
  }

  /** A gesture's ops, written into its group and never committed, said as the seat is served each record and link before and after them. */
  private previewed(pending: Pending, ops: readonly Operation[], seat: Principal, asOf: number): PortPreview {
    const touched = previewTouched(ops);
    // After, judged on the port as the gesture leaves it; before, as it stands.
    const seesAfter = this.seesFor(pending, seat, new Map(), new Map());
    // Served as the port stands after the gesture: the fields a sight keeps, a field naming a record, and who made it, judged on what the gesture leaves.
    const over: ServedOver = {
      graph: this.judgingOver(pending),
      // A record the gesture leaves is judged as it leaves it; any other name as the port judges one (taken out, or naming no record).
      seesId: (id) => (pending.record(id) !== undefined ? seesAfter(id) : this.seesId(seat, id)),
      makerOf: (id) => {
        const value = pending.get(makerKey(id));
        return value === undefined ? undefined : text(value);
      },
    };
    const after = (id: string): AnyGraphNode | undefined => {
      const record = pending.record(id);
      return record && !isArchived(record.node) && seesAfter(id) ? this.served(seat, record.node, record.wrote, over) : undefined;
    };
    const before = (id: string): AnyGraphNode | undefined => this.shown(seat, this.recordOf(id));
    const records: PreviewedRecord[] = [];
    for (const id of touched.ids) {
      const was = before(id);
      const is = after(id);
      if (!was && !is) continue;
      // Changed only in what the seat is not shown: served alike on both sides, it is no change to it.
      if (was && is && JSON.stringify(was) === JSON.stringify(is)) continue;
      records.push({ id, ...(was ? { before: was } : {}), ...(is ? { after: is } : {}) });
    }
    const added: PreviewedLink[] = [];
    const removed: PreviewedLink[] = [];
    for (const { edge, net } of touched.links.values()) {
      if (net > 0 && after(edge.from) && after(edge.to)) added.push({ kind: edge.kind, from: edge.from, to: edge.to });
      if (net < 0 && before(edge.from) && before(edge.to)) removed.push({ kind: edge.kind, from: edge.from, to: edge.to });
    }
    return { ok: true, asOf, records, links: { added, removed }, said: previewSaid(records, added.length, removed.length) };
  }

  private committed(asked: readonly GestureAsked[]): PortActResult[] {
    this.filled();
    const results: PortActResult[] = new Array(asked.length);
    for (let start = 0; start < asked.length; start += this.mostInAGroup) {
      const group = asked.slice(start, start + this.mostInAGroup);
      const pending = new Pending(this.port, this.shape);
      const head = this.head;
      if (head === 0) formatWrites(pending, this.shape.said);
      this.targetsFor(pending, head);
      const made: { readonly at: number; readonly ops: readonly Operation[] }[] = [];
      for (const at of inTurns(group)) {
        try {
          const asked = group[at]!;
          const ops = this.run(pending, asked);
          this.written(pending, ops);
          // A batch its asker named, kept by name in the same commit: asked again, the gesture is answered as it was made.
          if (asked.batch !== undefined && ops.length > 0) pending.put(namedBatchKey(asked.batch), json({ a: ops[0]!.author, f: ops[0]!.seq, t: ops.at(-1)!.seq }));
          made.push({ at, ops });
        } catch (error) {
          results[start + at] = { ok: false, error: error as Error };
        }
      }
      if (pending.size > 0) {
        this.port.batch(pending.writes(), { head });
        this.kept = keptHead(this.port);
        this.afterCommit(pending);
      }
      for (const { at, ops } of made) results[start + at] = { ok: true, ops, seq: ops.at(-1)?.seq ?? head };
    }
    return results;
  }

  /**
   * A CHANGE TAKEN BACK THROUGH THE PORT (Graview HQ feature:f-port-undo):
   * the memory store's own undo, run on a store of the act's size whose log
   * is the port's from core's undo horizon to the head, and committed as a
   * group of one held to the head. So it takes back what the memory store
   * takes back, judged as it judges it — by what the seat may do now, over
   * the log as the seat sees it — and says a batch behind the horizon in
   * the same words. Like an act, one that reads past its working set is run
   * again with what it read, and refused rather than judged on part of it.
   */
  undo(batchIds: string | readonly string[], by: { readonly author: Principal; readonly via?: Via; readonly batch?: string }): PortActResult {
    this.holdWrites(by.author);
    const named = this.batchNamedFree(by.batch);
    if (named) return { ok: false, error: named };
    const batches = typeof batchIds === "string" ? [batchIds] : [...batchIds];
    // A change to the app's declaration is taken back whole, as a job of its own: never here, at an act's size.
    const changes = batches.filter((batch) => MIGRATION_BATCH.test(batch));
    if (changes.length > 0) return { ok: false, error: new UndoBlockedError({ ok: false, ops: [], blockedBy: [], includeBatches: [], code: "declaration-change", message: `Cannot undo ${changes.map((batch) => `batch ${batch}`).join(", ")} here: a change to the app's declaration is taken back as a job of its own (\`undoPortMigration\`).` }) };
    const pending = new Pending(this.port, this.shape);
    const head = this.head;
    this.targetsFor(pending, head);
    try {
      const ops = this.run(pending, { act: { name: "undo", args: {} }, author: by.author, ...(by.batch !== undefined ? { batch: by.batch } : {}), ...(by.via !== undefined ? { via: by.via } : {}) }, batches);
      this.written(pending, ops);
      if (by.batch !== undefined && ops.length > 0) pending.put(namedBatchKey(by.batch), json({ a: ops[0]!.author, f: ops[0]!.seq, t: ops.at(-1)!.seq }));
      if (pending.size > 0) {
        this.port.batch(pending.writes(), { head });
        this.kept = keptHead(this.port);
        this.afterCommit(pending);
      }
      return { ok: true, ops, seq: ops.at(-1)?.seq ?? head };
    } catch (error) {
      return { ok: false, error: error as Error };
    }
  }

  /**
   * A VOTE ON A SUGGESTION THROUGH THE PORT (Graview HQ
   * feature:f-port-votes-and-suggestions), as `voteSuggestion` votes on the
   * memory store: for it, against it, or `null` to withdraw, committed as a
   * group of one. The store it runs on holds the ops the suggestion's
   * reading needs, read by key (`S`), so it is judged as the memory store
   * judges it; the built-in `vote-suggestion` act, applied as any act, is
   * judged the same way.
   */
  voteSuggestion(id: string, vote: Vote, by: PortAnswerOptions): PortActResult {
    return this.answer(id, { vote }, by);
  }

  /**
   * A SUGGESTION ACCEPTED THROUGH THE PORT, as `acceptSuggestion` accepts it
   * on the memory store: its calls made as the seat, carrying its lineage —
   * of a suggestion of several, only the places `items` names — or, from a
   * seat that may not make them, a vote for it. Committed as a group of one.
   */
  acceptSuggestion(id: string, by: PortAnswerOptions & { readonly items?: readonly number[] }): PortActResult {
    return this.answer(id, "accept", by);
  }

  /** A SUGGESTION DECLINED THROUGH THE PORT, as `declineSuggestion` declines it: an undo of it, or a vote against it from a seat that may not decide it. */
  declineSuggestion(id: string, by: PortAnswerOptions): PortActResult {
    return this.answer(id, "decline", by);
  }

  /** A SUGGESTION ITS MAKER WITHDRAWS THROUGH THE PORT, as `withdrawSuggestion` withdraws it: an undo of it by whoever made it, which is no decline (Graview HQ feature:f-port-suggestions-follow-ups). */
  withdrawSuggestion(id: string, by: PortAnswerOptions): PortActResult {
    return this.answer(id, "withdraw", by);
  }

  /**
   * CHANGES PROPOSED FOR REVIEW THROUGH THE PORT, as `propose` proposes them
   * on the memory store (Graview HQ feature:f-port-suggestions-follow-ups):
   * the suggestions that may be the same calls asked again are read by key
   * (`Sn`), so the same change already waiting is answered with the
   * suggestion that waits (`op`) and nothing is written; else the proposal
   * is made and committed as a group of one. `op` is undefined where the
   * calls would change nothing.
   */
  propose(calls: readonly MutationCall[], by: { readonly author: Principal; readonly intent?: string }): PortActResult & { readonly op?: Operation } {
    this.holdWrites(by.author);
    const proposing = VOTING.propose;
    if (!proposing) return { ok: false, error: new Error("Load @graview/core/tidying to propose a change.") };
    let made: Operation | undefined;
    const pending = new Pending(this.port, this.shape);
    const like = this.head > 0 ? [...waitingLike(pending, calls)] : [];
    const args = { calls: calls.map(({ name, args }) => ({ name, args })), ...(by.intent !== undefined ? { intent: by.intent } : {}) };
    const result = this.answering(pending, { act: { name: PROPOSE_CHANGES, args }, author: by.author }, undefined, {
      suggestions: like,
      answer: (store) => {
        const head = store.log.length;
        made = proposing(store, by.author, calls, by.intent);
        return { ops: store.log.opsFrom(head) };
      },
    });
    if (!result.ok || made === undefined) return result;
    // The one that waits, as the port keeps it, rather than as the store it was read into holds it.
    const op = result.ops.find((one) => one.id === made!.id) ?? opById(pending, made.id) ?? made;
    return { ...result, op };
  }

  private answer(id: string, answer: "accept" | "decline" | "withdraw" | { readonly vote: Vote }, by: PortAnswerOptions & { readonly items?: readonly number[] }): PortActResult {
    this.holdWrites(by.author);
    const pending = new Pending(this.port, this.shape);
    const head = this.head;
    const answering = VOTING.answer;
    if (!answering) return { ok: false, error: new Error("Load @graview/core/tidying to answer a suggestion.") };
    const { author } = by;
    // What the memory store's answer is handed: only what was said, as `ApplyOptions` would carry it.
    const options: SuggestionAnswerOptions = { author, ...(by.items !== undefined && { items: by.items }), ...(by.intent !== undefined && { intent: by.intent }), ...(by.via !== undefined && { via: by.via }), ...(by.batch !== undefined && { batch: by.batch }) };
    // A decline or a withdrawal is an undo of the suggestion's batch: read from core's undo horizon as any undo is, so an op the batch holds beside the suggestion is taken back with it.
    const batch = (answer === "decline" || answer === "withdraw") && head > 0 ? opById(pending, id)?.batch : undefined;
    // A batch the answer joins that holds a suggestion: that suggestion read too, so the store refuses to join it as the memory store does. Read from the undo horizon, and only where a batch is named.
    const joins = by.batch !== undefined && head > 0 ? this.undoHistory(head).ops.filter((op) => op.batch === by.batch && op.suggests !== undefined).map((op) => op.id) : [];
    return this.answering(pending, { act: { name: typeof answer === "object" ? VOTE_SUGGESTION : `${answer}-suggestion`, args: { suggestion: id } }, author }, batch === undefined ? undefined : [batch], { suggestions: [id, ...joins], answer: (store) => answering(store, id, answer, options) });
  }

  /** An answer run on its working set and committed as a group of one. */
  private answering(pending: Pending, asked: PortActAsked, undoing: readonly string[] | undefined, answer: Answering<S>): PortActResult {
    this.holdWrites(asked.author);
    const head = this.head;
    // The first op on a port writes its formats, as any commit does.
    if (head === 0) formatWrites(pending, this.shape.said);
    this.targetsFor(pending, head);
    try {
      const ops = this.run(pending, asked, undoing, answer);
      this.written(pending, ops);
      if (pending.size > 0) {
        this.port.batch(pending.writes(), { head });
        this.kept = keptHead(this.port);
        this.afterCommit(pending);
      }
      return { ok: true, ops, seq: ops.at(-1)?.seq ?? head };
    } catch (error) {
      return { ok: false, error: error as Error };
    }
  }

  /** The ops a suggestion's reading needs, behind `below`: refused on a port written before it kept them by key, which would say no suggestion waits. */
  private suggestionOpsFor(pending: Pending, ids: ReadonlySet<string>, head: number, below: number, declines: boolean, act: string, calls: readonly MutationCall[], stops: boolean): readonly Operation[] {
    if (head > 0 && pending.get(layout.format("S")) === undefined) throw new RangeError("This port was written by an earlier version of Graview, which kept no suggestions by key. Build the port again from the app's log.");
    // Held to the bytes one act may read, as its records and links are (`actBytes`).
    return suggestionOps(pending, ids, below, {
      declines,
      calls,
      stops,
      most: this.actBytes,
      beyond: () => {
        throw new ReadsPastItsWorkingSet(act, [], this.actBytes);
      },
    });
  }

  /** Lets an undo this group writes find the op it takes back in the log from the undo horizon, read only when one asks. */
  private targetsFor(pending: Pending, head: number): void {
    let byId: Map<string, Operation> | undefined;
    findTargetsIn(pending, (id) => (byId ??= new Map(this.undoHistory(head).ops.map((op) => [op.id, op]))).get(id));
  }

  /**
   * THE LOG AN UNDO READS: the port's, from core's undo horizon to the head.
   * The horizon is where `store.checkpoint` puts it (`checkpoint`, FR-23):
   * the last `keepOps` ops or the ops of the last `keepDays` days, whichever
   * keeps more, moved back to the start of the gesture it would split; none
   * where nothing is old enough. The log is read back from the head and no
   * further, and never before where the port's log begins (`trimLog`): an
   * undo there reaches no further back than a compacted store's does, and
   * past the gesture a trim's step stopped inside.
   */
  private undoHistory(head: number): { readonly from: number; readonly at?: string; readonly ops: readonly Operation[] } {
    const keepOps = Math.max(0, Math.floor(this.options.undoHorizon?.keepOps ?? 1000));
    const cutoff = Date.parse(this.options.now?.() ?? new Date().toISOString()) - (this.options.undoHorizon?.keepDays ?? 90) * 86_400_000;
    // As `checkpoint` reads it: an op is kept for its days only where its time is after the cutoff, so a time or a clock that says no date keeps nothing.
    const old = (op: Operation): boolean => !(Date.parse(op.at) > cutoff);
    // Newest first, back[i] the op at seq head - 1 - i: what the last undo read, the ops since put before it.
    const start = logStartOf(this.port);
    // What the last undo read back, while it was read from where the log still begins.
    const held = this.undoRead && this.undoRead.head <= head && this.undoRead.from >= start.seq ? this.undoRead : { head, from: start.seq, back: [] as Operation[] };
    const back: Operation[] = held.head < head ? [...[...this.port.scan({ ...layout.log.between(held.head, head), reverse: true, limit: Number.MAX_SAFE_INTEGER })].map(([, value]) => parsed<Operation>(value)), ...held.back] : held.back;
    const readBack = (): boolean => {
      const to = head - back.length;
      if (to <= start.seq) return false;
      const page = [...this.port.scan({ ...layout.log.between(start.seq, to), reverse: true, limit: 256 })].map(([, value]) => parsed<Operation>(value));
      back.push(...page);
      return page.length > 0;
    };
    const opAt = (seq: number): Operation | undefined => {
      while (head - 1 - seq >= back.length && readBack());
      return back[head - 1 - seq];
    };
    // Read back past the last `keepOps` ops and an op kept for no days.
    while (!(back.length >= keepOps && back.length > 0 && old(back.at(-1)!)) && readBack());
    // The first op read, oldest first, kept for its days: the horizon by days, as `checkpoint` finds it.
    let byDays = head;
    for (let at = back.length - 1; at >= 0; at--) {
      if (!old(back[at]!)) {
        byDays = head - 1 - at;
        break;
      }
    }
    let seq = Math.min(Math.max(head - keepOps, 0), byDays, head);
    // Never inside a gesture: back to where the batch it would split began.
    while (seq > start.seq && seq < head && opAt(seq)!.batch === opAt(seq - 1)!.batch) seq--;
    // Never before the log begins, nor inside the gesture a trim's step stopped in: on to where the next begins.
    if (seq <= start.seq) {
      seq = start.seq;
      while (seq < head && start.batch !== undefined && opAt(seq)!.batch === start.batch) seq++;
    }
    if (seq <= 0) opAt(0);
    const from = Math.max(seq, 0);
    // What is kept for the next undo: the ops from the horizon, and the one before it.
    this.undoRead = { head, from: Math.max(from - 1, start.seq), back: back.slice(0, head - from + 1) };
    const at = from === 0 ? undefined : from === start.seq ? start.at : opAt(from - 1)?.at;
    return { from, ...(at !== undefined ? { at } : {}), ops: back.slice(0, head - from).reverse() };
  }

  /**
   * OPS ALREADY MADE, COMMITTED AS ONE GROUP: what an import or a replay
   * writes (the log as it was), held to the head as any group is. They are
   * kept as they were made, judged by nothing here, `unique` included: what
   * judges an op is the store that made it.
   */
  commitOps(ops: readonly Operation[]): void {
    this.filled();
    if (ops.length === 0) return;
    this.holdWrites();
    const pending = new Pending(this.port, this.shape);
    const head = this.head;
    if (head === 0) formatWrites(pending, this.shape.said);
    this.targetsFor(pending, head);
    // An import that hands one gesture across two calls goes on with the gesture the last call began.
    if (head > 0) goOnWithGesture(pending, ops[0]!);
    for (const op of ops) {
      if (op.seq !== pending.number(encodeKey(["meta", "head"]))) throw new RangeError(`Op ${op.id} is at seq ${op.seq}, not at the head ${pending.number(encodeKey(["meta", "head"]))}.`);
      writeOp(pending, op);
    }
    this.port.batch(pending.writes(), { head });
    this.kept = keptHead(this.port);
    this.afterCommit(pending);
  }

  /** Refuses anything but the fill while the port is being filled from a checkpoint. */
  private filled(): void {
    // A store opened before a fill began holds head 0 until it commits: it asks the port again, outside what its reads count.
    if (this.stale) throw new Error(FILLED_SINCE);
    if (!this.filling && this.kept === 0) {
      if (fillingOf(this.options.port) !== undefined) this.filling = true;
      // Or opened before a store filled it: what it read of the empty port is not the port now.
      else if (this.checkpointKept === undefined && keptCheckpointOf(this.options.port) !== undefined) {
        this.stale = true;
        throw new Error(FILLED_SINCE);
      }
    }
    if (this.filling) throw new Error("This port is being filled from a checkpoint (`fillFromCheckpoint`) and serves nothing until it is filled; nothing was read or changed. Call the fill again until it says it is done, then open the port afresh.");
  }

  /** The declines the checkpoint the port was filled from kept, by what each means; none on a port that was not. */
  private keptDeclines(): Readonly<Record<string, KeptDecline>> | undefined {
    // Read each act: a stop lifted since moves its decline aside (`keepForKeptDeclines`).
    return this.checkpointKept ? keptDeclinesOf(this.port) : undefined;
  }

  /**
   * WHAT THE CHECKPOINT THE PORT WAS FILLED FROM DID NOT KEEP
   * (`fillFromCheckpoint` with `incomplete`), in words; none where it kept
   * everything, or the port was not filled from one.
   */
  get checkpointGaps(): string | undefined {
    const kept = this.checkpointKept;
    return kept?.gaps?.length ? gapWords(kept.seq, kept.gaps) : undefined;
  }

  /**
   * A FRESH PORT FILLED FROM A CHECKPOINT (Graview HQ
   * feature:f-port-opens-from-checkpoint): an app whose memory store was
   * compacted (`store.checkpoint()`, `store.compact`) moves onto the port
   * without the ops behind its checkpoint, which the host's archive holds
   * and which may have been written under an older declaration. Written as a
   * port that replayed the log to the checkpoint's seq and was trimmed there
   * (`trimLog`) keeps it: each record and link of its graph with every index
   * entry and count (K, C, E, F, N, the records set aside apart, the names a
   * record's required fields hold), who made each record, whom each seat is
   * bound to, what each record taken out was, who wrote each field naming a
   * record, the modules on, the head at its seq and the log beginning there
   * (`horizon`, `logPage`, an undo behind it refused, a catch-up from before
   * it served whole); and what people declined behind it, which the app's
   * own actor and agents are held to as a memory store opened on it holds
   * them. Then the tail, the ops after it, is committed as any ops are
   * (`commitOps`), a page at a time.
   *
   * In steps, each one batch of about `step` rows (1,000) held to head 0, at
   * most `steps` (20) a call and none begun after `budgetMs` (1 s); where it
   * stands is kept in the port's meta, so a call stopped by its budget or a
   * failure goes on from there with the same checkpoint. Until it is done
   * the port serves nothing. Refused, in words and before anything is
   * written: a port that holds anything, a checkpoint of kinds or links this
   * declaration does not have, and one that does not keep every part a
   * checkpoint keeps (one written before `whole`), unless the host passes
   * `incomplete: true`, when the port knows what a store opened on it would
   * and says once what is not carried (`said`, and `checkpointGaps` after).
   */
  fillFromCheckpoint(ask: CheckpointFillAsk): CheckpointFilled {
    const { checkpoint } = ask;
    const whole = (name: string, value: number | undefined, fallback: number): number => {
      if (value === undefined) return fallback;
      if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new RangeError(`A fill's ${name} is a whole number, 0 or more.`);
      return value;
    };
    const step = Math.min(Math.max(whole("step", ask.step, 1_000), 1), 10_000);
    const steps = whole("steps", ask.steps, 20);
    const budgetMs = whole("budgetMs", ask.budgetMs, 1_000);
    if (this.head > 0 && !this.filling) throw new RangeError("This port holds an app already: a port is filled from a checkpoint only while it is empty.");
    const began = Date.now();
    let written = 0;
    let filling = fillingOf(this.port);
    const gaps = checkpointGapsOf(checkpoint);
    if (!filling) {
      filling = beginFill(this.port, this.options.app.schema, this.shape, checkpoint, ask.incomplete === true);
      written++;
      this.filling = true;
    } else beginFill(this.port, this.options.app.schema, this.shape, checkpoint, ask.incomplete === true);
    for (let taken = 0; taken < steps && !(taken > 0 && Date.now() - began >= budgetMs); taken++) {
      const made = fillStep(this.port, this.options.app.schema, this.shape, checkpoint, filling, step);
      written += made.written;
      if (made.filling) {
        filling = made.filling;
        continue;
      }
      // Filled: served by a store opened on it now, not by this one, which may have read the port while it was empty.
      this.filling = false;
      this.stale = true;
      return { done: true, horizon: checkpoint.seq, written, gaps, ...(gaps.length > 0 ? { said: gapWords(checkpoint.seq, gaps) } : {}) };
    }
    return { done: false, horizon: checkpoint.seq, written, gaps };
  }

  /**
   * THE LOG TRIMMED BELOW A HORIZON THE HOST CHOOSES (Graview HQ
   * feature:f-port-log-horizon): the ops before `below` deleted, once the
   * host's archive holds them, so the log begins there — at the lowest of
   * `below`, `archived`, every pin, and core's undo horizon (`undoHorizon`),
   * moved back to the start of the gesture it would split. What it held it
   * at is said (`heldBy`).
   *
   * In steps of at most `step` ops (1,000 unless asked) but for a gesture
   * longer than a step, which goes whole in its own, each its own batch held
   * to the head, so no one transaction holds the whole cut, and where
   * the log begins is kept with each in the port's meta: a call stopped at
   * its `steps` or its `budgetMs` (1 s unless asked), by another writer's
   * commit (`StorageHeadMovedError`) or by a failure goes on from there
   * when asked again. A port written before S's format 2 is pinned first,
   * in steps too.
   *
   * After it, as on a compacted store: `logPage` from before the horizon
   * answers from it and says it (`horizon`); an undo of a batch before it is
   * refused in the horizon's words; a catch-up from before it serves every
   * record it held again; and a seat's history before it is served from the
   * host's archive (`HistoryHost.archived`, `archivedSeenBy`). What the port
   * keeps besides the log — each record, who made it and wrote its fields,
   * whom each seat is bound to, the modules on — is untouched, so what a
   * seat is served is too; and every op S names (a suggestion's, a vote, a
   * decline and the op it took back) is kept in place, so a suggestion, a
   * decline and what the app's own actor is held to are judged as before.
   */
  /** Whether every moment of the changes behind the horizon is taken out, as the last trim found it: asked again at every trim. */
  private forgotten: boolean | undefined;

  trimLog(ask: LogTrimAsk): LogTrimmed {
    // Nothing of the log goes while a change to the app holds writes: an undo of one reads its ops from the log.
    this.holdWrites();
    const { below, archived, pins, step, steps, budgetMs } = checkedAsk(ask);
    this.filled();
    // A port that keeps no suggestions by key cannot say which ops its declines need: it is refused, as an act that reads them is, before anything goes.
    if (this.head > 0 && this.port.get([layout.format("S")])[0] === undefined) throw new RangeError("This port was written by an earlier version of Graview, which kept no suggestions by key, so its log is not trimmed. Build the port again from the app's log.");
    const began = Date.now();
    this.forgotten = undefined;
    let deleted = 0;
    let kept = 0;
    for (let taken = 0; ; taken++) {
      // Held again at every step: a change to the app that began holding writes while the trim ran stops it there.
      if (taken > 0) this.holdWrites();
      const head = this.head;
      const start = logStartOf(this.port);
      const { to, heldBy } = this.trimHorizon(head, start, below, archived, pins);
      const pinned = pinsKept(this.port);
      // What the trimmed ops kept of their moments goes after them, in steps of its own: done only once nothing the log held behind the horizon is left.
      const forgotten = this.forgotten ?? false;
      const done = to <= start.seq && forgotten;
      if (done || taken >= steps || (taken > 0 && Date.now() - began >= budgetMs)) return { horizon: start.seq, to: Math.max(to, start.seq), heldBy, done, deleted, kept };
      if (!forgotten || to <= start.seq) {
        this.forgotten = forgetStep(this.port, head, start.seq, step * 4);
        if (!this.forgotten || to <= start.seq) continue;
      }
      if (!pinned) {
        pinningStep(this.port, head, step);
        continue;
      }
      // The modules the log last said, kept under their key before the ops that may say them go, read back in steps of their own.
      if (!modulesStep(this.port, head, start, step)) continue;
      const made = trimStep(this.port, head, start, to, step, this.keepsTotals(), this.keptForDays());
      // Nothing of the next gesture may go: an op of it is kept for its days, where core's undo horizon by days holds the log.
      if (made.held) return { horizon: start.seq, to: start.seq, heldBy: "undo", done: true, deleted, kept };
      deleted += made.deleted;
      kept += made.kept;
      // The ops just trimmed leave their moments to the next step.
      this.forgotten = false;
    }
  }

  /**
   * HOW FAR A TRIM MAY GO FOR UNDO BY ITS OPS: past none of the last
   * `keepOps` ops. By its days, each step holds itself (`trimStep`): past no
   * op it would delete that is kept for its days (`keptForDays`): the first such op from where the log begins is
   * where `store.checkpoint` puts the horizon by days, and an undo reads no
   * horizon before it (`undoHistory`), whatever times the log holds.
   */
  private undoByOps(head: number, start: LogStart): number {
    const keepOps = Math.max(0, Math.floor(this.options.undoHorizon?.keepOps ?? 1000));
    return Math.max(head - keepOps, start.seq);
  }

  /** Whether an op is kept for its days, as `checkpoint` and `undoHistory` judge it: a time after the cutoff; one that says no date is not. */
  private keptForDays(): (op: Operation) => boolean {
    const cutoff = Date.parse(this.options.now?.() ?? new Date().toISOString()) - (this.options.undoHorizon?.keepDays ?? 90) * 86_400_000;
    return (op) => Date.parse(op.at) > cutoff;
  }

  /** Where a trim would have the log begin, and what holds it there: the lowest of the ask, the archive, the pins, core's undo horizon by its ops (by its days, each step holds itself) and the head, never inside a gesture. */
  private trimHorizon(head: number, start: LogStart, below: number, archived: number, pins: readonly number[]): { readonly to: number; readonly heldBy: LogHeldBy } {
    const held: [LogHeldBy, number][] = [
      ["asked", below],
      ["archived", archived],
      ...pins.map((pin): [LogHeldBy, number] => ["pin", pin]),
      ["undo", this.undoByOps(head, start)],
      ["head", head],
    ];
    let [heldBy, to] = held[0]!;
    for (const [by, seq] of held) if (seq < to) [heldBy, to] = [by, seq];
    if (to <= start.seq) return { to, heldBy };
    // At the head, the last gesture is kept whole: an import may still be handing it across two calls (`goOnWithGesture`).
    if (to >= head) {
      if (head - 1 <= start.seq) return { to: start.seq, heldBy };
      to = head - 1;
    }
    // Back to where the gesture it would split began, read back a page at a time.
    const batchOf = (seq: number): string | undefined => {
      const value = this.port.get([layout.log.entry(seq)])[0];
      return value === undefined ? undefined : parsed<Operation>(value).batch;
    };
    const splits = batchOf(to);
    // Compared as the log compares gestures (`===`), so ops with no batch are one, as a checkpoint reads them.
    if (batchOf(to - 1) !== splits) return { to, heldBy };
    for (let at = to; at > start.seq; ) {
      const page = [...this.port.scan({ ...layout.log.between(start.seq, at), reverse: true, limit: 256 })];
      if (page.length === 0) break;
      for (const [key, value] of page) {
        if (parsed<Operation>(value).batch !== splits) return { to: (decodeKey(key)[1] as number) + 1, heldBy };
      }
      at = decodeKey(page.at(-1)![0])[1] as number;
    }
    // The log already begins inside this gesture (a port an earlier build trimmed): it stays there until a trim may pass the whole gesture.
    return { to: start.seq, heldBy: start.batch === splits ? "gesture" : heldBy };
  }

  /**
   * ONE CHANGE WRITTEN INTO ITS GROUP, HELD TO THE APP'S LIMITS where the
   * host gave some, as the memory store holds it (`@graview/core/limits`):
   * each op within `perOp`, then the app within `records` and `graphBytes`
   * after it, read from the totals the port keeps (N). One over any is put
   * back whole and refused with a `LimitError`; a change that takes the app
   * no further past `records` or `graphBytes` is kept, even where it is
   * over one already.
   */
  private written(pending: Pending, ops: readonly Operation[], limited = true): void {
    // Written on trial with or without limits: an op that throws part way through is put back whole, never committed in part with the group.
    const judge = limited ? this.limitsJudge(pending, ops) : () => undefined;
    pending.try(() => {
      for (const op of ops) writeOp(pending, op);
    }, judge);
  }

  /**
   * HOW A CHANGE IS JUDGED AGAINST THE APP'S LIMITS once it is written: each
   * op within `perOp` now (a `LimitError` thrown), and a judge that reads the
   * totals the port keeps (N) after, against what they were before.
   */
  private limitsJudge(pending: Pending, ops: readonly Operation[]): () => void {
    const limits = this.limits;
    if (!limits || ops.length === 0) return () => undefined;
    for (const op of ops) {
      if (op.primitives.length > limits.perOp.primitives) throw new LimitError("perOp.primitives", limits.perOp.primitives, op.primitives.length);
      const bytes = jsonBytes(op);
      if (bytes > limits.perOp.bytes) throw new LimitError("perOp.bytes", limits.perOp.bytes, bytes);
    }
    const { records, bytes } = totalsIn(pending);
    return () => {
      const { records: recordsAfter, bytes: bytesAfter } = totalsIn(pending);
      if (recordsAfter > limits.records && recordsAfter > records) throw new LimitError("records", limits.records, recordsAfter);
      if (bytesAfter > bytes && bytesAfter > limits.graphBytes) throw new LimitError("graphBytes", limits.graphBytes, bytesAfter);
    };
  }

  /** Whether these ops, written after what the group holds, would keep the app within its limits: written on trial and always put back; one that cannot be written is not kept. */
  private withinLimits(pending: Pending, ops: readonly Operation[]): boolean {
    const tried = {};
    try {
      const judge = this.limitsJudge(pending, ops);
      pending.try(
        () => {
          for (const op of ops) writeOp(pending, op);
        },
        () => {
          judge();
          throw tried;
        },
      );
    } catch (error) {
      return error === tried;
    }
    return true;
  }


  /**
   * WHAT THE APP HOLDS AGAINST ITS LIMITS, as `limitsUsage` says it of a
   * memory store, read from the totals the port keeps (N, format 2) and
   * nothing whole. `tailOps` is every op of the log from its horizon
   * (`trimLog`) to the head, as a compacted store counts its tail;
   * `tailBytes` every byte the log keeps, the ops S names behind the
   * horizon among them.
   */
  limitsUsage(): LimitsUsage {
    if (!this.keepsTotals()) throw new RangeError(PORT_KEEPS_NO_TOTALS);
    const totals = decodeTotals(this.port.get([layout.N.totals()])[0]);
    const limits = this.limits ?? DEFAULT_LIMITS;
    // How full its history is, as `limitsUsage` says it: a whole percent of its limit, rounded down.
    const history = limits.tailBytes > 0 ? { historyPercent: Math.floor((totals.logBytes * 100) / limits.tailBytes) } : {};
    return { records: totals.records, graphBytes: totals.bytes, tailOps: this.head - this.horizon, tailBytes: totals.logBytes, limits, held: this.limits !== undefined, ...history };
  }

  /**
   * Whether a kind is declared, its module is on, and no sight of the app's
   * policy names it: a kind a host may add a seat's sight of whole
   * (`windowAskOf`'s `heldKinds`). A kind a sight names is seen as its
   * sights say, whatever a host adds.
   */
  isUnsighted(kind: string): boolean {
    if (!(this.options.app.schema.kinds as readonly string[]).includes(kind) || this.turnedOff().has(kind)) return false;
    return !((this.policy?.sees ?? []) as readonly Sight[]).some((sight) => sight.kinds.includes(kind));
  }

  /** The relations the declaration names, each once: what a record window reads a record's links by. */
  get relations(): readonly string[] {
    return (this.relationsSaid ??= [...new Set(this.options.app.schema.edgeKinds as readonly string[])].sort());
  }
  private relationsSaid?: readonly string[];

  /** The limits the store was opened with (`StoreOptions.limits`), or the defaults where it was given none: what its windows are held to (`windowAskOf`). */
  get limitsHeld(): AppLimits {
    return this.limits ?? DEFAULT_LIMITS;
  }

  /**
   * Whether the port keeps `index` in this version's format, or nothing is
   * written yet: what every read of a part an index's format added waits for
   * (`FORMAT_PATHS`), so a part built in steps is read only once it is whole,
   * and a bump of the index's format holds its readers back until it is
   * built again.
   */
  indexBuilt(index: IndexName): boolean {
    const format = this.formats()[index];
    return format === undefined ? this.head === 0 : format >= layoutFormats[index];
  }

  /** Whether the port keeps each link that carries its own id under that id: E from format 4, which E in format 4 (its far ends still to build again) already keeps, or nothing written yet. */
  keepsLinkIds(): boolean {
    const format = this.formats().E;
    return format === undefined ? this.head === 0 : format >= 4;
  }

  /** Whether a seat's `own` and `via` lists are read from the far ends E keeps: E in format 5, or nothing written yet. E built (`indexBuilt`), read each time: a writer that read before a step of its build (`FORMAT_PATHS.E[4]`) and commits after it puts format 4 back. */
  keepsFarEnds(): boolean {
    return this.indexBuilt("E");
  }

  private keptAside: boolean | undefined;

  /** Whether the port keeps the records set aside apart from the live ones, in K, C and F (K and C from format 2, F from format 3): each built, read once. */
  keepsAside(): boolean {
    return (this.keptAside ??= this.indexBuilt("K") && this.indexBuilt("C") && this.indexBuilt("F"));
  }

  /** Whether the port keeps the app's totals: written in N's format 2, or nothing written yet. Read from format 2 on, as the writes keep them (`Pending.keepsTotals`), which a bump of N changes with it. */
  keepsTotals(): boolean {
    const format = this.formats().N;
    return format === undefined ? this.head === 0 : format >= 2;
  }

  private afterCommit(pending: Pending): void {
    const keys = pending.keys();
    // Who each seat is bound to, and where its reads start, hold until a commit binds a seat, rebinds it or lets it go.
    if (keys.some((key) => within(key, EVERY_SEAT))) {
      this.boundTo.clear();
      this.leads.clear();
      this.anySeats = undefined;
    }
    // Another set of modules said: what is off is read again, and every read leads afresh.
    if (keys.some((key) => compareKeys(key, MODULES_KEY) === 0)) {
      this.modulesSaid = undefined;
      this.leads.clear();
    }
    for (const key of keys) {
      const tuple = decodeKey(key);
      if (tuple[0] === "records") this.forget(tuple[1] as string);
      // An id taken out, or added again: what it was is read afresh.
      else if (tuple[0] === "meta" && tuple[1] === "gone") this.gone.delete(tuple[2] as string);
    }
    this.match(keys);
  }

  /**
   * The records an act's working set holds: those it names, their links' far
   * ends, and the seat's own. What it reads is read once for every run of the
   * act (`ActReads`), and held to the act's bytes: a relation's links one way
   * that would take it past them are not held, so a walk along them reads
   * past the working set.
   */
  private actWorkingSet(reads: ActReads, asked: GestureAsked, more: ReadonlySet<string>, walks: readonly LinksAsked[]): { readonly snapshot: GraphSnapshot; readonly creators: Record<string, string>; readonly ids: ReadonlySet<string>; readonly linked: ReadonlyMap<string, ReadonlySet<string>>; readonly records: ReadonlyMap<string, KeptRecord> } {
    const acting = actingAs(asked.author);
    // The records the act names, and any it walked last time, with their links; the seat's own record without its links, which may be many.
    // The first strings the act carries, in the order it carries them, and every record a run before read; one further along is read once a run reads it.
    const acts = actsOf(asked);
    const firsts = acts.flatMap((one) => [...stringsIn(one.args, new Set())].slice(0, SEEDS_UNASKED));
    const seeds = new Set<string>([...firsts, ...more]);
    const records = new Map<string, KeptRecord>();
    const edges = new Map<string, { readonly edge: GraphEdge; readonly key: Key }>();
    // Each record whose links it holds, with the parts of them (a relation, a way) it holds none of.
    const linked = new Map<string, ReadonlySet<string>>();
    for (const id of [acting.id, boundPersonOf(acting)]) {
      const record = id === undefined ? undefined : reads.record(id);
      if (record) records.set(id!, record);
    }
    const kept = [...seeds].filter((id) => {
      const record = reads.record(id);
      if (record) records.set(id, record);
      return record !== undefined;
    });
    // Read ahead of any run for the first records it starts from, by their place and not by what they are.
    const ahead = new Set([...seeds].slice(0, Math.max(SEEDS_UNASKED, firsts.length)));
    // The record the act is on: its links read ahead are held from the first run.
    const mutations = this.options.app.mutations ?? [];
    const own = new Set<string>();
    for (const one of acts) {
      const named = actSpelledAs(one.name, mutations.map((each) => each.name));
      const subject = mutations.find((each) => each.name === named)?.subject?.arg;
      if (subject !== undefined && typeof one.args[subject] === "string") own.add(one.args[subject] as string);
    }
    for (const [id, { links, unheld }] of reads.links(kept, walks, ahead, own)) {
      linked.set(id, unheld);
      for (const { edge, key } of links) edges.set(`${edge.kind} ${edge.from} ${edge.to}`, { edge, key });
    }
    // A link a run named by its own id, with both its ends: whether the id is taken, and what a removal by it takes out, is judged on it.
    for (const { edge, key } of reads.linksById()) edges.set(`${edge.kind} ${edge.from} ${edge.to}`, { edge, key });
    for (const { edge } of edges.values()) for (const end of [edge.from, edge.to]) if (!records.has(end)) {
      const record = reads.record(end);
      if (record) records.set(end, record);
    }
    // The person bound to the seat, where one is: who `$me` and `own` read it as.
    const nodes = [...records.values()].sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0)).map((record) => record.node);
    const links = [...edges.values()].filter(({ edge }) => records.has(edge.from) && records.has(edge.to)).sort((a, b) => compareKeys(a.key, b.key)).map(({ edge }) => edge);
    const creators: Record<string, string> = {};
    for (const id of records.keys()) {
      const maker = reads.maker(id);
      if (maker !== undefined) creators[id] = maker;
    }
    return { snapshot: { nodes, edges: links }, creators, ids: new Set(records.keys()), linked, records };
  }

  /** One act on its working set: the ops it makes, or the refusal the store's own code gives. */
  private run(pending: Pending, asked: GestureAsked, undoing?: readonly string[], answering?: Answering<S>): readonly Operation[] {
    this.servable(asked.author);
    const head = pending.number(encodeKey(["meta", "head"]));
    const { act } = asked;
    const acts = actsOf(asked);
    // The ids each run draws, handed again to the next, so a run again draws what the first drew.
    const drawn: string[] = [];
    const base = this.options.ids;
    const minted: string[] = [];
    const mint = this.options.batchIds;
    // An undo reads the log from the horizon, and starts from the records the batches it takes back named.
    const history = undoing ? this.undoHistory(head) : undefined;
    let extra = new Set<string>(history ? namedBy(history.ops, undoing!) : []);
    // What the act reads of the port, read once for all its runs and held to its bytes.
    const read = actReads(pending, this.actBytes);
    // The walks past the working set every run before made: the links each read, the next run holds.
    const walks = new Map<string, LinksAsked>();
    const walk = (id: string, relation: string | undefined, direction: LinkDirection | undefined): void => void walks.set(`${id}\u0000${relation ?? ""}\u0000${direction ?? ""}`, { id, relation, direction });
    // A suggestion answered, voted on or taken back: the ops its reading needs, read by key, and the records its calls name (Graview HQ feature:f-port-votes-and-suggestions).
    const named = new Set<string>(answering?.suggestions ?? []);
    if (undoing) for (const id of suggestionsOf(pending, history!.ops.filter((op) => undoing.includes(op.batch)).map((op) => op.id))) named.add(id);
    const isVote = (one: PortAct): boolean => one.name === VOTE_SUGGESTION || actSpelledAs(one.name, [VOTE_SUGGESTION]) === VOTE_SUGGESTION;
    // A proposal, rehearsed on a copy of its working set.
    const isProposal = (one: PortAct): boolean => one.name === PROPOSE_CHANGES || actSpelledAs(one.name, [PROPOSE_CHANGES]) === PROPOSE_CHANGES;
    const proposes = acts.some(isProposal);
    if (!answering && !undoing) for (const one of acts) if (isVote(one) && typeof one.args.suggestion === "string") named.add(one.args.suggestion);
    // Whoever makes a change on its own, and the app's own actor at `autoAcceptAt`, is held to what people declined of it.
    const declines = isAutomated(asked.author) || this.options.tidying?.autoAcceptAt !== undefined;
    // And a change it makes on its own, answering no suggestion: what a person declined of the act's calls, read by what they name (`Sd`), and what a person stopped, which the app's own actor is held to.
    // A proposal's own calls too, which the store judges as made (`proposal`), with the proposal itself.
    // Every act of a gesture is held alike: each one's calls, and a proposal's own, whatever else the gesture asks.
    // A proposal's calls, and those of any proposal it holds, however deep: the store rehearses each as made.
    const innerOf = (one: PortAct): MutationCall[] => {
      const found: MutationCall[] = [];
      const left: PortAct[] = [one];
      for (let next = left.pop(); next !== undefined; next = left.pop()) {
        if (!isProposal(next) || !Array.isArray(next.args.calls)) continue;
        for (const call of next.args.calls as unknown[]) {
          if (typeof (call as MutationCall | undefined)?.name !== "string") continue;
          found.push(call as MutationCall);
          if ((call as MutationCall).args && typeof (call as MutationCall).args === "object") left.push(call as PortAct);
        }
      }
      return found;
    };
    const answers = answering !== undefined && answering.suggestions.length > 0;
    const making = !undoing && isAutomated(asked.author) ? acts.flatMap((one) => (isVote(one) || (answers && !isProposal(one)) ? [] : [{ name: one.name, args: one.args }, ...innerOf(one)])) : [];
    const stops = making.length > 0 && isTidyingActor(asked.author);
    const suggestionReads = named.size === 0 && making.length === 0 ? [] : this.suggestionOpsFor(pending, named, head, history?.from ?? head, declines, act.name, making, stops);
    // An undo holds no op of a batch it takes back from behind the horizon, which it refuses as any undo there: but a suggestion's own op, which changed nothing, it may.
    const onlySuggests = (batch: string) => suggestionReads.filter((op) => op.batch === batch).every((one) => one.suggests !== undefined && one.mutation === null && one.primitives.length === 0);
    // A decline of a suggestion kept in one gesture with changes made before the horizon would take those back too, which no undo here reaches: it is judged as a decline first, and the undo refused as any undo behind the horizon is.
    const archived = answering && undoing ? undoing.filter((batch) => suggestionReads.some((op) => op.batch === batch) && !onlySuggests(batch)) : [];
    const suggested = undoing ? suggestionReads.filter((op) => !undoing.includes(op.batch) || onlySuggests(op.batch) || archived.includes(op.batch)) : suggestionReads;
    for (const op of suggested) if (op.suggests && named.has(op.id)) stringsIn(op.suggests.map((call) => call.args), extra);
    // A link named by its own id is read by that id where the port keeps one (E, format 4): another link may hold it past the working set.
    const linkIds = this.keepsLinkIds();
    // The day the act's rules are judged on, taken at its first run and held for every run after.
    let rulesDay: ReturnType<Store<S>["holdRulesDay"]> | undefined;
    for (let attempt = 0; attempt < MOST_RUNS; attempt++) {
      let at = 0;
      const ids = base ? () => (at < drawn.length ? drawn[at++]! : (drawn.push(base()), drawn[at++]!)) : undefined;
      // And the batch ids, so a run again keeps its change in the batch the first drew.
      let batchAt = 0;
      const batchIds = mint ? (kind: "batch" | "undo") => (batchAt < minted.length ? minted[batchAt++]! : (minted.push(mint(kind)), minted[batchAt++]!)) : undefined;
      const set = this.actWorkingSet(read, asked, extra, [...walks.values()]);
      const store = this.storeOver(set, head, ids, this.bindings(pending), history, batchIds);
      // What the app holds under an id a mint starts from, read together, so a mint past many taken ids needs no run again for each (`TakenIds`).
      store.takenBeyond = (own, limited) => this.takenUnder(pending, own, asked.author, limited);
      // Who else holds a `unique` value: F, past the records the working set holds, as the group has written it so far (`unique.ts`); one held within the writer's sight, among the records the writer sees; one held within a relation, among the records in its scope.
      // A holder whose links the working set did not load: its links of the relation read from E, so reading them is no walk past the working set.
      store.uniqueScopesOf = (id, relation) => (holdsLinks(set.linked, id, relation, "out") || pending.record(id) === undefined ? undefined : [...new Set([...paged(pending, layout.E.of(id, relation, "out"))].map(([key]) => decodeKey(key).at(-1) as string))].sort());
      store.uniqueBeyond = (ask) => (ask.within === "sight" ? this.heldInSight(pending, ask, set.ids, asked.author) : relationWithin(ask.within) !== undefined && ask.scopes ? heldInScope(pending, ask, set.ids) : heldBeyond(pending, ask, set.ids));
      // An undo reads whom each seat was bound to as the memory store reads it from its whole graph: from every binding the port keeps, through the log from the horizon.
      if (undoing) {
        const people = Object.entries(this.bindings(pending)).map(([seat, id]) => ({ id, [PERSON_SEAT]: seat }));
        // The bindings stand in for the graph's people where `boundAtHorizon` and `everBound` ask the whole graph for them: the port keeps them apart (`EVERY_SEAT`), so nothing whole is read.
        const bindingsOnly = Object.create(store, { graph: { value: { [PEOPLE_ASKED_BY]: () => people } } }) as Store<S>;
        // Every seat ever bound, read once here and kept for the store's log (`everBound`), and whom a seat was bound to before a seq.
        everBound(bindingsOnly as never);
        (store as { boundWhen: Store<S>["boundWhen"] }).boundWhen = (seat, seq) => UNDO_METHODS.boundWhen.call(bindingsOnly as never, seat, seq);
        // A change is judged as the one at the root of its chain: one whose root is behind the horizon is not judged here as the undo the log still holds.
        const rootOf = store.rootOf.bind(store);
        (store as { rootOf: Store<S>["rootOf"] }).rootOf = (op) => {
          const root = rootOf(op);
          if (root.undoes !== undefined) throw new UndoBlockedError({ ok: false, ops: [], blockedBy: [], includeBatches: [], reason: "missing", code: "puts-back-before-horizon", message: `Cannot undo "${op.intent}" here: the change it puts back was made before the undo horizon at op ${history!.from}, and undo does not reach behind it.` });
          return root;
        };
      }
      // The working set judged once whole, as any store opens: not the act's own reads. On the day the act began, so a day turning while it runs does not judge the rules whole again over what the working set does not hold (Graview HQ feature:f-rule-cache-clock-boundary).
      rulesDay = store.holdRulesDay(rulesDay, asked.at);
      store.violations();
      const graph = store.graph as unknown as { personBoundTo(seat: string): string | undefined; hasPersonSeats(): boolean; readsOf<T>(judge: () => T): { result: T; reads: { ids: ReadonlySet<string>; kinds: ReadonlySet<string>; whole: boolean } } };
      // Who a seat is bound to is the port's to say, as the group has written it so far: the working set may not hold every person.
      graph.personBoundTo = (seat) => {
        const found = pending.scan(seatRange(seat)).slice(0, 2);
        return found.length === 1 ? (decodeKey(found[0]![0])[3] as string) : undefined;
      };
      graph.hasPersonSeats = () => pending.scan(EVERY_SEAT).length > 0;
      // Who each seat was bound to, read once as a store reads it when it opens (the bindings the port keeps, in the epoch): not the act's own reads.
      anyBound(store as never);
      // Every record whose links the act walked, by the relation and the way: a walk along links that were not loaded reads past the working set.
      const walked = new Set<string>();
      const walking = graph as unknown as Record<string, (id: string, ...rest: unknown[]) => unknown>;
      // A link the act adds or takes out where the working set does not hold that relation's links: whether it stands already is the port's to say, so it is read too.
      const judging = graph as unknown as { judged(primitive: { readonly op: string; readonly edge?: GraphEdge }, ...rest: unknown[]): unknown };
      const judgedHere = judging.judged.bind(graph);
      judging.judged = (primitive, ...rest) => {
        const edge = primitive.edge;
        if ((primitive.op === "add-edge" || primitive.op === "remove-edge") && edge) {
          // Both ends are read: whether each is there is the graph's to judge, on the records the working set holds.
          for (const end of [edge.from, edge.to]) if (!set.ids.has(end)) walked.add(end);
          // A link that carries an id: one that holds it already is read by it, and the act run again with it where this run did not hold it.
          // Without E built, whether another link holds the id is not the working set's to say: the act waits for it rather than answer wrong.
          if (primitive.op === "add-edge" && edge.id !== undefined && !linkIds) throw notReady(this, "E");
          if (edge.id !== undefined && linkIds) {
            const { link, fresh } = read.linkById(edge.id);
            if (link && fresh) walked.add(link.edge.from);
          }
          // Either end's links of the relation, held whole, say whether the link stands; where neither is, the fewer are read.
          read.touchLinks([edge.from, edge.to]);
          if (!holdsLinks(set.linked, edge.from, edge.kind, "out") && !holdsLinks(set.linked, edge.to, edge.kind, "in")) {
            const from = read.count(edge.from, edge.kind, "out");
            const to = read.count(edge.to, edge.kind, "in");
            const [id, way] = to !== undefined && (from === undefined || to < from) ? ([edge.to, "in"] as const) : ([edge.from, "out"] as const);
            walked.add(id);
            walk(id, edge.kind, way);
          }
        }
        return judgedHere(primitive, ...rest);
      };
      // A link asked for by its own id is read by that id from the port, not looked for across the whole app; one this run did not hold runs the act again with it.
      // Without E built, a link named by its id the working set does not hold may be anywhere: the act waits for E rather than say it is not there.
      if (!linkIds) {
        const own = graph as unknown as { linkById(id: string): GraphEdge | undefined; readonly linkIds: ReadonlyMap<string, string>; readonly edges: ReadonlyMap<string, GraphEdge> };
        // One the working set holds is the graph's own, read without reading the whole app.
        own.linkById = (id) => {
          const key = own.linkIds.get(id);
          const held = key === undefined ? undefined : own.edges.get(key);
          if (held) return held;
          throw notReady(this, "E");
        };
      }
      if (linkIds)
        (graph as unknown as { linkById(id: string): GraphEdge | undefined }).linkById = (id) => {
          const { link, fresh } = read.linkById(id);
          if (link && fresh) walked.add(link.edge.from);
          if (fresh) return link?.edge;
          // Held by the working set since an earlier run: the graph's own, with what this run has changed of it.
          const own = graph as unknown as { readonly linkIds: ReadonlyMap<string, string>; readonly edges: ReadonlyMap<string, GraphEdge> };
          const key = own.linkIds.get(id);
          return key === undefined ? undefined : own.edges.get(key);
        };
      for (const [name, way] of [["out", "out"], ["in", "in"], ["outEdges", "out"], ["inEdges", "in"], ["neighbors", undefined]] as const) {
        const own = walking[name]!.bind(graph);
        walking[name] = (id: string, ...rest: unknown[]) => {
          const relation = name === "neighbors" || typeof rest[0] !== "string" ? undefined : rest[0];
          read.touchLinks([id]);
          if (!holdsLinks(set.linked, id, relation, way)) {
            walked.add(id);
            walk(id, relation, way);
          }
          return own(id, ...rest);
        };
      }
      // The ops a suggestion's reading needs, behind the log's horizon, and what a rehearsal of the store walks is the act's own walk.
      holdBehind(store as unknown as Store<AnySchema>, suggested, (id) => walked.add(id), { rehearse: proposes });
      // A change the app's own actor would make in the same gesture (a vote at `autoAcceptAt`) is made only where the app's limits keep it, as the memory store held to them makes it: the store the act runs on holds none of its own, so it asks the port's totals, with what the act made so far written first.
      if (this.limits) {
        // Rehearsed once, as the store's own `wouldKeep` rehearses it, so the ids a run draws are the same; a rehearsal of this store (which copies it) judges as the store's own does, and anything that fails says no, as there.
        const own = store.wouldKeep;
        const port = this;
        (store as { wouldKeep: Store<S>["wouldKeep"] }).wouldKeep = function (this: Store<S>, calls, author, lineage) {
          if (this !== store) return own.call(this, calls, author, lineage);
          try {
            const made = store.rehearsal().applying(calls, { author, lineage } as never).ops;
            return port.withinLimits(pending, [...store.log.opsFrom(head), ...made]);
          } catch {
            return false;
          }
        };
      }
      if (archived.length > 0) {
        const undo = store.undo;
        (store as { undo: Store<S>["undo"] }).undo = function (this: Store<S>, batches, options) {
          // A seat bounded by another's sight is refused as the store's own undo refuses it, before anything is said of the horizon.
          if (isBounded((options?.author ?? asked.author) as Principal)) throw new PermissionDeniedError(boundedRefusal("undo"));
          const ids = typeof batches === "string" ? [batches] : batches;
          const behind = archived.filter((batch) => ids.includes(batch));
          if (behind.length > 0) throw new UndoBlockedError({ ok: false, ops: [], blockedBy: [], includeBatches: [], reason: "missing", code: "not-after-horizon", message: `Cannot undo ${behind.map((id) => `batch ${id}`).join(", ")}: it is not after the undo horizon at op ${history!.from}${history!.at ? ` (${history!.at})` : ""}. What was done before the horizon is archived, and undo does not reach behind it.` });
          return undo.call(this, batches, options);
        };
      }
      // A refusal judged on the working set is answered only once nothing it read lay past it: one that did runs again with what it read.
      const { result: tried, reads } = graph.readsOf(() => {
        try {
          // The batch its asker named, and what it came through, as the memory store records them.
          const said = { author: asked.author, ...(asked.batch !== undefined ? { batch: asked.batch } : {}), ...(asked.via !== undefined ? { via: asked.via } : {}) };
          return { done: answering ? answering.answer(store) : undoing ? store.undo(undoing, said) : store.applyAll(acts.map((one) => ({ name: one.name, args: one.args as never })), said) };
        } catch (error) {
          return { error };
        }
      });
      const missed = [...new Set([...[...reads.ids].filter((id) => !set.ids.has(id)), ...walked])].filter((id) => read.record(id) !== undefined);
      // What the run read is what it is held to: the bytes of a record it never read are not counted against it.
      read.touch([...reads.ids, ...walked]);
      // A kind is held whole by the records of it the seat sees: one it may not see never makes it whole, however the act came to hold it.
      let seesHeld: ((id: string) => boolean) | undefined;
      const counted = (node: AnyGraphNode): boolean => (seesHeld ??= this.seesFor(pending, asked.author, new Map(), new Map()))(node.id);
      const listed = [...reads.kinds].filter((kind) => {
        const held = set.snapshot.nodes.filter((node) => node.kind === kind && !isArchived(node));
        const whole = pending.number(layout.N.kind(kind));
        // Judged only where the kind would be held whole otherwise.
        return held.length !== whole || held.filter(counted).length !== whole;
      });
      // Past its bytes, the act runs no further: it is answered as its last run is, on what it read.
      if (missed.length > 0 && attempt < MOST_RUNS - 1 && !read.over) {
        extra = new Set([...extra, ...missed]);
        continue;
      }
      if ("error" in tried) throw tried.error;
      if (missed.length > 0 || listed.length > 0 || reads.whole) throw new ReadsPastItsWorkingSet(act.name, listed, read.over && missed.length > 0 ? this.actBytes : undefined);
      // Once the act is allowed: a record it names that the seat sees before it runs, changed since the seq it was asked with, refuses it. Judged on the port as the group has written it, apart from the act's working set.
      const since = this.changedSince(pending, acts, asked.author);
      if (since) throw since;
      return tried.done.ops;
    }
    // Never reached: the last run answers or refuses.
    throw new ReadsPastItsWorkingSet(act.name, []);
  }

  /**
   * The first record an act names that the seat sees now and that changed,
   * as the seat is served it, after the seq the act was asked with
   * (`ifUnchangedSince`), judged on the port as the group has written it. An
   * answer more than `SINCE_REACH` changes old is asked to look again.
   */
  // Said in one sentence (`ChangedSince`), the same whatever changed.
  private changedSince(pending: Pending, acts: readonly PortAct[], author: Principal): ChangedSince | undefined {
    let ops: readonly Operation[] | undefined;
    for (const one of acts) {
      if (one.ifUnchangedSince === undefined) continue;
      const since = one.ifUnchangedSince;
      const named = [...stringsIn(one.args, new Set())].filter((id) => pending.record(id) !== undefined);
      const stale = this.head - since > SINCE_REACH;
      const moved = stale ? named : named.filter((id) => pending.record(id)!.seq >= since);
      if (moved.length === 0) continue;
      const seesNow = this.seesFor(pending, author, new Map(), new Map());
      for (const id of moved) {
        if (!seesNow(id)) continue;
        if (stale) return new ChangedSince(id, since, this.head);
        const record = pending.record(id)!;
        // Written earlier in this gesture: changed since, as it always was.
        if (record.seq >= this.head) return new ChangedSince(id, since, record.seq);
        ops ??= this.logPage({ reason: "changed since", from: since, limit: SINCE_REACH }).items;
        if (this.servedMovedIn(author, record, ops, seesNow)) return new ChangedSince(id, since, record.seq);
      }
    }
    return undefined;
  }

  /** Whether a record, as the seat is served it now, differs from the record as the seat would be served it before `ops`: put back field by field from what each op wrote. */
  private servedMovedIn(author: Principal, record: KeptRecord, ops: readonly Operation[], seesNow: (id: string) => boolean): boolean {
    const id = record.node.id;
    const then: Record<string, unknown> = { ...(record.node as Record<string, unknown>) };
    for (let at = ops.length - 1; at >= 0; at--) {
      const primitives = ops[at]!.primitives;
      for (let p = primitives.length - 1; p >= 0; p--) {
        const one = primitives[p]!;
        if ((one.op === "add-node" || one.op === "remove-node") && one.node.id === id) return true;
        if ((one.op === "add-edge" || one.op === "remove-edge") && (one.edge.from === id || one.edge.to === id)) {
          if (seesNow(one.edge.from === id ? one.edge.to : one.edge.from)) return true;
          continue;
        }
        if (one.op === "patch-node" && one.id === id) {
          for (const [field, value] of Object.entries(one.before)) {
            // When a record was touched moves with every write, seen or not: what it says is judged elsewhere.
            if (isTouchedField(field)) continue;
            if (isUnset(value)) delete then[field];
            else then[field] = value;
          }
        } else if (one.op === "splice-text" && one.id === id) {
          const text = then[one.field];
          if (typeof text !== "string") return true;
          then[one.field] = text.slice(0, one.at) + one.removed + text.slice(one.at + one.inserted.length);
        }
      }
    }
    const now = this.served(author, record.node, record.wrote);
    const before = this.served(author, then as AnyGraphNode, record.wrote);
    return canonical(now) !== canonical(before);
  }

  private storeOver(set: { readonly snapshot: GraphSnapshot; readonly creators: Record<string, string>; readonly records?: ReadonlyMap<string, KeptRecord> }, head: number, ids: (() => string) | undefined, bound: Record<string, string>, history?: { readonly from: number; readonly at?: string; readonly ops: readonly Operation[] }, batchIds = this.options.batchIds): Store<S> {
    const { app } = this.options;
    const graph = set.snapshot as GraphSnapshot<never>;
    // Who wrote each field of the working set, as the memory store's log says it where the store begins (`Epoch.writers`): at the head, or, for an undo, before the log it holds.
    const since = history ? new Set(history.ops.map((op) => op.id)) : undefined;
    const said: Record<string, Record<string, string>> = {};
    for (const [id, record] of set.records ?? [])
      for (const field of Object.keys(record.wrote ?? {})) {
        const by = since ? writerBefore(record, field, since) : writerNow(record, field);
        if (by !== undefined) (said[id] ??= {})[field] = by;
      }
    const writers = Object.keys(said).length > 0 ? { writers: said } : {};
    const modules = this.options.modules ? (this.turnedOff(), this.modulesSaid!.said) : undefined;
    // What people declined behind the checkpoint the port was filled from, as the memory store opened on it holds them (`Epoch.declines`): their ops went to the archive, so S does not name them.
    const declined = this.keptDeclines();
    const declines = declined ? { declines: declined } : {};
    return new Store<S>({
      schema: app.schema,
      ...(app.mutations ? { mutations: app.mutations } : {}),
      ...(app.invariants ? { invariants: app.invariants } : {}),
      ...(app.policy ? { policy: app.policy as never } : {}),
      // Every option the host handed that the port passes (`STORE_OPTION_ROUTES`), the ids this run draws in place of the host's.
      ...passedStoreOptions<S>(this.options),
      ...(ids ? { ids } : {}),
      // The batch ids this run draws, so a run again keeps its change in the batch the first drew.
      ...(batchIds ? { batchIds } : {}),
      snapshot: graph,
      // An undo's store holds the log from core's undo horizon, which it says as a compacted store says it; either way, the modules on as the log last said, which the act's working set holds no op of.
      epochs: [(history ? { seq: history.from, base: graph, ...(history.from > 0 ? { horizon: true, ...(history.at ? { at: history.at } : {}) } : {}), creators: set.creators, bound, ...writers, ...declines, ...(modules ? { enabledModules: modules } : {}) } : { seq: head, horizon: true, graph, creators: set.creators, bound, ...writers, ...declines, ...(modules ? { enabledModules: modules } : {}) }) as never],
      log: history?.ops ?? [],
      horizon: history?.from ?? head,
    });
  }

  /** Each seat bound to a person, as the group's writes so far and the port keep them (`$seat`): one entry a bound person, read for an act's working set. */
  private bindings(pending: Pending): Record<string, string> {
    const bound: Record<string, string> = {};
    for (const [key] of pending.scan(EVERY_SEAT)) {
      const [, , seat, id] = decodeKey(key) as [string, string, string, string];
      bound[seat] = id;
    }
    return bound;
  }

  // ------------------------------------------------------------ windows

  /** Told each window a commit reaches (D7). A listener that throws keeps that commit's later updates from the listeners, never a window from its state; the error comes out of the outermost commit. */
  onWindow(listener: (update: WindowUpdate) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Told once every window a commit, or the sight clock moving, reached was told (`windowAskOf` reads again what it shows a seat of a kind no sight names). */
  onMatched(listener: () => void): () => void {
    this.matchedListeners.add(listener);
    return () => void this.matchedListeners.delete(listener);
  }

  /** A list window for a seat: its page, and the ranges it was read from, registered so a commit that writes into them reaches it (D1, D7). */
  openWindow(seat: Principal, ask: SeatPageAsk): PortWindow {
    this.holdReads(seat);
    // Windows a seat opens alike at one head and one instant, under one budget, read alike: the first one's read is theirs too.
    const clock = this.clockNow();
    if (this.opened?.head !== this.head || this.opened.held.size >= 256) this.opened = { head: this.head, held: new Map() };
    const asked = JSON.stringify([seat, ask, this.budget]);
    let held = this.opened.held.get(asked);
    // Taken only at the instant it was read at: once the clock moves, read again, whatever the records judged hold.
    if (!held || held.clock !== clock) this.opened.held.set(asked, (held = this.readHeld(seat, ask, clock)));
    const id = `w${++this.windowsOpened}`;
    const window = { id, seat, ask } as PortWindow;
    this.holdWindow(window, held);
    this.windows.set(id, window);
    this.followedAt.set(id, clock);
    return window;
  }

  /** What a window holds read afresh for a seat and an ask, at an instant of the sight clock. */
  private readHeld(seat: Principal, ask: SeatPageAsk, clock: number | undefined, seen: Map<string, boolean | null> = new Map()): Held {
    // Read under the sight clock, the flips of what it loads are its own; read inside a match, the match's (`matchNow`).
    const own = clock !== undefined && this.flips === undefined ? (this.flips = { at: clock, next: Infinity }) : undefined;
    try {
      const { page, ranges, counted = [], entries, day } = this.read(seat, ask);
      const names = this.namesOf(page.items.map((node) => node.id), new Map());
      const named = new Set([...names.values()].flat());
      const wide = this.seesThroughOthers(seat);
      return { seat, ask, page, ranges, counted, drawn: new Set(page.items.map((node) => node.id)), selves: this.selvesOf(seat, ask.kind), named, names, wide, seen: wide ? this.seenOf(seat, named, seen) : new Map(), clock, flipAt: own ? own.next : Infinity, timed: clock !== undefined && this.timedFor(seat), ...(entries ? { entries } : {}), ...(day !== undefined ? { day } : {}) };
    } finally {
      if (own) this.flips = undefined;
    }
  }

  /** The time tests of every sight, by the kind they judge, read once; null where a sight carries another condition that reads the clock. */
  private sightTimeTests(): void {
    if (this.timeTests !== undefined) return;
    const sights = (this.policy?.sees ?? []) as readonly Sight[];
    // A condition that reads the clock other than a time test: when it flips cannot be said, so every read is good for its instant alone.
    const unsaid = SIGHT_CONDITIONS.some((condition) => condition.readsClock && condition.name !== "time" && sights.some((sight) => condition.carried(sight)));
    const byKind = new Map<string, readonly (Extract<SightTest, { after: string }> | Extract<SightTest, { before: string }>)[]>();
    for (const sight of sights) for (const kind of sight.kinds) byKind.set(kind, [...(byKind.get(kind) ?? []), ...[...testsOf(sight.where), ...testsOf(sight.unless)].filter(isTimeTest)]);
    this.timeTests = unsaid ? null : byKind;
  }

  /** Whether what a seat is shown may turn on the sight clock: one of the sights granted it reads the clock, or it is bounded by another seat's. Said by the declaration and the seat, never by the records. */
  private timedFor(seat: Principal): boolean {
    const sights = (this.policy?.sees ?? []) as readonly Sight[];
    const seated = seatedIn(this.judging as never, seat);
    if (isSystem(seated)) return false;
    if (isBounded(seated)) return true;
    const acting = actingAs(seated);
    return sights.some((sight) => grantsTo(sight, acting) && admitsSeat(sight, seat) && SIGHT_CONDITIONS.some((condition) => condition.readsClock && condition.carried(sight)));
  }

  /** Where a sight clock is followed, the first flip a record's time tests make past its instant, noted. */
  private noteFlips(node: AnyGraphNode): void {
    const sink = this.flips;
    if (!sink) return;
    this.sightTimeTests();
    if (this.timeTests === null) {
      sink.next = Math.min(sink.next, sink.at);
      return;
    }
    for (const test of this.timeTests!.get(node.kind) ?? []) {
      const at = flipOf(test, fieldOf(node, test.field), sink.at, dayZoneOf(this.options));
      if (at !== undefined && at > sink.at && at < sink.next) sink.next = at;
    }
  }

  /** A window's state set from what it holds. */
  private holdWindow(window: PortWindow, held: Held): void {
    this.held.set(window.id, held);
    window.page = held.page;
    window.ranges = held.ranges;
    window.counted = held.counted;
    window.drawn = held.drawn;
    window.selves = held.selves;
    window.named = held.named;
    window.wide = held.wide;
    window.seen = held.seen;
  }

  /** The sight clock's instant, where the app's sights read the clock: what a window read at, which moves what it may show. */
  private clockNow(): number | undefined {
    if (!(this.readsClock ??= readsSightClock(this.policy as never))) return undefined;
    return this.wallNow();
  }

  /** Whether whether a seat sees some record may turn on another record: a seat bounded by another's, or a sight granted it that is its own, `via`, or carries more than a `where`. */
  private seesThroughOthers(seat: Principal, kinds?: ReadonlySet<string>): boolean {
    const sights = (this.policy?.sees ?? []) as readonly Sight[];
    if (sights.length === 0) return false;
    const seated = seatedIn(this.judging as never, seat);
    if (isSystem(seated)) return false;
    if (isBounded(seated)) return true;
    const acting = actingAs(seated);
    return sights.some((sight) => (!kinds || sight.kinds.some((kind) => kinds.has(kind))) && grantsTo(sight, acting) && admitsSeat(sight, seat) && (sight.own === true || sight.via !== undefined || SIGHT_CONDITIONS.some((condition) => condition.name !== "field" && condition.carried(sight))));
  }

  /** Each named id that is a kept record's, and whether the seat sees it. */
  private seenOf(seat: Principal, named: ReadonlySet<string>, memo: Map<string, boolean | null> = new Map()): ReadonlyMap<string, boolean> {
    const seen = new Map<string, boolean>();
    for (const id of named) {
      const now = this.seenNow(seat, id, memo);
      if (now !== null) seen.set(id, now);
    }
    return seen;
  }

  /** Whether a seat sees a named record now, or null where no record is kept by that id; once for each seat and id in a memo. */
  private seenNow(seat: Principal, id: string, memo: Map<string, boolean | null>): boolean | null {
    let now = memo.get(id);
    if (now === undefined) memo.set(id, (now = this.recordOf(id) ? this.seesId(seat, id) : null));
    return now;
  }

  /** What each drawn record names in any field but the touched ones, as the port keeps it (not as served, which may have cleared one), sorted; once a record in a memo. */
  private namesOf(ids: readonly string[], memo: Map<string, readonly string[]>): ReadonlyMap<string, readonly string[]> {
    const unread = ids.filter((id) => !memo.has(id));
    if (unread.length > 0)
      this.load(unread).forEach((record, at) => {
        const names = new Set<string>();
        const walk = (value: unknown): void => {
          if (typeof value === "string") {
            if (idShaped(value)) names.add(value);
          } else if (Array.isArray(value)) for (const one of value) walk(one);
          else if (value !== null && typeof value === "object")
            for (const key in value) {
              if (!Object.hasOwn(value, key)) continue;
              if (idShaped(key)) names.add(key);
              walk((value as Record<string, unknown>)[key]);
            }
        };
        if (record) for (const field in record.node) if (Object.hasOwn(record.node, field) && field !== "id" && field !== "kind" && !isTouchedField(field)) walk((record.node as Record<string, unknown>)[field]);
        memo.set(unread[at]!, [...names].sort());
      });
    return new Map(ids.map((id) => [id, memo.get(id)!]));
  }

  /** The records a seat's read of a kind is led by, where it is led by its own (`C and E`). */
  private selvesOf(seat: Principal, kind: string): readonly string[] {
    const lead = this.leadFor(seat, kind);
    return lead.by === "C and E" ? lead.me : [];
  }

  /** Records a window draws that a commit wrote, as the seat is served each now, judged once a commit for each seat and record. */
  private shownNow(seat: Principal, written: readonly AnyGraphNode[], memo: Map<string, AnyGraphNode | undefined>, asked = JSON.stringify(seat)): (AnyGraphNode | undefined)[] {
    const key = (id: string) => JSON.stringify([asked, id]);
    const unjudged = written.filter((node) => !memo.has(key(node.id)));
    if (unjudged.length > 0) this.load(unjudged.map((node) => node.id)).forEach((record, at) => memo.set(key(unjudged[at]!.id), this.shown(seat, record)));
    return written.map((node) => memo.get(key(node.id)));
  }

  /** Closes a list window or a record window; an id none has is passed over. */
  closeWindow(id: string): void {
    this.windows.delete(id);
    this.held.delete(id);
    this.recordWindows.delete(id);
    this.recordHeld.delete(id);
    this.followedAt.delete(id);
  }

  /** Told each record window a commit, or the sight clock moving, reaches, after the list windows it reached, before the commit returns. */
  onRecordWindow(listener: (update: RecordWindowUpdate) => void): () => void {
    this.recordListeners.add(listener);
    return () => void this.recordListeners.delete(listener);
  }

  /**
   * A RECORD WINDOW FOR A SEAT (D1, D7): the record as the seat is served
   * it, and the first `neighbors` of each relation's links each way whose
   * far end it sees, each counted as it sees them; matched on every commit
   * that writes the record, its links, a record its read judged or one a
   * record it serves names, and read again where what the seat sees may turn
   * on others, its binding or the modules moved, or the clock did. A record
   * the seat may not see is answered as one that does not exist.
   */
  openRecordWindow(seat: Principal, ask: RecordWindowAsk, options: RecordWindowOptions = {}): PortRecordWindow {
    this.holdReads(seat);
    const asked = recordAskOf(ask);
    const heldKinds = heldKindsOf(options.heldKinds);
    const clock = this.clockNow();
    const held = this.readRecordHeld(seat, asked, heldKinds, clock);
    const id = `r${++this.recordWindowsOpened}`;
    const window: PortRecordWindow = { id, seat, ask: asked, page: held.page };
    this.recordWindows.set(id, window);
    this.recordHeld.set(id, held);
    this.followedAt.set(id, clock);
    return window;
  }

  private readRecordHeld(seat: Principal, ask: RecordWindowAsk, heldKinds: ReadonlySet<string>, clock: number | undefined): RecordHeld {
    const { page, watched, kinds } = this.readRecord(seat, ask, heldKinds);
    return { seat, ask, heldKinds, page, watched, wide: this.seesThroughOthers(seat, kinds), timed: clock !== undefined && this.timedFor(seat), clock };
  }

  /** A record as the seat is shown it, or, of a kind no sight names that its host shows the seat whole, as it is served it; undefined otherwise. */
  private shownHeld(seat: Principal, record: KeptRecord | undefined, heldKinds: ReadonlySet<string>): AnyGraphNode | undefined {
    if (!record) return undefined;
    const kind = record.node.kind;
    // A seat bounded by another's sight sees no more than both: what its host shows it whole is not shown it.
    if (heldKinds.has(kind) && !isBounded(seat) && !isArchived(record.node) && this.isUnsighted(kind)) return this.served(seat, record.node, record.wrote);
    return this.shown(seat, record);
  }

  /**
   * A record window read for a seat: the record, then each declared
   * relation each way, a part of its links at a time in link rank, each far
   * end judged for the seat, at most `MOST_LINKS_JUDGED` of a relation and
   * `MOST_LINKS_READ` in all. What it watched is every id a change to which
   * may move it, and `kinds` the kinds of those that are kept: whether the
   * seat sees one may turn on other records only as a sight of its kind says.
   */
  private readRecord(seat: Principal, ask: RecordWindowAsk, heldKinds: ReadonlySet<string>): { readonly page: RecordPage; readonly watched: ReadonlySet<string>; readonly kinds: ReadonlySet<string> } {
    this.servable(seat);
    const asOf = this.head;
    const watched = new Set<string>([ask.id]);
    const kinds = new Set<string>();
    /** Every id the records named name, watched, and the kinds of those kept. */
    const watchNames = (named: readonly string[]): void => {
      const names = [...new Set([...this.namesOf(named, new Map()).values()].flat())].filter((name) => !watched.has(name));
      for (const name of names) watched.add(name);
      for (const record of this.load(names)) if (record) kinds.add(record.node.kind);
    };
    const kept = this.recordOf(ask.id);
    if (kept) kinds.add(kept.node.kind);
    const node = this.shownHeld(seat, kept, heldKinds);
    if (!node) {
      // Withheld for a field naming a record the seat may not see, it is served once that record is seen: watched, never said.
      if (kept) watchNames([ask.id]);
      // A record the seat may not see and none at all: the same answer, and nothing of its links read.
      return { page: { id: ask.id, neighbors: [], links: [], count: { count: 0, exact: true, asOf }, asOf }, watched, kinds };
    }
    const neighbors = new Map<string, AnyGraphNode>();
    const links: RecordLinks[] = [];
    const relations = this.relations;
    // Each relation one way is judged under a budget of its own, set by the declaration alone, so links of one the seat may not see never cut another's count short.
    const budget = Math.min(this.budget, MOST_LINKS_JUDGED, Math.max(64, Math.floor(MOST_LINKS_READ / Math.max(1, 2 * relations.length))));
    let partly = false;
    for (const direction of ["out", "in"] as const)
      for (const relation of relations) {
        const range = layout.E.of(ask.id, relation, direction);
        const ids: string[] = [];
        let count = 0;
        let judged = 0;
        let cut = false;
        let from = range.from;
        reading: for (;;) {
          // One row past the budget says whether there is more than it judged; nothing past that is read.
          const asked = Math.min(64, budget - judged + 1);
          const rows = [...this.port.scan({ from, to: range.to, limit: asked })];
          if (rows.length === 0) break;
          const others = rows.map(([key]) => String(decodeKey(key).at(-1)));
          const ends = this.load(others);
          for (let at = 0; at < others.length; at++) {
            if (judged >= budget) {
              cut = true;
              break reading;
            }
            judged++;
            const other = others[at]!;
            watched.add(other);
            if (ends[at]) kinds.add(ends[at]!.node.kind);
            const end = other === ask.id ? node : this.shownHeld(seat, ends[at], heldKinds);
            if (!end) continue;
            count++;
            if (ids.length < ask.neighbors) {
              ids.push(other);
              if (other !== ask.id && !neighbors.has(other)) neighbors.set(other, end);
            }
          }
          if (rows.length < asked) break;
          from = past(rows.at(-1)![0]);
        }
        // A relation none of whose far ends the seat sees is not said at all, as one with no links is not, cut or not: a cut is said only where a link the seat sees is.
        if (count === 0) continue;
        if (cut) partly = true;
        links.push({ relation, direction, ids, count: { count, exact: !cut, asOf } });
      }
    // Whatever the records it serves name: a field naming one the seat stops seeing is cleared.
    watchNames([ask.id, ...neighbors.keys()]);
    return { page: { id: ask.id, record: node, neighbors: [...neighbors.values()], links, count: { count: 1, exact: true, asOf }, asOf, ...(partly ? { partly: true as const } : {}) }, watched, kinds };
  }

  /** What a commit, or the clock, makes of each record window it reaches: read again once for windows asked alike, and told what moved. */
  private matchRecordWindows(records: ReadonlySet<string>, rest: readonly Key[], anyKindChanged: boolean, rebound: boolean, clock: number | undefined, only?: string): RecordWindowUpdate[] {
    const told: RecordWindowUpdate[] = [];
    const again = new Map<string, RecordHeld>();
    for (const [id, held] of [...this.recordHeld]) {
      if (only !== undefined && id !== only) continue;
      const links = layout.E.ofRecord(held.ask.id);
      const moves =
        only !== undefined ||
        rebound ||
        (held.timed && clock !== held.clock) ||
        (held.wide && anyKindChanged) ||
        someIn(records, held.watched) ||
        rest.some((key) => within(key, links));
      if (!moves) continue;
      const asked = JSON.stringify([held.seat, held.ask, [...held.heldKinds].sort()]);
      const next = memoOf(again, asked, () => this.readRecordHeld(held.seat, held.ask, held.heldKinds, clock));
      this.recordHeld.set(id, next);
      const window = this.recordWindows.get(id);
      if (window) window.page = next.page;
      const update = recordDelta(held.page, next.page);
      if (update) told.push({ window: id, ...update });
    }
    return told;
  }

  /**
   * THE SIGHT CLOCK MOVED: each open window read at another instant, where
   * the app's sights read the clock, is read again and told what moved. A
   * commit does the same; a host calls this on a timer between commits.
   */
  followClock(): void {
    this.match([]);
  }

  /**
   * One window brought to the sight clock's present, and only it: read
   * again and told what moved wherever the clock's instant is not the one it
   * was opened or last brought to the present at, and nothing read where it
   * is. When it is read turns on the clock and on its own calls alone. False while the store is
   * telling windows of a change, when it cannot be read yet.
   */
  followWindow(id: string): boolean {
    const held = this.held.get(id);
    const record = this.recordHeld.has(id);
    if (!held && !record) return true;
    if (this.matching) return false;
    const clock = this.clockNow();
    if (this.followedAt.get(id) === clock) return true;
    this.followedAt.set(id, clock);
    let failed: { readonly error: unknown } | undefined;
    try {
      if (held) this.matchNow([], new Set([held]), true);
      else this.matchNow([], new Set(), true, id);
    } catch (error) {
      failed = { error };
    }
    // A commit a listener made meanwhile is matched now, as any other.
    const next = this.queued.shift();
    if (next)
      try {
        this.match(next);
      } catch (error) {
        failed ??= { error };
      }
    if (failed) throw failed.error;
    return true;
  }

  /** How many windows are open, list and record windows together. */
  get openWindows(): number {
    return this.windows.size + this.recordWindows.size;
  }

  /**
   * Each open window a commit's keys fall in is read again and told what
   * entered, changed and left; one whose count alone they reach is counted
   * again. Windows that hold the same state (a seat's windows of one ask,
   * opened or read again alike) are judged once and each told.
   */
  private match(keys: readonly Key[]): void {
    // A commit a listener made while windows are told: matched once they all are, against the port as it is then.
    if (this.matching) {
      this.queued.push(keys);
      return;
    }
    // A listener that throws stops nothing: every commit queued is matched, and the first error is thrown after.
    let failed: { readonly error: unknown } | undefined;
    const matched = (one: readonly Key[]): void => {
      try {
        this.matchNow(one);
      } catch (error) {
        failed ??= { error };
      }
    };
    matched(keys);
    while (this.queued.length > 0) matched(this.queued.shift()!);
    for (const listener of [...this.matchedListeners]) {
      try {
        listener();
      } catch (error) {
        failed ??= { error };
      }
    }
    if (failed) throw failed.error;
  }

  private matchNow(keys: readonly Key[], only?: ReadonlySet<Held>, follow = false, recordOnly?: string): void {
    if (this.windows.size === 0 && this.recordWindows.size === 0) return;
    // The records the commit wrote, and the rest of its keys: an index entry, a count or a seat's binding, which is what moves a window's membership.
    const records = new Set<string>();
    const rest: Key[] = [];
    const changedKinds = new Set<string>();
    for (const key of keys) {
      const tuple = decodeKey(key);
      if (tuple[0] === "records") records.add(tuple[1] as string);
      else {
        rest.push(key);
        if (compareKeys(key, layout.N.changed(String(tuple.at(-1)))) === 0) changedKinds.add(String(tuple.at(-1)));
      }
    }
    // Any kind's change, which a window whose records name others hears where its seat's sight may turn on other records.
    const everyKind = this.everyKindChanged();
    const anyKindChanged = rest.some((key) => everyKind.some((range) => within(key, range)));
    // A seat bound to another person, or let go of one: who every seat is may have moved, so every window is read again.
    // So does another set of modules said: a kind turned off is kept from every seat but the system, and one turned on is served again.
    const rebound = rest.some((key) => within(key, EVERY_SEAT) || compareKeys(key, MODULES_KEY) === 0);
    const clock = this.clockNow();
    const outcomes = new Map<Held, Outcome>();
    const ctx: MatchContext = { records, rest, anyKindChanged, rebound, clock, ...(follow ? { follow: true as const } : {}), seen: new Map(), served: new Map(), readAgain: new Map(), recounted: new Map(), beyond: new Map(), wrote: new Map(), changedKinds, named: new Map(), entries: new Map(), said: new WeakMap(), seatKey: keyedOnce() };
    // Every window is brought to this commit before any listener hears of it: a listener may commit again, and that commit is matched once this one is told.
    const told: WindowUpdate[] = [];
    // Windows of one seat and kind read on from one cursor read one list, each to its own limit: the longest is matched, and a shorter one whose page it moved is its first records (`derived`).
    const longest = new Map<string, Held>();
    const listOf = new Map<Held, string>();
    for (const held of only ?? this.held.values()) {
      if (listOf.has(held)) continue;
      const list = `${ctx.seatKey(held.seat)}\u0000${held.ask.kind}\u0000${held.ask.after?.after ?? ""}\u0000${held.ask.after?.asOf ?? ""}\u0000${held.ask.arrangement ?? ""}`;
      listOf.set(held, list);
      const was = longest.get(list);
      if (!was || limitOf(held.ask) > limitOf(was.ask)) longest.set(list, held);
    }
    const outcomeOf = (held: Held): Outcome => {
      let outcome = outcomes.get(held);
      if (outcome) return outcome;
      const first = longest.get(listOf.get(held)!)!;
      // Taken from the longest only where this one's own match would place or read its page again.
      const moves = first !== held && (ctx.rebound || clockMoved(held, ctx) || rest.some((key) => held.ranges.some((range) => within(key, range))));
      const theirs = moves ? outcomeOf(first) : undefined;
      outcome = theirs && theirs.held !== first && derivable(theirs.held) ? this.derived(held, theirs.held, ctx) : this.step(held, ctx);
      outcomes.set(held, outcome);
      return outcome;
    };
    // Under a sight clock, each record the match loads says when a judgment of it may next flip: a state the match made holds until the first of them.
    const flips = clock !== undefined ? (this.flips = { at: clock, next: Infinity }) : undefined;
    try {
      for (const held of only ?? this.held.values()) outcomeOf(held);
    } finally {
      this.flips = undefined;
    }
    if (flips)
      for (const [held, outcome] of outcomes)
        if (outcome.held !== held) {
          const flipAt = Math.min(outcome.held.flipAt, flips.next);
          if (flipAt !== outcome.held.flipAt) outcomes.set(held, { ...outcome, held: { ...outcome.held, flipAt } });
        }
    for (const window of this.windows.values()) {
      const held = this.held.get(window.id)!;
      const outcome = outcomes.get(held);
      if (!outcome) continue;
      if (outcome.held !== held) this.holdWindow(window, outcome.held);
      if (outcome.told) told.push({ ...outcome.told, window: window.id });
    }
    // Record windows, when the match is not one list window's alone: read after the list windows, told after them.
    const recordsTold = only === undefined || recordOnly !== undefined ? this.matchRecordWindows(records, rest, anyKindChanged, rebound, clock, recordOnly) : [];
    this.matching = true;
    let failed: { readonly error: unknown } | undefined;
    try {
      // A window a listener closed meanwhile is told nothing more.
      try {
        for (const update of told) for (const listener of this.listeners) if (this.windows.has(update.window)) listener(update);
      } catch (error) {
        failed = { error };
      }
      // A list window's listener that throws keeps no record window from being told: their pages have moved already.
      try {
        for (const update of recordsTold) for (const listener of this.recordListeners) if (this.recordWindows.has(update.window)) listener(update);
      } catch (error) {
        failed ??= { error };
      }
    } finally {
      this.matching = false;
    }
    if (failed) throw failed.error;
  }

  /** What a commit makes of one state a window holds: what it holds now, and what its windows are told. */
  private step(held: Held, ctx: MatchContext): Outcome {
    const { records, rest } = ctx;
    const before = held.page;
    const seenBy = (seat: Principal) => memoOf(ctx.seen, ctx.seatKey(seat), () => new Map<string, boolean | null>());
    const reread = (): Outcome => {
      const again = memoOf(ctx.readAgain, JSON.stringify([held.seat, held.ask]), () => this.readHeld(held.seat, held.ask, ctx.clock, seenBy(held.seat)));
      // Every record served otherwise than it was is changed, written or not (a field naming one the seat no longer sees is cleared); a read that moved nothing tells the seat nothing.
      const update = arrangedUpdate(delta(before.items, again.page, () => true, ctx.said, false, { was: held.drawn, now: again.drawn }), again.page);
      const moved = update.entered.length > 0 || update.changed.length > 0 || update.left.length > 0 || update.count.count !== before.count.count || update.count.exact !== before.count.exact || arrangedMoved(before, again.page);
      return { held: again, told: moved ? update : undefined };
    };
    const turned = (): boolean => {
      if (!held.wide || !ctx.anyKindChanged || held.seen.size === 0) return false;
      const memo = seenBy(held.seat);
      for (const [id, was] of held.seen) {
        const now = this.seenNow(held.seat, id, memo);
        if (now !== null && now !== was) return true;
      }
      return false;
    };
    // An arranged list is placed by what its records hold: any change to the kind may move one within it, into it or out of it, so it is read again.
    const arrangedMoves = held.ask.arrangement !== undefined && (ctx.changedKinds.has(held.ask.kind) || held.day !== isoToday(dayZoneOf(this.options), this.wallNow()) || [...records].some((id) => held.drawn.has(id)) || rest.some((key) => held.ranges.some((range) => within(key, range))));
    if (arrangedMoves || ctx.rebound || clockMoved(held, ctx) || held.selves.some((id) => records.has(id)) || [...records].some((id) => held.named.has(id)) || turned()) {
      // What it holds may have moved: read the page again.
      return reread();
    }
    let page: SeatPage = before;
    let next: Held = held;
    // Whether the page draws the same records in the same places, as one served again in place does.
    let sameIds = true;
    // Whether the page still says there is more past its end only because it did before.
    let endKept = before.cursor !== undefined;
    const hits = rest.filter((key) => held.ranges.some((range) => within(key, range)));
    if (hits.length > 0) {
      // Entries the commit moved where the page was read from: the records it wrote placed in it as they are now, where nothing else can have moved it.
      const placed = this.placed(held, hits, ctx);
      if (!placed) return reread();
      endKept = placed.endKept;
      if (placed.page !== before) {
        page = placed.page;
        sameIds = placed.sameIds;
        next = { ...held, page, ranges: [...placed.entries.ranges, ...held.ranges.slice(placed.entries.ranges.length)], entries: placed.entries };
      }
    } else {
      // Records it draws that were written: each judged and served again in its place, unless one is no longer shown to the seat (set aside, taken out, out of its sight, withheld), which moves the page.
      const written = [...records].some((id) => held.drawn.has(id)) ? before.items.filter((node) => records.has(node.id)) : [];
      const now = written.length === 0 ? [] : this.shownNow(held.seat, written, ctx.served, ctx.seatKey(held.seat));
      if (now.some((node) => node === undefined)) return reread();
      const served = new Map(now.map((node) => [node!.id, node!]));
      if (written.length > 0) next = { ...held, page: (page = { ...before, items: before.items.map((node) => served.get(node.id) ?? node), asOf: this.head }) };
    }
    // A record written in place, or placed, may name others it did not: what each names is worked out again for the records written or new to it alone.
    if (page !== before) next = { ...next, ...this.namedAgain(held, page, ctx, seenBy(held.seat), sameIds) };
    // Its count alone moved: counted again, not read.
    let recount = false;
    if (rest.some((key) => held.counted.some((range) => within(key, range)))) {
      const again = memoOf(ctx.recounted, `${held.ask.kind}\u0000${ctx.seatKey(held.seat)}`, () => this.read(held.seat, { kind: held.ask.kind, limit: 0 }));
      next = { ...next, counted: again.counted ?? held.counted };
      recount = again.page.count.count !== before.count.count || again.page.count.exact !== before.count.exact;
      page = { ...page, count: again.page.count, asOf: this.head };
    }
    // A record past its end that came or went may leave nothing after it: where the commit wrote past the end of a page read from its entries, whether anything is still there is asked.
    if (endKept && page.cursor && next.entries && this.pastEnd(held, next.entries, ctx) === "ask") {
      const end = next.entries.keys.at(-1);
      const last = !held.ask.after && page.count.exact ? undefined : memoOf(ctx.beyond, `${ctx.seatKey(held.seat)}\u0000${held.ask.kind}`, () => this.lastShown(held.seat, next.entries!.lead, held.ask.kind));
      const still = !held.ask.after && page.count.exact ? page.count.count > page.items.length : end !== undefined && last !== undefined && last !== null && compareKeys(last, end) > 0;
      if (!still) return reread();
    }
    // Read on from a cursor, and the kind changed since: moved, as a fresh read says (`movedSince`).
    if (held.ask.after && !page.moved && ctx.changedKinds.has(held.ask.kind)) page = { ...page, moved: true };
    if (page === before) return { held: next };
    const update = delta(before.items, page, (id) => records.has(id), ctx.said, sameIds, { was: held.drawn, now: next.drawn });
    // What it holds was judged now, where the commit's records were: a clock moved back past this instant reads it again (`clockPassed`).
    return { held: { ...next, page, clock: ctx.clock }, told: update.entered.length > 0 || update.left.length > 0 || update.changed.length > 0 || recount ? update : undefined };
  }

  /**
   * A WINDOW'S PAGE AS THE FIRST RECORDS OF A LONGER ONE'S (D7): the same
   * seat and kind, read on from the same cursor, so a fresh read of the
   * shorter one is the first records of a fresh read of the longer, which
   * the commit has just brought to it. Taken only from a page read from its
   * entries (`Entries`), whole and counted exactly, so neither the budget
   * nor the count turns on the limit.
   */
  private derived(held: Held, from: Held, ctx: MatchContext): Outcome {
    const before = held.page;
    const kind = held.ask.kind;
    const limit = limitOf(held.ask);
    const { lead, ranges, spent, keys } = from.entries!;
    const longer = from.page.items;
    const count = limit === 0 ? 0 : Math.min(limit, longer.length);
    const items = longer.slice(0, count);
    const more = limit > 0 && (longer.length > limit || (longer.length === limit && from.page.cursor !== undefined));
    const end = more ? keys[limit - 1]! : undefined;
    const [, , rank, id] = end ? (decodeKey(end) as [string, string, string, string]) : [];
    const streams =
      lead.by === "K"
        ? [{ from: ranges[0]!.from, to: end ? past(end) : layout.K.ofKind(kind).to }]
        : lead.field.map(({ field, value }, at) => ({ from: ranges[at]!.from, to: end ? past(layout.F.entry(kind, field, value, rank!, id!)) : layout.F.ofValue(kind, field, value).to }));
    const page: SeatPage = {
      kind,
      items,
      ...(end ? { cursor: cursorAfter(end, this.head) } : {}),
      count: from.page.count,
      asOf: this.head,
      ...(from.page.moved ? { moved: true } : {}),
      led: from.page.led,
    };
    const sameIds = items.length === before.items.length && items.every((node, at) => node.id === before.items[at]!.id);
    const recounted = before.count.count !== page.count.count || before.count.exact !== page.count.exact;
    // What its records name, and what the seat sees of that, as the longer page holds them.
    const names = new Map(items.map((node) => [node.id, from.names.get(node.id)!]));
    const named = new Set<string>();
    for (const one of names.values()) for (const name of one) named.add(name);
    const next: Held = {
      ...held,
      page,
      ranges: [...streams, ...from.ranges.slice(ranges.length)],
      counted: from.counted,
      drawn: sameIds ? held.drawn : new Set(items.map((node) => node.id)),
      selves: from.selves,
      names,
      named,
      wide: from.wide,
      seen: from.wide ? new Map([...from.seen].filter(([name]) => named.has(name))) : from.seen,
      clock: from.clock,
      flipAt: Math.min(held.flipAt, from.flipAt),
      timed: from.timed,
      entries: { lead, ranges: streams, spent, keys: keys.slice(0, count) },
    };
    // Every record served otherwise than it was is changed, written or not, as a read again tells it.
    const update = delta(before.items, page, () => true, ctx.said, sameIds, { was: held.drawn, now: next.drawn });
    return { held: next, told: update.entered.length > 0 || update.left.length > 0 || update.changed.length > 0 || recounted ? update : undefined };
  }

  /** What a page placed or served again draws, names and sees, from what it held: only the records the commit wrote, and those that came or went, are worked out again. */
  private namedAgain(held: Held, page: SeatPage, ctx: MatchContext, seen: Map<string, boolean | null>, sameIds: boolean): Pick<Held, "drawn" | "names" | "named" | "seen"> {
    const before = held.page.items;
    const { records } = ctx;
    const drawn = sameIds ? held.drawn : new Set(page.items.map((node) => node.id));
    // Each record that came, or was written: what it names now. Each that went, or was written: what it named.
    const fresh = this.namesOf(sameIds ? [...records].filter((id) => drawn.has(id)) : page.items.flatMap((node) => (records.has(node.id) || !held.drawn.has(node.id) ? [node.id] : [])), ctx.named);
    const gone: string[] = [];
    if (sameIds) for (const id of fresh.keys()) gone.push(...held.names.get(id)!);
    else for (const node of before) if (records.has(node.id) || !drawn.has(node.id)) gone.push(...held.names.get(node.id)!);
    const came = [...fresh.values()].flat();
    if (sameIds && [...fresh].every(([id, now]) => sameNames(held.names.get(id), now))) return { drawn, names: held.names, named: held.named, seen: held.seen };
    const names = new Map(held.names);
    if (!sameIds) for (const node of before) if (!drawn.has(node.id)) names.delete(node.id);
    for (const [id, now] of fresh) names.set(id, now);
    const named = new Set(held.named);
    const left: string[] = [];
    let all: (readonly string[])[] | undefined;
    for (const id of gone) {
      if (!named.has(id) || came.includes(id) || (all ??= [...names.values()]).some((one) => one.includes(id))) continue;
      named.delete(id);
      left.push(id);
    }
    const added = came.filter((id) => !held.named.has(id));
    for (const id of added) named.add(id);
    if (!held.wide) return { drawn, names, named, seen: held.seen };
    // What the seat sees of what they name: those no record names now let go, those newly named judged.
    const seenNow = new Map(held.seen);
    for (const id of left) seenNow.delete(id);
    for (const id of added) {
      const one = this.seenNow(held.seat, id, seen);
      if (one !== null) seenNow.set(id, one);
    }
    return { drawn, names, named, seen: seenNow };
  }

  /**
   * A PAGE PLACED AGAIN FROM THE RECORDS A COMMIT WROTE (D7), where the
   * only keys it reached are entries of the page's own streams (`Entries`)
   * and each is a written record's: a record whose value moved between
   * values the seat sees keeps its place and is served again; one that left
   * them leaves the page, and the records past its end come in at the end;
   * one that came into them comes in at its place, and the last record goes
   * past the end. A record the commit did not write is where it was and as
   * it was served, as an in-place serve already holds. Undefined where the
   * page must be read again: a key outside its streams or of a record not
   * written, a page cut by its budget, or one placed again that a fresh read
   * might cut.
   */
  private placed(held: Held, hits: readonly Key[], ctx: MatchContext): { readonly page: SeatPage; readonly entries: Entries; readonly sameIds: boolean; readonly endKept: boolean } | undefined {
    const { seat, ask, page: before, entries } = held;
    if (!entries || before.partly) return undefined;
    const { lead, ranges } = entries;
    const kind = ask.kind;
    // A record whose rank moved had its entry written under the old rank, so it may move on the page.
    let reranked = false;
    for (const key of hits) {
      if (!ranges.some((range) => within(key, range))) return undefined;
      const tuple = decodeKey(key);
      const id = String(tuple.at(-1));
      if (!ctx.records.has(id)) return undefined;
      if (tuple.at(-2) !== this.recordOf(id)?.rank) reranked = true;
    }
    const limit = Math.max(0, Math.floor(ask.limit));
    if (limit === 0) return { page: before, entries, sameIds: true, endKept: false };
    // Each written record of the kind: its entry now, where it has one in the streams, and the record as the seat is shown it there.
    const asked = ctx.seatKey(seat);
    const now = new Map<string, { readonly key: Key; readonly node: AnyGraphNode } | undefined>();
    let added = 0;
    for (const id of ctx.records) {
      const record = this.recordOf(id);
      const entry = record && !isArchived(record.node) && record.node.kind === kind ? this.entryIn(lead, ranges, kind, record, ctx.entries) : undefined;
      if (!record || entry === undefined) {
        now.set(id, undefined);
        continue;
      }
      if (hits.some((key) => compareKeys(key, entry) === 0)) added++;
      // As the read judges a record of its entries: K's served as every record of the kind is, F's judged by the whole sight.
      const node = memoOf(ctx.served, JSON.stringify(lead.by === "K" ? [asked, "K", id] : [asked, id]), () => (lead.by === "K" ? this.served(seat, record.node, record.wrote) : this.shown(seat, record)));
      now.set(id, node ? { key: memoOf(ctx.entries, `\u0000${id}`, () => this.kindKey(kind, record))!, node } : undefined);
    }
    // A page placed again reads no further than a fresh read could inside its budget.
    const room = (spent: number) => lead.by === "K" || spent + 2 * 64 * ranges.length < this.budget;
    let spent = entries.spent + added;
    if (!room(spent)) return undefined;
    const drawn = before.items;
    // Served again in place, where every written record it draws is still on it, none comes in and none moved.
    if (!reranked && [...now].every(([id, one]) => (held.drawn.has(id) ? one !== undefined : one === undefined))) {
      return { page: { ...before, items: drawn.map((node) => now.get(node.id)?.node ?? node), asOf: this.head }, entries, sameIds: true, endKept: true };
    }
    // The records it drew that the commit did not write, and each written record shown in the streams, in key order.
    let items: { readonly node: AnyGraphNode; readonly key: Key }[] = drawn.flatMap((node, at) => (now.has(node.id) ? [] : [{ node, key: entries.keys[at]! }]));
    for (const one of now.values()) if (one) items.push(one);
    items.sort((a, b) => compareKeys(a.key, b.key));
    let more = before.cursor !== undefined;
    // Whether there is more past its end is what it was, unless it was cut here or read on.
    let endKept = more;
    if (items.length > limit) {
      endKept = false;
      items = items.slice(0, limit);
      more = true;
    } else if (more && items.length < limit) {
      // Records left it: those past its end come in, read on from there.
      endKept = false;
      const fill = this.read(seat, { kind, limit: limit - items.length, after: before.cursor! }, true);
      if (fill.page.partly || !fill.entries) return undefined;
      spent += fill.entries.spent;
      if (!room(spent)) return undefined;
      items = [...items, ...fill.page.items.map((node, at) => ({ node, key: fill.entries!.keys[at]! }))];
      more = fill.page.cursor !== undefined;
    }
    const end = more ? items.at(-1) : undefined;
    if (more && !end) return undefined;
    // The streams end where the page now does.
    const [, , rank, id] = end ? (decodeKey(end.key) as [string, string, string, string]) : [];
    const streams =
      lead.by === "K"
        ? [{ from: ranges[0]!.from, to: end ? past(end.key) : layout.K.ofKind(kind).to }]
        : lead.field.map(({ field, value }, at) => ({ from: ranges[at]!.from, to: end ? past(layout.F.entry(kind, field, value, rank!, id!)) : layout.F.ofValue(kind, field, value).to }));
    const page: SeatPage = {
      kind,
      items: items.map((one) => one.node),
      ...(end ? { cursor: cursorAfter(end.key, this.head) } : {}),
      count: before.count,
      asOf: this.head,
      // Moved once, moved for good; otherwise moved where this commit changed the kind (`movedSince`).
      ...(ask.after && (before.moved || ctx.changedKinds.has(kind)) ? { moved: true } : {}),
      led: before.led,
    };
    return { page, entries: { lead, ranges: streams, spent, keys: items.map((one) => one.key) }, sameIds: false, endKept };
  }

  /**
   * What a commit wrote past the end of a page read from its entries: a
   * record it wrote shown there now ("more", so there is still more past
   * it), or else an entry of the values it reads written or taken out there,
   * or a record it wrote there no longer shown ("ask": what is still past
   * it is read); "none" where it wrote nothing past the end.
   */
  private pastEnd(held: Held, entries: Entries, ctx: MatchContext): "more" | "ask" | "none" {
    const { ranges } = entries;
    const wrote = this.wroteIn(held.seat, entries.lead, held.ask.kind, ctx);
    // Past the end is at or past where a stream ends; what lies before a page read on from a cursor is no part of it.
    const beyond = (one: { readonly key: Key; readonly at: number }): boolean => compareKeys(one.key, ranges[one.at]!.to) >= 0;
    let any = false;
    for (const one of wrote.records) {
      if (!beyond(one)) continue;
      if (one.shown) return "more";
      any = true;
    }
    return any || wrote.keys.some(beyond) ? "ask" : "none";
  }

  /** Everything a commit wrote in the whole of a lead's streams, once for each seat and kind: the keys, and each written record's entry there now and whether the seat is shown it, judged as `placed` judges it. */
  private wroteIn(seat: Principal, lead: Entries["lead"], kind: string, ctx: MatchContext): { readonly keys: readonly { readonly key: Key; readonly at: number }[]; readonly records: readonly { readonly key: Key; readonly at: number; readonly shown: boolean }[] } {
    const asked = ctx.seatKey(seat);
    return memoOf(ctx.wrote, `${asked}\u0000${kind}`, () => {
      const whole = this.wholeOf(lead, kind);
      const at = (key: Key) => whole.findIndex((range) => within(key, range));
      const keys = ctx.rest.flatMap((key) => (at(key) >= 0 ? [{ key, at: at(key) }] : []));
      const records: { key: Key; at: number; shown: boolean }[] = [];
      for (const id of ctx.records) {
        const record = this.recordOf(id);
        if (!record || isArchived(record.node) || record.node.kind !== kind) continue;
        const key = this.entryIn(lead, whole, kind, record, ctx.entries);
        if (!key) continue;
        const node = memoOf(ctx.served, JSON.stringify(lead.by === "K" ? [asked, "K", id] : [asked, id]), () => (lead.by === "K" ? this.served(seat, record.node, record.wrote) : this.shown(seat, record)));
        records.push({ key, at: at(key), shown: node !== undefined });
      }
      return { keys, records };
    });
  }

  /** The whole of each stream a lead reads, in its order: the kind's K, or F for each value its `where` leads with. */
  private wholeOf(lead: Entries["lead"], kind: string): readonly KeyRange[] {
    return memoOf(this.wholes, lead, () => (lead.by === "K" ? [layout.K.ofKind(kind)] : lead.field.map(({ field, value }) => layout.F.ofValue(kind, field, value))));
  }

  /**
   * THE LAST RECORD OF A KIND A SEAT IS SHOWN, among the entries a page of
   * it is read from, by its K key: read back from the end of each stream
   * until one is shown, judged as `placed` judges it. Null where none is;
   * undefined where the budget ran out first. Whether anything is past a
   * page's end is whether this is.
   */
  private lastShown(seat: Principal, lead: Entries["lead"], kind: string): Key | null | undefined {
    const whole = this.wholeOf(lead, kind);
    let last: Key | null = null;
    let spent = 0;
    for (const range of whole) {
      let to = range.to;
      for (let found = false; !found; ) {
        const rows = [...this.port.scan({ from: range.from, to, reverse: true, limit: 64 })];
        if (rows.length === 0) break;
        const records = this.load(rows.map(([key]) => String(decodeKey(key).at(-1))));
        for (const record of records) {
          if (++spent > this.budget) return undefined;
          if (!record || isArchived(record.node) || record.node.kind !== kind) continue;
          if (!(lead.by === "K" ? this.served(seat, record.node, record.wrote) : this.shown(seat, record))) continue;
          const key = this.kindKey(kind, record);
          if (last === null || compareKeys(key, last) > 0) last = key;
          found = true;
          break;
        }
        to = rows.at(-1)![0];
      }
    }
    return last;
  }

  /** A live record's entry in a page's streams, where it has one: its K key for K, the entry of the value it holds for F. */
  private entryIn(lead: Entries["lead"], ranges: readonly KeyRange[], kind: string, record: KeptRecord, memo: Map<string, Key | null>): Key | undefined {
    const id = record.node.id;
    if (lead.by === "K") {
      const key = memoOf(memo, `\u0000${id}`, () => this.kindKey(kind, record))!;
      return within(key, ranges[0]!) ? key : undefined;
    }
    for (const [at, { field }] of lead.field.entries()) {
      const key = memoOf(memo, `${field}\u0000${id}`, () => {
        const part = Object.hasOwn(record.node, field) ? indexedPart((record.node as Record<string, unknown>)[field]) : undefined;
        return part === undefined ? null : layout.F.entry(kind, field, part, record.rank, id);
      });
      if (key && within(key, ranges[at]!)) return key;
    }
    return undefined;
  }

  /**
   * A WINDOW CAUGHT UP FROM A SEQ (D7, a reconnect): the page now against
   * the records the caller held, and those it held that an op since `from`
   * touched, as they are served now. From before the log's horizon, where
   * the ops between are no longer the port's, every record it held is
   * served again as changed.
   */
  catchUp(seat: Principal, ask: SeatPageAsk, since: { readonly from: number; readonly held: readonly string[] }): WindowUpdate {
    this.holdReads(seat);
    const page = this.read(seat, ask).page;
    const touched = new Set<string>();
    const whole = since.from < this.horizon;
    for (let from = since.from; !whole && from < this.head; ) {
      const ops = this.logPage({ reason: "catch-up", from, limit: 256 });
      for (const op of ops.items) for (const id of touchedBy(op)) touched.add(id);
      from += Math.max(1, ops.items.length);
      if (ops.items.length === 0) break;
    }
    const held = new Set(since.held);
    const now = new Map(page.items.map((node) => [node.id, node]));
    return arrangedUpdate(
      {
        window: "catch-up",
        asOf: page.asOf,
        entered: page.items.filter((node) => !held.has(node.id)),
        changed: page.items.filter((node) => held.has(node.id) && (whole || touched.has(node.id))),
        left: since.held.filter((id) => !now.has(id)),
        count: page.count,
      },
      page,
    );
  }
}

/** A record a stream of an `own` or `via` read names: its rank and id, its K key, and why it is there. */
interface Candidate {
  readonly rank: string;
  readonly id: string;
  readonly key: Key;
  readonly by: "made" | "self" | "linked" | "field";
}

/** One stream of candidates in K order, read as the merge asks. */
interface Stream {
  /** The range it reads, which a window keeps; none for a stream held in memory. */
  readonly range?: KeyRange;
  peek(): Candidate | undefined;
  shift(): void;
  ended(): boolean;
  /** Reads on until it holds a candidate or ends; false where the budget stopped it first. */
  fill(mayRead: () => number, read: () => void): boolean;
}


/** A link as an act's working set holds it: the edge, and its place among the record's links. */
interface ActLink {
  readonly edge: GraphEdge;
  readonly key: Key;
}

/**
 * WHAT ONE ACT READS OF THE PORT, over all its runs: each record, its
 * links and who made it read once, since nothing is written while the act
 * runs. What was read of a record and its links counts against the act's
 * bytes once a run read the record, and what was read of its links once a
 * run walked them: what no run read costs the act nothing. A record's links
 * are read a relation one way at a time, by the counts E keeps, each with
 * the records at their far ends: a part of few links when the record is
 * first asked for, a part of many only once a run walked it, the fewest
 * first across every record asked together; once the act is past its bytes
 * it is `over`, the part being read and every part after it are not held,
 * and the act is run no further.
 */
interface ActReads {
  record(id: string): KeptRecord | undefined;
  /** Each record's links, and the parts of them (`linkPart`) not read, each a relation one way; a part of many links is read only where a walk `asked` for it. */
  links(ids: readonly string[], asked: readonly LinksAsked[], ahead: ReadonlySet<string>, own: ReadonlySet<string>): ReadonlyMap<string, { readonly links: readonly ActLink[]; readonly unheld: ReadonlySet<string> }>;
  maker(id: string): string | undefined;
  /** The link that carries an id (E's format 4), and whether this is the first time the act asked for it. */
  linkById(id: string): { readonly link: ActLink | undefined; readonly fresh: boolean };
  /** Every link the act found by its own id. */
  linksById(): readonly ActLink[];
  /** The records a run read: what was read of each counts against the act's bytes from now on. */
  touch(ids: Iterable<string>): void;
  /** The records whose links a run walked or judged a link by: what was read of their links counts from now on. */
  touchLinks(ids: Iterable<string>): void;
  /** How many links of a relation one way a record holds, where its counts were read. */
  count(id: string, relation: string, direction: LinkDirection): number | undefined;
  readonly over: boolean;
}

/** A walk along a record's links that its working set did not hold: one relation or any, one way or both. */
interface LinksAsked {
  readonly id: string;
  readonly relation: string | undefined;
  readonly direction: LinkDirection | undefined;
}

/** Whether a part of a record's links is one a walk along a relation (any, where none is named) one way (both, where none is) reads. */
function partAsked(part: string, relation: string | undefined, direction: LinkDirection | undefined): boolean {
  const [named, way] = part.split("\u0000");
  return (relation === undefined || named === relation) && (direction === undefined || way === direction);
}

/** A part of a record's links: one relation, one way. */
const linkPart = (relation: string, direction: LinkDirection): string => `${relation}\u0000${direction}`;

/** Whether an act's working set holds a record's links along a relation one way: any relation where none is named, both ways where no way is. */
function holdsLinks(linked: ReadonlyMap<string, ReadonlySet<string>>, id: string, relation: string | undefined, direction: LinkDirection | undefined): boolean {
  const unheld = linked.get(id);
  if (!unheld) return false;
  if (unheld.size === 0) return true;
  if (relation !== undefined && direction !== undefined) return !unheld.has(linkPart(relation, direction));
  for (const part of unheld) if (partAsked(part, relation, direction)) return false;
  return true;
}

function actReads(pending: Pending, most: number): ActReads {
  const records = new Map<string, KeptRecord | undefined>();
  const links = new Map<string, { readonly links: ActLink[]; readonly unheld: Set<string>; readonly counts: ReadonlyMap<string, number> }>();
  const makers = new Map<string, string | undefined>();
  // What was read for each record (its own bytes, its links' and their far ends'), and the sum of it for the records a run read.
  const spent = new Map<string, number>();
  const charged = new Set<string>();
  const sizes = new Map<string, number>();
  // What was read ahead of any run of each record's links, for records no run has read yet: each its own, so none turns on another.
  const readAhead = new Map<string, number>();
  let bytes = 0;
  const spend = (id: string, by: number): void => {
    spent.set(id, (spent.get(id) ?? 0) + by);
    if (charged.has(id)) bytes += by;
  };
  const charge = (id: string): void => {
    if (charged.has(id)) return;
    charged.add(id);
    bytes += spent.get(id) ?? 0;
  };
  // What a record's links cost is kept apart from what the record does: the first counts once a run walked its links, the second once a run read it.
  const linksOf = (id: string): string => `\u0000${id}`;
  const record = (id: string): KeptRecord | undefined => {
    if (records.has(id)) return records.get(id);
    const value = pending.get(layout.records.entry(id));
    sizes.set(id, value?.length ?? 0);
    spend(id, value?.length ?? 0);
    const read = value === undefined ? undefined : decodeRecord(value);
    records.set(id, read);
    return read;
  };
  // Links an act named by their own ids, and the parts of links read on along a walk (`links`).
  const byId = new Map<string, ActLink | undefined>();
  const chained = new Map<string, Set<string>>();
  // What each walk's chain has read, by the part it began from.
  const budgets = new Map<string, { records: number; bytes: number; readonly passed: Set<string> }>();
  // What each part read cost, records and bytes, so every chain that passes it pays the same.
  const partCost = new Map<string, { readonly records: number; readonly bytes: number }>();
  // The parts of each record's links read ahead of any run and passed by no walk since: held for the act only once a run read the record or walked them (`links`).
  const aheadOnly = new Map<string, Set<string>>();
  // How many times the act's runs asked for links: a run's walks are read on the next.
  let calls = 0;
  const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  const farOf = (edge: GraphEdge, part: string): string => (part.endsWith("\u0000out") ? edge.to : edge.from);
  // A record's counts of links, read once: each part of its links not read yet.
  const countsOf = (id: string): { readonly links: ActLink[]; readonly unheld: Set<string>; readonly counts: ReadonlyMap<string, number> } => {
    const had = links.get(id);
    if (had) return had;
    const parts = new Map<string, number>();
    for (const [key, value] of pending.scan(prefixRange(["E#", id]))) {
      spend(linksOf(id), key.length + value.length);
      const tuple = decodeKey(key);
      parts.set(linkPart(tuple[2] as string, tuple[3] as LinkDirection), decodeNumber(value));
    }
    const held = { links: [], unheld: new Set(parts.keys()), counts: parts };
    links.set(id, held);
    return held;
  };
  // One part of a record's links read, with the records at their far ends: held, or not where it took the act past its bytes or a read ahead past its own.
  const readPart = (id: string, part: string, unasked: boolean): readonly ActLink[] | undefined => {
    const ahead = readAhead.get(id) ?? 0;
    if (unasked && ahead >= MOST_READ_AHEAD) return undefined;
    const before = spent.get(linksOf(id)) ?? 0;
    const past = (): boolean => bytes > most || (unasked && ahead + (spent.get(linksOf(id)) ?? 0) - before > MOST_READ_AHEAD);
    const held = links.get(id)!;
    const [relation, direction] = part.split("\u0000") as [string, LinkDirection];
    const range = layout.E.of(id, relation, direction);
    const found: ActLink[] = [];
    let from = range.from;
    for (;;) {
      const page = pending.scanSome({ from, to: range.to }, LINKS_PAGE);
      for (const [key, value] of page) {
        spend(linksOf(id), key.length + value.length);
        const edge = parsed<GraphEdge>(value);
        found.push({ edge, key: encodeKey([decodeKey(key)[4] as string]) });
        // Each far end costs the part its bytes, whatever read it first, so what a part costs turns on nothing else the act read.
        const far = direction === "out" ? edge.to : edge.from;
        record(far);
        spend(linksOf(id), sizes.get(far) ?? 0);
        if (past()) break;
      }
      if (page.length < LINKS_PAGE || past()) break;
      from = Uint8Array.from([...page.at(-1)![0], 0]);
    }
    const over = past();
    // A part read past the bytes is not held: the act is judged on none of it.
    if (bytes > most) return undefined;
    if (over) {
      // Cut ahead of any run: held to none of it, so read whole once a run asks, and counted then.
      readAhead.set(id, MOST_READ_AHEAD);
      spent.set(linksOf(id), before);
      return undefined;
    }
    if (unasked) readAhead.set(id, ahead + (spent.get(linksOf(id)) ?? 0) - before);
    partCost.set(`${id}\u0000${part}`, { records: found.length, bytes: (spent.get(linksOf(id)) ?? 0) - before });
    if (unasked) {
      if (!aheadOnly.has(id)) aheadOnly.set(id, new Set());
      aheadOnly.get(id)!.add(part);
    }
    held.links.push(...found);
    held.unheld.delete(part);
    return found;
  };
  // The links of one part of a record's links, as they were read.
  const partLinks = (id: string, part: string): readonly ActLink[] => {
    const [relation, direction] = part.split("\u0000") as [string, LinkDirection];
    return links.get(id)!.links.filter(({ edge }) => edge.kind === relation && (direction === "out" ? edge.from === id : edge.to === id));
  };
  return {
    get over() {
      return bytes > most;
    },
    record,
    touch(ids) {
      // A record a run read, and what was read of its links with it.
      for (const id of ids) {
        charge(id);
        charge(linksOf(id));
      }
    },
    touchLinks(ids) {
      for (const id of ids) charge(linksOf(id));
    },
    count(id, relation, direction) {
      return links.get(id)?.counts.get(linkPart(relation, direction));
    },
    links(ids, asked, ahead, own) {
      calls++;
      // A record not read yet: its counts, and every part of few links; a part of many only once a run walked it (`asked`).
      for (const id of new Set(ids)) countsOf(id);
      const reading: { readonly id: string; readonly part: string; readonly count: number; readonly unasked: boolean; readonly along: boolean; readonly read?: true }[] = [];
      for (const id of new Set(ids)) {
        const held = links.get(id)!;
        // A part read ahead that a run now walks is read already: taken from what was read, as it would be read now.
        for (const part of aheadOnly.get(id) ?? []) {
          if (!asked.some((one) => one.id === id && partAsked(part, one.relation, one.direction))) continue;
          const along = asked.some((one) => one.id === id && one.relation !== undefined && one.direction !== undefined && partAsked(part, one.relation, one.direction));
          reading.push({ id, part, count: held.counts.get(part)!, unasked: false, along, read: true });
        }
        for (const part of held.unheld) {
          const count = held.counts.get(part)!;
          const walked = asked.some((one) => one.id === id && partAsked(part, one.relation, one.direction));
          // A part no run asked for, of a record no run read: read ahead, within bytes of its own.
          const unasked = !walked && !charged.has(linksOf(id));
          // A walk along one relation one way goes on along it from the records it reaches (`chained`).
          const along = asked.some((one) => one.id === id && one.relation !== undefined && one.direction !== undefined && partAsked(part, one.relation, one.direction));
          if (walked || (count <= LINKS_READ_UNASKED && (!unasked || ahead.has(id)))) reading.push({ id, part, count, unasked, along });
        }
      }
      // Read together, the fewest first across every record: one record with many links leaves the others' few held.
      reading.sort((a, b) => a.count - b.count || order(a.id, b.id) || order(a.part, b.part));
      const onward: { readonly id: string; readonly part: string; readonly from: string }[] = [];
      for (const { id, part, unasked, along, read } of reading) {
        if (bytes > most) break;
        const found = read ? partLinks(id, part) : readPart(id, part, unasked);
        // Chains start only in the act's first runs that walk (`CHAINED_RUNS`): later runs read on a link at a time.
        if (found && calls <= CHAINED_RUNS && (along || chained.get(id)?.has(part))) for (const { edge } of found) onward.push({ id: farOf(edge, part), part, from: `${id}\u0000${part}` });
      }
      // On along the walked relation, the same way, from each record it reached, while each holds few links of it: a chain of `follows` read in one run, not a link a run. Counted only once a run reads it, as any other part.
      // Each walk's chain within a budget of its own, so how far one reads turns on nothing another walk reaches: a chain pays for each part it passes, whichever read it first, and goes on through it.
      while (onward.length > 0 && bytes <= most) {
        const { id, part, from } = onward.shift()!;
        const key = `${id}\u0000${part}`;
        const budget = budgets.get(from) ?? { records: 0, bytes: 0, passed: new Set<string>() };
        budgets.set(from, budget);
        if (budget.passed.has(key)) continue;
        if (budget.records >= MOST_CHAINED || budget.bytes >= MOST_CHAINED_BYTES) continue;
        const held = countsOf(id);
        const read = held.counts.has(part) && !held.unheld.has(part);
        if (!read && (!held.unheld.has(part) || held.counts.get(part)! > LINKS_READ_UNASKED)) continue;
        const found = read ? partLinks(id, part) : readPart(id, part, false);
        if (!found) continue;
        budget.passed.add(key);
        // A part a walk passed is the walk's own, whatever read it first.
        aheadOnly.get(id)?.delete(part);
        if (!chained.has(id)) chained.set(id, new Set());
        chained.get(id)!.add(part);
        const cost = partCost.get(key) ?? { records: found.length, bytes: 0 };
        budget.records += cost.records;
        budget.bytes += cost.bytes;
        for (const { edge } of found) onward.push({ id: farOf(edge, part), part, from });
      }
      // A part read ahead of any run is held for the act only for the record it is on (`own`), one a run read, or one whose part a run walked or a chain passed.
      for (const one of asked) {
        const parts = aheadOnly.get(one.id);
        if (parts) for (const part of parts) if (partAsked(part, one.relation, one.direction)) parts.delete(part);
      }
      return new Map(
        [...new Set([...ids, ...chained.keys()])].map((id) => {
          const held = links.get(id)!;
          const unread = aheadOnly.get(id);
          if (!unread || unread.size === 0 || own.has(id) || charged.has(linksOf(id))) return [id, held];
          // A link is held where a part of its record that holds it is: a link of a record to itself by either way.
          const shown = (edge: GraphEdge): boolean => (edge.from === id && !unread.has(linkPart(edge.kind, "out"))) || (edge.to === id && !unread.has(linkPart(edge.kind, "in")));
          return [id, { links: held.links.filter(({ edge }) => shown(edge)), unheld: new Set([...held.unheld, ...unread]) }];
        }),
      );
    },
    linkById(id) {
      if (byId.has(id)) return { link: byId.get(id), fresh: false };
      const value = pending.get(layout.E.linkId(id));
      // A read the run made by the id it was handed: counted at once, whatever it found.
      const key = `\u0001${id}`;
      charge(key);
      spend(key, layout.E.linkId(id).length + (value?.length ?? 0));
      const link = value === undefined ? undefined : (([rank, edge]) => ({ edge, key: encodeKey([rank]) }))(parsed<[string, GraphEdge]>(value));
      byId.set(id, link);
      return { link, fresh: true };
    },
    linksById() {
      return [...byId.values()].filter((link): link is ActLink => link !== undefined);
    },
    maker(id) {
      if (makers.has(id)) return makers.get(id);
      const value = pending.get(makerKey(id));
      spend(id, value?.length ?? 0);
      const maker = value === undefined ? undefined : text(value);
      makers.set(id, maker);
      return maker;
    },
  };
}

/**
 * WHETHER A RECORD PAST AN ACT'S WORKING SET HOLDS A `unique` VALUE: one
 * read of F, of the texts that fold as it does (two texts `nameKey` calls
 * equal fold alike), of the text as written, or of the number, each
 * compared as the memory store compares it (`uniqueKeyOf`). F keeps live
 * records only, as the memory store's check reads them. Read a page at a
 * time, and no further than the first.
 */
function heldBeyond(pending: Pending, ask: UniqueAsk, held: ReadonlySet<string>): boolean {
  for (const [key] of holderEntries(pending, ask)) {
    const tuple = decodeKey(key);
    const id = tuple[tuple.length - 1] as string;
    if (id === ask.id || held.has(id)) continue;
    if (holdsAsked(tuple, ask)) return true;
  }
  return false;
}

/**
 * THE HOLDERS OF A VALUE AMONG ENTRIES IN RANK ORDER (`seen`: F of a
 * `where`'s values, C of what a seat made), a step at a time: from each
 * holder, to the first entry at or past it any of `seen` holds, and on to
 * the next holder at or past that, so the records off the reads are passed
 * in ranges. Each step yields whether the holder it met counts, or false
 * where it only moved on.
 */
function* stepsAlong(pending: Pending, ask: UniqueAsk, seen: readonly Ranked[], counts: (id: string) => boolean): Generator<boolean> {
  if (seen.length === 0) return;
  const tail = (key: Key): [string, string] => {
    const tuple = decodeKey(key);
    return [tuple.at(-2) as string, tuple.at(-1) as string];
  };
  const order = (a: readonly [string, string], b: readonly [string, string]): number => compareKeys(encodeKey([...a]), encodeKey([...b]));
  // Each way the value is written (a text folds several alike), its entries in rank order.
  const range = holderRange(ask);
  for (let variant = pending.scanSome(range, 1)[0]; variant !== undefined; ) {
    const prefix = decodeKey(variant[0]).slice(0, -2) as KeyPart[];
    const written = prefixRange(prefix);
    let from = written.from;
    for (;;) {
      const holder = pending.scanSome({ from, to: written.to }, 1)[0];
      if (!holder) break;
      const at = tail(holder[0]);
      // The first entry at or past it the seat's reads hold.
      let next: [string, string] | undefined;
      for (const one of seen) {
        const entry = pending.scanSome({ from: one.at(at[0], at[1]), to: one.range.to }, 1)[0];
        if (!entry) continue;
        const there = tail(entry[0]);
        if (!next || order(there, next) < 0) next = there;
      }
      if (!next) break;
      if (order(next, at) === 0) {
        yield counts(at[1]);
        from = past(holder[0]);
      } else {
        yield false;
        from = encodeKey([...prefix, next[0], next[1]]);
      }
    }
    variant = pending.scanSome({ from: written.to, to: range.to }, 1)[0];
  }
}

/**
 * WHETHER A RECORD PAST AN ACT'S WORKING SET, IN ONE OF THE ASKED SCOPES,
 * HOLDS A VALUE HELD WITHIN A RELATION (`unique: { within: "team" }`): one
 * linked to a record the asker links to through it, or, where the asker
 * links to none, one that links to none either. F keeps the field once
 * more by scope (`scopedField`), so each scope is one read of its holders
 * of the value, a page at a time, however many other scopes hold it. The
 * first holder in scope found answers. The asker's own links are the
 * working set's, as the act leaves them (`UniqueAsk.scopes`).
 */
function heldInScope(pending: Pending, ask: UniqueAsk, held: ReadonlySet<string>): boolean {
  const name = scopedField(ask.field, relationWithin(ask.within)!);
  for (const scope of ask.scopes!.length === 0 ? [null] : ask.scopes!)
    for (const [key] of paged(pending, holderRange(ask, name, [scope]))) {
      const tuple = decodeKey(key);
      const id = tuple[tuple.length - 1] as string;
      if (id !== ask.id && !held.has(id) && holdsAsked(tuple, ask, 4)) return true;
    }
  return false;
}

/** The F range of a value a `unique` field holds: the number, the text as written, or every text that folds as it does; under `name` after `scope` where it is kept by scope. */
const holderRange = (ask: UniqueAsk, name = ask.field, scope: readonly IndexedValue[] = []): KeyRange =>
  typeof ask.value === "number" ? layout.F.ofValue(ask.kind, name, [...scope, ask.value]) : ask.asWritten ? layout.F.ofValue(ask.kind, name, [...scope, { folded: ask.value }]) : layout.F.alike(ask.kind, name, ask.value, scope);

/** Whether an F entry's value, at `at` in its key, compares as the asked one (`uniqueKeyOf`). */
function holdsAsked(tuple: readonly unknown[], ask: UniqueAsk, at = 3): boolean {
  const part = tuple[at];
  const value = part !== null && typeof part === "object" && "folded" in part ? (part as { folded: unknown }).folded : part;
  return uniqueKeyOf(value, ask.asWritten) === ask.key;
}

/** Entries in rank order a step reads along (`stepsAlong`): a reach's, without what it keeps apart. */
type Ranked = Pick<RankedReach, "range" | "at">;

/** How many reads what a seat may reach takes before the holders of a value are read whole beside it (`heldInSight`). */
const REACH_HEAD_START = 256;

/** How many entries one read of an index takes. */
const HOLDERS_PAGE = 64;

/** How many ids under one a mint starts from one read asks of (`takenUnder`). */
const TAKEN_PAGE = 64;
const FIRST_TAKEN_PAGE = 8;

/** A range's entries in key order, read a page at a time as they are asked for, the group's writes so far among them. */
function* paged(pending: Pending, range: KeyRange, page = HOLDERS_PAGE): Generator<[Key, Bytes]> {
  let from = range.from;
  for (;;) {
    const found = pending.scanSome({ from, to: range.to }, page);
    yield* found;
    if (found.length < page) return;
    from = past(found.at(-1)![0]);
  }
}

/** Every F entry of the asked value, a page at a time. */
const holderEntries = (pending: Pending, ask: UniqueAsk) => paged(pending, holderRange(ask));

function fixedStream(candidates: readonly Candidate[]): Stream {
  const buffer = [...candidates];
  return { peek: () => buffer[0], shift: () => void buffer.shift(), ended: () => buffer.length === 0, fill: () => true };
}

/**
 * STREAMS MERGED IN K ORDER, each record once. Every stream is filled
 * before the least is taken, so where the budget stops a stream the merge
 * stops there too (`starved`): nothing past the last record taken was passed.
 */
function merging(streams: readonly Stream[], mayRead: () => number, read: () => void): { next(): Candidate | undefined; readonly starved: boolean } {
  let starved = false;
  let last: Candidate | undefined;
  // Until one record is taken, each stream may read one row past the budget: a page always moves its cursor on.
  const room = (): number => Math.max(mayRead(), last === undefined ? 1 : 0);
  return {
    next() {
      if (starved) return undefined;
      let least: Candidate | undefined;
      for (const stream of streams) {
        for (;;) {
          if (!stream.fill(room, read)) {
            starved = true;
            return undefined;
          }
          // The same record again (another link to it, or what it made and reached both): taken once.
          const head = stream.peek();
          if (head && last && compareKeys(head.key, last.key) === 0) stream.shift();
          else break;
        }
        const head = stream.peek();
        if (head && (!least || compareKeys(head.key, least.key) < 0)) least = head;
      }
      if (!least) return undefined;
      for (const stream of streams) if (stream.peek() && compareKeys(stream.peek()!.key, least.key) === 0) stream.shift();
      return (last = least);
    },
    get starved() {
      return starved;
    },
  };
}

/** Whether a match reads a window again for the clock: always where it follows one window; otherwise where the clock has passed what it holds. */
const clockMoved = (held: Held, ctx: Pick<MatchContext, "clock" | "follow">): boolean => ctx.follow === true || clockPassed(held, ctx.clock);

/** Whether the sight clock is at another instant than a window that may turn on it was read at: when one is read again turns on the clock and the declaration alone, never on when a record it holds, or one it was not shown, flips. */
const clockPassed = (held: Held, clock: number | undefined): boolean => held.clock !== clock && (held.timed || clock === undefined || held.clock === undefined);

/** A list ask's limit, as a read takes it. */
const limitOf = (ask: SeatPageAsk): number => Math.max(0, Math.floor(ask.limit));

/** Whether a page brought to a commit can lend its first records to a shorter window's (`PortStore.derived`): read from its entries, whole, counted exactly. */
const derivable = (held: Held): boolean => held.entries !== undefined && held.page.partly !== true && held.page.count.exact;

/** Each object as JSON, worked out once while it is held. */
/** Whether any of a set's members is in another. */
function someIn(some: ReadonlySet<string>, other: ReadonlySet<string>): boolean {
  for (const one of some) if (other.has(one)) return true;
  return false;
}

/** A record window's ask as the store takes it: the id as given, its neighbors a whole number, at most `MOST_NEIGHBORS`. */
function recordAskOf(ask: RecordWindowAsk): RecordWindowAsk {
  if (typeof ask?.id !== "string") throw new TypeError("A record window names a record by its id.");
  const neighbors = typeof ask.neighbors === "number" && Number.isFinite(ask.neighbors) ? Math.min(MOST_NEIGHBORS, Math.max(0, Math.floor(ask.neighbors))) : 0;
  return { id: ask.id, neighbors };
}

function heldKindsOf(kinds: Iterable<string> | undefined): ReadonlySet<string> {
  return kinds ? new Set([...kinds].filter((kind) => typeof kind === "string")) : NO_KINDS;
}

/** What moved between a record window's pages: records that entered, changed and left, the record and its neighbors alike; undefined where nothing it says moved. */
function recordDelta(before: RecordPage, after: RecordPage): Omit<RecordWindowUpdate, "window"> | undefined {
  const drawn = (page: RecordPage) => new Map((page.record ? [page.record, ...page.neighbors] : []).map((node) => [node.id, node]));
  const was = drawn(before);
  const now = drawn(after);
  const entered = [...now.values()].filter((node) => !was.has(node.id));
  const changed = [...now.values()].filter((node) => was.has(node.id) && JSON.stringify(was.get(node.id)) !== JSON.stringify(node));
  const left = [...was.keys()].filter((id) => !now.has(id));
  // Whether a count is exact turns on how many links a read judged, the seat's or not: told with a change the seat sees, never alone.
  const linksOf = (page: RecordPage) => JSON.stringify(page.links.map((one) => [one.relation, one.direction, one.ids, one.count.count]));
  const moved = entered.length > 0 || changed.length > 0 || left.length > 0 || linksOf(before) !== linksOf(after) || before.count.count !== after.count.count;
  if (!moved) return undefined;
  return { asOf: after.asOf, entered, changed, left, links: after.links, count: after.count, ...(after.partly ? { partly: true as const } : {}) };
}

function keyedOnce(): (one: object) => string {
  const keys = new WeakMap<object, string>();
  return (one) => memoOf(keys, one, () => JSON.stringify(one));
}

/** Whether two records name the same ids (each list sorted). */
function sameNames(a: readonly string[] | undefined, b: readonly string[]): boolean {
  return a !== undefined && (a === b || (a.length === b.length && a.every((id, at) => id === b[at])));
}

/** A value as F keys it, as text: what tells two values apart. */
function keyed(value: IndexedValue): string {
  return hexOf(layout.F.count("", "", value));
}

/** Every record an op wrote, as its primitives and it say. */
function touchedBy(op: Operation): string[] {
  const out = new Set<string>(op.writes ?? []);
  for (const primitive of op.primitives) {
    if (primitive.op === "add-node" || primitive.op === "remove-node") out.add(primitive.node.id);
    else if (primitive.op === "add-edge" || primitive.op === "remove-edge") (out.add(primitive.edge.from), out.add(primitive.edge.to));
    else out.add(primitive.id);
  }
  return [...out];
}

/** An update of an arranged list carries its page's order and its groups: a change may move a record within the page, or between groups off it. */
function arrangedUpdate<U extends Omit<WindowUpdate, "window">>(update: U, page: SeatPage): U {
  if (page.arranged === undefined) return update;
  return { ...update, order: page.items.map((node) => node.id), ...(page.groups ? { groups: page.groups } : {}), ...(page.lost ? { lost: true as const } : {}) };
}


/** Whether an arranged list's order or groups moved, where nothing entered or left. */
function arrangedMoved(before: SeatPage, now: SeatPage): boolean {
  if (now.arranged === undefined) return false;
  if (before.lost !== now.lost) return true;
  if (before.items.length !== now.items.length || before.items.some((node, at) => node.id !== now.items[at]!.id)) return true;
  // A group's count as of a seq moves with every change anywhere: compared by how many and whether exact.
  const said = (page: SeatPage) => JSON.stringify((page.groups ?? []).map((group) => [group.value, group.label, group.count.count, group.count.exact, group.closed, group.shut, group.onPage]));
  return said(before) !== said(now);
}

function delta(before: readonly AnyGraphNode[], page: SeatPage, wrote: (id: string) => boolean, said: WeakMap<AnyGraphNode, string> = new WeakMap(), sameIds = false, ids?: { readonly was: ReadonlySet<string>; readonly now: ReadonlySet<string> }): Omit<WindowUpdate, "window"> {
  const json = (node: AnyGraphNode): string => memoOf(said, node, () => JSON.stringify(node));
  // The same records in the same places: only those written may have changed.
  if (sameIds || (page.items.length === before.length && page.items.every((node, at) => node.id === before[at]!.id)))
    return { asOf: page.asOf, entered: [], changed: page.items.filter((node, at) => node !== before[at] && wrote(node.id) && json(node) !== json(before[at]!)), left: [], count: page.count };
  const was = ids?.was ?? new Set(before.map((node) => node.id));
  const now = ids?.now ?? new Set(page.items.map((node) => node.id));
  // Each record on both, as it was: only those that may have changed are looked up.
  const prior = new Map<string, AnyGraphNode>();
  for (const node of before) if (now.has(node.id) && wrote(node.id)) prior.set(node.id, node);
  return {
    asOf: page.asOf,
    entered: page.items.filter((node) => !was.has(node.id)),
    changed: page.items.filter((node) => prior.has(node.id) && node !== prior.get(node.id) && json(node) !== json(prior.get(node.id)!)),
    left: before.filter((node) => !now.has(node.id)).map((node) => node.id),
    count: page.count,
  };
}

/** Everything of a declaration a port's shape keeps, said where what differs cannot be told apart. */
const EVERY_SHAPE_PART = "required fields, choices, people kinds, fields its `where` sights lead with or `unique` fields";

/**
 * OPEN AN APP THROUGH ITS PORT: reads the head and the formats, and
 * nothing whole (D6). Refuses a port whose formats it does not know (D10).
 */
export function openPortStore<S extends AnySchema>(options: PortStoreOptions<S>): PortStore<S> {
  const store = new PortStore<S>(options);
  store.holdShape();
  const formats = store.formats();
  for (const [index, version] of Object.entries(formats)) {
    const known = (layoutFormats as Record<string, number>)[index];
    if (known !== undefined && version > known) throw new RangeError(`This port keeps ${index} in format ${version}, which this version of Graview does not read (it reads ${known}).`);
    // The format right before this version's, read as it was, by the path it declares (`FORMAT_PATHS`): what it lacks is built in steps (`stepIndexRebuild`) or from the log.
    if (known !== undefined && version === known - 1 && formatPathOf(index, version) !== undefined) continue;
    // An index this version keeps, written in an earlier format, lacks what this version reads from it: built again from the log, not read (D10).
    if (known !== undefined && version < known && KEPT_INDEXES.includes(index as never)) throw new RangeError(`This port keeps ${index} in format ${version}, written by an earlier version of Graview; this version keeps format ${known}. Build the port again from the app's log.`);
  }
  if (options.limits !== undefined && !store.keepsTotals()) throw new RangeError(PORT_KEEPS_NO_TOTALS);
  return store;
}
