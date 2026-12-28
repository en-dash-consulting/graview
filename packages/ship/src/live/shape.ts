import type { AnySchema, FieldConflict, HostWindowPart, MutationCall, Operation, PlannedChange, Presence, Principal, Store, TouchedChange, WireRefusal } from "@graview/core";
import { type AppLimitsTier, DEFAULT_LIMITS } from "@graview/core/limits";
import type { HostBinding } from "@graview/core/host";
import type { Limit, LimitAnswer, LimitAsked } from "../live.js";
import type { KeptCopy } from "./copies.js";

/*
 * THE SOCKET, THE HELLO AND WHAT THE PROTOCOL ANSWERS: the state a host
 * keeps per socket, the options a host hands `liveProtocol`, and the
 * shapes of a change and its landing. Moved whole from `../live-protocol.ts`,
 * which exports again what it exported.
 */

/**
 * ONE SOCKET, AS A HOST KEEPS IT BETWEEN MESSAGES. Plain JSON on purpose:
 * it survives `JSON.stringify` and `JSON.parse` unchanged, which is all a
 * hibernating host can promise.
 */
export interface LiveSocketState {
  /**
   * Who this socket is: read once, from its upgrade, by the host's `seatOf`
   * — the principal itself, or a host's key for it (a string), which the
   * protocol's `seatOf` resolves on every message. A key keeps the state
   * small: a seat with fifty roles is most of a Durable Object's 2,048-byte
   * attachment on its own.
   */
  readonly seat: Principal | string;
  /** What its calls come through, recorded on every op they make: the host's word, never the client's (FR-52). */
  readonly via: string;
  /** The last seq this socket has been sent. Absent until it says hello: a call before that is refused. */
  cursor?: number;
  /**
   * Its presence key: built from the seat at hello (or at its first `here`),
   * said back in the welcome, and the key every later `here` on this
   * socket is held under — never taken from the client (FR-47).
   */
  participant?: string;
  /** The build its hello said it runs (FR-44): the client's word, kept for the host to count, never judged. */
  build?: string;
  /**
   * THE HOST'S BUILD THIS SOCKET IS SERVED BY (FR-44), said at `open` —
   * for a host that learns it per upgrade, as a worker carrying the socket
   * says which shell it serves. Said in the welcome over the protocol's
   * own `build`.
   */
  readonly hostBuild?: string;
  /**
   * The call this socket was told is busy (FR-45), and when (epoch ms) it
   * may come again. Every other call is busy too until it does, so nothing
   * made after it overtakes it.
   */
  held?: { readonly cid: string; readonly until: number };
  /**
   * THE OP FORMAT ITS HELLO SAID IT READS (op format 2, 0.1.43): 2 is sent
   * ops bare, as the store keeps them; absent — a client before 0.1.43,
   * which says nothing and reads an op's inverse off it — is sent every op
   * with its inverse written out, as format 1 had it.
   */
  opFormat?: number;
}

/**
 * A SOCKET AS A HOST'S JUDGMENT IS HANDED IT (`build`, `viaOf`): its
 * seat resolved to the principal, its channel, and the host's build it
 * was opened under.
 */
export interface ServedSocket {
  readonly seat: Principal;
  readonly via: string;
  readonly hostBuild?: string;
}

/** The longest `cid` a socket's call or undo may name: it is kept in `held` while the call is busy. */
export const MAX_CID = 64;

/**
 * A socket as the protocol is handed it: its state, a way to send it text,
 * and — when the host can — a way to close it.
 *
 * ONE PEER OBJECT PER SOCKET, FOR THE SOCKET'S WHOLE LIFE. The protocol
 * remembers what each page holds by this object (since 0.3.2), so a push
 * can be weighed against what the page was sent. Hand `receive` and
 * `publish` the same object every time, and `declared` too, which clears
 * the cursor on the object it is handed; keep the cursor on it. A host that
 * builds a fresh peer for each call hands the protocol a page it knows
 * nothing of: for a seat kept from some records, in an app where any sight
 * follows another record or reads the clock, every write then sends that
 * page a whole `welcome` with `state` after its ops. A host that sleeps (a
 * Durable Object's hibernation) rebuilds the peer once when it wakes, from
 * what it kept on the socket (its attachment: seat, channel, cursor,
 * participant, op format), and keeps that object from then on: in such an
 * app its first push (a publish, or the ack of its own call) sends that
 * page a whole `welcome` once, and ops after.
 */
