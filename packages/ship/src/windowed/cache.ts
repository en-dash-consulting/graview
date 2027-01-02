import type { AnyGraphNode } from "@graview/core";
import type { Count, SeatPageGroup } from "@graview/core/storage";
import type { RecordLinks } from "@graview/core/storage/windows";
import type { WindowAsked, WindowClosedReason, WindowHeld, WindowSaid } from "../live/windows-wire.js";

/*
 * THE WINDOW CACHE (Graview HQ feature:f-page-opens-on-windows, piece 7):
 * what a page holds of an app it opens a piece at a time. It holds each
 * window the page has open — a page of a kind's list, or a record and its
 * links — and each record once, with the set of windows that hold it. A
 * record no window holds any more is let go at once, and everyone reading
 * it is told (`purged`): that one rule is what makes a record that leaves
 * the seat's sight leave the page.
 *
 * It reads synchronously: a window's `state()` and `record(id)` answer
 * from what is held, with the same object until something changes, so a
 * React hook can read them through `useSyncExternalStore`. What it asks of
 * the server — opening a window or a part of one, the next page, closing —
 * it hands to its `link` (`openWindowed`'s socket), which paces them.
 *
 * Nothing it holds is written anywhere: no kept copy, so a reload brings
 * back nothing the seat may no longer see.
 */

/** A window as the page reads it, the same object until something in it changes. */
export interface WindowState {
  /** What was asked, as the page asked it. */
  readonly asked: WindowAsked;
  /** The records on it, in order: every page of a list, or a record window's record and then its neighbors. */
  readonly items: readonly AnyGraphNode[];
  /** A record window's record, once it was served. */
  readonly record?: AnyGraphNode;
  /** A record window whose record the seat is not served: said exactly as one that does not exist. */
  readonly missing?: true;
  /** A record window's links, each relation counted as the seat sees it. */
  readonly links?: readonly RecordLinks[];
  /** How many the seat sees: of the kind, or, on a record window, one or none. */
  readonly count?: Count;
  /** Where the last page ended, when more may follow: what `more` asks past. */
  readonly cursor?: string;
  /** A list in its declared arrangement: its groups, each counted as the seat sees it. */
  readonly groups?: readonly SeatPageGroup[];
  readonly unsorted?: true;
  readonly ungrouped?: true;
  /** The server's read was cut under its budget: more the seat sees may lie past it. */
  readonly partly?: true;
  /** How many changes this window was last told of, by the socket's count. */
  readonly asOf?: number;
  /** Not yet answered: opening, catching up after a reconnect, or opening afresh after a reset. */
  readonly loading: boolean;
  /** A next page asked for and not yet answered. */
  readonly loadingMore: boolean;
  /** The server would not hold it, in its sentence: an ask it could not answer, or one past the app's limits after the page tried again. */
  readonly closed?: { readonly reason: WindowClosedReason; readonly sentence: string };
}

/** What the cache asks of the server, which its link sends, paced. */
export interface WindowLink {
  /** Opens a window or one of its parts: afresh, or caught up from what the page held. */
  open(wid: string, window: WindowAsked, part: number | undefined, held: WindowHeld | undefined): void;
  /** The next page of a list, past the cursor the page before it ended at (`window.after`), held as part `part`. */
  more(wid: string, window: WindowAsked, part: number): void;
  /** Closes a window and every part of it. */
  close(wid: string): void;
}

/** What changed in the cache: records let go of (no window holds them), and records whose value changed or entered. */
export interface CacheChange {
  readonly purged: readonly string[];
  readonly changed: readonly string[];
}

/** One open window as the page holds it: a handle a reader keeps, and lets go of once. */
export interface WindowHandle {
  readonly wid: string;
  /** The window now: the same object until it changes. */
  state(): WindowState;
  /** Told each time `state()` would answer a new object. */
  subscribe(listener: () => void): () => void;
  /** Asks the next page of a list; false where there is none to ask, or one is on its way. */
  more(): boolean;
  /** This reader no longer reads it: once nothing does, the window is kept a while, and then closed. */
  release(): void;
}

export interface WindowCacheOptions {
  /** Milliseconds now: when a window was last read, for which idle one is closed first. */
  readonly now?: () => number;
  /** How many windows nothing reads are kept open, so reading one again draws at once: 16 unless said. */
  readonly idleWindows?: number;
  /** How long a window nothing reads is kept open, in milliseconds: 30 seconds unless said; 0 closes it at once. */
  readonly idleMs?: number;
  /** About how many bytes of records the cache holds before it closes the windows nothing reads, oldest first: 32 MB unless said. */
  readonly bytes?: number;
}

