import type { ServedStops } from "@graview/core/tidying";
import type { Cursor } from "./cursor.js";
import type { GraphSnapshot } from "./snapshot.js";
import { WIRE_PROTOCOL, type FieldConflict, type FieldRevision, type HostWindowPart, type Lineage, type MutationCall, type Operation, type Presence, type Principal, type RefusalReason, type ServedHeld, type TalkOptions, type DeferredFields } from "@graview/core";
export { REFUSAL_REASONS } from "@graview/core";
export type { RefusalReason, WireRefusal } from "@graview/core";

/**
 * THE LIVE WIRE (FR-05): the same store, pushed down a WebSocket.
 *
 * Polling stays — it is the wire a person can reproduce with `curl`, and
 * every runtime answers it — and beside it, at `LIVE_PATH`, one socket per
 * client carries the same things as messages: calls in, the ops they made
 * out, everybody else's ops the moment they land, and who is here. Each
 * message is one JSON object, told apart by `t`.
 *
 * The protocol is numbered by `WIRE_PROTOCOL` (`@graview/core`), which
 * `hello` and `welcome` both say. The socket is an addition to protocol 1,
 * not a new protocol: every client of protocol 1 is still served, so the
 * number stays where it is (docs/stability.md, "The wire"). So did the
 * `declaration` push (FR-43) and the skew messages and fields — `reload`,
 * `wire`, `build` (FR-44): a protocol-1 client that does not know them
 * ignores them, and raising the number would make every server with a
 * `minProtocol` send every open tab a `reload` for nothing.
 *
 * A message's `seq` means what `GET /graview/since?seq=` means: where a
 * reader stands in the log, said as an opaque `Cursor` (`./cursor.ts`) —
 * a string only the server that gave it reads. The store keeps numbers;
 * the wire never promises one. A seat is served through the seq it is
 * served, which is the head today and which a policy may hold behind it:
 * no message promises a seat's position is the store's last.
 *
 * What a seat may not see holds here exactly as on the HTTP routes (FR-02,
 * FR-16): every op a socket is sent is the op as that seat may see it,
 * withheld in place where it touched what the seat may not see, and who is
 * here is told as the seat may be told it.
 */
export const LIVE_PATH = "/graview/live";

/**
 * THE CODEC'S NAME (FR-44). A host that serves two codecs on one path —
 * its own older one and ship's, through a deploy — tells them apart before
 * reading a word: `hello.wire` says it, and so does the WebSocket
 * subprotocol `LIVE_SUBPROTOCOL` the client asks for. A hello that names
 * another wire is answered `error` and not welcomed; one that names none is
 * ship's, as every hello before this was.
 */
export const LIVE_WIRE = "graview.ship";

/**
 * The WebSocket subprotocol ship's client asks for, `graview.ship.<WIRE_PROTOCOL>`:
 * `openRemote` hands it to the socket factory, `serveStore` answers it,
 * and a Worker answers it with what `liveSubprotocol(request)` says.
 */
export const LIVE_SUBPROTOCOL = `${LIVE_WIRE}.${WIRE_PROTOCOL}`;

/** The subprotocol to answer an upgrade with: `LIVE_SUBPROTOCOL` when the client offered it, else none. */
export function liveSubprotocol(request: Request): string | undefined {
  const offered = (request.headers.get("sec-websocket-protocol") ?? "").split(",").map((one) => one.trim());
  return offered.includes(LIVE_SUBPROTOCOL) ? LIVE_SUBPROTOCOL : undefined;
}