export interface LivePeer extends LiveSocketState {
  send(text: string): void;
  /**
   * Closes the socket. Called only when the socket's seat key is one the
   * host no longer resolves, after it is told so (`{ t: "error", reopen:
   * true }`), with code 4000: a client of any release then opens a new one.
   */
  close?(code?: number, reason?: string): void;
}

/** What one message did, for the host to keep and pass on. */
export interface LiveReceived {
  /** The socket's cursor now; the protocol has also set it on the peer it was handed. Absent before hello. */
  readonly cursor?: number;
  /**
   * The socket said where it is (`here`): its presence as the server built
   * it, for the host to hold and tell the others; or `null` — it said
   * `bye`, and the host forgets it. Absent: nothing changed.
   */
  readonly presence?: Presence | null;
  /** The ops this message landed in the store, unredacted, for the host to `publish` to every other socket. */
  readonly landed?: readonly Operation[];
}

export interface LiveProtocolOptions<S extends AnySchema> {
  /**
   * THE HOST THE APP KEEPS KINDS IN (Graview HQ feature:f-host-backed-kinds),
   * bound to it (`bindKindHost`, `@graview/core/host`): each socket is sent
   * its seat's window after its welcome, and a call to one of the host's acts
   * is asked of the host as the seat. Absent, such a kind reads empty and its
   * acts are refused.
   */
  readonly kindHost?: HostBinding;
  /** The store the wire serves: the host's own (FR-42). */
  readonly store: Store<S>;
  /**
   * THE DECLARATION'S VERSION (FR-43): the host's own monotonic number for
   * the declaration it serves — `app.version`, or a host's document version
   * (Graview Cloud's `documentVersion`) — said in every welcome, in the
   * state, on every route's answer, and in the `declaration` push. A client
   * hands it to its `resolveApp(version)` to get the app at that version,
   * so it names one declaration and only ever grows. A `declaration` push,
   * or a welcome, with the number the client already serves is ignored:
   * nothing reopens. 1 when unsaid.
   */
  readonly version?: number;
  /** What opening the store migrated, said in a welcome's state. */
  readonly migrated?: readonly string[];
  /**
   * MAKES WHAT LANDED DURABLE: an ack, and a post's answer, wait for it.
   * Handed every op the protocol landed that is not durable yet, in seq
   * order — the ones that just landed, after any a failed flush left — so
   * a host that writes ops (a ledger) writes exactly these. Flushes run one
   * at a time. One that rejects is not silence: the client is refused
   * `unavailable` in words and keeps the change, the socket's cursor does
   * not move, and the ops stay in the store but are held back from every
   * socket until a later flush holds them — the change sent again, or the
   * next one, which is handed them first. So a change sent again after a
   * failed flush is never made twice, and never acked before it is durable.
   * A flush may be handed an op again after it rejected: one it already
   * holds, it skips.
   *
   * `touched` (Graview HQ feature:f-live-write-costs-what-it-touches): the
   * rows those ops reached, read from the store as it stands when the flush
   * runs (`rowsTouchedBy`) — each record they wrote, as it stands now, or
   * taken out; each link they made or took out — so a host that keeps the
   * graph as rows writes these, not the whole graph.
   */
  readonly flush?: (landed: readonly Operation[], touched: TouchedChange) => Promise<void>;
  /**
   * The host's build, an opaque string said in every welcome (FR-44): a
   * client on another one is told once and keeps working. One string for
   * every socket, or a function of the socket for a host whose build
   * differs per upgrade; a socket opened with its own (`open(seat, via,
   * { build })`) is welcomed with that. A route answers with its request's
   * `build`, else this.
   */
  readonly build?: string | ((peer: ServedSocket) => string | undefined);
  /**
   * THE KEY A WITHHELD OP'S OPAQUE BATCH IS MINTED UNDER. A withheld op is
   * served under `withheld:<16 hex>`, a keyed hash of its batch, so a seat
   * cannot tell which session made a change it may not see. Without one,
   * a key is drawn once per store held — the same opaque batch on every
   * route and socket over that store, until a host that wakes holds a new
   * one; a host that wants it the same across wakes gives a secret of its
   * own, never sent to a client.
   */
  readonly withheldKey?: string;
  /**
   * THE LOWEST HOST PROTOCOL SERVED (FR-44): the host's own number for its
   * half of the wire — its routing, its auth, its shell — beside ship's
   * `WIRE_PROTOCOL`, which a host does not move. A hello whose
   * `hostProtocol` is below it (absent is 0) is answered `reload` with
   * `hostProtocol` and nothing else, so the page reloads onto a build that
   * speaks it, carrying its unsent calls (`openRemote({ hostProtocol })`).
   */
  readonly minHostProtocol?: number;
  /**
   * WHAT A CHANGE CAME THROUGH, WHEN THE CLIENT CLAIMS IT (FR-52). A call
   * or an undo may carry `via` — `openRemote` sends the one a call was
   * applied with, as a guest view's `view:<name>` — and this judges it:
   * handed the socket (or the route's `WireAsked`) and the claim, it
   * answers the via to record. Asked of every change, with `claimed`
   * undefined when there is none; answering nothing records the host's
   * own. Absent, a claim is never read: what a change came through is the
   * host's word, and a browser could otherwise record its edit as Claude's.
   */
  readonly viaOf?: (peer: ServedSocket, claimed: string | undefined) => string | undefined;
  /**
   * THE SEAT A HOST'S KEY NAMES. A socket opened with a key —
   * `open("user:6b3f…", "web")` — keeps only the key in its state, and is
   * judged on every message as the principal this answers. Keep what it
   * reads somewhere a wake does not empty (a Durable Object's storage, not
   * a map in memory), and make the key from the seat, never its session:
   * every tab of one seat holds one key, and `publish` makes one view of
   * it. Answering nothing, the host has lost the seat: the socket is told
   * to open again (`{ t: "error", reopen: true }`), closed when the peer
   * can be, and served nothing more; `openRemote` opens a new socket, whose
   * upgrade the host reads the seat from again. Called at most once per
   * key in one `publish` or `tell`.
   */
  readonly seatOf?: (key: string) => Principal | undefined;
  /**
   * A REFUSAL IN THE HOST'S WORDS (FR-46). Handed what the store threw, the
   * calls that were refused and the socket (or the route's asker), it
   * answers the refusal to send — reason, sentence, `wouldNeed` — or
   * nothing for ship's own: invalid arguments said field by field in the
   * form's words, an act the app does not have named as the seat named it
   * and no other, and the policy's sentence as the policy said it.
   */
  readonly refusal?: (error: unknown, calls: readonly MutationCall[], peer: ServedSocket) => WireRefusal | undefined;
  /**
   * THE LOWEST PROTOCOL SERVED (FR-44). A hello on an older one is answered
   * `reload` and nothing else: its calls are refused until it says hello
   * on one served. Absent, every protocol is served.
   */
  readonly minProtocol?: number;
  /**
   * THE HOST'S LIMITS (FR-45, FR-46), asked of every call and undo before
   * it is judged: busy (`{ retryAfter }`, try again), refused at a hard cap
   * (`{ refuse }`, reason `limit`), or nothing.
   */
  readonly limit?: Limit;
  /**
   * THE HOST'S CAPS ON WHAT A CHANGE WOULD DO. `limit` is asked before a
   * change is compiled, so it cannot count what the change would do; this
   * is asked after — the calls (or the undo) compiled and applied by the
   * store, nothing kept yet — with `limit`'s `asked` and the store's own
   * plan (`PlannedChange`: the ops and primitives, the records and links
   * added, removed and changed, how many records the store would hold).
   * Its answers mean what `limit`'s do: `{ refuse }` is refused `limit`
   * (413 over HTTP), `{ retryAfter }` busy (429), `{ unavailable }`
   * refused `unavailable` (503); and a change it answers is not kept,
   * flushed or sent to anybody. Answering nothing keeps it. Synchronous:
   * the store waits on it with the change applied.
   */
  readonly admit?: (asked: LimitAsked, planned: PlannedChange) => LimitAnswer | undefined;
  /**
   * THE APP IS HELD (FR-66): the host takes no changes for now — a room
   * read-only while a repair is checked — and this answers why, in a
   * sentence for the person; nothing while it takes them. Read as it is
   * asked, so a host keeps the hold where a wake does not empty it. While
   * it answers, every call and undo that has not already landed is refused
   * `unavailable` in that sentence (503 over HTTP) before `limit` is asked,
   * every welcome says `held`, and so does every answer a poll reads —
   * the state, since, a post's — so a page opened during a hold knows.
   * When it starts or ends, the host calls `heldChanged` with its sockets.
   */
  readonly held?: () => string | undefined;
  /**
   * WHAT AN OPEN CARRIES OF THE LOG (Roadmap f-heavy-apps-fast): at most
   * this many of the latest ops, said with the `horizon` they begin at, in
   * `GET /graview/state` and in the welcome of a socket that has nothing.
   * The host keeps its whole log — its undo, its export, its history —
   * and the page's store opens as on a compacted one (FR-23): it draws the
   * snapshot, undoes back to the horizon and says so past it, and reads a
   * field written before the tail as written before it, which this wire
   * takes as seen (no false conflict). `/graview/since` and a socket's
   * catching up are unchanged. Absent, an open carries the whole log.
   */
  readonly openTail?: number;
  /**
   * LONG TEXT ARRIVES AFTER THE FIRST DRAW (Graview HQ
   * feature:f-page-keeps-its-copy): in `GET /graview/state` and a fresh
   * welcome, a string field longer than this many characters is sent as
   * its first words (`textPreview`, about 240 characters cut at a word,
   * ending "…"), and the state names the fields sent so (`deferred`, by
   * record id). The page fetches the whole values from `fields`
   * (`GET /graview/fields?ids=`) under the same sight. Ops are sent whole
   * as ever, so an op that writes such a field fills it. Absent, nothing
   * is shortened.
   */
  readonly openDeferAbove?: number;
  /**
   * THE HOST'S TIER (Graview HQ feature:f-limits-as-data): any part of
   * `AppLimits` (`@graview/core/limits`), over `DEFAULT_LIMITS`, which the
   * store is held to from here on (`holdToLimits`). A change over
   * them — one op over `perOp`, or a write that would take the app past
   * `records` or `graphBytes` — is refused whole, `limit` (413 over HTTP),
   * in a sentence that names the limit, before `admit` is asked; and
   * `copyReach` and `fieldsPage` are read from it. Absent, the store keeps
   * whatever limits it was opened with.
   */
  readonly limits?: AppLimitsTier;
  /**
   * WHO MAY CHANGE THE APP — its owner and its editors — and so is told,
   * on the answer to each change it makes, how full the app's history is
   * once it is three quarters of its limit (`historyFull`,
   * `historyWords`). The host's own judgment where it keeps one (an owner
   * outside the policy); unsaid, whoever keeps the app (`keepsTheApp`).
   * Never a visitor, the seat signed-out visitors share, a person on the
   * link who is not a member, or a seat bounded by another's, whatever it
   * says.
   */
  readonly mayChangeTheApp?: (seat: Principal) => boolean;
}

