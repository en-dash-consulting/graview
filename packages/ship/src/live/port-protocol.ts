import { InvalidArguments, UnknownMutationError, isSharedSeat, visitorAskerOf, WIRE_PROTOCOL, refusalOf, seatKeyOf, sha256Hex, type WireRefusal, type AnyGraphNode, type AnySchema, type MutationCall, type Operation, type Principal } from "@graview/core";
import type { AppLimitsTier } from "@graview/core/limits";
import { ChangedSince, type PortAct, type PortStore } from "@graview/core/storage";
import { windowAskOf, type RecordWindowCaughtUp, type RecordWindowPage, type RecordWindowTold, type WindowCaughtUp, type WindowAsk, type WindowLimits, type WindowPage, type WindowRefused, type WindowSocket, type WindowTold } from "@graview/core/storage/windows";
import { bytesOf, LIVE_WIRE, type Limit } from "../live.js";
import { authoredBy, isClientBatch } from "./batches.js";
import { SEAT_LOST, SEAT_LOST_CODE } from "./sockets.js";
import { MOST_WID, WINDOWS_WIRE, type WindowClosedReason, type WindowedServerMessage, type WindowSaid } from "./windows-wire.js";

/*
 * `portLiveProtocol` — THE LIVE WIRE OVER AN APP SERVED THROUGH ITS PORT
 * (Graview HQ feature:f-page-opens-on-windows, piece 6). `liveProtocol`
 * serves a store held whole in memory, and sends each page the whole of
 * what its seat is served. This serves a `PortStore`, and sends each page
 * only the windows it asks for, each judged for the socket's seat by the
 * one door every window, page, catch-up and question goes through
 * (`windowAskOf`, `@graview/core/storage/windows`).
 *
 * - The seat is the socket's, read from its upgrade by the host (`open`),
 *   or from the host's key for it on every message (`seatOf`). Nothing a
 *   page sends names a seat. When the seat a socket resolves to changes —
 *   signed out, bound to a person, a role taken away — every window it held
 *   is closed before anything more is sent of them, and the page is told
 *   `reset`: it lets go of every record and opens its windows afresh.
 * - Nothing of a socket's windows is kept that a page cannot ask for again.
 *   What this holds (which door window is which of the page's) is made
 *   again from the page's own asks: a host that slept makes the protocol
 *   again and says `wake`, and each windowed socket is told `resubscribe`.
 *   The page opens each window again with what it held, and is sent what
 *   changed since, judged again for its seat. A cursor or a `since` a page
 *   holds is good on the protocol made again only where the host hands the
 *   same `cursorKey` and `cursorScope` each time.
 * - Every window a change reaches is sent before the change's `ack`, so a
 *   page never hears its act landed before it sees what the act did.
 * - Windows are held to the app's limits (`AppLimits`: `windowsPerSocket`,
 *   `windowsPerSeat`, `windowsPerApp`, `windowsForVisitors`,
 *   `windowOpensPerSecond`, `windowPage`, `recordNeighbors`,
 *   `asksPerSecond`), as the door holds them; a socket that keeps asking
 *   past them is closed.
 * - Nothing is answered from what another seat was answered: each socket
 *   asks the door as its own seat.
 */

/** One windowed socket, as a host keeps it between messages: plain JSON, which is all a host that sleeps can promise. */
export interface PortSocketState {
  /** Who the socket is: the principal, or a host's key for it that `seatOf` resolves on every message. */
  readonly seat: Principal | string;
  /** What its acts come through, the host's word. */
  readonly via: string;
  /** Said hello on windows: set by the protocol, and kept by the host with the rest. */
  windows?: typeof WINDOWS_WIRE;
  /** The build its hello said it runs: the client's word, kept for the host to count. */
  build?: string;
  /** The host's build this socket is served by, said at `open`. */
  readonly hostBuild?: string;
  /**
   * The host's own id for the socket, the same on every message and every
   * wake: where it is given, a host may hand the protocol a fresh peer for
   * each message, built from what it kept. Where it is not, the protocol
   * knows a socket by its peer object, and the host hands it the same one
   * for the socket's life.
   */
  readonly socket?: string;
  /** Who the socket was welcomed as, as a short digest: set by the protocol at hello and kept by the host, so a seat that changed since, or while the host slept, is said `reset`. */
  seatKey?: string;
  /** Told `reset` and not yet said hello again: set by the protocol and kept by the host, so a change sent before the page heard it is not made after a wake. */
  resetOwed?: true;
}

/**
 * A windowed socket as the protocol is handed it. The protocol writes
 * `windows`, `build` and `seatKey` on it: a host that keeps each socket's
 * state between messages (a Durable Object's attachment) keeps them too.
 */
export interface PortPeer extends PortSocketState {
  send(text: string): void;
  /** Closes the socket: when its seat is one the host no longer knows, or it kept asking past the app's limits. */
  close?(code?: number, reason?: string): void;
}

/** What one message did, for the host. */
export interface PortReceived {
  /** The ops the message landed, unredacted, for the host to keep or pass on (the windows they reached were told already). */
  readonly landed?: readonly Operation[];
}