/** What a client says. A field the server does not know is ignored, never refused. */
export type LiveClientMessage =
  /**
   * The first word on a socket. `seq` is where the client stands (a
   * `Cursor`; a page before 0.1.49 says the last op's number, read for one
   * minor more): the welcome carries exactly the ops after it. Without one, the welcome
   * carries the whole state, as `GET /graview/state` would.
   */
  | {
      readonly t: "hello";
      readonly seq?: Cursor | number;
      /** The protocol this client speaks; absent is 1. A server whose `minProtocol` is past it answers `reload` (FR-44). */
      readonly protocol?: number;
      /** The codec, `LIVE_WIRE`; absent is ship's (FR-44). */
      readonly wire?: string;
      /** The host's build this client runs, an opaque string: said for the host to count, never judged (FR-44). */
      readonly build?: string;
      /**
       * The host's own protocol this page speaks (FR-44): a number the host
       * moves for its half of the wire, beside `protocol`, which is ship's.
       * A server whose `minHostProtocol` is past it answers `reload`. Absent is 0.
       */
      readonly hostProtocol?: number;
      /**
       * The op format this client reads (`FORMATS.op`, 0.1.43). 2 is sent
       * ops bare, as the store keeps them; absent — a client before it —
       * is sent each op with its inverse written out, as format 1 had it.
       * Additive: a server before 0.1.43 ignores it and sends format 1,
       * which every reader of format 2 reads.
       */
      readonly opFormat?: number;
      /**
       * The key of what this page's seat was judged under when it was last
       * served (`sight`, said in every welcome and whole state; Graview HQ
       * feature:f-reconnect-sends-missed-ops). Said, the welcome carries the
       * ops after `seq` whenever they bring the page to exactly what its
       * seat is served now, and the whole state otherwise. Absent, it is
       * judged as a page before it was.
       */
      readonly sight?: string;
      /** What the page holds (`heldDigestOf`: its records' ids, field names and links), said beside `sight`: the ops are sent only when it is exactly what the seat was served at `seq`. */
      readonly held?: string;
      /** The long texts the page holds only the first words of, by record id: read as their first words in `held`, every other value whole. */
      readonly back?: Readonly<Record<string, readonly string[]>>;
      /** The version of the app the page holds a copy of (`documentVersion`): another one is sent the whole state. */
      readonly doc?: number;
    }
  /**
   * Calls, as `POST /graview/ops` takes them. `cid` names the answer.
   * `batch` is the batch the ops land in — the client's own provisional
   * one, so a call it sent twice across a reconnect is answered with the
   * ops it already made rather than made again. `base` is the revision of
   * each field the calls change as the client last saw it; one that moved
   * since is a `conflict`. What the calls came through is not the
   * client's to say: the host records its own `via` (FR-52). `via` is a
   * claim — a guest view's `view:<name>` — that the host's `viaOf` may
   * accept; without one it is never read.
   */
  | {
      readonly t: "call";
      readonly cid: string;
      readonly calls: readonly MutationCall[];
      readonly intent?: string;
      readonly batch?: string;
      readonly base?: readonly FieldRevision[];
      readonly via?: string;
      /** What the change was based on and how sure (FR-172), checked by the store as `ApplyOptions.lineage`. */
      readonly lineage?: Lineage;
    }
  /** Batches to take back, judged as the seat that asks. `via` is a claim, as on a call. */
  | { readonly t: "undo"; readonly cid: string; readonly batches: readonly string[]; readonly intent?: string; readonly batch?: string; readonly via?: string; readonly lineage?: Lineage }
  /**
   * Where this client is, as `POST /graview/here` takes it. Who it is —
   * the key, the kind, for whom — is the server's to say from the seat;
   * a claim of any of them is not read (FR-47).
   */
  | { readonly t: "here"; readonly presence: Presence }
  /** Gone, as `POST /graview/leave`. */
  | { readonly t: "bye" };