/** The most records one `GET /graview/fields` may ask for, by default: a host's tier says its own (`AppLimits.fieldsPage`). */
export const FIELDS_MOST = DEFAULT_LIMITS.fieldsPage;

/** What a seat is served, said never to be kept by a cache between it and the server: it is that seat's, as it stands now. */
export const NOT_KEPT: Readonly<Record<string, string>> = { "cache-control": "no-store" };

/** A change the host's `admit` answered: thrown through the store, which puts the change back. */
export class NotAdmitted extends Error {
  constructor(readonly answer: LimitAnswer) {
    super("Not admitted by the host.");
  }
}

export interface LiveProtocol<S extends AnySchema> {
  /**
   * READ THE HOST'S RECORDS AGAIN FOR OPEN SOCKETS (Graview HQ
   * feature:f-host-backed-kinds), each as its own seat, and send each what
   * changed by version: those of one kind, or the records `ids` of it, or
   * every kind's window; only the sockets of `seat` when it is given.
   * Nothing without a host.
   */
  hostRead(peers: Iterable<LivePeer>, asked?: { readonly kind?: string; readonly ids?: readonly string[]; readonly seat?: Principal }): Promise<void>;
  /** The seat's window of every kind its host keeps, for a client that polls (`HOST_DOOR_PATH`): none without a host. */
  hostWindow(seat: Principal): Promise<readonly HostWindowPart[]>;
  readonly store: Store<S>;
  /**
   * The state a socket starts with: its seat and its channel, and no
   * cursor until it says hello — and the host's `build` for this socket,
   * when the host learns it per upgrade.
   */
  open(seat: Principal | string, via: string, options?: { readonly build?: string }): LiveSocketState;
  /**
   * Hand it one message the client sent. It answers down `peer.send`,
   * moves `peer.cursor` (and `peer.participant`) as it goes, and says what
   * the host should keep and pass on. `who` is everybody the host has
   * here, for the presence a welcome is followed by.
   *
   * Messages on one socket are handed in the order they came, each after
   * the one before has resolved. A host that publishes while a receive
   * awaits its flush reads the cursor off the same peer object, or
   * leaves the receiving socket out: its ops reach it in the ack.
   *
   * `peer` is the socket's one object, the same one `publish` is handed
   * (`LivePeer`): never a copy made for this message.
   *
   * `landed` is what became durable: the call's ops, and any a failed
   * flush had held back before them. When the flush fails, nothing has:
   * `landed` is absent, the cursor is where it was, and the client was
   * refused `unavailable`.
   *
   * `peers` is every socket the host holds, for the same presence: one a
   * socket holds is said `held: "socket"` whatever the host built (as in
   * `tell`). Unsaid, only this socket's own is known to be held.
   */
  receive(peer: LivePeer, text: string, who?: readonly Presence[], peers?: Iterable<LiveSocketState>): Promise<LiveReceived>;
  /**
   * Ops that landed, down every socket that has said hello and has not had
   * them, each as its own seat may see them (FR-02, FR-16): in seq order,
   * none skipped, caught up from the peer's own cursor. Sets each peer's
   * cursor; the host keeps it. Each seat's view is made once however many
   * sockets it holds: its key resolved once, each run of ops redacted and
   * written once.
   *
   * Each of `peers` is its socket's one object, kept for the socket's life
   * (`LivePeer`). A peer built afresh for this call is a page the protocol
   * knows nothing of: for a seat kept from some records, in an app where
   * any sight follows another record or reads the clock, it is sent the
   * whole state after the ops, on every write. After a host wakes, rebuild
   * each peer once from its socket's attachment and keep it: in such an app
   * its first push sends a whole `welcome` once.
   */
  publish(ops: readonly Operation[], peers: Iterable<LivePeer>): void;
  /**
   * Who is here, told to every socket that has said hello: as its seat may
   * be told it, and without itself. A presence whose participant one of
   * `peers` holds is said `held: "socket"` — it stands while that socket
   * does, with no heartbeat — whatever the host built it with, so a host
   * that rebuilds presences from its own records cannot drop the stamp; a
   * visitor's `until` is said as the host gave it.
   */
  tell(who: readonly Presence[], peers: Iterable<LivePeer>): void;
  /**
   * `POST /graview/ops`, FOR A HOST THAT ROUTES ITS OWN REQUESTS. Hand it
   * the request's body as text and who is asking; it answers the status,
   * the JSON body and the headers to send, exactly as `createStoreHandler`
   * answers the route — which is this — and `landed`, the ops it put in
   * the store, unredacted, for the host to `publish` to its sockets:
   *
   * - a batch the asking seat already landed: 200 with the ops it made;
   *   somebody else's, or not a client's shape: 409, `invalid`;
   * - the host's `limit`: 429 with `Retry-After` (busy), 413 `limit`,
   *   503 `unavailable`;
   * - a field that moved since the call's `base`: 409 with `conflict`;
   * - refused by the store: 409 with its sentence and `reason`;
   * - landed: 200 with the ops as the seat may see them, once `flush`
   *   says they are durable.
   *
   * Every answer but busy says the declaration `version` and the `build`.
   */
  post(body: string, asked: WireAsked): Promise<WireAnswer & { readonly landed?: readonly Operation[] }>;
  /** `GET /graview/state`: the store as the asking seat sees it — snapshot, log, migrations, modules, horizon. */
  state(asked: WireAsked): WireAnswer;
  /**
   * `GET /graview/fields?ids=a,b`: the whole long text of these records, as
   * the asking seat is served them, and the `cursor` they were read at — every string field of each longer
   * than `openDeferAbove` (every string field longer than a preview, when
   * it is unset) — under exactly the sight `state` answers under: a record
   * the seat may not see is left out as one that is not there, a field it
   * may not see is never said. At most `FIELDS_MOST` ids; 400 with a sentence past that.
   */
  fields(ids: readonly string[], asked: WireAsked): WireAnswer;
  /** `GET /graview/since?seq=`: the ops after `seq` (the cursor said, read as a seq) the asking seat is served, as it sees them — through the seq it is served, the head today — and the cursor after them. */
  since(seq: number, asked: WireAsked): WireAnswer;
  /**
   * THE DECLARATION CHANGED (FR-43), and this protocol is the one over the
   * store migrated to it. Every socket that has said hello is told
   * `{ t: "declaration", version }` and its cursor is forgotten: a seq of
   * the old store means nothing on the new one, so nothing is pushed and
   * no call is served until it says hello again. The host keeps the
   * cursors as it keeps them after `receive`.
   */
  declared(peers: Iterable<LivePeer>): void;
  /**
   * THE HOLD STARTED OR ENDED (FR-66): every socket that has said hello is
   * told `{ t: "held", sentence }` — the host's `held` now, or `null` once
   * it answers nothing. A socket that has not said hello is told in its
   * welcome. `openRemote` says it (`status()` is `held`, `onHeld`), and
   * sends what it kept on release.
   */
  heldChanged(peers: Iterable<LivePeer>): void;
  /**
   * HOW FAR A COMPACTION MAY GO WITH THESE SOCKETS OPEN (Roadmap
   * f-collab-text): one past the lowest seq any of them has been sent, or
   * nothing when none has said hello. Passed as one of `CompactOptions.pins`,
   * it keeps the horizon behind the text every open page types against, so
   * a keystroke is carried over what others typed rather than refused as
   * typed against history nobody holds.
   */
  floor(peers: Iterable<LiveSocketState>): number | undefined;
}