export interface PortLiveProtocolOptions<S extends AnySchema> {
  /** The store, served through its port. */
  readonly store: PortStore<S>;
  /** Resolves a socket's key (`open(key, …)`) to its principal, on every message; undefined is a seat the host no longer knows. */
  readonly seatOf?: (key: string) => Principal | undefined;
  /** Kinds no sight of the app names that the host shows this seat whole (`WindowConnectOptions.heldKinds`): the host's word from its own sign-in. */
  readonly heldKindsOf?: (seat: Principal) => readonly string[] | undefined;
  /** The app's tier, over the store's own limits. */
  readonly limits?: AppLimitsTier;
  /** The secret cursors and `since`s are sealed with (`WindowAskOptions.cursorKey`), with the store it names (`cursorScope`): handed the same on every wake, a page's cursors outlive the protocol. */
  readonly cursorKey?: string;
  readonly cursorScope?: string;
  /** The declaration's version, said in the welcome (FR-43); 1 when unsaid. */
  readonly version?: number;
  /** The host's build, said in the welcome (FR-44); a socket opened with its own is welcomed with that. */
  readonly build?: string;
  /** The lowest protocol served (FR-44): a hello below it is answered `reload`. */
  readonly minProtocol?: number;
  /** The lowest host protocol served (FR-44). */
  readonly minHostProtocol?: number;
  /** The host holds the app and takes no changes, in its words (FR-66); nothing while it takes them. */
  readonly held?: () => string | undefined;
  /** The host's own limits on a change, asked before it is judged (FR-45, FR-46). */
  readonly limit?: Limit;
  /** Milliseconds now, for the opens and asks a second. */
  readonly now?: () => number;
  /** Told what a listener or the store threw: never thrown into another socket's change. */
  readonly onError?: (error: unknown) => void;
}

export interface PortLiveProtocol<S extends AnySchema> {
  readonly store: PortStore<S>;
  /** The limits windows are held to. */
  readonly limits: WindowLimits;
  /** A socket's state, from its upgrade: the seat, or the host's key for it, and the host's channel. */
  open(seat: Principal | string, via: string, opening?: { readonly build?: string }): PortSocketState;
  /** One message from a socket, answered down it, and every window a change it made reached told down its own socket. */
  receive(peer: PortPeer, text: string): Promise<PortReceived>;
  /** After a host that slept made the protocol again: each windowed socket is told `resubscribe`, and opens its windows again. */
  wake(peers: Iterable<PortPeer>): void;
  /** The host says seats may have changed (a binding, a role): each socket's seat is read again, and one that changed is told `reset`. */
  rebound(peers: Iterable<PortPeer>): void;
  /** The host holds the app or released it (FR-66): every windowed socket is told. */
  heldChanged(peers: Iterable<PortPeer>): void;
  /** A socket closed: its windows are closed. */
  gone(peer: PortPeer): void;
  /** Stops hearing the store and closes every window. */
  close(): void;
}

/** The most characters one message may take. */
const MOST_MESSAGE = 256 * 1024;
/** The most acts one call or undo may carry. */
const MOST_CALLS = 64;
/** The most parts a list window may hold. */
const MOST_PARTS = 1_000;
/** How many asks past the app's limits in a row close a socket. */
const MOST_PAST_LIMITS = 64;
/** How long a page waits before it asks again what was refused over the app's limits. */
const RETRY_AFTER_MS = 1_000;
/** The close code of a socket that kept asking past the app's limits: try again later. */
export const BUSY_CODE = 1013;

const NOT_WINDOWED =
  "This app is served on windows, and this page holds the whole app: it cannot open here. Reload the page; a page that holds windows opens it.";
const SAY_HELLO = "Say hello on windows first: the server answers windows once it knows the page holds them.";
const RESEATED = "Who you are here changed, so every window was closed and nothing was changed. The page opens what you see now.";
const PAST_LIMITS = "This page kept asking past the app's limits, so its connection was closed. It opens again shortly.";

interface Window {
  readonly kind: "list" | "record";
  readonly ask: Readonly<Record<string, unknown>>;
  /** Each part's window on the door, by part. */
  readonly parts: Map<number, string>;
  next: number;
}