const IDLE_WINDOWS = 16;
const IDLE_MS = 30_000;
const CACHE_BYTES = 32 * 1024 * 1024;
/** How many times a window opened afresh is asked again after the app's limits refused it, before it is said closed. */
const FRESH_TRIES = 6;

/** One page of a list window (or a record window's one part), as held. */
interface Part {
  /** The cursor it began at: a list's `after`, or where the page before it ended. */
  readonly after: string | undefined;
  /** The ids it holds, in order. */
  order: string[];
  /** Answered at least once: what a reopen is caught up from. */
  asOf: number | undefined;
  cursor: string | undefined;
  partly: boolean;
  /** Asked and not yet answered. */
  waiting: boolean;
  /** How many times the app's limits refused it in a row. */
  tries: number;
}

interface Held {
  readonly wid: string;
  /** What is asked of the server: the reader's ask, from its start once the place it began from is lost. */
  asked: WindowAsked;
  readonly key: string;
  readonly parts: Map<number, Part>;
  refs: number;
  lastRead: number;
  links: readonly RecordLinks[] | undefined;
  count: Count | undefined;
  groups: readonly SeatPageGroup[] | undefined;
  unsorted: boolean;
  ungrouped: boolean;
  missing: boolean;
  closed: { readonly reason: WindowClosedReason; readonly sentence: string } | undefined;
  /** The record window's record id, as asked. */
  readonly id?: string;
  memo: WindowState | undefined;
  readonly listeners: Set<() => void>;
  idleTimer: ReturnType<typeof setTimeout> | undefined;
}

interface Kept {
  node: AnyGraphNode;
  readonly holders: Set<string>;
  bytes: number;
}

/** A window's asks as a key, so two readers asking the same thing share one window. */
export const windowKeyOf = (asked: WindowAsked): string =>
  asked.window === "record" ? JSON.stringify(["record", asked.id, asked.neighbors]) : JSON.stringify(["list", asked.kind, asked.limit, asked.after ?? null, asked.arrangement ?? null]);

const holderOf = (wid: string, part: number): string => `${wid}\u0000${part}`;
const bytesOf = (node: AnyGraphNode): number => {
  try {
    return JSON.stringify(node).length * 2;
  } catch {
    return 1024;
  }
};

/**
 * EVERY WINDOW A PAGE HOLDS, AND EACH RECORD ONCE. `openWindowed` makes one
 * and feeds it what the server says; a page reads it through its handles.
 */
export class WindowCache {
  private readonly windows = new Map<string, Held>();
  private readonly byKey = new Map<string, Held>();
  private readonly records = new Map<string, Kept>();
  private readonly listeners = new Set<(change: CacheChange) => void>();
  private readonly resetListeners = new Set<() => void>();
  private held = 0;
  private next = 0;
  private readonly now: () => number;
  private readonly idleWindows: number;
  private readonly idleMs: number;
  private readonly budget: number;
  /** The most a list's page may hold, and a record its neighbors: the welcome's, once said. */
  private most: { readonly windowPage?: number; readonly recordNeighbors?: number } = {};

  constructor(
    private readonly link: WindowLink,
    options: WindowCacheOptions = {},
  ) {
    this.now = options.now ?? (() => Date.now());
    this.idleWindows = Math.max(0, options.idleWindows ?? IDLE_WINDOWS);
    this.idleMs = Math.max(0, options.idleMs ?? IDLE_MS);
    this.budget = Math.max(0, options.bytes ?? CACHE_BYTES);
  }

  /** The server's limits, from its welcome: a window asked past them is asked at them. */
  limitTo(most: { readonly windowPage?: number; readonly recordNeighbors?: number }): void {
    this.most = most;
  }

  /** A record as it is held now, or nothing where no window holds it. */
  record(id: string): AnyGraphNode | undefined {
    return this.records.get(id)?.node;
  }

  /** Whether a window holds a record. */
  has(id: string): boolean {
    return this.records.has(id);
  }

  /** How many records are held, and about how many bytes they take. */
  size(): { readonly records: number; readonly windows: number; readonly bytes: number } {
    return { records: this.records.size, windows: this.windows.size, bytes: this.held };
  }