/**
 * WHO ASKS A ROUTE, as the host's own routing says it: the seat its
 * credential names, what the request came through (FR-52), and — for a
 * host whose build differs per request — the build that answers it (FR-44).
 */
export interface WireAsked {
  readonly seat: Principal;
  readonly via: string;
  /** The host's build answering this request; the protocol's `build` when absent. */
  readonly build?: string;
  /**
   * The op format the asker reads, as its request said (`?opFormat=2`,
   * `opFormatOf`): 2 is answered ops bare; absent, a client before 0.1.43,
   * is answered every op with its inverse written out (format 1).
   */
  readonly opFormat?: number;
  /**
   * The state asked for whole (`?whole=1`, `wholeOf`): a page that already
   * holds the app and asks again after a gap, whose long text, and typing
   * in it, must not go back to previews (`openDeferAbove`).
   */
  readonly whole?: boolean;
  /**
   * The copy the asking page kept and opens on (`?since=&doc=&sight=`,
   * `keptOf`): `GET /graview/state` then answers the ops since it, or the
   * whole state with why the copy was dropped (Graview HQ
   * feature:f-page-keeps-its-copy).
   */
  readonly kept?: KeptCopy;
}

/** A route's answer, for the host to send: a status, a JSON body, and the headers that carry meaning (`Retry-After`). */
export interface WireAnswer {
  readonly status: number;
  readonly body: Readonly<Record<string, unknown>>;
  readonly headers: Readonly<Record<string, string>>;
}