/** What the protocol holds of one socket: its door socket, as its seat, and which of the page's windows each door window is. Made again from the page's asks. */
interface Connection {
  /** The peer it last heard from: where a host hands a fresh peer for each message, the latest one is the one told. */
  peer: PortPeer;
  readonly socket: WindowSocket;
  readonly key: string;
  readonly windows: Map<string, Window>;
  readonly byDoor: Map<string, { readonly wid: string; readonly part?: number }>;
  readonly stops: (() => void)[];
  pastLimits: number;
  ended: boolean;
  /** The socket's own change is committing: a seat change it makes is said after its answer. */
  committing?: true;
  /** Its seat changed, or is gone, as its own change committed: said once that change is answered. */
  owed?: "reset" | "lost";
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null && !Array.isArray(value);
const isId = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= MOST_WID;
const ids = (nodes: readonly AnyGraphNode[]): string[] => nodes.map((node) => node.id);

/** Acts as a page sent them, read field by field: a name and plain arguments, or nothing where any is not one. */
function actsOf(raw: unknown): MutationCall[] | undefined {
  if (!Array.isArray(raw) || raw.length > MOST_CALLS) return undefined;
  const out: MutationCall[] = [];
  for (const one of raw as unknown[]) {
    if (!isRecord(one) || typeof one["name"] !== "string" || one["name"].length === 0 || one["name"].length > 256) return undefined;
    const args = one["args"];
    if (args !== undefined && !isRecord(args)) return undefined;
    out.push({ name: one["name"], args: (args ?? {}) as Record<string, unknown> });
  }
  return out;
}

/**
 * A STORE'S REFUSAL, SAID TO A PERSON (FR-46), as `wireRefusalOf` says it on
 * the memory store's wire: an act the app has not, by the name the call
 * gave, never the acts it has; arguments field by field; anything else in
 * the refusal's own sentence.
 */
function refusalToPage(error: unknown): WireRefusal {
  const refusal = refusalOf(error);
  if (error instanceof UnknownMutationError) return { ...refusal, sentence: `This app has no act called “${error.mutation}”.` };
  if (error instanceof InvalidArguments) {
    const said = error.issues.map((issue) => (issue.path.length > 0 ? `${String(issue.path[0])} — ${issue.message.charAt(0).toLowerCase()}${issue.message.slice(1)}` : issue.message));
    return { ...refusal, sentence: `“${error.mutation}” was not made: ${said.join("; ")}.` };
  }
  return refusal;
}

/**
 * THE PROTOCOL OVER A PORT. Cheap to make, and safe to make again on every
 * wake: what it holds is made again from what each page asks.
 */
export function portLiveProtocol<S extends AnySchema>(options: PortLiveProtocolOptions<S>): PortLiveProtocol<S> {
  const { store } = options;
  const onError = options.onError ?? ((error: unknown) => console.error(error));
  const reported = (error: unknown): void => {
    try {
      onError(error);
    } catch {
      // A host's own report that throws stops nothing.
    }
  };
  const door: WindowAsk = windowAskOf(store, {
    ...(options.limits ? { limits: options.limits } : {}),
    ...(options.now ? { now: options.now } : {}),
    ...(options.cursorKey !== undefined ? { cursorKey: options.cursorKey, cursorScope: options.cursorScope! } : {}),
    onError: reported,
  });
  /** Each socket's connection, by the host's id for it where it gives one, else by its peer object. */
  const byId = new Map<string, Connection>();
  const byObject = new WeakMap<PortPeer, Connection>();
  const connections = {
    get: (peer: PortPeer): Connection | undefined => (typeof peer.socket === "string" ? byId.get(peer.socket) : byObject.get(peer)),
    has: (peer: PortPeer): boolean => connections.get(peer) !== undefined,
    set: (peer: PortPeer, connection: Connection): void => void (typeof peer.socket === "string" ? byId.set(peer.socket, connection) : byObject.set(peer, connection)),
    delete: (peer: PortPeer): void => void (typeof peer.socket === "string" ? byId.delete(peer.socket) : byObject.delete(peer)),
  };
  /** The sockets this protocol welcomed or told to resubscribe: one it meets otherwise said hello to a protocol made before it. */
  const knownIds = new Set<string>();
  const knownObjects = new WeakSet<PortPeer>();
  const known = {
    has: (peer: PortPeer): boolean => (typeof peer.socket === "string" ? knownIds.has(peer.socket) : knownObjects.has(peer)),
    add: (peer: PortPeer): void => void (typeof peer.socket === "string" ? knownIds.add(peer.socket) : knownObjects.add(peer)),
    delete: (peer: PortPeer): void => void (typeof peer.socket === "string" ? knownIds.delete(peer.socket) : knownObjects.delete(peer)),
  };
  /** A seat's key as the socket keeps it: short, and nothing a page reads. */
  const digestOf = (key: string): string => sha256Hex(key).slice(0, 16);

  const say = (peer: PortPeer, message: WindowedServerMessage): void => {
    try {
      peer.send(JSON.stringify(message));
    } catch (error) {
      reported(error);
    }
  };
  /** The socket's principal now; `null` where the host's `seatOf` threw, which is no word that the seat is gone. */
  const principalOf = (peer: PortPeer): Principal | undefined | null => {
    if (typeof peer.seat !== "string") return peer.seat;
    try {
      return options.seatOf?.(peer.seat);
    } catch (error) {
      reported(error);
      return null;
    }
  };
  const heldKindsOf = (seat: Principal): readonly string[] => {
    try {
      const kinds = options.heldKindsOf?.(seat);
      return Array.isArray(kinds) ? kinds.filter((kind): kind is string => typeof kind === "string") : [];
    } catch (error) {
      reported(error);
      return [];
    }
  };
  /** What a socket is answered as: its seat, and the kinds its host shows it whole. Another key is another seat. */
  const keyOf = (seat: Principal, held: readonly string[]): string => JSON.stringify([seatKeyOf(seat), [...held].sort()]);

  const end = (peer: PortPeer, connection: Connection): void => {
    if (connection.ended) return;
    connection.ended = true;
    for (const stop of connection.stops) stop();
    try {
      connection.socket.end();
    } catch (error) {
      reported(error);
    }
    if (connections.get(peer) === connection) connections.delete(peer);
  };
  const lost = (peer: PortPeer): void => {
    const connection = connections.get(peer);
    if (connection) end(peer, connection);
    delete peer.windows;
    known.delete(peer);
    say(peer, { t: "error", reopen: true, sentence: SEAT_LOST });
    try {
      peer.close?.(SEAT_LOST_CODE, "Seat no longer known: open it again.");
    } catch {
      // Already closing.
    }
  };
  const wasReset = {
    has: (peer: PortPeer): boolean => peer.resetOwed === true,
    add: (peer: PortPeer): void => void (peer.resetOwed = true),
    delete: (peer: PortPeer): void => void delete peer.resetOwed,
  };
  /** The seat changed under a socket: every window closed, and the page told before anything else is sent. */
  const reset = (peer: PortPeer, connection: Connection): void => {
    end(peer, connection);
    if (connections.get(peer) === connection) connections.delete(peer);
    wasReset.add(peer);
    say(peer, { t: "reset", sentence: RESEATED });
  };
  /**
   * THE SOCKET'S SEAT AS OF NOW, and its connection where it is the one its
   * windows were opened for. A seat changed since closes them and resets the
   * page; a seat the host no longer knows closes the socket.
   */
  const seated = (peer: PortPeer): { readonly seat: Principal; readonly held: readonly string[]; readonly reseated: boolean } | undefined => {
    const seat = principalOf(peer);
    if (seat === null) {
      say(peer, { t: "error", sentence: "The server could not tell who this socket is just now. Ask again." });
      return undefined;
    }
    if (!seat) {
      lost(peer);
      return undefined;
    }
    const held = heldKindsOf(seat);
    const connection = connections.get(peer);
    if (connection) connection.peer = peer;
    if (connection && connection.key !== keyOf(seat, held)) {
      reset(peer, connection);
      return { seat, held, reseated: true };
    }
    return { seat, held, reseated: false };
  };

  const windowOf = (wid: string, part: number | undefined, page: WindowPage, extra: Partial<WindowSaid> = {}): WindowSaid => ({
    t: "window",
    wid,
    ...(part !== undefined ? { part } : {}),
    asOf: page.asOf,
    entered: page.items,
    changed: [],
    left: [],
    count: page.count,
    order: ids(page.items),
    ...(page.cursor !== undefined ? { cursor: page.cursor } : {}),
    ...(page.partly ? { partly: true as const } : {}),
    ...(page.groups ? { groups: page.groups } : {}),
    ...(page.unsorted ? { unsorted: true as const } : {}),
    ...(page.ungrouped ? { ungrouped: true as const } : {}),
    ...(page.lost ? { lost: true as const } : {}),
    ...extra,
  });
  const recordWindowOf = (wid: string, asked: string, page: RecordWindowPage, extra: Partial<WindowSaid> = {}): WindowSaid => {
    const drawn = page.record ? [page.record, ...page.neighbors] : [];
    return {
      t: "window",
      wid,
      asOf: page.asOf,
      entered: drawn,
      changed: [],
      // A record the seat is not served is said as one that does not exist: the id asked for, left.
      left: page.record ? [] : [asked],
      count: page.count,
      links: page.links,
      ...(page.partly ? { partly: true as const } : {}),
      ...extra,
    };
  };

  /** Told by the door of a change that reached one of the socket's windows: sent only while the socket is still the seat it was opened for. */
  const told = (connection: Connection, update: WindowTold | RecordWindowTold, record: boolean): void => {
    const peer = connection.peer;
    if (connection.ended || connections.get(peer) !== connection) return;
    const now = principalOf(peer);
    if (now === null) return;
    const changed = !now || keyOf(now, heldKindsOf(now)) !== connection.key;
    // The socket's own change moved its seat: nothing more of its windows is sent, and the page is told after that change's answer.
    if (changed && connection.committing) {
      connection.owed = now ? "reset" : "lost";
      end(peer, connection);
      return;
    }
    // The seat is gone: the socket is closed, and the page opens a new one.
    if (!now) return lost(peer);
    // The seat changed: its windows are closed and the page is reset.
    if (changed) return reset(peer, connection);
    const at = connection.byDoor.get(update.window);
    if (!at) return;
    const said: WindowSaid = {
      t: "window",
      wid: at.wid,
      ...(at.part !== undefined ? { part: at.part } : {}),
      asOf: update.asOf,
      entered: update.entered,
      changed: update.changed,
      left: update.left,
      count: update.count,
      ...(record ? { links: (update as RecordWindowTold).links, ...((update as RecordWindowTold).partly ? { partly: true as const } : {}) } : {}),
      ...(!record && (update as WindowTold).order ? { order: (update as WindowTold).order } : {}),
      ...(!record && (update as WindowTold).groups ? { groups: (update as WindowTold).groups } : {}),
      ...(!record && (update as WindowTold).lost ? { lost: true as const } : {}),
    };
    say(peer, said);
  };

  /**
   * A SOCKET THAT SAID HELLO TO A PROTOCOL MADE BEFORE THIS ONE: told to open
   * its windows again, and, where its seat changed while the host slept, to
   * let go of everything first.
   */
  const rejoin = (peer: PortPeer, key: string): void => {
    known.add(peer);
    if (peer.seatKey !== undefined && peer.seatKey !== digestOf(key)) {
      wasReset.add(peer);
      say(peer, { t: "reset", sentence: RESEATED });
    }
    say(peer, { t: "resubscribe" });
  };

  /** The socket's connection for its seat now, made where it has none. A socket this protocol never welcomed said hello to one made before it: told to open its windows again. */
  const connectionFor = (peer: PortPeer, seat: Principal, held: readonly string[]): Connection | undefined => {
    const had = connections.get(peer);
    if (had) return had;
    const key = keyOf(seat, held);
    if (!known.has(peer)) rejoin(peer, key);
    else if (peer.seatKey !== undefined && peer.seatKey !== digestOf(key) && !wasReset.has(peer)) {
      // Welcomed as another seat than it is now: the page is reset.
      wasReset.add(peer);
      say(peer, { t: "reset", sentence: RESEATED });
    }
    peer.seatKey = digestOf(key);
    let socket: WindowSocket;
    try {
      socket = door.connect(seat, { heldKinds: [...held] });
    } catch (error) {
      reported(error);
      return undefined;
    }
    const connection: Connection = { peer, socket, key, windows: new Map(), byDoor: new Map(), stops: [], pastLimits: 0, ended: false };
    connection.stops.push(socket.onUpdate((update) => told(connection, update, false)));
    connection.stops.push(socket.onRecordUpdate((update) => told(connection, update, true)));
    connections.set(peer, connection);
    return connection;
  };

  /** An ask past the app's limits, counted: a socket that keeps asking past them is closed. Any ask answered starts the count again. */
  const counted = (peer: PortPeer, connection: Connection, answer: { readonly ok: boolean; readonly reason?: string }, catchingUp = false): void => {
    if (answer.ok) {
      connection.pastLimits = Math.max(0, connection.pastLimits - 1);
      return;
    }
    // A window opened again after a resubscribe asks no more than the page held: never counted toward closing it.
    if (answer.reason !== "limit" || catchingUp) return;
    if (++connection.pastLimits < MOST_PAST_LIMITS) return;
    end(peer, connection);
    say(peer, { t: "error", sentence: PAST_LIMITS });
    try {
      peer.close?.(BUSY_CODE, "Asked past the app's limits.");
    } catch {
      // Already closing.
    }
  };
  /** A refusal over the app's limits is asked again after a second, when the opens and asks a second have filled again; a page waits that long. */
  const retryOf = (refused: WindowRefused): { retryAfter?: number } => (refused.reason === "limit" ? { retryAfter: RETRY_AFTER_MS } : {});
  const closedSaid = (wid: string, part: number | undefined, refused: WindowRefused): WindowedServerMessage => ({ t: "closed", wid, ...(part !== undefined ? { part } : {}), reason: refused.reason as WindowClosedReason, sentence: refused.words, ...retryOf(refused) });

  const release = (connection: Connection, wid: string, part?: number): void => {
    const window = connection.windows.get(wid);
    if (!window) return;
    const parts = part === undefined ? [...window.parts.keys()] : [part];
    for (const one of parts) {
      const id = window.parts.get(one);
      if (id === undefined) continue;
      window.parts.delete(one);
      connection.byDoor.delete(id);
      connection.socket.close(id);
    }
    if (part === undefined || window.parts.size === 0) connection.windows.delete(wid);
  };

  /** Opens one of the page's windows, or a part of one, on the door: a first page, or caught up from what the page held. */
  const openAsked = (peer: PortPeer, connection: Connection, message: Readonly<Record<string, unknown>>): void => {
    const wid = message["wid"];
    if (!isId(wid)) return say(peer, { t: "error", sentence: `A window's id is a string of at most ${MOST_WID} characters.` });
    const asked = message["window"];
    const heldRaw = message["held"];
    const partRaw = message["part"];
    const part = partRaw === undefined ? undefined : typeof partRaw === "number" && Number.isInteger(partRaw) && partRaw >= 0 ? partRaw : -1;
    if (part === -1) return say(peer, { t: "closed", wid, reason: "invalid", sentence: "A window's part is a whole number from 0." });
    if (part !== undefined && part >= MOST_PARTS) return say(peer, { t: "closed", wid, part, reason: "limit", sentence: "This list holds as many pages as one window may: open it again from where the page is." });
    const held = heldRaw === undefined ? undefined : isRecord(heldRaw) ? { from: heldRaw["from"], held: heldRaw["ids"] } : null;
    if (held === null) return say(peer, { t: "closed", wid, ...(part !== undefined ? { part } : {}), reason: "invalid", sentence: "What a window held is the asOf it had and the ids it drew." });
    if (!isRecord(asked) || (asked["window"] !== "list" && asked["window"] !== "record")) return say(peer, { t: "closed", wid, ...(part !== undefined ? { part } : {}), reason: "invalid", sentence: "A window is a list of a kind or a record and its links." });
    const had = connection.windows.get(wid);
    // A part names a page of the list the window holds: of the same list, its kind, size and order.
    if (part !== undefined && had && (had.kind !== asked["window"] || (had.kind === "list" && (had.ask["kind"] !== asked["kind"] || had.ask["limit"] !== asked["limit"] || had.ask["arrangement"] !== asked["arrangement"])))) {
      return say(peer, { t: "closed", wid, part, reason: "invalid", sentence: "A part of a window is a page of the same list: open the window again under another id." });
    }
    // Opened again under an id it holds: the window it replaces is closed first, or, where a part is named, that part alone.
    if (part === undefined) release(connection, wid);
    else release(connection, wid, part);
    if (asked["window"] === "record") {
      if (part !== undefined && part !== 0) return say(peer, { t: "closed", wid, part, reason: "invalid", sentence: "A record window has no parts." });
      const ask = { id: asked["id"], neighbors: asked["neighbors"] };
      const answer = held ? connection.socket.catchUpRecord(ask, held) : connection.socket.openRecord(ask);
      counted(peer, connection, answer, held !== undefined);
      if (!answer.ok) return say(peer, closedSaid(wid, undefined, answer));
      connection.windows.set(wid, { kind: "record", ask, parts: new Map([[0, answer.window]]), next: 1 });
      connection.byDoor.set(answer.window, { wid });
      const caught = held ? (answer as RecordWindowCaughtUp) : undefined;
      return say(peer, recordWindowOf(wid, String(ask.id), answer, caught ? { entered: caught.entered, changed: caught.changed, left: caught.left } : {}));
    }
    const ask = { kind: asked["kind"], limit: asked["limit"], ...(asked["arrangement"] !== undefined ? { arrangement: asked["arrangement"] } : {}) };
    const opening = { ...ask, ...(asked["after"] !== undefined ? { after: asked["after"] } : {}) };
    const answer = held ? connection.socket.catchUp(opening, held) : connection.socket.open(opening);
    counted(peer, connection, answer, held !== undefined);
    const at = part ?? 0;
    if (!answer.ok) return say(peer, closedSaid(wid, part, answer));
    const window = connection.windows.get(wid) ?? { kind: "list" as const, ask, parts: new Map<number, string>(), next: 1 };
    window.parts.set(at, answer.window);
    window.next = Math.max(window.next, at + 1);
    connection.windows.set(wid, window);
    connection.byDoor.set(answer.window, { wid, part: at });
    const caught = held ? (answer as WindowCaughtUp) : undefined;
    say(peer, windowOf(wid, at, answer, caught ? { entered: caught.entered, changed: caught.changed, left: caught.left } : {}));
  };

  /** The next page of a list window, held open as one more part of it. */
  const more = (peer: PortPeer, connection: Connection, message: Readonly<Record<string, unknown>>): void => {
    const wid = message["wid"];
    if (!isId(wid)) return say(peer, { t: "error", sentence: `A window's id is a string of at most ${MOST_WID} characters.` });
    const window = connection.windows.get(wid);
    if (!window || window.kind !== "list") return say(peer, { t: "closed", wid, reason: "invalid", sentence: "This page holds no list window under that id: open it first." });
    if (window.next >= MOST_PARTS) return say(peer, { t: "closed", wid, part: window.next, reason: "limit", sentence: "This list holds as many pages as one window may: open it again from where the page is." });
    const part = window.next;
    const answer = connection.socket.open({ ...window.ask, after: message["after"] });
    counted(peer, connection, answer);
    if (!answer.ok) return say(peer, closedSaid(wid, part, answer));
    window.next = part + 1;
    window.parts.set(part, answer.window);
    connection.byDoor.set(answer.window, { wid, part });
    say(peer, windowOf(wid, part, answer));
  };

  /** A question, answered for the socket's seat. */
  const ask = (peer: PortPeer, connection: Connection, cid: string, q: unknown): void => {
    const question = isRecord(q) ? q["q"] : undefined;
    const no = (refused: WindowRefused): void => say(peer, { t: "answer", cid, ok: false, reason: refused.reason as WindowClosedReason, sentence: refused.words, ...retryOf(refused) });
    const socket = connection.socket;
    const body = isRecord(q) ? q : {};
    switch (question) {
      case "count": {
        const answer = socket.count(body["kind"]);
        counted(peer, connection, answer);
        return answer.ok ? say(peer, { t: "answer", cid, q: "count", ...answer }) : no(answer);
      }
      case "page": {
        const asked = isRecord(body["window"]) ? body["window"] : undefined;
        const answer = socket.page(asked && asked["window"] === "list" ? { kind: asked["kind"], limit: asked["limit"], ...(asked["after"] !== undefined ? { after: asked["after"] } : {}), ...(asked["arrangement"] !== undefined ? { arrangement: asked["arrangement"] } : {}) } : undefined);
        counted(peer, connection, answer);
        return answer.ok ? say(peer, { t: "answer", cid, q: "page", ok: true, items: answer.items, ...(answer.cursor !== undefined ? { cursor: answer.cursor } : {}), count: answer.count, asOf: answer.asOf, ...(answer.partly ? { partly: true as const } : {}) }) : no(answer);
      }
      case "may": {
        const answer = socket.may({ asks: body["asks"] });
        counted(peer, connection, answer);
        return answer.ok ? say(peer, { t: "answer", cid, q: "may", ...answer }) : no(answer);
      }
      case "find": {
        const { q: _q, ...rest } = body;
        const answer = socket.find(rest);
        counted(peer, connection, answer);
        return answer.ok ? say(peer, { t: "answer", cid, q: "find", ...answer }) : no(answer);
      }
      case "history": {
        const answer = socket.history({ ...(body["before"] !== undefined ? { before: body["before"] } : {}), ...(body["limit"] !== undefined ? { limit: body["limit"] } : {}) });
        counted(peer, connection, answer);
        return answer.ok ? say(peer, { t: "answer", cid, q: "history", ...answer }) : no(answer);
      }
      default:
        return no({ ok: false, reason: "invalid", words: "This is not a question this server answers: count, page, may, find or history." });
    }
  };

  /** The records a change made that the seat is served: a page goes to one. */
  const madeFor = (seat: Principal, held: readonly string[], ops: readonly Operation[]): string[] => {
    const made: string[] = [];
    try {
      for (const op of ops)
        for (const primitive of op.primitives) {
          if (primitive.op !== "add-node") continue;
          const id = primitive.node.id;
          // Served as the door serves it: by the app's sights, or whole where the host shows the seat a kind no sight names.
          if (store.shownTo(seat, id)) made.push(id);
          else if (held.includes(primitive.node.kind) && store.isUnsighted(primitive.node.kind)) {
            const record = store.recordOf(id);
            if (record && store.served(seat, record.node, record.wrote)) made.push(id);
          }
        }
    } catch (error) {
      // Landed all the same: answered with none named, never as a refusal.
      reported(error);
      return [];
    }
    return [...new Set(made)];
  };

  const change = async (peer: PortPeer, seat: Principal, held: readonly string[], connection: Connection, message: Readonly<Record<string, unknown>>, text: string): Promise<PortReceived> => {
    const cid = message["cid"];
    if (!isId(cid)) {
      say(peer, { t: "error", sentence: `A change's cid is a string of at most ${MOST_WID} characters.` });
      return {};
    }
    const undo = message["t"] === "undo";
    const calls = undo ? [] : actsOf(message["calls"]);
    const batches = undo ? message["batches"] : undefined;
    if (!undo && !calls) {
      say(peer, { t: "refused", cid, reason: "invalid", sentence: `A change is at most ${MOST_CALLS} acts, each a name and its arguments.` });
      return {};
    }
    if (undo && (!Array.isArray(batches) || batches.length === 0 || batches.length > MOST_CALLS || !batches.every((batch) => typeof batch === "string" && batch.length > 0 && batch.length <= 256))) {
      say(peer, { t: "refused", cid, reason: "invalid", sentence: `An undo names at most ${MOST_CALLS} batches this page made.` });
      return {};
    }
    // The batch the page names, so a change sent again after its answer was lost is answered as it was made (FR-49): only ever the shape a page may name.
    const named = message["batch"];
    if (named !== undefined && !isClientBatch(named)) {
      say(peer, { t: "refused", cid, reason: "invalid", sentence: "A change names its batch as batch:<tag>:<n>, or an undo as undo:<tag>:<n>." });
      return {};
    }
    const batch = named as string | undefined;
    /** Made already under the batch it names: answered as it was, by its own seat alone; true where this answered it. */
    const answeredBefore = (): boolean => {
      if (batch === undefined) return false;
      const made = store.namedBatch(batch, seat);
      if (!made) return false;
      if (!authoredBy(made.author, seat)) say(peer, { t: "refused", cid, reason: "invalid", sentence: "That batch is not this page's: a change names a batch of its own." });
      else say(peer, { t: "ack", cid, batch: made.batch, made: isSharedSeat(seat) && visitorAskerOf(seat) === undefined ? [] : madeFor(seat, held, made.ops) });
      return true;
    };
    if (answeredBefore()) return {};
    // Offered on an answer: read as that answer's instant only where this socket's seat was handed it.
    let since: number | undefined;
    if (!undo && message["since"] !== undefined) {
      since = connection.socket.since(message["since"]);
      if (since === undefined) {
        say(peer, { t: "refused", cid, reason: "invalid", sentence: "This change names an answer this page was not given. Look at it again and try once more." });
        return {};
      }
    }
    const holding = options.held?.();
    if (typeof holding === "string" && holding.length > 0) {
      say(peer, { t: "refused", cid, reason: "unavailable", sentence: holding });
      return {};
    }
    if (options.limit) {
      const limited = await options.limit({ seat, via: peer.via, t: undo ? "undo" : "call", bytes: bytesOf(text), calls: calls ?? [] });
      if (limited) {
        if ("retryAfter" in limited) say(peer, { t: "busy", cid, retryAfter: Math.max(0, limited.retryAfter), ...(limited.sentence ? { sentence: limited.sentence } : {}) });
        else if ("refuse" in limited) say(peer, { t: "refused", cid, reason: "limit", sentence: limited.refuse });
        else say(peer, { t: "refused", cid, reason: "unavailable", sentence: limited.unavailable });
        return {};
      }
      // The seat may have changed while the host's limit was asked: answered as it is now.
      const again = seated(peer);
      if (!again) return {};
      if (again.reseated || connections.get(peer) !== connection || connection.ended) {
        say(peer, { t: "refused", cid, reason: "unavailable", sentence: connection.ended && !again.reseated ? "This page's connection was closed; nothing was changed." : RESEATED });
        return {};
      }
      // A hold that began while the host's limit was asked holds this change too.
      const holdingNow = options.held?.();
      if (typeof holdingNow === "string" && holdingNow.length > 0) {
        say(peer, { t: "refused", cid, reason: "unavailable", sentence: holdingNow });
        return {};
      }
    }
    const acts: PortAct[] = (calls ?? []).map((call) => ({ name: call.name, args: call.args, ...(since !== undefined ? { ifUnchangedSince: since } : {}) }));
    // Sent twice while the host's limit was asked: the first is the one made, and this is answered as it.
    if (answeredBefore()) return {};
    const by = { author: seat, via: peer.via, ...(batch !== undefined ? { batch } : {}) };
    let result;
    connection.committing = true;
    try {
      // Every window the change reaches is told as it commits, down each socket, before this answers.
      result = undo ? store.undo(batches as string[], by) : store.applyAll(acts, by);
    } catch (error) {
      result = { ok: false as const, error: error as Error };
    } finally {
      delete connection.committing;
    }
    try {
      return answerChange(peer, seat, held, cid, result);
    } finally {
      // A seat its own change moved is told after the change is answered.
      const owed = connection.owed;
      delete connection.owed;
      if (owed === "lost") lost(peer);
      else if (owed === "reset") reset(peer, connection);
    }
  };

  const answerChange = (peer: PortPeer, seat: Principal, held: readonly string[], cid: string, result: { readonly ok: true; readonly ops: readonly Operation[] } | { readonly ok: false; readonly error: unknown }): PortReceived => {
    if (!result.ok) {
      const error = result.error;
      if (error instanceof ChangedSince) say(peer, { t: "conflict", cid, sentence: error.message, ids: [error.id] });
      else {
        const refusal = refusalToPage(error);
        say(peer, { t: "refused", cid, reason: refusal.reason, sentence: refusal.sentence, ...(refusal.wouldNeed ? { wouldNeed: refusal.wouldNeed } : {}) });
      }
      return {};
    }
    // The batch its ops landed in, which the page takes it back by: none where it made nothing.
    const landedIn = result.ops[0]?.batch;
    say(peer, { t: "ack", cid, ...(landedIn !== undefined ? { batch: landedIn } : {}), made: madeFor(seat, held, result.ops) });
    return result.ops.length > 0 ? { landed: result.ops } : {};
  };

  return {
    store,
    limits: door.limits,
    open: (seat, via, opening = {}) => ({ seat, via, ...(opening.build ? { hostBuild: opening.build.slice(0, 64) } : {}) }),
    async receive(peer, text) {
      if (typeof text !== "string" || text.length > MOST_MESSAGE) {
        say(peer, { t: "error", sentence: `A message on the live wire is one JSON object of at most ${MOST_MESSAGE / 1024} KB.` });
        return {};
      }
      let message: unknown;
      try {
        message = JSON.parse(text);
      } catch {
        say(peer, { t: "error", sentence: "A message on the live wire is one JSON object." });
        return {};
      }
      if (!isRecord(message)) return {};
      const t = message["t"];
      try {
        const asked = seated(peer);
        if (!asked) return {};
        const { seat, held, reseated } = asked;
        if (t === "hello") {
          if (typeof message["wire"] === "string" && message["wire"] !== LIVE_WIRE) {
            say(peer, { t: "error", sentence: `This socket speaks ${LIVE_WIRE}, not ${message["wire"]}: say hello in ${LIVE_WIRE}, or open the socket the ${message["wire"]} host serves.` });
            return {};
          }
          const speaks = typeof message["protocol"] === "number" && Number.isFinite(message["protocol"]) ? message["protocol"] : 1;
          const turnedAway = (): void => {
            const had = connections.get(peer);
            if (had) end(peer, had);
            delete peer.windows;
          };
          if (options.minProtocol !== undefined && speaks < options.minProtocol) {
            turnedAway();
            say(peer, { t: "reload", reason: `This app was updated: its server no longer speaks protocol ${speaks} of the live wire, only ${options.minProtocol} and later. Reload the page; changes not yet sent are offered again after it.`, protocol: options.minProtocol });
            return {};
          }
          const hostSpeaks = typeof message["hostProtocol"] === "number" && Number.isFinite(message["hostProtocol"]) ? message["hostProtocol"] : 0;
          if (options.minHostProtocol !== undefined && hostSpeaks < options.minHostProtocol) {
            turnedAway();
            say(peer, { t: "reload", reason: "This app was updated, and this page is from before it. Reload the page; changes not yet sent are offered again after it.", protocol: options.minProtocol ?? WIRE_PROTOCOL, hostProtocol: options.minHostProtocol });
            return {};
          }
          if (message["windows"] !== WINDOWS_WIRE) {
            turnedAway();
            say(peer, { t: "error", sentence: NOT_WINDOWED });
            return {};
          }
          // A hello again begins again: every window the socket held is closed, and the page opens them again.
          const had = connections.get(peer);
          if (had) {
            end(peer, had);
            connections.delete(peer);
          }
          known.add(peer);
          wasReset.delete(peer);
          // The seat it is welcomed as.
          peer.seatKey = digestOf(keyOf(seat, held));
          peer.windows = WINDOWS_WIRE;
          if (typeof message["build"] === "string" && message["build"].length > 0) peer.build = message["build"].slice(0, 64);
          const build = peer.hostBuild ?? options.build;
          const holding = options.held?.();
          say(peer, {
            t: "welcome",
            windows: WINDOWS_WIRE,
            protocol: WIRE_PROTOCOL,
            wire: LIVE_WIRE,
            version: options.version ?? 1,
            ...(build ? { build } : {}),
            ...(typeof holding === "string" && holding.length > 0 ? { held: holding } : {}),
            seat: digestOf(keyOf(seat, held)),
            limits: { windowsPerSocket: door.limits.windowsPerSocket, windowPage: door.limits.windowPage, recordNeighbors: door.limits.recordNeighbors, windowOpensPerSecond: door.limits.windowOpensPerSecond, asksPerSecond: door.limits.asksPerSecond },
          });
          return {};
        }
        if (peer.windows !== WINDOWS_WIRE) {
          if ((t === "call" || t === "undo" || t === "ask" || t === "preview") && isId(message["cid"])) {
            if (t === "call" || t === "undo") say(peer, { t: "refused", cid: message["cid"], reason: "invalid", sentence: SAY_HELLO });
            else say(peer, { t: "answer", cid: message["cid"], ok: false, reason: "invalid", sentence: SAY_HELLO });
          } else say(peer, { t: "error", sentence: SAY_HELLO });
          return {};
        }
        // The seat changed under the socket: what this message asked of the windows it held is not answered; a change is kept by the page and sent again.
        if (reseated) {
          if ((t === "call" || t === "undo") && isId(message["cid"])) say(peer, { t: "refused", cid: message["cid"], reason: "unavailable", sentence: RESEATED });
          else if ((t === "ask" || t === "preview") && isId(message["cid"])) say(peer, { t: "answer", cid: message["cid"], ok: false, reason: "refused", sentence: RESEATED });
          return {};
        }
        // Closing a window the server does not hold asks nothing of it.
        if (t === "close") {
          const connection = connections.get(peer);
          if (connection && isId(message["wid"])) release(connection, message["wid"]);
          return {};
        }
        if (t !== "open" && t !== "more" && t !== "ask" && t !== "preview" && t !== "call" && t !== "undo") return {};
        const connection = connectionFor(peer, seat, held);
        if (!connection) {
          say(peer, { t: "error", sentence: "This socket's seat cannot open windows." });
          return {};
        }
        switch (t) {
          case "open":
            openAsked(peer, connection, message);
            return {};
          case "more":
            more(peer, connection, message);
            return {};
          case "ask": {
            const cid = message["cid"];
            if (!isId(cid)) say(peer, { t: "error", sentence: `A question's cid is a string of at most ${MOST_WID} characters.` });
            else ask(peer, connection, cid, message["q"]);
            return {};
          }
          case "preview": {
            const cid = message["cid"];
            if (!isId(cid)) {
              say(peer, { t: "error", sentence: `A question's cid is a string of at most ${MOST_WID} characters.` });
              return {};
            }
            const answer = connection.socket.preview({ calls: message["calls"] });
            counted(peer, connection, answer);
            if (answer.ok) say(peer, { t: "answer", cid, q: "preview", ...answer });
            else say(peer, { t: "answer", cid, ok: false, reason: answer.reason as WindowClosedReason, sentence: answer.words });
            return {};
          }
          default:
            // Sent before the page heard its seat changed: not made as the seat it is now.
            if (wasReset.has(peer)) {
              if (isId(message["cid"])) say(peer, { t: "refused", cid: message["cid"], reason: "unavailable", sentence: RESEATED });
              return {};
            }
            return await change(peer, seat, held, connection, message, text);
        }
      } catch (error) {
        reported(error);
        say(peer, { t: "error", sentence: "The server could not answer that just now. Ask again." });
        return {};
      }
    },
    wake(peers) {
      for (const peer of peers) {
        if (peer.windows !== WINDOWS_WIRE || known.has(peer) || connections.has(peer)) continue;
        const seat = principalOf(peer);
        if (!seat) continue;
        const key = keyOf(seat, heldKindsOf(seat));
        rejoin(peer, key);
        peer.seatKey = digestOf(key);
      }
    },
    rebound(peers) {
      for (const peer of peers) {
        try {
          if (connections.has(peer)) {
            seated(peer);
            continue;
          }
          // A socket with no window open yet, whose seat is another than it was welcomed as, is reset too.
          if (peer.windows !== WINDOWS_WIRE || !known.has(peer) || peer.seatKey === undefined || wasReset.has(peer)) continue;
          const seat = principalOf(peer);
          if (seat === null) continue;
          if (!seat) {
            lost(peer);
            continue;
          }
          if (digestOf(keyOf(seat, heldKindsOf(seat))) !== peer.seatKey) {
            wasReset.add(peer);
            say(peer, { t: "reset", sentence: RESEATED });
          }
        } catch (error) {
          reported(error);
        }
      }
    },
    heldChanged(peers) {
      const holding = options.held?.();
      const sentence = typeof holding === "string" && holding.length > 0 ? holding : null;
      for (const peer of peers) if (peer.windows === WINDOWS_WIRE) say(peer, { t: "held", sentence });
    },
    gone(peer) {
      const connection = connections.get(peer);
      if (connection) end(peer, connection);
      connections.delete(peer);
      known.delete(peer);
      wasReset.delete(peer);
    },
    close() {
      door.close();
    },
  };
}
