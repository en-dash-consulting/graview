import "../field-sight.js";
import { isArchived } from "../graph/archived.js";
import { isTouchedField } from "../graph/touched.js";
import { type AnyGraphNode } from "../graph/types.js";
import { actingAs, grantsTo, isBounded, isSystem, seatedIn } from "../permissions/policy.js";
import { SIGHT_CONDITIONS } from "../permissions/conditions/index.js";
import { admitsSeat } from "../permissions/sight.js";
import { type Principal, type Sight } from "../permissions/types.js";
import { dayZoneOf } from "../store/day-zone.js";
import type { AnySchema } from "../schema/schema.js";
import { compareKeys, decodeKey, type Key, type KeyRange } from "./key.js";
import { MODULES_KEY, EVERY_SEAT, idShaped, type KeptRecord } from "./kept.js";
import { indexedPart } from "./field-index.js";
import { layout, type LinkDirection } from "./layouts.js";
import { type SeatPageGroup } from "./arranged-page.js";
import { isoToday } from "../days.js";
import { cursorAfter, type Count } from "./seams.js";
import { PortStore, touchedBy, type SeatPageAsk, type SeatPage, type Entries, type Read, NO_KINDS, memoOf, past, within } from "./port-store.js";

/**
 * `@graview/core/storage/windows`'s store side: THE WINDOWS A HOST HOLDS
 * OPEN ON A PORT STORE, each told what a commit moved in it (D1, D7). Its
 * own module, so a host that opens, pages, counts and acts through the port
 * and keeps no window open loads none of it.
 */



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
  readonly wrote: Map<string, ReturnType<PortWindows<AnySchema>["wroteIn"]>>;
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

/** An update of an arranged list carries its page's order and its groups: a change may move a record within the page, or between groups off it. */
function arrangedUpdate<U extends Omit<WindowUpdate, "window">>(update: U, page: SeatPage): U {
  if (page.arranged === undefined && page.narrowed === undefined) return update;
  return { ...update, order: page.items.map((node) => node.id), ...(page.groups ? { groups: page.groups } : {}), ...(page.lost ? { lost: true as const } : {}) };
}