/** A change as both the socket and `POST /graview/ops` ask for one. */
export interface Change {
  readonly t: "call" | "undo";
  readonly calls: readonly MutationCall[];
  readonly batches: readonly string[];
  readonly intent: string | undefined;
  readonly batch: unknown;
  readonly base: unknown;
  /** The via the client claimed, for the host's `viaOf` to judge; never read without one. */
  readonly claimed: string | undefined;
  /** What the client said the change was based on (FR-172); the store checks it, and refuses one that is not a lineage. */
  readonly lineage: unknown;
}

/** What judging a change came to: a stale write, a refusal, the host's word on what it would do, or the ops it landed in the store. */
export type Landing =
  | { readonly conflicts: readonly FieldConflict[]; readonly refusal?: undefined; readonly limited?: undefined; readonly result?: undefined }
  | { readonly refusal: WireRefusal; readonly conflicts?: undefined; readonly limited?: undefined; readonly result?: undefined }
  | { readonly limited: LimitAnswer; readonly conflicts?: undefined; readonly refusal?: undefined; readonly result?: undefined }
  | {
      readonly result: { readonly ops: readonly Operation[]; readonly batch: string };
      /** What one of the host's acts said changed, read again for the acting seat before its ack. */
      readonly hostChanged?: readonly { readonly kind: string; readonly ids?: readonly string[] }[];
      /** What the flush made durable — these ops, and any a failed flush left — or nothing: it failed, and they are held back. */
      readonly saved: readonly Operation[] | undefined;
      readonly conflicts?: undefined;
      readonly refusal?: undefined;
      readonly limited?: undefined;
    };

/** A client's claim of what its change came through: a short string, or none. */
export const claimOfVia = (via: unknown): string | undefined => (typeof via === "string" && via.length > 0 ? via.slice(0, 64) : undefined);