  /** Every id held now: a test's probe, and what a page clears from what it drew. */
  ids(): string[] {
    return [...this.records.keys()];
  }

  /**
   * THE WINDOW OPEN FOR AN ASK, READ WITHOUT HOLDING IT: what a reader
   * draws before it subscribes (a render React may throw away), so a draw
   * that never commits opens nothing. Nothing where none is open.
   */
  peek(asked: WindowAsked): WindowState | undefined {
    const held = this.byKey.get(windowKeyOf(this.clamped(asked)));
    return held ? this.stateOf(held) : undefined;
  }

  /**
   * Told the moment everything is let go of — the seat changed, or the
   * cache was cleared — before any window's reader is told, so what a
   * reader keeps beside the windows (a count it asked) is let go of first.
   */
  onReset(listener: () => void): () => void {
    this.resetListeners.add(listener);
    return () => void this.resetListeners.delete(listener);
  }

  /** Told of every record let go of and every record changed. */
  subscribe(listener: (change: CacheChange) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /**
   * A WINDOW FOR A READER: the one already open for the same ask, or a new
   * one, opened on the server. Each call is one reader, and its handle's
   * `release` lets go of it once.
   */
  open(asked: WindowAsked): WindowHandle {
    const clamped = this.clamped(asked);
    const key = windowKeyOf(clamped);
    let held = this.byKey.get(key);
    if (!held) {
      const wid = `w${(++this.next).toString(36)}`;
      held = {
        wid,
        asked: clamped,
        key,
        parts: new Map(),
        refs: 0,
        lastRead: this.now(),
        links: undefined,
        count: undefined,
        groups: undefined,
        unsorted: false,
        ungrouped: false,
        missing: false,
        closed: undefined,
        ...(clamped.window === "record" ? { id: clamped.id } : {}),
        memo: undefined,
        listeners: new Set(),
        idleTimer: undefined,
      };
      this.windows.set(wid, held);
      this.byKey.set(key, held);
      this.openPart(held, 0, clamped.window === "list" ? clamped.after : undefined, false);
    }
    // A window the server would not hold is asked again for a new reader.
    if (held.closed && held.parts.size === 0) {
      held.closed = undefined;
      this.openPart(held, 0, held.asked.window === "list" ? held.asked.after : undefined, false);
    }
    held.refs++;
    held.lastRead = this.now();
    if (held.idleTimer !== undefined) {
      clearTimeout(held.idleTimer);
      held.idleTimer = undefined;
    }
    const window = held;
    let released = false;
    return {
      wid: window.wid,
      state: () => this.stateOf(window),
      subscribe: (listener) => {
        window.listeners.add(listener);
        return () => void window.listeners.delete(listener);
      },
      more: () => this.more(window),
      release: () => {
        if (released) return;
        released = true;
        this.release(window);
      },
    };
  }

  /** A message the server sent of one of this page's windows. */
  heard(said: WindowSaid): void {
    const held = this.windows.get(said.wid);
    if (!held) return;
    const at = said.part ?? 0;
    const part = held.parts.get(at);
    if (!part) return;
    const purged: string[] = [];
    const changed: string[] = [];
    // Its cursor names no place on the list now: it holds nothing, and opens again from the start.
    if (said.lost) {
      for (const [number] of held.parts) this.dropPart(held, number, purged);
      held.parts.clear();
      // Closed first, so nothing asked of it before is sent, then asked afresh.
      this.link.close(held.wid);
      // Asked again from the list's start: the place it began from is the one lost.
      if (held.asked.window === "list" && held.asked.after !== undefined) {
        const { after: _lost, ...fromStart } = held.asked;
        held.asked = fromStart;
      }
      this.openPart(held, 0, undefined, false);
      this.told(held, { purged, changed });
      return;
    }
    // An answer to what was asked (a page, a catch-up) says where the page ends; a change told later says nothing of it.
    const answering = part.waiting;
    part.waiting = false;
    part.tries = 0;
    part.asOf = said.asOf;
    const holder = holderOf(held.wid, at);
    for (const node of [...said.entered, ...said.changed]) {
      const kept = this.records.get(node.id);
      const bytes = bytesOf(node);
      if (kept) {
        this.held += bytes - kept.bytes;
        kept.node = node;
        kept.bytes = bytes;
        kept.holders.add(holder);
      } else {
        this.records.set(node.id, { node, holders: new Set([holder]), bytes });
        this.held += bytes;
      }
      changed.push(node.id);
    }
    for (const id of said.left) this.letGo(id, holder, purged);
    if (said.order) {
      // Every record the part held that its order no longer names is let go of too.
      const now = new Set(said.order);
      for (const id of part.order) if (!now.has(id)) this.letGo(id, holder, purged);
      part.order = [...said.order];
    } else {
      const left = new Set(said.left);
      const order = part.order.filter((id) => !left.has(id));
      const there = new Set(order);
      for (const node of said.entered) if (!there.has(node.id)) (order.push(node.id), there.add(node.id));
      part.order = order;
    }
    if (said.cursor !== undefined) part.cursor = said.cursor;
    // A page of a list answered with no cursor is its last: nothing past it.
    else if (answering && held.asked.window === "list") part.cursor = undefined;
    if (answering || said.partly) part.partly = said.partly === true;
    held.count = said.count;
    if (said.links) held.links = said.links;
    if (said.groups) held.groups = said.groups;
    if (said.order !== undefined) {
      held.unsorted = said.unsorted === true;
      held.ungrouped = said.ungrouped === true;
    }
    if (held.asked.window === "record") held.missing = held.id !== undefined && said.left.includes(held.id) && !said.entered.some((node) => node.id === held.id);
    held.closed = undefined;
    this.told(held, { purged, changed });
    this.trim();
  }

  /**
   * THE SERVER CLOSED A WINDOW, OR WOULD NOT OPEN IT. Over the app's limits,
   * a part the page held is asked again after the wait the server named,
   * however many times it takes, and keeps what it held meanwhile; one
   * opened afresh closes the window nothing reads longest first, and is
   * asked again a few times before it is said closed.
   */
  refused(wid: string, part: number | undefined, reason: WindowClosedReason, sentence: string, retryAfter: number | undefined, retry: (run: () => void, wait: number) => void): void {
    const held = this.windows.get(wid);
    if (!held) return;
    const at = part ?? 0;
    const one = held.parts.get(at);
    if (reason === "limit" && one) {
      one.tries++;
      const holding = one.asOf !== undefined;
      if (holding || one.tries < FRESH_TRIES) {
        this.closeIdle(held);
        const wait = Math.max(50, retryAfter ?? 1000);
        retry(() => {
          if (this.windows.get(wid) !== held || held.parts.get(at) !== one) return;
          if (at === 0 || held.asked.window === "record") this.link.open(wid, held.asked, held.asked.window === "list" ? at : undefined, this.heldOf(one));
          else this.link.open(wid, { ...held.asked, ...(one.after !== undefined ? { after: one.after } : {}) } as WindowAsked, at, this.heldOf(one));
        }, wait);
        return;
      }
    }
    // A next page refused is dropped alone: the pages before it stand.
    const purged: string[] = [];
    if (one && at > 0) {
      this.dropPart(held, at, purged);
      held.parts.delete(at);
      if (reason !== "limit") held.closed = { reason, sentence };
      this.told(held, { purged, changed: [] });
      return;
    }
    for (const [number] of held.parts) this.dropPart(held, number, purged);
    held.parts.clear();
    held.closed = { reason, sentence };
    this.told(held, { purged, changed: [] });
  }

  /**
   * EVERY WINDOW ASKED AGAIN, AS IT WAS HELD (a reconnect, or the server
   * woke knowing none): each part opened again with the ids it drew and
   * where it had got to, so the server sends only what changed since.
   */
  reopenAll(): void {
    for (const held of this.windows.values()) {
      if (held.closed && held.parts.size === 0) {
        held.closed = undefined;
        this.openPart(held, 0, held.asked.window === "list" ? held.asked.after : undefined, false);
        this.told(held, { purged: [], changed: [] });
        continue;
      }
      for (const [at, part] of held.parts) {
        part.waiting = true;
        part.tries = 0;
        const asked = at === 0 ? held.asked : ({ ...held.asked, ...(part.after !== undefined ? { after: part.after } : {}) } as WindowAsked);
        this.link.open(held.wid, asked, held.asked.window === "list" ? at : undefined, this.heldOf(part));
      }
      held.memo = undefined;
      this.notify(held);
    }
  }

  /**
   * THE SEAT CHANGED: every record let go of, and every window opened
   * afresh from its first page as the seat it is now. Nothing held for the
   * seat before is shown for the seat after.
   */
  reset(): void {
    this.toldReset();
    const purged = [...this.records.keys()];
    this.records.clear();
    this.held = 0;
    for (const held of this.windows.values()) {
      held.parts.clear();
      held.links = undefined;
      held.count = undefined;
      held.groups = undefined;
      held.missing = false;
      held.closed = undefined;
      held.unsorted = false;
      held.ungrouped = false;
      this.openPart(held, 0, held.asked.window === "list" ? held.asked.after : undefined, false);
      held.memo = undefined;
    }
    for (const held of this.windows.values()) this.notify(held);
    if (purged.length > 0) for (const listener of [...this.listeners]) listener({ purged, changed: [] });
  }

  /** Every window marked as waiting for its next answer, nothing let go of: the socket dropped, and opens again. */
  waiting(): void {
    for (const held of this.windows.values()) {
      for (const part of held.parts.values()) part.waiting = true;
      held.memo = undefined;
      this.notify(held);
    }
  }

  /** Lets go of everything, for good: every reader still holding a window is told it holds nothing now, in `sentence`. */
  clear(sentence = "This page closed its connection to the app."): void {
    this.toldReset();
    const purged = [...this.records.keys()];
    const readers = [...this.windows.values()];
    for (const held of readers) {
      if (held.idleTimer !== undefined) clearTimeout(held.idleTimer);
      held.parts.clear();
      held.links = undefined;
      held.count = undefined;
      held.groups = undefined;
      held.missing = false;
      held.closed = { reason: "refused", sentence };
      held.memo = undefined;
    }
    this.windows.clear();
    this.byKey.clear();
    this.records.clear();
    this.held = 0;
    for (const held of readers) this.notify(held);
    if (purged.length > 0) for (const listener of [...this.listeners]) listener({ purged, changed: [] });
  }

  private toldReset(): void {
    for (const listener of [...this.resetListeners]) listener();
  }

  private clamped(asked: WindowAsked): WindowAsked {
    if (asked.window === "list") {
      const most = this.most.windowPage;
      const limit = Math.max(1, Math.floor(Number.isFinite(asked.limit) ? asked.limit : 1));
      return { ...asked, limit: most !== undefined ? Math.min(limit, most) : limit };
    }
    const most = this.most.recordNeighbors;
    const neighbors = Math.max(0, Math.floor(Number.isFinite(asked.neighbors) ? asked.neighbors : 0));
    return { ...asked, neighbors: most !== undefined ? Math.min(neighbors, most) : neighbors };
  }

  private heldOf(part: Part): WindowHeld | undefined {
    return part.asOf === undefined ? undefined : { from: part.asOf, ids: part.order };
  }

  private openPart(held: Held, at: number, after: string | undefined, isMore: boolean): void {
    const part: Part = { after, order: [], asOf: undefined, cursor: undefined, partly: false, waiting: true, tries: 0 };
    held.parts.set(at, part);
    held.memo = undefined;
    if (isMore && after !== undefined) this.link.more(held.wid, { ...held.asked, after } as WindowAsked, at);
    else this.link.open(held.wid, held.asked, held.asked.window === "list" && at > 0 ? at : undefined, undefined);
  }

  private more(held: Held): boolean {
    if (held.asked.window !== "list" || !this.windows.has(held.wid)) return false;
    const parts = [...held.parts.keys()].sort((a, b) => a - b);
    const last = parts.length > 0 ? held.parts.get(parts.at(-1)!)! : undefined;
    if (!last || last.waiting || last.cursor === undefined) return false;
    held.lastRead = this.now();
    this.openPart(held, parts.at(-1)! + 1, last.cursor, true);
    this.notify(held);
    return true;
  }

  private release(held: Held): void {
    held.refs = Math.max(0, held.refs - 1);
    held.lastRead = this.now();
    if (held.refs > 0 || !this.windows.has(held.wid)) return;
    if (this.idleMs === 0) return this.close(held);
    if (this.idleMs > 0) {
      held.idleTimer = setTimeout(() => {
        held.idleTimer = undefined;
        if (held.refs === 0) this.close(held);
      }, this.idleMs);
      (held.idleTimer as { unref?: () => void }).unref?.();
    }
    this.trim();
  }

  /** Closes the windows nothing reads, oldest first, past how many may stay open idle or the bytes the cache may hold. */
  private trim(): void {
    const idle = [...this.windows.values()].filter((held) => held.refs === 0).sort((a, b) => a.lastRead - b.lastRead);
    while (idle.length > 0 && (idle.length > this.idleWindows || this.held > this.budget)) this.close(idle.shift()!);
  }

  /** Closes the window nothing has read longest, to make room for another the app's limits refused. */
  private closeIdle(except: Held): void {
    const idle = [...this.windows.values()].filter((held) => held.refs === 0 && held !== except).sort((a, b) => a.lastRead - b.lastRead);
    if (idle.length > 0) this.close(idle[0]!);
  }

  private close(held: Held): void {
    if (this.windows.get(held.wid) !== held) return;
    if (held.idleTimer !== undefined) clearTimeout(held.idleTimer);
    this.windows.delete(held.wid);
    this.byKey.delete(held.key);
    const purged: string[] = [];
    for (const [at] of held.parts) this.dropPart(held, at, purged);
    held.parts.clear();
    this.link.close(held.wid);
    if (purged.length > 0) for (const listener of [...this.listeners]) listener({ purged, changed: [] });
  }

  private dropPart(held: Held, at: number, purged: string[]): void {
    const part = held.parts.get(at);
    if (!part) return;
    const holder = holderOf(held.wid, at);
    for (const id of part.order) this.letGo(id, holder, purged);
    // And any it holds that its order does not name.
    for (const [id, kept] of this.records) if (kept.holders.has(holder)) this.letGo(id, holder, purged);
  }

  private letGo(id: string, holder: string, purged: string[]): void {
    const kept = this.records.get(id);
    if (!kept) return;
    kept.holders.delete(holder);
    if (kept.holders.size > 0) return;
    this.records.delete(id);
    this.held -= kept.bytes;
    purged.push(id);
  }

  private told(held: Held, change: CacheChange): void {
    held.memo = undefined;
    this.notify(held);
    if (change.purged.length > 0 || change.changed.length > 0) for (const listener of [...this.listeners]) listener(change);
    // A record another window holds changed too: its readers read it again.
    if (change.changed.length > 0 || change.purged.length > 0) {
      const touched = new Set([...change.changed, ...change.purged]);
      for (const other of this.windows.values()) {
        if (other === held) continue;
        const holds = [...other.parts.values()].some((part) => part.order.some((id) => touched.has(id)));
        if (holds) {
          other.memo = undefined;
          this.notify(other);
        }
      }
    }
  }

  private notify(held: Held): void {
    for (const listener of [...held.listeners]) listener();
  }

  private stateOf(held: Held): WindowState {
    if (held.memo) return held.memo;
    const parts = [...held.parts.entries()].sort(([a], [b]) => a - b).map(([, part]) => part);
    const ids = parts.flatMap((part) => part.order);
    const seen = new Set<string>();
    const items: AnyGraphNode[] = [];
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const node = this.records.get(id)?.node;
      if (node) items.push(node);
    }
    const last = parts.at(-1);
    const first = parts[0];
    const record = held.id !== undefined ? this.records.get(held.id)?.node : undefined;
    const asOf = parts.reduce<number | undefined>((most, part) => (part.asOf === undefined ? most : Math.max(most ?? 0, part.asOf)), undefined);
    const state: WindowState = {
      asked: held.asked,
      items,
      ...(record && held.asked.window === "record" ? { record } : {}),
      ...(held.missing ? { missing: true as const } : {}),
      ...(held.links ? { links: held.links } : {}),
      ...(held.count ? { count: held.count } : {}),
      ...(last?.cursor !== undefined && !last.waiting ? { cursor: last.cursor } : {}),
      ...(held.groups ? { groups: held.groups } : {}),
      ...(held.unsorted ? { unsorted: true as const } : {}),
      ...(held.ungrouped ? { ungrouped: true as const } : {}),
      ...(parts.some((part) => part.partly) ? { partly: true as const } : {}),
      ...(asOf !== undefined ? { asOf } : {}),
      loading: first === undefined ? held.closed === undefined : first.waiting,
      loadingMore: parts.length > 1 && parts.slice(1).some((part) => part.waiting),
      ...(held.closed ? { closed: held.closed } : {}),
    };
    held.memo = state;
    return state;
  }
}