/** What the server says. */
export type LiveServerMessage =
  /**
   * The answer to `hello`: the protocol the server speaks, the last seq in
   * its log, and the ops after the client's seq. `state` when the hello
   * named no seq — and in place of the ops when they cannot catch it up:
   * its seq is behind the compaction horizon, or past where its seat is
   * now served (a publish taken back). Such a welcome may also come
   * unasked, mid-connection; the client takes the state.
   */
  | {
      readonly t: "welcome";
      readonly protocol: number;
      /** The codec, `LIVE_WIRE` (FR-44). Absent from a server before it. */
      readonly wire?: string;
      /** The declaration version the server serves (FR-43). Absent from a server before it. */
      readonly version?: number;
      /** The host's build, an opaque string: a client on another build keeps working, and is told once (FR-44). */
      readonly build?: string;
      /** This socket's own key in `presence`, built from its seat, so a client can leave itself out of who is here (FR-47). */
      readonly participant?: string;
      /** The host holds the app and takes no changes for now, in its own words (FR-66): absent when it takes them. */
      readonly held?: string;
      /** The key of what the seat is judged under now (`sightKeyOf`): the page keeps it and says it in its next hello. Absent from a server before it. */
      readonly sight?: string;
      readonly seq: Cursor;
      readonly ops: readonly Operation[];
      /** Where the seat is served through, in an app that publishes (Roadmap f-publishing-lifecycle): a cursor, as opaque as `seq`, the position after the last op it is served. Absent in a live app. */
      readonly servedThrough?: Cursor;
      /** The stops standing that the log it is sent may not hold, as this seat may be told (`servedStops`); absent where there are none. */
      readonly stops?: ServedStops["stops"];
      readonly stoppedKinds?: ServedStops["kinds"];
      /** Whether this seat is told when each record was made and touched, and by whom (`toldTouches`); absent from a server before them. */
      readonly toldTouches?: boolean;
      /** The ids of the records served that are this seat's own, where its page cannot read its links to them (`ownServedTo`); absent where it can, or from a server before it. */
      readonly own?: readonly string[];
      /** The roles this seat holds in the records served, where its page cannot read the memberships they are held by (`heldServedTo`); absent where the app reads none, or from a server before it. */
      readonly heldRoles?: readonly ServedHeld[];
      /** Something this seat alone would see was left out of what it is served, its sight bounded by another's (`Principal.boundBy`, `leftOut`); absent where nothing was. */
      readonly leftOut?: true;
      /** `horizon`: the seq `log` begins at, when the store was compacted (FR-23); absent, 0. */
      readonly state?: { readonly version: number; readonly snapshot: GraphSnapshot; readonly log: readonly Operation[]; readonly migrated: readonly string[]; readonly enabledModules?: readonly string[]; readonly chat?: false; readonly talk?: TalkOptions; readonly horizon?: number; readonly deferred?: DeferredFields };
    }
  /** A call or undo landed: the ops it made, in the batch they landed in. Every op before them has already been sent. */
  /** `historyFull`: how full the app's history is, said only to a seat that may change the app, from three quarters of its limit (`historyWords`, `@graview/core/limits`). */
  | { readonly t: "ack"; readonly cid: string; readonly seq: Cursor; readonly batch: string; readonly ops: readonly Operation[]; readonly historyFull?: string }
  /**
   * Refused, in the policy's own sentence, and why as a code a program can
   * branch on (FR-46): `forbidden`, `missing`, `invalid`, `limit` or
   * `unavailable` (`REFUSAL_REASONS`), with `wouldNeed` — the roles that
   * could — when the policy knows them. Final, but for `unavailable`:
   * nothing landed, and the client takes the change back. `unavailable` is
   * the host taking no changes for a while: the client keeps the change
   * pending and sends it again, backing off.
   */
  | { readonly t: "refused"; readonly cid: string; readonly sentence: string; readonly reason: RefusalReason; readonly wouldNeed?: readonly string[] }
  /**
   * NOT NOW (FR-45): the host is busy — a rate, a queue — and the call was
   * not judged. Nothing landed, and nothing is refused: the client keeps
   * the change shown and sends it again after `retryAfter` milliseconds.
   * Every later call on the socket is busy too until this `cid` comes
   * again, so a burst lands in the order it was made.
   */
  | { readonly t: "busy"; readonly cid?: string; readonly retryAfter: number; readonly sentence?: string }
  /** A stale write: each field that moved since the call's base, theirs and yours. Nothing landed. */
  | { readonly t: "conflict"; readonly cid: string; readonly sentence: string; readonly conflicts: readonly FieldConflict[] }
  /** Ops that landed, everybody's, in seq order and none skipped; `seq` is the last of them. */
  | { readonly t: "ops"; readonly seq: Cursor; readonly ops: readonly Operation[]; /** Whether the seat is told when each record was made and touched (`toldTouches`); absent from a server before them. */ readonly toldTouches?: boolean; /** The records served that are the seat's own, where its page cannot read its links to them (`ownServedTo`); absent where it can, or from a server before it. */ readonly own?: readonly string[]; /** The roles the seat holds in the records served, where its page cannot read the memberships (`heldServedTo`); absent where the app reads none, or from a server before it. */ readonly heldRoles?: readonly ServedHeld[]; /** Something this seat alone would see was left out (`leftOut`); absent where nothing was. */ readonly leftOut?: true }
  /** Who else is here now. */
  | { readonly t: "presence"; readonly who: readonly Presence[] }
  /**
   * THE DECLARATION CHANGED (FR-43): the server serves `version` now, on a
   * store migrated to it. The socket is no longer served under the old
   * one — a call is refused until it says hello again — and the client
   * opens on the new declaration, offering its unanswered calls again.
   */
  | { readonly t: "declaration"; readonly version: number }
  /**
   * THE APP IS HELD, OR RELEASED (FR-66). The host takes no changes for now
   * — a room read-only while a repair is checked — and says why in
   * `sentence`; `null` once it takes them again. Said to every socket that
   * has said hello when the hold starts or ends, and in a welcome while it
   * stands (`held`). Every call meanwhile is refused `unavailable` in the
   * same sentence: a client keeps the change and sends it again on release.
   * Additive to protocol 1, as `declaration` was: a client that does not
   * know it ignores it, and backs off on `unavailable` as before.
   */
  | { readonly t: "held"; readonly sentence: string | null }
  /**
   * THE HOST'S RECORDS OF ONE KIND, AS THIS SOCKET'S SEAT IS SERVED THEM
   * (Graview HQ feature:f-host-backed-kinds): sent after the welcome, never
   * inside it, and again when the host says something changed or the window
   * is read again. `whole`: in place of what the client held of the kind;
   * else the records read again and those `gone`. `cut`: the host has more
   * than the window holds. `unreached`: the host could not be read for the
   * kind, in a sentence. A client before it ignores it.
   */
  | ({ readonly t: "host" } & HostWindowPart)
  /**
   * THIS SERVER NO LONGER SERVES THE CLIENT'S PROTOCOL (FR-44). `protocol`
   * is the lowest it serves. Said in answer to `hello`, and nothing
   * follows: the client keeps what it had not sent, reloads onto a build
   * that speaks it, and offers them again there.
   */
  | {
      readonly t: "reload";
      readonly reason: string;
      readonly protocol: number;
      /** The lowest host protocol served, when it is the host's own number the hello was below (`minHostProtocol`). */
      readonly hostProtocol?: number;
    }
  /**
   * A message the server could not read — or, with `reopen`, a socket the
   * host no longer knows the seat of (its key is one the host lost, as a
   * host that kept keys only in memory loses them on a wake). Nothing more
   * is served down it: the client opens a new socket, whose upgrade the
   * host reads the seat from again, and sends again what was not answered.
   */
  | { readonly t: "error"; readonly sentence: string; readonly reopen?: true };