/** Whether an arranged list's order or groups moved, where nothing entered or left. */
function arrangedMoved(before: SeatPage, now: SeatPage): boolean {
  if (now.arranged === undefined && now.narrowed === undefined) return false;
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


/** Whether a match reads a window again for the clock: always where it follows one window; otherwise where the clock has passed what it holds. */
const clockMoved = (held: Held, ctx: Pick<MatchContext, "clock" | "follow">): boolean => ctx.follow === true || clockPassed(held, ctx.clock);

/** Whether the sight clock is at another instant than a window that may turn on it was read at: when one is read again turns on the clock and the declaration alone, never on when a record it holds, or one it was not shown, flips. */
const clockPassed = (held: Held, clock: number | undefined): boolean => held.clock !== clock && (held.timed || clock === undefined || held.clock === undefined);

/** Whether a page brought to a commit can lend its first records to a shorter window's (`PortStore.derived`): read from its entries, whole, counted exactly. */
const derivable = (held: Held): boolean => held.entries !== undefined && held.page.partly !== true && held.page.count.exact;

/** What narrows a list ask and puts it in order, as text: windows of one seat and kind asked otherwise are other lists. */
const narrowingOf = (ask: SeatPageAsk): string => (ask.where === undefined && ask.order === undefined ? "" : JSON.stringify([ask.where ?? [], ask.order ?? []]));

/** What narrows a list ask and puts it in order, to read its count or its next records by. */
const narrowed = (ask: SeatPageAsk): Pick<SeatPageAsk, "where" | "order"> => ({ ...(ask.where ? { where: ask.where } : {}), ...(ask.order ? { order: ask.order } : {}) });

/** The ids a list ask's relation terms name, once an ask. */
const termIds = new WeakMap<SeatPageAsk, ReadonlySet<string>>();
const namedByTerms = (ask: SeatPageAsk): ReadonlySet<string> => memoOf(termIds, ask, () => new Set((ask.where ?? []).flatMap((term) => ("relation" in term ? term.values : []))));

/** A lead's streams as text: two windows of one seat and kind read by other streams judge what a commit wrote apart. */
const leadKey = (lead: Entries["lead"]): string => (lead.by === "K" ? "K" : JSON.stringify(lead.field.map(({ field, value }) => [field, value])));

/** A list ask's limit, as a read takes it. */
const limitOf = (ask: SeatPageAsk): number => Math.max(0, Math.floor(ask.limit));


export class PortWindows<S extends AnySchema = AnySchema> {
  constructor(readonly store: PortStore<S>) {
    // Every commit through the store from here on reaches the windows open on it: one set of windows a store, or a commit would reach only the last.
    if (store.committedKeys) throw new Error("This store's windows are open already: ask `portWindows(store)` for them.");
    store.committedKeys = (keys) => this.match(keys);
  }

  /** The whole of each stream a lead reads (`wholeOf`). */
  private readonly wholes = new WeakMap<Entries["lead"], readonly KeyRange[]>();
  private readonly windows = new Map<string, PortWindow>();
  /** What each open window holds, by its id; shared by windows that hold the same. */
  private readonly held = new Map<string, Held>();
  /** The reads the windows opened at one head and instant share. */
  private opened?: { readonly head: number; readonly held: Map<string, Held> };
  /** Whether windows are being told of a commit, and the keys of commits their listeners made meanwhile. */
  private matching = false;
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
    this.store.holdReads(seat);
    // Windows a seat opens alike at one head and one instant, under one budget, read alike: the first one's read is theirs too.
    const clock = this.store.clockNow();
    if (this.opened?.head !== this.store.head || this.opened.held.size >= 256) this.opened = { head: this.store.head, held: new Map() };
    const asked = JSON.stringify([seat, ask, this.store.budget]);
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
    const own = clock !== undefined && this.store.flips === undefined ? (this.store.flips = { at: clock, next: Infinity }) : undefined;
    try {
      const { page, ranges, counted = [], entries, day } = this.store.read(seat, ask);
      const names = this.namesOf(page.items.map((node) => node.id), new Map());
      const named = new Set([...names.values()].flat());
      const wide = this.seesThroughOthers(seat);
      return { seat, ask, page, ranges, counted, drawn: new Set(page.items.map((node) => node.id)), selves: this.selvesOf(seat, ask.kind), named, names, wide, seen: wide ? this.seenOf(seat, named, seen) : new Map(), clock, flipAt: own ? own.next : Infinity, timed: clock !== undefined && this.timedFor(seat), ...(entries ? { entries } : {}), ...(day !== undefined ? { day } : {}) };
    } finally {
      if (own) this.store.flips = undefined;
    }
  }

  /** Whether what a seat is shown may turn on the sight clock: one of the sights granted it reads the clock, or it is bounded by another seat's. Said by the declaration and the seat, never by the records. */
  private timedFor(seat: Principal): boolean {
    const sights = (this.store.policy?.sees ?? []) as readonly Sight[];
    const seated = seatedIn(this.store.judging as never, seat);
    if (isSystem(seated)) return false;
    if (isBounded(seated)) return true;
    const acting = actingAs(seated);
    return sights.some((sight) => grantsTo(sight, acting) && admitsSeat(sight, seat) && SIGHT_CONDITIONS.some((condition) => condition.readsClock && condition.carried(sight)));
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

  /** Whether whether a seat sees some record may turn on another record: a seat bounded by another's, or a sight granted it that is its own, `via`, or carries more than a `where`. */
  private seesThroughOthers(seat: Principal, kinds?: ReadonlySet<string>): boolean {
    const sights = (this.store.policy?.sees ?? []) as readonly Sight[];
    if (sights.length === 0) return false;
    const seated = seatedIn(this.store.judging as never, seat);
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
    if (now === undefined) memo.set(id, (now = this.store.recordOf(id) ? this.store.seesId(seat, id) : null));
    return now;
  }

  /** What each drawn record names in any field but the touched ones, as the port keeps it (not as served, which may have cleared one), sorted; once a record in a memo. */
  private namesOf(ids: readonly string[], memo: Map<string, readonly string[]>): ReadonlyMap<string, readonly string[]> {
    const unread = ids.filter((id) => !memo.has(id));
    if (unread.length > 0)
      this.store.load(unread).forEach((record, at) => {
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
    const lead = this.store.leadFor(seat, kind);
    return lead.by === "C and E" ? lead.me : [];
  }

  /** Records a window draws that a commit wrote, as the seat is served each now, judged once a commit for each seat and record. */
  private shownNow(seat: Principal, written: readonly AnyGraphNode[], memo: Map<string, AnyGraphNode | undefined>, asked = JSON.stringify(seat)): (AnyGraphNode | undefined)[] {
    const key = (id: string) => JSON.stringify([asked, id]);
    const unjudged = written.filter((node) => !memo.has(key(node.id)));
    if (unjudged.length > 0) this.store.load(unjudged.map((node) => node.id)).forEach((record, at) => memo.set(key(unjudged[at]!.id), this.store.shown(seat, record)));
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
    this.store.holdReads(seat);
    const asked = recordAskOf(ask);
    const heldKinds = heldKindsOf(options.heldKinds);
    const clock = this.store.clockNow();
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
    if (heldKinds.has(kind) && !isBounded(seat) && !isArchived(record.node) && this.store.isUnsighted(kind)) return this.store.served(seat, record.node, record.wrote);
    return this.store.shown(seat, record);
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
    this.store.servable(seat);
    const asOf = this.store.head;
    const watched = new Set<string>([ask.id]);
    const kinds = new Set<string>();
    /** Every id the records named name, watched, and the kinds of those kept. */
    const watchNames = (named: readonly string[]): void => {
      const names = [...new Set([...this.namesOf(named, new Map()).values()].flat())].filter((name) => !watched.has(name));
      for (const name of names) watched.add(name);
      for (const record of this.store.load(names)) if (record) kinds.add(record.node.kind);
    };
    const kept = this.store.recordOf(ask.id);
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
    const relations = this.store.relations;
    // Each relation one way is judged under a budget of its own, set by the declaration alone, so links of one the seat may not see never cut another's count short.
    const budget = Math.min(this.store.budget, MOST_LINKS_JUDGED, Math.max(64, Math.floor(MOST_LINKS_READ / Math.max(1, 2 * relations.length))));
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
          const rows = [...this.store.port.scan({ from, to: range.to, limit: asked })];
          if (rows.length === 0) break;
          const others = rows.map(([key]) => String(decodeKey(key).at(-1)));
          const ends = this.store.load(others);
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
    const clock = this.store.clockNow();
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
    const everyKind = this.store.everyKindChanged();
    const anyKindChanged = rest.some((key) => everyKind.some((range) => within(key, range)));
    // A seat bound to another person, or let go of one: who every seat is may have moved, so every window is read again.
    // So does another set of modules said: a kind turned off is kept from every seat but the system, and one turned on is served again.
    const rebound = rest.some((key) => within(key, EVERY_SEAT) || compareKeys(key, MODULES_KEY) === 0);
    const clock = this.store.clockNow();
    const outcomes = new Map<Held, Outcome>();
    const ctx: MatchContext = { records, rest, anyKindChanged, rebound, clock, ...(follow ? { follow: true as const } : {}), seen: new Map(), served: new Map(), readAgain: new Map(), recounted: new Map(), beyond: new Map(), wrote: new Map(), changedKinds, named: new Map(), entries: new Map(), said: new WeakMap(), seatKey: keyedOnce() };
    // Every window is brought to this commit before any listener hears of it: a listener may commit again, and that commit is matched once this one is told.
    const told: WindowUpdate[] = [];
    // Windows of one seat and kind read on from one cursor read one list, each to its own limit: the longest is matched, and a shorter one whose page it moved is its first records (`derived`).
    const longest = new Map<string, Held>();
    const listOf = new Map<Held, string>();
    for (const held of only ?? this.held.values()) {
      if (listOf.has(held)) continue;
      const list = `${ctx.seatKey(held.seat)}\u0000${held.ask.kind}\u0000${held.ask.after?.after ?? ""}\u0000${held.ask.after?.asOf ?? ""}\u0000${held.ask.arrangement ?? ""}\u0000${narrowingOf(held.ask)}`;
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
    const flips = clock !== undefined ? (this.store.flips = { at: clock, next: Infinity }) : undefined;
    try {
      for (const held of only ?? this.held.values()) outcomeOf(held);
    } finally {
      this.store.flips = undefined;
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
    const arrangedMoves = held.ask.arrangement !== undefined && (ctx.changedKinds.has(held.ask.kind) || held.day !== isoToday(dayZoneOf(this.store.options), this.store.wallNow()) || [...records].some((id) => held.drawn.has(id)) || rest.some((key) => held.ranges.some((range) => within(key, range))));
    // A list narrowed or put in order in memory is placed by what its records hold, and what its relation terms name: any change to the kind, or to a record a term names, may move one into it, out of it or within it.
    const narrowedMoves = held.page.narrowed === true && (ctx.changedKinds.has(held.ask.kind) || [...records].some((id) => held.drawn.has(id) || namedByTerms(held.ask).has(id)) || rest.some((key) => held.ranges.some((range) => within(key, range))));
    if (arrangedMoves || narrowedMoves || ctx.rebound || clockMoved(held, ctx) || held.selves.some((id) => records.has(id)) || [...records].some((id) => held.named.has(id)) || turned()) {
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
      if (written.length > 0) next = { ...held, page: (page = { ...before, items: before.items.map((node) => served.get(node.id) ?? node), asOf: this.store.head }) };
    }
    // A record written in place, or placed, may name others it did not: what each names is worked out again for the records written or new to it alone.
    if (page !== before) next = { ...next, ...this.namedAgain(held, page, ctx, seenBy(held.seat), sameIds) };
    // Its count alone moved: counted again, not read.
    let recount = false;
    if (rest.some((key) => held.counted.some((range) => within(key, range)))) {
      const again = memoOf(ctx.recounted, `${held.ask.kind}\u0000${ctx.seatKey(held.seat)}\u0000${narrowingOf(held.ask)}`, () => this.store.read(held.seat, { kind: held.ask.kind, limit: 0, ...narrowed(held.ask) }));
      next = { ...next, counted: again.counted ?? held.counted };
      recount = again.page.count.count !== before.count.count || again.page.count.exact !== before.count.exact;
      page = { ...page, count: again.page.count, asOf: this.store.head };
    }
    // A record past its end that came or went may leave nothing after it: where the commit wrote past the end of a page read from its entries, whether anything is still there is asked.
    if (endKept && page.cursor && next.entries && this.pastEnd(held, next.entries, ctx) === "ask") {
      const end = next.entries.keys.at(-1);
      const last = !held.ask.after && page.count.exact ? undefined : memoOf(ctx.beyond, `${ctx.seatKey(held.seat)}\u0000${held.ask.kind}\u0000${leadKey(next.entries.lead)}`, () => this.lastShown(held.seat, next.entries!.lead, held.ask.kind));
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
      ...(end ? { cursor: cursorAfter(end, this.store.head) } : {}),
      count: from.page.count,
      asOf: this.store.head,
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
      if (tuple.at(-2) !== this.store.recordOf(id)?.rank) reranked = true;
    }
    const limit = Math.max(0, Math.floor(ask.limit));
    if (limit === 0) return { page: before, entries, sameIds: true, endKept: false };
    // Each written record of the kind: its entry now, where it has one in the streams, and the record as the seat is shown it there.
    const asked = ctx.seatKey(seat);
    const now = new Map<string, { readonly key: Key; readonly node: AnyGraphNode } | undefined>();
    let added = 0;
    for (const id of ctx.records) {
      const record = this.store.recordOf(id);
      const entry = record && !isArchived(record.node) && record.node.kind === kind ? this.entryIn(lead, ranges, kind, record, ctx.entries) : undefined;
      if (!record || entry === undefined) {
        now.set(id, undefined);
        continue;
      }
      if (hits.some((key) => compareKeys(key, entry) === 0)) added++;
      // As the read judges a record of its entries: K's served as every record of the kind is, F's judged by the whole sight.
      const node = memoOf(ctx.served, JSON.stringify(lead.by === "K" ? [asked, "K", id] : [asked, id]), () => (lead.by === "K" ? this.store.served(seat, record.node, record.wrote) : this.store.shown(seat, record)));
      now.set(id, node ? { key: memoOf(ctx.entries, `\u0000${id}`, () => this.store.kindKey(kind, record))!, node } : undefined);
    }
    // A page placed again reads no further than a fresh read could inside its budget.
    const room = (spent: number) => lead.by === "K" || spent + 2 * 64 * ranges.length < this.store.budget;
    let spent = entries.spent + added;
    if (!room(spent)) return undefined;
    const drawn = before.items;
    // Served again in place, where every written record it draws is still on it, none comes in and none moved.
    if (!reranked && [...now].every(([id, one]) => (held.drawn.has(id) ? one !== undefined : one === undefined))) {
      return { page: { ...before, items: drawn.map((node) => now.get(node.id)?.node ?? node), asOf: this.store.head }, entries, sameIds: true, endKept: true };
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
      const fill = this.store.read(seat, { kind, limit: limit - items.length, after: before.cursor!, ...narrowed(ask) }, true);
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
      ...(end ? { cursor: cursorAfter(end.key, this.store.head) } : {}),
      count: before.count,
      asOf: this.store.head,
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
    return memoOf(ctx.wrote, `${asked}\u0000${kind}\u0000${leadKey(lead)}`, () => {
      const whole = this.wholeOf(lead, kind);
      const at = (key: Key) => whole.findIndex((range) => within(key, range));
      const keys = ctx.rest.flatMap((key) => (at(key) >= 0 ? [{ key, at: at(key) }] : []));
      const records: { key: Key; at: number; shown: boolean }[] = [];
      for (const id of ctx.records) {
        const record = this.store.recordOf(id);
        if (!record || isArchived(record.node) || record.node.kind !== kind) continue;
        const key = this.entryIn(lead, whole, kind, record, ctx.entries);
        if (!key) continue;
        const node = memoOf(ctx.served, JSON.stringify(lead.by === "K" ? [asked, "K", id] : [asked, id]), () => (lead.by === "K" ? this.store.served(seat, record.node, record.wrote) : this.store.shown(seat, record)));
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
        const rows = [...this.store.port.scan({ from: range.from, to, reverse: true, limit: 64 })];
        if (rows.length === 0) break;
        const records = this.store.load(rows.map(([key]) => String(decodeKey(key).at(-1))));
        for (const record of records) {
          if (++spent > this.store.budget) return undefined;
          if (!record || isArchived(record.node) || record.node.kind !== kind) continue;
          if (!(lead.by === "K" ? this.store.served(seat, record.node, record.wrote) : this.store.shown(seat, record))) continue;
          const key = this.store.kindKey(kind, record);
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
      const key = memoOf(memo, `\u0000${id}`, () => this.store.kindKey(kind, record))!;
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
    this.store.holdReads(seat);
    const page = this.store.read(seat, ask).page;
    const touched = new Set<string>();
    const whole = since.from < this.store.horizon;
    for (let from = since.from; !whole && from < this.store.head; ) {
      const ops = this.store.logPage({ reason: "catch-up", from, limit: 256 });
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

const held = new WeakMap<PortStore<AnySchema>, PortWindows<AnySchema>>();

/** The one PortWindows a store has, made the first time it is asked for. */
function portWindowsOf<S extends AnySchema>(store: PortStore<S>): PortWindows<S> {
  let one = held.get(store as unknown as PortStore<AnySchema>);
  if (!one) held.set(store as unknown as PortStore<AnySchema>, (one = new PortWindows(store as unknown as PortStore<AnySchema>)));
  return one as unknown as PortWindows<S>;
}

/** THE WINDOWS OPEN ON A STORE: made the first time a host asks, and told of every commit through the store from then on. */
export function portWindows<S extends AnySchema>(store: PortStore<S>): PortWindows<S> {
  return portWindowsOf(store);
}