/**
 * WHAT A HOST'S `limit` IS ASKED (FR-45, FR-46): one change, from one seat,
 * before it is judged — on the socket a `call` or an `undo`, over HTTP the
 * body of `POST /graview/ops`.
 */
export interface LimitAsked {
  readonly seat: Principal;
  /** What the change came through, as the host said it (FR-52). */
  readonly via: string;
  readonly t: "call" | "undo";
  /** Its size on the wire, in UTF-8 bytes: the socket message, or the request body. */
  readonly bytes: number;
  /** The calls it carries; none for an undo. */
  readonly calls: readonly MutationCall[];
}

/**
 * WHAT A HOST'S `limit` ANSWERS. Nothing: the change goes on to be judged.
 *
 * - `{ retryAfter, sentence? }` — BUSY: not now (a rate, a queue). The
 *   socket says `busy` and HTTP answers 429 with `Retry-After`; the client
 *   keeps the change and sends it again after `retryAfter` milliseconds.
 * - `{ refuse }` — REFUSED, reason `limit`: never as asked (over a hard
 *   size cap, more calls in one batch than the host takes). The socket says
 *   `refused` and HTTP answers 413; the client takes the change back.
 * - `{ unavailable }` — NOT FOR A WHILE, reason `unavailable`: the host
 *   takes no changes for now and cannot say how long (a room read-only
 *   while it is checked). The socket says `refused` and HTTP answers 503;
 *   the client keeps the change pending and sends it again, backing off.
 *
 * Asked only of a change that has not landed: a call sent again after it
 * did is answered with its ops, whatever the host would say now.
 */
export type LimitAnswer =
  | { readonly retryAfter: number; readonly sentence?: string }
  | { readonly refuse: string; readonly reason?: HostRefusalReason }
  | { readonly unavailable: string };

/**
 * THE FINAL REFUSALS A HOST SAYS ITSELF, as `{ refuse, reason }`: `limit`
 * (the default; 413 over HTTP), `unauthenticated` (401) or `quota` (403).
 * Each is final, and the client takes the change back.
 */
export type HostRefusalReason = "limit" | "unauthenticated" | "quota";

/** A host's word on whether a change may be judged now: busy, refused at its limit, or nothing. */
export type Limit = (asked: LimitAsked) => LimitAnswer | undefined | Promise<LimitAnswer | undefined>;

/** A message's size in UTF-8 bytes, as a host's cap counts it. */
export function bytesOf(text: string): number {
  return new TextEncoder().encode(text).length;
}

/**
 * WHAT A HOST HANDS THE PROTOCOL: a way to send one text message down the
 * socket, and to close it. A Worker's `WebSocketPair`, a Durable Object's
 * accepted socket, Node's upgrade, a test's array: whatever carries text.
 */
export interface LiveSocket {
  send(text: string): void;
  close?(code?: number, reason?: string): void;
}

/** The server's end of one socket: hand it every message the client sends, and say when the socket closed. */
export interface LiveConnection {
  receive(text: string): void;
  close(): void;
}

/** Said as a person would read it: a short value, or "nothing". */
export function sayValue(value: unknown): string {
  if (value === undefined || value === null || value === "") return "nothing";
  if (typeof value === "string") return `“${value.length > 60 ? `${value.slice(0, 57)}…` : value}”`;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const text = JSON.stringify(value);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
}

/** "Ana changed label to “Book the church hall” while you were editing; yours was “Book the village hall”. Keep theirs, or send yours again." */
export function conflictSentence(conflicts: readonly FieldConflict[]): string {
  const first = conflicts[0];
  if (!first) return "Someone changed this while you were editing.";
  const more = conflicts.length > 1 ? ` (and ${conflicts.length - 1} more)` : "";
  return `${first.by} changed ${first.field} to ${sayValue(first.theirs)} while you were editing; yours was ${sayValue(first.yours)}${more}. Keep theirs, or send yours again.`;
}
