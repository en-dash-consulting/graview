import { askLinks, checksLinks, linksTheHost, refuseHostLinksJudgedElsewhere } from "@graview/core/linked";
import { lowerFirst } from "@graview/core/words";
import {
  FieldRevisions,
  InvalidArguments,
  UnknownMutationError,
  hidesFrom,
  hueFor,
  isUnset,
  namedAuthors,
  namesUnseen,
  participantKey,
  parseParticipant,
  boundPeopleFor,
  readsPublished,
  recordsOf,
  redact,
  seatLens,
  sha256Hex,
  seenBy,
  seesId,
  refusalOf,
  applySplice,
  TYPE_TEXT,
  UNSET,
  VISITOR_PRESENCE_TTL_MS,
  deckOf,
  labelOf,
  mayLeadDeck,
  nameKey,
  WIRE_PROTOCOL,
  withInverse,
  type AnySchema,
  type Primitive,
  type Author,
  type FieldConflict,
  type HostWindowPart,
  type FieldRevision,
  type MutationCall,
  type Operation,
  type PlannedChange,
  type Presence,
  type PresenceCaret,
  type Principal,
  type Store,
  type WireRefusal,
  type Lineage,
  type LinkAnswers,
  type SeatLens,
  profileOf,
  toldTouches,
  isBounded,
  movedElsewhere,
  readsSightClock,
  deferLongText,
  defersField,
  DEFERRED_PREVIEW_CHARS,
  type DeferredFields,
  type Graph,
  inverted,
  isTouchedField,
} from "@graview/core";
import type { GraphSnapshot } from "./snapshot.js";
import { pastOf } from "@graview/core/past";
import { DEFAULT_LIMITS, holdToLimits, LimitError, limitsHeldBy, type AppLimitsTier } from "@graview/core/limits";
import { actOnHost, hostIdsWrittenFor, hostLinkJudge, HostBusy, HostUnreached, isHostAct, pastTheCut, readHostWindow, touchPastTheCut, type HostBinding, type PastTheCut } from "@graview/core/host";
// Whether a seat bounded by another's sight was served less than the seat alone (Graview HQ feature:f-seat-bounded-by-another-seat), said beside what it is served.
import { heldServedTo, leftOut, sightKeyOf, type ServedHeld } from "@graview/core/seat";
// What a seat is served keeps the fields its sight keeps (Roadmap f-field-sight): the protocol judges them.
import { ownServedTo } from "@graview/core/field-sight";
import "@graview/core/publishing";
// And a vote on a suggestion (Roadmap f-suggestion-votes): the op a vote keeps is made where the log is.
import { servedStops, type ServedStops } from "@graview/core/tidying";
import { argumentWords } from "@graview/core/words";
import { cursorAt, seqAt, type Cursor } from "./cursor.js";
import { heldBackOf, heldDigestOf, namesField, type HeldBack } from "./held-digest.js";
import { bytesOf, conflictSentence, LIVE_WIRE, type Limit, type LimitAnswer, type LimitAsked, type LiveClientMessage, type LiveServerMessage } from "./live.js";

/**
 * THE LIVE WIRE AS FUNCTIONS OVER STATE THE HOST HOLDS (FR-41, FR-42).
 *
 * `connect()` used to keep everything about a socket in a closure: who it
 * is, the last seq it was sent, where it said it stood. A Durable Object
 * that hibernates wakes on the next message with no closure left, so it
 * could not serve ship's wire without staying awake. Here the protocol is
 * a handful of functions over two things a host already keeps:
 *
 *   - a `Store` it opened, migrates, heals and meters itself, and
 *   - one `LiveSocketState` per socket, plain JSON — what a Durable Object
 *     puts in `serializeAttachment` and reads back on a wake.
 *
 * Everything else `liveProtocol` holds is derived from the store and may
 * be thrown away at any moment: make it again on the wake and the next
 * message is answered exactly as it would have been.
 *
 * `createStoreHandler`'s `connect` is this, with the state in memory: one
 * implementation, two ways to hold it.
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
const MAX_CID = 64;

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
   */
  readonly flush?: (landed: readonly Operation[]) => Promise<void>;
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
}

/** The most records one `GET /graview/fields` may ask for, by default: a host's tier says its own (`AppLimits.fieldsPage`). */
export const FIELDS_MOST = DEFAULT_LIMITS.fieldsPage;

/** What a seat is served, said never to be kept by a cache between it and the server: it is that seat's, as it stands now. */
const NOT_KEPT: Readonly<Record<string, string>> = { "cache-control": "no-store" };

/** A change the host's `admit` answered: thrown through the store, which puts the change back. */
class NotAdmitted extends Error {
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

/**
 * WHAT A PAGE'S KEPT COPY IS OF, as it says it when it opens on it (Graview
 * HQ feature:f-page-keeps-its-copy): the seq of the last op it holds (read
 * from the cursor its server gave), the declaration version it was built on,
 * the key of what its seat was judged under (`sightKeyOf`, said with every
 * whole state and welcome), and the id of the op it ends with, when it says
 * it.
 */
export interface KeptCopy {
  readonly since: number;
  readonly doc?: number;
  readonly sight?: string;
  readonly last?: string;
  /** What the copy holds (`heldDigestOf`): it must be exactly what the seat was served at `since`. */
  readonly held?: string;
  /** The long texts the copy holds only the first words of, by record id. */
  readonly back?: HeldBack;
}

/**
 * WHY A KEPT COPY WAS DROPPED, said beside the whole state served in its
 * place: `horizon` (the ops after it are no longer kept, or it is of another
 * log), `doc` (another declaration version: a migration rewrites records),
 * `sight` (the seat is judged under something else now, or a record left or
 * entered its sight with no op it is served), `published` (the seat is
 * served what was published, which a publish moves).
 */
export type CopyDropped = "horizon" | "doc" | "sight" | "published";

/** The most ops since a copy's cursor it is weighed across, by default: past it, the whole state is sent without weighing (Graview HQ feature:f-page-keeps-its-copy). A host's tier says its own (`AppLimits.copyReach`). */
export const COPY_REACH = DEFAULT_LIMITS.copyReach;

/** The kept copy a request names (`?since=<cursor>&doc=<version>&sight=<key>&held=<digest>&back=<held back>&last=<op id>`), or undefined when it names none or names it badly. */
export function keptOf(url: URL | string): KeptCopy | undefined {
  const params = (typeof url === "string" ? new URL(url, "http://graview.invalid") : url).searchParams;
  const since = seqAt(params.get("since"));
  if (since === undefined) return undefined;
  const doc = Number(params.get("doc"));
  const sight = params.get("sight");
  const last = params.get("last");
  const held = params.get("held");
  const backSaid = params.get("back");
  let back: HeldBack | undefined;
  if (backSaid) {
    try {
      back = heldBackOf(JSON.parse(backSaid));
    } catch {
      back = undefined;
    }
    // Named badly: it holds nothing the server could check.
    if (!back) return { since, ...(Number.isInteger(doc) && doc > 0 ? { doc } : {}), ...(sight ? { sight: sight.slice(0, 64) } : {}) };
  }
  return { since, ...(Number.isInteger(doc) && doc > 0 ? { doc } : {}), ...(sight ? { sight: sight.slice(0, 64) } : {}), ...(last ? { last: last.slice(0, 128) } : {}), ...(held ? { held: held.slice(0, 64) } : {}), ...(back ? { back } : {}) };
}

/**
 * Whether two snapshots hold the same records, each with the same fields and
 * values, and the same links: what a page holds compared with what it is
 * served. When each record was made and touched is left out: a page's store
 * stamps those from the ops it folds, as the server's did, and a seat not
 * told them is told none on either side (`toldTouches`).
 */
function sameSnapshot(a: GraphSnapshot, b: GraphSnapshot): boolean {
  if (a.nodes.length !== b.nodes.length || a.edges.length !== b.edges.length) return false;
  const nodes = (snapshot: GraphSnapshot): string[] => snapshot.nodes.map((node) => canonical(Object.fromEntries(Object.entries(node).filter(([field]) => !isTouchedField(field))))).sort();
  const edges = (snapshot: GraphSnapshot): string[] => snapshot.edges.map((edge) => canonical(edge)).sort();
  const same = (x: readonly string[], y: readonly string[]) => x.every((one, at) => one === y[at]);
  return same(nodes(a), nodes(b)) && same(edges(a), edges(b));
}

/** JSON with every object's keys in order: two values written alike whatever order their fields were set in. */
function canonical(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value)
    .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
    .join(",")}}`;
}

/**
 * THE OPS AS A READER OF THIS FORMAT READS THEM. Format 2 (0.1.43) keeps no
 * inverse, and a reader that says it reads format 2 is sent ops as they
 * are kept. A reader that says nothing predates it and reads each op's
 * inverse off the op, so it is sent the inverse written out — the bytes
 * format 1 cost, and nothing it would misread.
 */
export function opsFor(opFormat: number | undefined, ops: readonly Operation[], store?: Store<AnySchema>): readonly Operation[] {
  const read = store && (opFormat ?? 1) < 3 ? wholeSplices(store, ops) : ops;
  return opFormat !== undefined && opFormat >= 2 ? read : read.map(withInverse);
}

/**
 * A SPLICE AS A READER BEFORE OP FORMAT 3 READS IT (Roadmap f-collab-text,
 * phase 3): a `patch-node` of the field's whole text before and after it,
 * as every op before typing together wrote one. A reader that did not say
 * it reads format 3 has never met a `splice-text` and would refuse it; it
 * is sent the same change whole and its copy folds to the same text. The
 * text each splice stood on is read by walking back from the field's value
 * now over the log's ops since — at a broadcast that is the op just
 * landed, in a catch-up as far as the oldest op asked about. An op that is
 * not in the store's log at its seq is sent as it is.
 */
function wholeSplices(store: Store<AnySchema>, ops: readonly Operation[]): readonly Operation[] {
  const spliced = ops.filter((op) => op.primitives.some((one) => one.op === "splice-text"));
  if (spliced.length === 0) return ops;
  const key = (id: string, field: string) => `${id}\u0000${field}`;
  const texts = new Map<string, unknown>();
  for (const op of spliced) for (const one of op.primitives) if (one.op === "splice-text") texts.set(key(one.id, one.field), (store.graph.getNode(one.id) as Record<string, unknown> | undefined)?.[one.field]);
  const wanted = new Set(spliced.map((op) => op.seq));
  const first = Math.max(store.log.horizon, Math.min(...wanted));
  const log = store.log.all();
  /** Each wanted op's splices, by field, in order: the text before and after each. */
  const whole = new Map<number, Map<string, { before: unknown; after: unknown }[]>>();
  for (let seq = store.log.length - 1; seq >= first; seq--) {
    const op = log[seq - store.log.horizon]!;
    for (let at = op.primitives.length - 1; at >= 0; at--) {
      const one = op.primitives[at]!;
      if (one.op === "splice-text") {
        const field = key(one.id, one.field);
        if (!texts.has(field)) continue;
        const after = texts.get(field);
        let before: unknown;
        try {
          before = typeof after === "string" ? applySplice(after, { at: one.at, removed: one.inserted, inserted: one.removed }) : undefined;
        } catch {
          before = undefined;
        }
        texts.set(field, before);
        if (!wanted.has(seq)) continue;
        let byField = whole.get(seq);
        if (!byField) whole.set(seq, (byField = new Map()));
        byField.set(field, [{ before, after }, ...(byField.get(field) ?? [])]);
      } else if (one.op === "patch-node") {
        for (const field of Object.keys(one.after)) if (texts.has(key(one.id, field))) texts.set(key(one.id, field), one.before[field]);
      } else if (one.op === "add-node" || one.op === "remove-node") {
        for (const [field] of texts) if (field.startsWith(`${one.node.id}\u0000`)) texts.set(field, one.op === "add-node" ? undefined : (one.node as Record<string, unknown>)[field.slice(one.node.id.length + 1)]);
      }
    }
  }
  return ops.map((op) => {
    const byField = whole.get(op.seq);
    if (!byField || log[op.seq - store.log.horizon]?.id !== op.id) return op;
    const taken = new Map<string, number>();
    const primitives = op.primitives.map((one): Primitive => {
      if (one.op !== "splice-text") return one;
      const field = key(one.id, one.field);
      const at = taken.get(field) ?? 0;
      taken.set(field, at + 1);
      const said = byField.get(field)?.[at];
      if (!said || typeof said.after !== "string") return one;
      return { op: "patch-node", id: one.id, before: { [one.field]: typeof said.before === "string" ? said.before : UNSET }, after: { [one.field]: said.after } };
    });
    return { ...op, primitives };
  });
}

/** The op format a request says it reads: `?opFormat=<n>` on its URL; nothing when it says none. */
export function opFormatOf(url: URL | string): number | undefined {
  const said = Number((typeof url === "string" ? new URL(url, "http://graview.invalid") : url).searchParams.get("opFormat"));
  return Number.isInteger(said) && said > 0 ? said : undefined;
}

/** A live message as a socket of this op format reads it: its ops, and a welcome's log, bare or with their inverses, and its splices whole before format 3. */
function readableBy(opFormat: number | undefined, message: LiveServerMessage, store?: Store<AnySchema>): LiveServerMessage {
  if (opFormat !== undefined && opFormat >= 3) return message;
  if (message.t === "welcome") {
    const state = message.state ? { state: { ...message.state, log: opsFor(opFormat, message.state.log, store) } } : {};
    return { ...message, ops: opsFor(opFormat, message.ops, store), ...state } as LiveServerMessage;
  }
  if (message.t === "ops" || message.t === "ack") return { ...message, ops: opsFor(opFormat, message.ops, store) } as LiveServerMessage;
  return message;
}

/** A route's answer, for the host to send: a status, a JSON body, and the headers that carry meaning (`Retry-After`). */
export interface WireAnswer {
  readonly status: number;
  readonly body: Readonly<Record<string, unknown>>;
  readonly headers: Readonly<Record<string, string>>;
}

/** A change as both the socket and `POST /graview/ops` ask for one. */
interface Change {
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
type Landing =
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
const claimOfVia = (via: unknown): string | undefined => (typeof via === "string" && via.length > 0 ? via.slice(0, 64) : undefined);

/**
 * A STORE'S REFUSAL, SAID TO A PERSON (FR-46). The store's own sentences
 * were written for a developer: `Invalid arguments for mutation "add"
 * label: Too small…`, and an unknown act listed every act the app has.
 * Arguments are said field by field in the words the form asked in, and
 * an unknown act by the name the call gave; anything else is the
 * refusal's own sentence, the policy's among them.
 */
export function wireRefusalOf(store: Store<AnySchema>, error: unknown): WireRefusal {
  const refusal = refusalOf(error);
  if (error instanceof UnknownMutationError) return { ...refusal, sentence: `This app has no act called “${error.mutation}”.` };
  if (error instanceof InvalidArguments) {
    const mutation = store.allMutations().find((one) => one.name === error.mutation);
    const said = error.issues.map((issue) => {
      const message = lowerFirst(issue.message);
      return issue.path.length > 0 ? `${argumentWords(store.schema, mutation, String(issue.path[0])).label} — ${message}` : message;
    });
    return { ...refusal, sentence: `“${mutation?.title ?? error.mutation}” was not made: ${said.join("; ")}.` };
  }
  return refusal;
}

/** For whom an author acts, as a presence says it: the person's id and name, or nothing. */
const forWhom = (author: Author): Pick<Presence, "onBehalfOf" | "onBehalfOfName"> =>
  author.onBehalfOf?.id ? { onBehalfOf: author.onBehalfOf.id, ...(author.onBehalfOf.name ? { onBehalfOfName: author.onBehalfOf.name } : {}) } : {};

/** Who at the screen, as history says it: "Mia (Nick)", where the seat carries a profile. A name a client claimed that already says so is the account's it claimed, and not said twice. */
function nameAtTheScreen(author: Author, account: string | undefined): string | undefined {
  const profile = profileOf(author);
  if (!profile) return account;
  return !account || account.startsWith(`${profile.name} (`) ? (account ?? profile.name) : `${profile.name} (${account})`;
}

/**
 * A PRESENCE AS THE SERVER BUILDS IT. Keyed by the seat — a client cannot
 * claim to be somebody else — with only the session taken from what it
 * said, and stamped with the server's clock. What it is, and for whom it
 * acts, are the seat's (FR-47): a claimed `kind`, `onBehalfOf`, `until` or
 * `held` is dropped, and the seat's name stands over a claimed one. `participant`
 * is the key the server already gave this socket (its welcome said it):
 * given, the claimed key is not read at all. A deck is kept only as one
 * (`deckOf`), and its claim to lead only when `mayLead` says the seat has
 * edit access (Graview HQ feature:f-present-lead-and-follow).
 */
export function presenceFrom(told: Presence, seat: Principal, now: Date = new Date(), participant?: string, mayLead = false): Presence {
  const { participant: claimed, kind: _kind, name: claimedName, onBehalfOf: _for, onBehalfOfName: _forName, until: _until, held: _held, at: _at, caret: claimedCaret, deck: claimedDeck, ...said } = told;
  const caret = caretOf(claimedCaret);
  const deck = deckOf(claimedDeck, mayLead, now.getTime());
  // The session is what follows the seat's own `kind:id:` — an id may hold a colon (`shopper:bethan`).
  const own = `${seat.kind}:${seat.id ?? ""}:`;
  const after = claimed.startsWith(own) ? claimed.slice(own.length) : (claimed.split(":").at(-1) ?? "");
  // A seat with no id has a session with no colon, or `kind::odd:s` would be the key of an id that begins with one.
  const session = seat.id ? after : (after.split(":").at(-1) ?? "");
  // Always the seat's own namespace: one with no id is `kind::session`, where no identified person stands.
  const key = participant ?? participantKey({ kind: seat.kind, ...(seat.id ? { id: seat.id } : {}), session });
  const name = nameAtTheScreen(seat, seat.name ?? claimedName);
  return { ...said, participant: key, kind: seat.kind, ...(name ? { name } : {}), ...forWhom(seat), ...(caret ? { caret } : {}), ...(deck ? { deck } : {}), at: now.toISOString() };
}

/**
 * WHETHER A PARTICIPANT KEY IS THIS SEAT'S OWN, to say it has gone: under
 * its `kind:id:`, or — for a seat with no id — `kind::session` and nothing
 * more, so an id that begins with a colon is not reached through it.
 */
export function ownsParticipant(seat: Principal, key: string): boolean {
  const own = `${seat.kind}:${seat.id ?? ""}:`;
  if (!key.startsWith(own)) return false;
  return seat.id ? true : !key.slice(own.length).includes(":");
}

/** A caret as a client said it (Roadmap f-collab-text), kept only when it is one: a record, a field, and three counts. */
function caretOf(said: unknown): PresenceCaret | undefined {
  if (typeof said !== "object" || said === null) return undefined;
  const { node, field, anchor, head, rev } = said as Record<string, unknown>;
  const count = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
  if (typeof node !== "string" || typeof field !== "string" || node.length > 512 || field.length > 512 || !count(anchor) || !count(head) || !count(rev)) return undefined;
  return { node, field, anchor, head, rev };
}

/**
 * A VISITOR WITHOUT A SOCKET, as a host announces it (FR-47): an agent
 * acting over MCP or an RPC, a polling tab. Built from the author the host
 * already trusts — what it is, what it is called, for whom — keyed
 * `kind:id:visit` unless a session is given, so every call by one agent
 * refreshes one figure rather than adding another.
 */
export function visitorPresence(
  author: Author,
  options: { readonly session?: string; readonly stop?: string; readonly over?: string | null; readonly hue?: number; readonly now?: Date } = {},
): Presence {
  const name = nameAtTheScreen(author, author.name ?? author.id);
  return {
    participant: participantKey({ kind: author.kind, ...(author.id ? { id: author.id } : {}), session: options.session ?? author.session ?? "visit" }),
    kind: author.kind,
    ...(name ? { name } : {}),
    ...forWhom(author),
    hue: options.hue ?? hueFor(author.id ?? author.kind),
    stop: options.stop ?? "",
    ...(options.over !== undefined ? { over: options.over } : {}),
    at: (options.now ?? new Date()).toISOString(),
  };
}

/**
 * WHO IS HERE, WITH ONE MORE (FR-47) — for a host that holds `who` itself,
 * as a hibernating one does. The visitor is stamped now and stands until
 * `ttlMs` from now; the same participant announced again replaces it, and
 * anybody whose announced time has passed is dropped. Pure: keep what it
 * answers, and hand it to `receive` and `tell`.
 */
export function announcePresence(who: readonly Presence[], presence: Presence, ttlMs: number = VISITOR_PRESENCE_TTL_MS, now: number = Date.now()): Presence[] {
  const stamped: Presence = { ...presence, at: new Date(now).toISOString(), until: new Date(now + ttlMs).toISOString() };
  return [...who.filter((one) => one.participant !== presence.participant && (one.until === undefined || now < Date.parse(one.until))), stamped];
}

/**
 * WHO IS HERE, AS THE SOCKETS SAY IT: a presence whose participant one of
 * the host's sockets holds is held by that socket (`held: "socket"`, and no
 * `until` — it stands while the socket does); everybody else, a visitor
 * with its `until` among them, as the host built them. A new list: the
 * host's own is not changed.
 */
function heldBySockets(who: readonly Presence[], peers: Iterable<Pick<LiveSocketState, "participant">>): Presence[] {
  const held = new Set<string>();
  for (const peer of peers) if (peer.participant) held.add(peer.participant);
  if (held.size === 0) return [...who];
  return who.map((presence) => {
    if (!held.has(presence.participant)) return presence;
    const { until: _until, ...standing } = presence;
    return { ...standing, held: "socket" };
  });
}

/** A key for a socket that has not said one, minted by the server: the welcome tells the client what it is. */
const mintSession = (): string => globalThis.crypto.randomUUID().slice(0, 8);

/**
 * WHO IS HERE, AS ONE SEAT MAY BE TOLD (FR-02). Somebody whose own record
 * the seat may not see is not shown to it at all; anybody else is, without
 * where they stand or what they hover when that names a record the seat
 * may not see. A participant whose id is no record is shown as they are.
 * `namesHidden` says whether a slide's name names a record the seat may
 * not see however it is written; unsaid, only a name that is exactly such
 * a record's id is said by no name. `whoFor` says it from the store.
 */
export function presenceSeenBy(
  who: readonly Presence[],
  sees: (id: string) => boolean,
  seesField?: (node: string, field: string) => boolean,
  namesHidden?: (key: string) => boolean,
): Presence[] {
  const names = (value: string): boolean => value.split(/[/?#=&,;]/).every((part) => part === "" || sees(decodeURIComponent(part)));
  return who
    .filter((presence) => {
      // `kind:id:session`, and an id may hold a colon of its own: every reading of it must be one the seat sees.
      const parts = presence.participant.split(":");
      return parts.slice(2).every((_, at) => sees(parts.slice(1, at + 2).join(":")));
    })
    .map((presence) => {
      // An agent is shown; for whom it acts is not, to a seat that may not see that person (FR-47).
      const { onBehalfOf, onBehalfOfName, caret, deck, ...rest } = presence;
      const forWhom = onBehalfOf !== undefined && sees(onBehalfOf) ? { onBehalfOf, ...(onBehalfOfName !== undefined ? { onBehalfOfName } : {}) } : {};
      return {
        ...rest,
        ...forWhom,
        stop: names(presence.stop) ? presence.stop : "",
        ...(typeof presence.over === "string" && !sees(presence.over) ? { over: null } : {}),
        ...(presence.robot?.at && !sees(presence.robot.at) ? { robot: { ...presence.robot, at: null } } : {}),
        // A caret in a field the seat may not see is not said at all: where somebody types says what is there (Roadmap f-collab-text).
        ...(caret && sees(caret.node) && (seesField?.(caret.node, caret.field) ?? true) ? { caret } : {}),
        // A slide named for a record the seat may not see, however its name is written, is said by no name: the follower holds where it is (Graview HQ feature:f-present-lead-and-follow).
        ...(deck ? { deck: deck.key !== undefined && deck.key !== "" && (!sees(deck.key) || namesHidden?.(deck.key) === true) ? { ...deck, key: "" } : deck } : {}),
      };
    });
}

/**
 * THE SHAPE OF A BATCH A CLIENT NAMES: what a `Store` mints by default,
 * `batch:<tag>:<n>` for a change and `undo:<tag>:<n>` for a take-back,
 * the tag 1–24 lowercase letters and digits and `n` up to 12 digits. A
 * client names the batch its call lands in, so a call sent twice is
 * answered once (FR-49) — and anything else a client names is refused
 * `invalid`, so it cannot claim a batch the host mints for itself
 * (`setup`, `migration:v2`) before the host does.
 */
const CLIENT_BATCH = /^(?:batch|undo):[0-9a-z]{1,24}:[0-9]{1,12}$/;

/** Whether a client may name this batch: `batch:<tag>:<n>` or `undo:<tag>:<n>`, as a `Store` mints them. */
export function isClientBatch(batch: unknown): batch is string {
  return typeof batch === "string" && CLIENT_BATCH.test(batch);
}

/** A tag for one minter, from the platform's random source. */
const mintTag = (): string => globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 12);

/**
 * BATCH IDS NO CLIENT CAN NAME FIRST: `served:<kind>:<tag>:<n>`, outside
 * the shape `isClientBatch` accepts. Hand it to the host's own store —
 * `new Store({ batchIds: serverBatchIds() })`, or `openStore`'s
 * `storeOptions` — so what the host lands itself (an agent's RPC, a
 * migration, a seed) is in a batch no client could have claimed.
 * `createStoreHandler` mints its own this way, and `liveProtocol` mints
 * one for a call that names none.
 */
export function serverBatchIds(): (kind: "batch" | "undo") => string {
  const tag = mintTag();
  let count = 0;
  return (kind) => `served:${kind}:${tag}:${++count}`;
}

/**
 * THE SAME SEAT. An op is the asking seat's own when its author is the
 * same kind and id — and, for an agent, acts for the same person: Claude
 * for Ada is not Claude for Bo.
 */
export function authoredBy(author: Author, seat: Principal): boolean {
  // A seat bounded by another's sight authors nothing, and is told no change as its own (Graview HQ feature:f-seat-bounded-by-another-seat).
  if (isBounded(seat)) return false;
  if (author.kind !== seat.kind || (author.id ?? "") !== (seat.id ?? "")) return false;
  return seat.kind !== "agent" || (author.onBehalfOf?.id ?? "") === (seat.onBehalfOf?.id ?? "");
}

/**
 * WHAT A BATCH A CHANGE NAMES IS: answered already (`answered`, the ops it
 * made), refused (`refusal`), or free to land in (neither).
 */
export type BatchClaim =
  | { readonly answered: readonly Operation[]; readonly refusal?: undefined }
  | { readonly refusal: WireRefusal; readonly answered?: undefined }
  | { readonly answered?: undefined; readonly refusal?: undefined };

/**
 * THE STORE AS EACH SEAT SEES IT, on the wire — shared by the HTTP routes
 * and the socket, so the two can never disagree. Internal: everything in
 * it is derived from the store, and kept only to save reading the log
 * again; a field's revisions are caught up from the log as it grew, so a
 * wake that made this again reads the same revisions the sleeper had.
 */
export interface Wire<S extends AnySchema> {
  readonly store: Store<S>;
  lastSeq(): number;
  /** Kept from a seat: what its sight does not reach (FR-02), and the kinds of a module that is off (FR-12). */
  sighted(principal: Principal): boolean;
  /** Ops as the seat may see them, withheld in place (FR-16). */
  shown(principal: Principal, ops: readonly Operation[]): Operation[];
  /**
   * Where the seat is served through (`servedSeq`): the head, or — a reader
   * of an app that publishes (Roadmap f-publishing-lifecycle) — what was
   * published. The last seq it is served is one before.
   */
  servedSeq(principal: Principal): number;
  /** The ops after `seq` the seat is served, as it sees them: through its served seq. */
  since(principal: Principal, seq: number): Operation[];
  /**
   * Whether a client that has every op through `seq` must take the whole
   * state instead of the ops after it: when the ops between it and the
   * horizon were compacted away (FR-23), or when it holds ops past where
   * the seat is now served (a publish taken back).
   */
  behind(principal: Principal, seq: number): boolean;
  /** `{ servedThrough }` for a seat of an app that publishes, as a cursor (the position after the last op it is served); nothing otherwise. */
  servedOf(principal: Principal, stops?: boolean): { servedThrough?: Cursor; stops?: ServedStops["stops"]; stoppedKinds?: ServedStops["kinds"]; toldTouches: boolean; own?: readonly string[]; heldRoles?: readonly ServedHeld[] };
  /** The records served that are the seat's own, where its page cannot read its links to them (`ownServedTo`), and the roles it holds in them, where its page cannot read the memberships (`heldServedTo`); nothing where nothing is said. */
  ownOf(principal: Principal): { own?: readonly string[]; heldRoles?: readonly ServedHeld[] };
  /** The store as the seat sees it. */
  seenFor(principal: Principal): Store<S>;
  /** The store's log as the seat sees it: every op in place, withheld ones under an opaque batch. */
  seenLog(principal: Principal): Operation[];
  whoFor(principal: Principal, who: readonly Presence[]): Presence[];
  /** The fields a call would write that moved since the caller's base: a stale write (FR-05). Judged as the call would be, by its seat and channel (FR-56). */
  conflictsOf(author: Principal, calls: readonly MutationCall[], base: unknown, via?: string): FieldConflict[];
  /**
   * SENT TWICE, ANSWERED ONCE: what the batch a call or an undo names is,
   * for the seat that names it. A client that never heard the answer sends
   * again under the same batch — down the socket or over HTTP — and is
   * answered with what it made the first time (FR-49): only ever its own
   * ops. A batch that holds somebody else's, or one a client may not name
   * (`isClientBatch`), is refused `invalid`.
   */
  claim(batch: unknown, seat: Principal): BatchClaim;
  /** `{ horizon }` when the log was compacted (FR-23); nothing otherwise. */
  horizonOf(): { horizon?: number };
  enabledModules(): string[];
}

/**
 * THE KEY A STORE'S WITHHELD BATCHES ARE MINTED UNDER, when the host gives
 * none: drawn once per store held, so every route and socket over one
 * store says the same opaque batch for one batch.
 */
const WITHHELD_KEYS = new WeakMap<object, string>();

/**
 * EACH STORE'S OPAQUE BATCHES, BY KEY: a keyed hash per batch, made once
 * for every route and socket over the store rather than once per protocol
 * made over it — a protocol is made again on every wake.
 */
const OPAQUE_BATCHES = new WeakMap<object, Map<string, Map<string, string>>>();

/**
 * WHO IS HERE, AS A SEAT IS SERVED THE APP (FR-211; exported, FR-215): the
 * presences `who` as `principal` may be told of them. A visitor whose
 * announced time has passed is dropped; a stop, hover or caret on a record
 * or field the seat's sight withholds is said as nowhere; and a reader of an
 * app that publishes is told nothing of a record, or a caret in text, it is
 * not yet served. It is what `/graview/who`, `/graview/here` and a socket's
 * `presence` answer, for a host that answers those routes itself.
 */
export function whoFor<S extends AnySchema>(store: Store<S>, principal: Principal, who: readonly Presence[]): Presence[] {
  // A visitor whose announced time has passed is never told of, though a host may still hold it.
  const now = Date.now();
  const standing = who.filter((presence) => presence.until === undefined || now < Date.parse(presence.until));
  const behind = readsPublished(store.publishing, principal);
  if (!hidesFrom(store, principal) && !behind) return standing;
  return seenPresence(store, principal, boundPresence(store, principal, standing), behind);
}

/**
 * SOMEBODY BOUND TO A PERSON IS HERE AS THAT PERSON (Roadmap
 * f-invite-binds-existing-person): to anybody but themselves and the host,
 * their figure is keyed, named and acted for as the record they were bound
 * to — and, where the reader may not see that record, not shown at all —
 * never as their account.
 */
function boundPresence<S extends AnySchema>(store: Store<S>, principal: Principal, who: readonly Presence[]): Presence[] {
  const bound = boundPeopleFor(store, principal);
  return who.map((presence) => {
    let out = presence;
    const key = parseParticipant(presence.participant);
    const as = key?.kind === "human" && key.id !== undefined ? bound(key.id) : undefined;
    if (as && !as.shown) return undefined;
    if (as) out = { ...out, participant: participantKey({ kind: "human", id: as.id, session: key!.session }), ...(as.name !== undefined ? { name: as.name } : {}) };
    const forWhom = out.onBehalfOf === undefined ? undefined : bound(out.onBehalfOf);
    if (forWhom) {
      const { onBehalfOf: _for, onBehalfOfName: _forName, ...rest } = out;
      out = { ...rest, ...(forWhom.shown ? { onBehalfOf: forWhom.id, ...(forWhom.name !== undefined ? { onBehalfOfName: forWhom.name } : {}) } : {}) };
    }
    return out;
  }).flatMap((one) => (one ? [one] : []));
}

/**
 * EVERY RECORD BY THE NAMES IT MAY BE CALLED: its id, label, title and
 * name, case and accents aside, each to the ids it names. Kept per graph
 * and built again only after the graph changed, so every seat told who is
 * here reads the same index. A name of fewer than three letters, or of
 * digits alone, is left out: it says next to nothing of a record.
 */
const recordNames = new WeakMap<object, Map<string, string[]>>();
const followed = new WeakSet<object>();
function recordNamesOf<S extends AnySchema>(store: Store<S>): Map<string, string[]> {
  const graph = store.graph;
  const kept = recordNames.get(graph);
  if (kept) return kept;
  if (!followed.has(graph)) {
    followed.add(graph);
    graph.subscribe(() => void recordNames.delete(graph));
  }
  const names = new Map<string, string[]>();
  for (const node of graph.allNodes({ archived: "all" }) as unknown as ({ id: string; kind: string } & Record<string, unknown>)[]) {
    for (const said of new Set([node.id, labelOf(graph.schema.tryDefinition(node.kind), node), node["title"], node["name"]])) {
      const name = typeof said === "string" ? nameKey(said) : "";
      if (name.length < 3 || /^[\p{N}\s]+$/u.test(name)) continue;
      const ids = names.get(name);
      if (!ids) names.set(name, [node.id]);
      else if (!ids.includes(node.id)) ids.push(node.id);
    }
  }
  recordNames.set(graph, names);
  return names;
}

/**
 * WHETHER A SLIDE'S NAME NAMES A RECORD THE SEAT MAY NOT SEE, written any
 * way: the record's id, or its label, title or name, standing as words of
 * the slide's name (`vendor:kitchen-intro`, `Kitchen remodel`). A name that
 * is a record the seat sees is its own. Each run of whole words in the
 * slide's name is looked up, so the cost is the name's, not the graph's.
 */
function hiddenNamesFor<S extends AnySchema>(store: Store<S>, sees: (id: string) => boolean, standing: readonly Presence[]): ((key: string) => boolean) | undefined {
  if (!standing.some((presence) => presence.deck?.key)) return undefined;
  return (key) => {
    if (store.graph.getNode(key) !== undefined && sees(key)) return false;
    const names = recordNamesOf(store);
    const said = nameKey(key);
    const word = /[\p{L}\p{N}]/u;
    const starts: number[] = [];
    const ends: number[] = [];
    for (let at = 0; at <= said.length; at++) {
      if (at < said.length && (at === 0 || !word.test(said[at - 1]!))) starts.push(at);
      if (at > 0 && (at === said.length || !word.test(said[at]!))) ends.push(at);
    }
    for (const from of starts) {
      for (const to of ends) {
        if (to <= from) continue;
        const ids = names.get(said.slice(from, to));
        if (ids?.some((id) => !sees(id))) return true;
      }
    }
    return false;
  };
}

function seenPresence<S extends AnySchema>(store: Store<S>, principal: Principal, standing: readonly Presence[], behind: boolean): Presence[] {
  const lens = seatLens(store, principal);
  const seen = seesId(store, principal);
  const kept = (node: string, field: string) => keptField(lens, node, field);
  if (!behind) return presenceSeenBy(standing, seen, (node, field) => !kept(node, field), hiddenNamesFor(store, seen, standing));
  /*
   * WHERE SOMEBODY STANDS, AS A READER IS SERVED THE APP (FR-211): a
   * record not yet published is one the reader may not be told of — an
   * id the log knows that its view does not hold — and a caret is told
   * only in text the reader is served as it now reads, since where
   * somebody types in words not yet published says what they are.
   */
  const served = seenBy(store, principal).graph;
  const records = recordsOf(store.log);
  const sees = (id: string) => seen(id) && (served.getNode(id) !== undefined || (store.graph.getNode(id) === undefined && records.kindOf(id) === undefined));
  const read = (node: string, field: string) => (served.getNode(node) as Record<string, unknown> | undefined)?.[field] === (store.graph.getNode(node) as Record<string, unknown> | undefined)?.[field];
  return presenceSeenBy(standing, sees, (node, field) => !kept(node, field) && read(node, field), hiddenNamesFor(store, sees, standing));
}

export function wireOf<S extends AnySchema>(store: Store<S>, withheldKey?: string): Wire<S> {
  const sighted = (principal: Principal): boolean => hidesFrom(store, principal);
  /*
   * A WITHHELD OP SAYS NOBODY'S SESSION. Its batch is the one its author's
   * client minted — `batch:<that browser's tag>:<n>` — which would tell a
   * seat that may not see the change which session made it, and link it to
   * the changes it may see. So it is served under `withheld:<16 hex>`, a
   * keyed SHA-256 of the batch: the same for every op of one batch, and not
   * one a seat can work back from, the key never leaving the server. The
   * seat that made it is served its own.
   */
  let key = withheldKey;
  if (key === undefined) {
    key = WITHHELD_KEYS.get(store) ?? mintTag() + mintTag();
    WITHHELD_KEYS.set(store, key);
  }
  let byKey = OPAQUE_BATCHES.get(store);
  if (!byKey) OPAQUE_BATCHES.set(store, (byKey = new Map()));
  let opaque = byKey.get(key);
  if (!opaque) byKey.set(key, (opaque = new Map()));
  const opaqueBatch = (batch: string): string => {
    let said = opaque.get(batch);
    if (said === undefined) {
      said = `withheld:${sha256Hex(`${key}\u0000${batch}`).slice(0, 16)}`;
      opaque.set(batch, said);
    }
    return said;
  };
  const unattributed = (principal: Principal, served: readonly Operation[], authorOf: (op: Operation, at: number) => Author | undefined): Operation[] =>
    served.map((op, at) => {
      if (!op.withheld) return op;
      const author = authorOf(op, at);
      return author && authoredBy(author, principal) ? op : { ...op, batch: opaqueBatch(op.batch) };
    });
  /*
   * Withheld in place (FR-16), no id the seat may not see in any of them (FR-55), and no session it may not see —
   * and an author bound to a person said as that record, never as the account (Roadmap f-invite-binds-existing-person).
   */
  const shown = (principal: Principal, ops: readonly Operation[]): Operation[] => {
    if (!sighted(principal)) return [...ops];
    const lens = seatLens(store, principal);
    return [...namedAuthors(store, lens, unattributed(principal, redact(ops, lens), (_op, at) => ops[at]?.author))];
  };
  /** Who wrote one op, as this seat is told it: by name, else by id as it is served, else "Someone". */
  const writerOf = (lens: SeatLens | undefined, wrote: Operation | undefined): string => {
    const seen = wrote && lens ? namedAuthors(store, lens, redact([wrote], lens))[0] : wrote;
    return seen?.author.name ?? seen?.author.id ?? "Someone";
  };
  /*
   * EVERY FIELD'S REVISION (FR-05): the seq of the op that last wrote it,
   * read off the log once and caught up from wherever the log has grown
   * to since — no subscription, so nothing here goes stale while a host
   * sleeps, and a host that made this again reads the same revisions.
   */
  /*
   * WHO EACH CLIENT TAG IS: the author of the first op landed under it,
   * read off the log once and caught up as it grows — derived, so a host
   * that wakes reads the same owners the sleeper had.
   */
  /*
   * Both read on first asking, not when the protocol is made: a host makes
   * it again on every wake, and most wakes are a message that names no
   * batch and carries no base.
   */
  const owners = new Map<string, Author>();
  const own = (ops: readonly Operation[]): void => {
    for (const op of ops) {
      if (!isClientBatch(op.batch)) continue;
      const tag = op.batch.split(":")[1]!;
      if (!owners.has(tag)) owners.set(tag, op.author);
    }
  };
  let owned = store.log.horizon;
  const tagOwner = (tag: string): Author | undefined => {
    if (store.log.length > owned) {
      own(store.log.opsFrom(owned));
      owned = store.log.length;
    }
    return owners.get(tag);
  };
  let revisions: FieldRevisions | undefined;
  let noted = 0;
  const current = (): FieldRevisions => {
    if (!revisions) {
      revisions = FieldRevisions.of(store.log.all());
      noted = store.log.length;
    } else if (store.log.length > noted) {
      revisions.note(store.log.opsFrom(noted));
      noted = store.log.length;
    }
    return revisions;
  };
  /*
   * A KEYSTROKE TYPED AGAINST TEXT BEHIND THE HORIZON (Roadmap f-collab-text,
   * phase 3): the log no longer holds what was typed between the text its
   * sender read and now, so it cannot be carried over it. A conflict, not a
   * refusal: the person keeps theirs, or puts the text they had over it
   * whole. A compaction keeps the horizon behind every open socket
   * (`floor`), so only a client that was away meets this.
   */
  const typedBehind = (author: Principal, calls: readonly MutationCall[]): FieldConflict[] => {
    const floor = store.log.horizon - 1;
    const out: FieldConflict[] = [];
    for (const call of calls) {
      if (call?.name !== TYPE_TEXT || !call.args) continue;
      const { node, field, rev } = call.args as { node?: unknown; field?: unknown; rev?: unknown };
      if (typeof node !== "string" || typeof field !== "string" || typeof rev !== "number" || rev >= floor) continue;
      const lens = sighted(author) ? seatLens(store, author) : undefined;
      if (lens && (!lens.shows(node) || keptField(lens, node, field))) continue;
      const at = current().of(node, field);
      const wrote = at >= store.log.horizon ? store.log.opsFrom(at)[0] : undefined;
      out.push({
        node,
        field,
        theirs: ((lens ? seenBy(store, author) : store).graph.getNode(node) as Record<string, unknown> | undefined)?.[field],
        yours: undefined,
        by: writerOf(lens, wrote),
        rev: at,
        saw: rev,
      });
    }
    return out;
  };
  /** The records served that are this seat's own, where its page cannot read its links to them (`ownServedTo`): only when asked, and never where nothing is said. */
  const ownOf = (principal: Principal, asked = true): { own?: readonly string[]; heldRoles?: readonly ServedHeld[] } => {
    const own = asked ? ownServedTo(store as never, principal) : undefined;
    // And the roles the seat holds in the records it is served, where its page cannot read the memberships (Graview HQ feature:f-held-in-everywhere-it-is-judged).
    const heldRoles = asked ? heldServedTo(store as never, principal) : undefined;
    return { ...(own !== undefined ? { own } : {}), ...(heldRoles !== undefined ? { heldRoles } : {}) };
  };
  // Where a seat is served through: the head in a live app, without judging its sight; what was published, for a reader of one that publishes.
  const servedTo = (principal: Principal): number => (store.publishing?.mode === "on-publish" ? seenBy(store, principal).servedSeq : store.log.length);
  return {
    store,
    lastSeq: () => store.log.length - 1,
    sighted,
    shown,
    servedSeq: servedTo,
    since: (principal, seq) => {
      const served = servedTo(principal);
      return shown(principal, store.log.opsFrom(Math.max(0, Math.floor(seq) + 1)).filter((op) => op.seq < served));
    },
    behind: (principal, seq) => Number.isFinite(seq) && (Math.floor(seq) + 1 < store.log.horizon || (Math.floor(seq) >= servedTo(principal) && servedTo(principal) < store.log.length)),
    ownOf: (principal) => ownOf(principal),
    servedOf: (principal, stops = true) => {
      // What this seat may be told of the stops standing, which the log it is sent may not hold (`servedStops`).
      const stopped = stops ? servedStops(store, principal) : undefined;
      return {
        ...(store.publishing?.mode === "on-publish" ? { servedThrough: cursorAt(servedTo(principal) - 1) } : {}),
        ...(stopped?.stops.length ? { stops: stopped.stops } : {}),
        ...(stopped?.kinds.length ? { stoppedKinds: stopped.kinds } : {}),
        // Whether this seat is told when each record was made and touched (`toldTouches`): its page answers by this, not by its own reading of the policy.
        toldTouches: toldTouches(store as never, principal),
        // Whether something the seat alone would see was left out (`Principal.boundBy`): yes, or nothing said.
        ...leftOutOf(store, principal),
        // Which records served are the seat's own, where its page cannot read its links to them (`ownServedTo`): worked out with what is new, as the stops are.
        ...ownOf(principal, stops),
      };
    },
    seenFor: (principal) => seenBy(store, principal),
    seenLog(principal) {
      const log = seenBy(store, principal).log.all();
      if (!sighted(principal)) return [...log];
      // The seat's log holds every op in its place: who made one is the store's op at the same place.
      const all = store.log.all();
      return unattributed(principal, log, (op, at) => (all[at]?.id === op.id ? all[at]!.author : all.find((one) => one.id === op.id)?.author));
    },
    whoFor: (principal, who) => whoFor(store, principal, who),
    claim(batch, seat) {
      if (batch === undefined || batch === null || batch === "") return {};
      if (!isClientBatch(batch)) {
        const said = typeof batch === "string" ? `“${batch.length > 40 ? `${batch.slice(0, 37)}…` : batch}”` : "a batch that is not a string";
        return {
          refusal: {
            reason: "invalid",
            sentence: `A client names its batch batch:<tag>:<n> or undo:<tag>:<n>, as a Store mints it; ${said} is not one. Send the change without a batch, or under one this client minted.`,
          },
        };
      }
      /*
       * A TAG IS THE FIRST SEAT'S. A client's tag is in every op it lands,
       * so a batch it has not sent yet — `batch:<tag>:<n+1>` — could be
       * named first by anybody who saw one. The store's own minting tag is
       * nobody's to name: what the host lands later would join it.
       */
      const tag = batch.split(":")[1]!;
      if (tag === store.batchTag) {
        return { refusal: { reason: "invalid", sentence: "That batch is under the server's own tag: send the change under a batch this client minted." } };
      }
      const owner = tagOwner(tag);
      if (owner && !authoredBy(owner, seat)) {
        return { refusal: { reason: "invalid", sentence: "That batch is under somebody else's tag: send the change under a batch this client minted." } };
      }
      const ops = store.log.all().filter((op) => op.batch === batch);
      if (ops.some((op) => !authoredBy(op.author, seat))) {
        return { refusal: { reason: "invalid", sentence: "That batch is somebody else's: send the change under a batch this client minted." } };
      }
      return ops.length > 0 ? { answered: ops } : {};
    },
    horizonOf: () => (store.log.horizon > 0 ? { horizon: store.log.horizon } : {}),
    enabledModules: () => [...store.modules.enabled].sort(),
    conflictsOf(author, calls, base, via) {
      const behind = typedBehind(author, calls);
      if (behind.length > 0) return behind;
      if (!Array.isArray(base) || base.length === 0) return [];
      const lens = sighted(author) ? seatLens(store, author) : undefined;
      /*
       * A record the seat is not served is not there to have moved: the call itself is refused for naming it.
       * A field typed together is never stale: a whole write over it is merged with what was typed since (`ApplyOptions.base`).
       */
      const claimed = (base as FieldRevision[]).filter(
        (entry) =>
          entry &&
          typeof entry.node === "string" &&
          typeof entry.field === "string" &&
          typeof entry.rev === "number" &&
          !store.collaborative(entry.node, entry.field) &&
          (!lens || (lens.shows(entry.node) && !keptField(lens, entry.node, entry.field))),
      );
      const revs = current();
      const stale = revs.stale(claimed);
      if (stale.length === 0) return [];
      /*
       * A conflict is a choice — keep theirs, or put yours over it — and only
       * a call that could still land offers one. A call the policy refuses,
       * one naming a record that is not there for this seat (a hidden record
       * and an absent one alike, FR-55), or one that no longer runs on the
       * graph as it is (somebody finished it first), is refused for that, in
       * its own sentence. The preview is judged as the apply would be, by the
       * seat and the channel (FR-56), so it refuses exactly those.
       */
      const yours = new Map<string, unknown>();
      try {
        for (const primitive of store.previewAll(calls, { author, ...(via !== undefined ? { via } : {}) }).primitives) {
          if (primitive.op === "patch-node") for (const [field, value] of Object.entries(primitive.after)) yours.set(`${primitive.id}\u0000${field}`, isUnset(value) ? undefined : value);
        }
      } catch {
        return [];
      }
      return stale.map((entry) => {
        const rev = revs.of(entry.node, entry.field);
        const wrote = rev >= store.log.horizon ? store.log.opsFrom(rev)[0] : undefined;
        // Theirs as the seat's view serves the record: a field naming what it may not see is cleared there too (FR-55).
        const theirs = ((lens ? seenBy(store, author) : store).graph.getNode(entry.node) as Record<string, unknown> | undefined)?.[entry.field];
        const mine = yours.get(`${entry.node}\u0000${entry.field}`);
        return {
          node: entry.node,
          field: entry.field,
          theirs,
          yours: lens && namesUnseen(mine, lens.sees) ? undefined : mine,
          by: writerOf(lens, wrote),
          rev,
          saw: entry.rev,
        };
      });
    },
  };
}

const sayTo = (peer: LivePeer, message: LiveServerMessage, store?: Store<AnySchema>): void => sayText(peer, JSON.stringify(readableBy(peer.opFormat, message, store)));
const sayText = (peer: LivePeer, text: string): void => {
  try {
    peer.send(text);
  } catch {
    // A socket that cannot be written to is closing; its close is what forgets it.
  }
};

/**
 * ONE PUBLISH, SEEN ONCE PER SEAT. Fifty sockets of five seats are five
 * views, not fifty: each seat's key is resolved once and each run of ops
 * is redacted and written once per seat, then sent down every socket that
 * seat holds. Made for one `publish` or `tell` and thrown away after it.
 */
/** What a page holds: each record's id, with the names of the fields it came with where a sight keeps fields (else ""). */
type Held = ReadonlyMap<string, string>;
interface Sight {
  readonly seats: Map<string, Principal | undefined>;
  readonly texts: Map<string, string>;
  /** What weighing each seat's pages after a push read, once a seat (`settle`). */
  readonly weighs: Map<string, unknown>;
}
const aSight = (): Sight => ({ seats: new Map(), texts: new Map(), weighs: new Map() });
/**
 * A SEAT, NOT ITS TAB: the principal without its session — and without the
 * session of the person an agent acts for. What a seat is served never
 * depends on which tab asks, so its key never does either: the key a
 * handler asks a host for (`seatKey`), and the one a sight is kept under.
 */
export function seatOfTab(seat: Principal): Principal {
  const { session: _session, onBehalfOf, boundBy, ...rest } = seat;
  return { ...rest, ...(onBehalfOf ? { onBehalfOf: seatOfTab(onBehalfOf) } : {}), ...(boundBy ? { boundBy: seatOfTab(boundBy) } : {}) };
}

/** Whether something a seat bounded by another's sight would see alone was left out of what it is served (`leftOut`): `{ leftOut: true }`, or nothing. */
function leftOutOf(store: object, principal: Principal): { leftOut?: true } {
  return isBounded(principal) && leftOut(store as never, principal) ? { leftOut: true } : {};
}

/** What a socket's seat is, as a key a sight is kept under: a host's key, or the seat written out — one per seat, however many tabs hold it. */
const seatKeyOf = (peer: Pick<LiveSocketState, "seat">): string => (typeof peer.seat === "string" ? `key:${peer.seat}` : `seat:${JSON.stringify(seatOfTab(peer.seat))}`);

/** What a socket whose seat the host lost is told, and the code it is closed with. */
const SEAT_LOST = "The host no longer knows who this socket is: open it again, and it reads who you are from the new one.";
const SEAT_LOST_CODE = 4000;

/** The host lost this socket's seat: told to open again, closed when it can be, and served nothing more. */
const lost = (peer: LivePeer): void => {
  delete peer.cursor;
  sayTo(peer, { t: "error", reopen: true, sentence: SEAT_LOST });
  try {
    peer.close?.(SEAT_LOST_CODE, "Seat no longer known: open it again.");
  } catch {
    // Already closing.
  }
};

/**
 * THE PROTOCOL OVER A STORE. Cheap to make, and safe to make again on
 * every wake: what it keeps is derived from the store.
 */
export function liveProtocol<S extends AnySchema>(options: LiveProtocolOptions<S>): LiveProtocol<S> {
  const { store } = options;
  // What it serves, it judges: a page's store, which leaves links to the host's records to its server, serves nobody (Graview HQ feature:f-host-links-after-0-3-5).
  refuseHostLinksJudgedElsewhere(store, "A store served to others");
  // The host's tier, which every change the store keeps is held to from here on (Graview HQ feature:f-limits-as-data).
  if (options.limits) holdToLimits(store, options.limits);
  const wire = wireOf(store, options.withheldKey);
  /** The store, as what a reader before op format 3 is sent is read from: each splice whole (`opsFor`). */
  const served = store as unknown as Store<AnySchema>;
  const say = (peer: LivePeer, message: LiveServerMessage): void => sayTo(peer, message, served);
  /**
   * The log an open carries for this seat (`openTail`): the latest ops and
   * the seq they begin at, or the whole log and the store's own horizon.
   */
  const openedLog = (seat: Principal): { log: Operation[]; horizon?: number } => {
    const log = wire.seenLog(seat);
    const kept = options.openTail;
    if (kept === undefined || !(kept >= 0) || log.length <= kept) return { log, ...wire.horizonOf() };
    const tail = log.slice(log.length - Math.floor(kept));
    return { log: tail, horizon: tail[0]?.seq ?? store.log.length };
  };
  /** The graph an open carries for this seat: its long text as previews, and which (`openDeferAbove`). */
  const openedGraph = (seen: Store<S>): { snapshot: GraphSnapshot; deferred?: DeferredFields } => deferLongText(seen.snapshot() as GraphSnapshot, options.openDeferAbove) as { snapshot: GraphSnapshot; deferred?: DeferredFields };
  /** A call that names no batch lands in one minted here, outside the shape a client may name. */
  const mintServed = serverBatchIds();

  /**
   * OPS THAT LANDED AND ARE NOT DURABLE: a flush rejected them. Held back
   * from every socket — nothing is sent past the first of them, so none is
   * skipped — until a flush holds them. Derived: a host that wakes makes
   * its store again from what is durable, where none of them is.
   */
  let unsaved: Operation[] = [];
  /**
   * OPS THAT LANDED AND ARE BEING FLUSHED: held back from every socket like
   * the unsaved ones, so a change anybody else hears is a change that is
   * written. Only with a `flush`: a host without one pushes at once.
   */
  let flying: Operation[] = [];
  /** While the store takes a change (its subscribers hear it then): the seq its ops begin at, held back like the rest. */
  let taking: number | undefined;
  let flushing: Promise<unknown> = Promise.resolve();
  /** The first seq held back from every socket — not durable, or not yet — before `before`, when one is. */
  const heldFrom = (before = Number.POSITIVE_INFINITY): number | undefined => {
    let first: number | undefined = taking !== undefined && taking < before ? taking : undefined;
    for (const op of [...unsaved, ...flying]) if (op.seq < before && (first === undefined || op.seq < first)) first = op.seq;
    return first;
  };
  /**
   * THROUGH THE HOST'S FLUSH, ONE AT A TIME: `ops` and every op a failed
   * flush left before them. Says whether they are durable now, and which
   * ops became durable — for the host to publish.
   */
  const durable = (ops: readonly Operation[]): Promise<{ readonly saved: readonly Operation[] } | { readonly failed: true }> => {
    const turn = flushing.then(async () => {
      const ids = new Set(unsaved.map((op) => op.id));
      const handing = [...unsaved, ...ops.filter((op) => !ids.has(op.id))].sort((a, b) => a.seq - b.seq);
      const handed = new Set(handing.map((op) => op.id));
      try {
        await options.flush?.(handing);
      } catch {
        unsaved = handing;
        flying = flying.filter((op) => !handed.has(op.id));
        return { failed: true as const };
      }
      unsaved = unsaved.filter((op) => !handed.has(op.id));
      flying = flying.filter((op) => !handed.has(op.id));
      return { saved: handing };
    });
    flushing = turn.catch(() => {});
    return turn;
  };
  /** Whether any of these ops is not durable yet. */
  const unsavedIn = (ops: readonly Operation[]): boolean => unsaved.length > 0 && ops.some((op) => unsaved.some((one) => one.id === op.id));
  const UNSAVED = "Your change could not be saved just now. It is kept, and sent again until it is.";

  /** The principal a socket is: its seat, or what the host's `seatOf` says its key names — once per key in one sight. */
  const principalOf = (peer: Pick<LiveSocketState, "seat">, sight?: Sight): Principal | undefined => {
    if (typeof peer.seat !== "string") return peer.seat;
    if (!sight) return options.seatOf?.(peer.seat);
    const key = seatKeyOf(peer);
    if (!sight.seats.has(key)) sight.seats.set(key, options.seatOf?.(peer.seat));
    return sight.seats.get(key);
  };

  /** The ops after this socket's cursor up to `last`, down it now, as its seat sees them — written once per seat and run in one sight. */
  const sendUpTo = (peer: LivePeer, last: number, ops?: readonly Operation[], known?: Principal, sight?: Sight): void => {
    if (peer.cursor === undefined || peer.cursor >= last) return;
    const seat = known ?? principalOf(peer, sight);
    if (!seat) return;
    const from = peer.cursor + 1;
    peer.cursor = last;
    // Written once per seat and op format: a reader before 0.1.43 is sent each op's inverse (`opsFor`).
    const key = sight ? `${seatKeyOf(peer)}\u0000${from}\u0000${last}\u0000${peer.opFormat ?? 1}` : undefined;
    const kept = key !== undefined ? sight!.texts.get(key) : undefined;
    if (kept !== undefined) {
      if (kept.length > 0) sayText(peer, kept);
      return;
    }
    // The ops handed in, when they are the whole of what this peer is missing; the log otherwise.
    const after = (ops && ops.length > 0 && ops[0]!.seq <= from && ops.at(-1)!.seq >= last ? ops.filter((op) => op.seq >= from) : store.log.opsFrom(from)).filter((op) => op.seq <= last);
    // Whether the seat is told a record's four, with every push: a binding or a role that lands mid-session can change it.
    const text = after.length > 0 ? JSON.stringify({ t: "ops", seq: cursorAt(last), ops: opsFor(peer.opFormat, wire.shown(seat, after), served), toldTouches: toldTouches(store as never, seat), ...wire.ownOf(seat), ...leftOutOf(store, seat) } satisfies LiveServerMessage) : "";
    if (key !== undefined) sight!.texts.set(key, text);
    if (text.length > 0) sayText(peer, text);
  };
  /*
   * WHAT EACH PAGE HOLDS (Graview HQ feature:f-sights-say-a-control-plane):
   * the ids of the records its socket was last served, and the sight
   * clock's epoch then. A record leaves a seat's sight by an op on another
   * record (one it follows), by an op on itself that its served log says
   * nothing of, or by the sight clock alone, and no op served takes it off
   * the page. So after every push the page's records are weighed against
   * what the seat is served now, and a page that holds one it may no
   * longer see — or lacks one it now may — is sent the whole state again
   * (`reset`), never left holding it until it reloads. Kept in memory with
   * the socket; a socket this protocol has not served since it was made
   * (a host that wakes) is weighed against the app as it stood before the
   * ops (`pastOf`), and reset whenever that cannot be read.
   */
  const holds = new WeakMap<LivePeer, { ids: Held; epoch: number }>();
  const clockEpoch = (): number => (store as { sightClock?(): { readonly epoch: number } }).sightClock?.().epoch ?? 0;
  /*
   * Where a sight keeps fields, which fields each record came with, too: a
   * clock that moves a record from a sight that shows a field to one that
   * keeps it (or back) takes the field off the page with nothing written,
   * as it takes a record (Graview HQ feature:f-sights-say-a-control-plane).
   */
  const weighed = new WeakMap<object, boolean>();
  const weighsFields = (): boolean => {
    const policy = store.policy;
    if (!policy) return false;
    let weighs = weighed.get(policy);
    if (weighs === undefined) weighed.set(policy, (weighs = policy.sees?.some((one) => one.fields !== undefined || (one.hide?.length ?? 0) > 0) === true));
    return weighs;
  };
  const fieldsOf = (node: object): string => (weighsFields() ? Object.keys(node).sort().join("\u0000") : "");
  const heldOf = (nodes: readonly { readonly id: string }[]): Held => new Map(nodes.map((node) => [node.id, fieldsOf(node)]));
  const holding = (peer: LivePeer, nodes: readonly { readonly id: string }[]): void => {
    holds.set(peer, { ids: heldOf(nodes), epoch: clockEpoch() });
  };
  /** Whether a page holds exactly these records, each with the fields it is served. */
  const same = (held: Held, served: Held): boolean => held.size === served.size && [...served].every(([id, fields]) => held.get(id) === fields);
  /** The ids these ops touch: records added, removed, written, and both ends of a link. */
  const touchedBy = (ops: readonly Operation[]): Set<string> => {
    const ids = new Set<string>();
    for (const op of ops) {
      for (const primitive of op.primitives) {
        if (primitive.op === "add-node" || primitive.op === "remove-node") ids.add(primitive.node.id);
        else if (primitive.op === "patch-node" || primitive.op === "splice-text") ids.add(primitive.id);
        else {
          ids.add(primitive.edge.from);
          ids.add(primitive.edge.to);
        }
      }
    }
    return ids;
  };
  /** A page that held `before`, with what it was served of the ops folded on: the records it holds now, and their fields. */
  const folded = (before: Held, served: readonly Operation[]): Held => {
    const ids = new Map(before);
    const fields = weighsFields();
    for (const op of served) {
      for (const primitive of op.primitives) {
        if (primitive.op === "add-node") ids.set(primitive.node.id, fieldsOf(primitive.node));
        else if (primitive.op === "remove-node") ids.delete(primitive.node.id);
        else if (fields && (primitive.op === "patch-node" || primitive.op === "splice-text")) {
          const was = ids.get(primitive.id);
          if (was === undefined) continue;
          const now = new Set(was === "" ? [] : was.split("\u0000"));
          if (primitive.op === "splice-text") now.add(primitive.field);
          else
            for (const [field, value] of Object.entries(primitive.after)) {
              if (isUnset(value)) now.delete(field);
              else now.add(field);
            }
          ids.set(primitive.id, [...now].sort().join("\u0000"));
        }
      }
    }
    return ids;
  };
  /** What weighing one seat's pages after one push reads: worked out once a seat, however many tabs it has open. */
  interface Weighing {
    readonly sighted: boolean;
    readonly epoch: number;
    /** The fields the seat is served of a record now, or undefined when it is not served it. */
    readonly now: (id: string) => string | undefined;
    readonly all: () => Held;
    readonly served: () => readonly Operation[];
    /** What the seat was served just before the ops, read from the app as it stood then; undefined where that cannot be read. */
    readonly before: () => Held | undefined;
  }
  const weighingOf = (seat: Principal, ops: readonly Operation[], key: string | undefined, sight: Sight | undefined): Weighing => {
    const kept = key !== undefined ? (sight?.weighs.get(key) as Weighing | undefined) : undefined;
    if (kept) return kept;
    const sighted = wire.sighted(seat) && wire.servedSeq(seat) === store.log.length;
    const seen = sighted ? wire.seenFor(seat) : undefined;
    let all: Held | undefined;
    let served: readonly Operation[] | undefined;
    let before: { value: Held | undefined } | undefined;
    const made: Weighing = {
      sighted,
      epoch: clockEpoch(),
      now: (id) => {
        const node = seen?.graph.getNode(id);
        return node === undefined ? undefined : fieldsOf(node);
      },
      all: () => (all ??= seen ? heldOf(seen.snapshot().nodes) : new Map()),
      served: () => (served ??= ops.length > 0 ? wire.shown(seat, ops) : []),
      before: () => {
        if (!before) {
          try {
            before = { value: heldOf(pastOf(store as never, ops[0]!.seq).seenBy(seat).snapshot().nodes) };
          } catch {
            before = { value: undefined };
          }
        }
        return before.value;
      },
    };
    if (key !== undefined) sight?.weighs.set(key, made);
    return made;
  };
  /** Whether an op on these records can move the sight of records it never touched, or the clock moved sight: asked once a push. */
  const movesUntouched = (ops: readonly Operation[], sight: Sight | undefined): { readonly touched: ReadonlySet<string>; readonly elsewhere: boolean; readonly clocked: boolean; readonly farMoves: boolean } => {
    const kept = sight?.weighs.get("\u0000push") as ReturnType<typeof movesUntouched> | undefined;
    if (kept) return kept;
    const touched = touchedBy(ops);
    const records = recordsOf(store.log);
    const touchedKinds = new Set([...touched].flatMap((id) => store.graph.getNode(id)?.kind ?? records.kindOf(id) ?? []));
    const moving = movedElsewhere(store.policy);
    const elsewhere = moving.some(({ by }) => (by === "any" ? touched.size > 0 : by.some((kind) => touchedKinds.has(kind))));
    const made = { touched, elsewhere, clocked: readsSightClock(store.policy), farMoves: moving.length > 0 };
    sight?.weighs.set("\u0000push", made);
    return made;
  };
  /**
   * AFTER A PUSH: whether this socket's page still holds what its seat is
   * served, and if not, the whole state sent (`reset`). Only for a seat
   * kept from something, served the head: a reader of an app that
   * publishes is served what was published, which moves by a publish.
   */
  const settle = (peer: LivePeer, seat: Principal, ops: readonly Operation[], sight?: Sight): void => {
    if (peer.cursor === undefined) return;
    const weighing = weighingOf(seat, ops, sight ? seatKeyOf(peer) : undefined, sight);
    if (!weighing.sighted) return;
    // Not caught up to the head (an op still being flushed): what it holds is weighed again from the app as it stood, once it is.
    if (peer.cursor !== store.log.length - 1) {
      holds.delete(peer);
      return;
    }
    const push = movesUntouched(ops, sight);
    const held = holds.get(peer);
    if (held === undefined) {
      if (ops.length === 0) {
        // Told with nothing written, and nothing known of what the page holds: where the clock moves sight, it is sent the state again.
        if (push.clocked) reset(peer, seat);
        else holds.set(peer, { ids: weighing.all(), epoch: weighing.epoch });
        return;
      }
      /*
       * Nothing known of what the page holds (a host woken, which keeps no
       * memory): where the clock or a far record can move sight, the app as
       * it stood is judged as of now and cannot say what the page was given
       * under an earlier clock, so it is sent the state again.
       */
      if (push.clocked || push.farMoves) return reset(peer, seat);
      const before = weighing.before();
      if (before === undefined) return reset(peer, seat);
      const after = folded(before, weighing.served());
      if (!same(after, weighing.all())) return reset(peer, seat);
      holds.set(peer, { ids: after, epoch: weighing.epoch });
      return;
    }
    // An op on a record of a kind another's sight follows, or the clock moved: every record is weighed, not only what was touched.
    const whole = push.elsewhere || held.epoch !== weighing.epoch;
    if (ops.length === 0 && !whole) return;
    const after = folded(held.ids, weighing.served());
    if (whole) {
      if (!same(after, weighing.all())) return reset(peer, seat);
    } else {
      // A touched record it holds that the seat no longer sees, or one it lacks that it now does, or holds with other fields: the state again, which also takes any record kept for want of it (a required field naming it).
      for (const id of push.touched) if (after.get(id) !== weighing.now(id)) return reset(peer, seat);
    }
    holds.set(peer, { ids: after, epoch: weighing.epoch });
  };
  /** Every op this socket has not been sent, down it now, as its seat sees them — up to the first that is not durable. */
  const catchUp = (peer: LivePeer, ops?: readonly Operation[], known?: Principal, sight?: Sight): void => {
    const held = heldFrom();
    const seat = known ?? principalOf(peer, sight);
    if (!seat) return;
    // Up to where the seat is served: a reader of an app that publishes waits for the publish, and is taken back with an undone one (Roadmap f-publishing-lifecycle).
    const last = wire.servedSeq(seat) - 1;
    if (peer.cursor !== undefined && peer.cursor > last && last < wire.lastSeq()) return reset(peer, seat);
    sendUpTo(peer, held === undefined ? last : Math.min(last, held - 1), ops, seat, sight);
  };
  /**
   * A SOCKET THAT CANNOT BE CAUGHT UP OP BY OP IS SENT THE WHOLE STATE: one
   * that resumes behind the compaction horizon, whose ops before it are in
   * no answer, or a reader that holds ops past where it is now served (a
   * publish taken back). A `welcome` with `state`, its cursor where the
   * state ends — never the ops after the horizon as if those before had
   * been sent.
   */
  const reset = (peer: LivePeer, seat: Principal, said: Record<string, unknown> = {}): void => {
    peer.cursor = wire.servedSeq(seat) - 1;
    const seen = wire.seenFor(seat);
    holding(peer, seen.snapshot().nodes);
    say(peer, {
      t: "welcome",
      protocol: WIRE_PROTOCOL,
      wire: LIVE_WIRE,
      version: options.version ?? 1,
      ...said,
      ...(peer.participant ? { participant: peer.participant } : {}),
      // What the seat is judged under now: a page keeps it beside what it holds, and says it back when it comes again.
      sight: sightKeyOf(store, seat),
      seq: cursorAt(peer.cursor),
      ops: [],
      ...wire.servedOf(seat),
      // Whole: this page holds the app already, and its long text and any typing in it stay whole (`openDeferAbove`).
      state: { version: options.version ?? 1, snapshot: seen.snapshot(), ...openedLog(seat), migrated: [...(options.migrated ?? [])], enabledModules: wire.enabledModules(), ...(store.chat ? {} : { chat: false as const }), ...(store.talk ? { talk: store.talk } : {}) },
    } as LiveServerMessage);
  };

  /*
   * A COPY A PAGE KEPT, JUDGED BEFORE IT IS CAUGHT UP (Graview HQ
   * feature:f-page-keeps-its-copy, feature:f-reconnect-sends-missed-ops).
   * A page that held what its seat was served through `since` is sent only
   * the ops after it when, and only when, those ops bring it to exactly
   * what the seat is served now. Otherwise it is sent the whole state, and
   * told why (`CopyDropped`), so it drops what it held: a delta never shows
   * a seat anything the whole state would not.
   */
  const copyDropped = (seat: Principal, kept: KeptCopy): CopyDropped | undefined => {
    // A migration rewrites records with no op the seat is served: a copy is of one declaration only.
    if (kept.doc !== (options.version ?? 1)) return "doc";
    // A reader of an app that publishes is served what was published, which a publish moves without an op it is served.
    if (store.publishing?.mode === "on-publish" && (readsPublished(store.publishing, seat) || wire.servedSeq(seat) !== store.log.length)) return "published";
    const since = kept.since;
    if (!Number.isInteger(since) || since + 1 < store.log.horizon || since > store.log.length - 1) return "horizon";
    // The op the copy ends with is the one this log holds there, or the copy is of another log (one restored, or begun again).
    if (kept.last !== undefined && since >= store.log.horizon && store.log.opsFrom(since)[0]?.id !== kept.last) return "horizon";
    if (kept.sight !== sightKeyOf(store, seat)) return "sight";
    return copyHolds(seat, since, kept.held, kept.back) ? undefined : "sight";
  };
  /*
   * WHETHER THE OPS SINCE BRING A COPY TO WHAT THE SEAT IS SERVED NOW. A
   * page's cursor says which ops it was sent, not what it holds: a record
   * leaves a seat's sight by an op on a record it follows, by an op on itself
   * it is no longer served, or by the clock, and no op served takes it off
   * the page — a page that polled past that moment, or lost the whole state
   * its socket was about to send, still holds it. So the page says what it
   * holds (`held`, `heldDigestOf`), and it is weighed from the present,
   * never by folding the app's past: the ops it would be sent are taken
   * back off what the seat is served now, which is the one copy those ops
   * bring to it. The page holds exactly that copy, or it is sent the whole
   * state; and the ops folded back on it must give what the seat is served
   * now again, record by record, field by field and link by link. So
   * checking a copy costs about a whole open, whatever it says. More ops
   * since than `COPY_REACH`, the whole state, unweighed. Where the clock
   * moves sight, the whole state. Asked only once the key of what the seat
   * is judged under matched; an answer is kept while the log stands still.
   */
  /** The kinds the app keeps in its host: their records are sent again whole on every hello, and are no part of what a page holds. */
  const hostKept = (kind: string): boolean => (store.schema.definitions as readonly { readonly kind: string; readonly host?: string }[]).some((definition) => definition.kind === kind && definition.host !== undefined);
  /** What a copy at each cursor must be, per seat key, while the log stands still: the copy the ops since bring to now, its digest by what the page holds back, and — once one matched — whether those ops do bring it there. */
  const copiesWeighed = { at: "", weighed: new Map<string, { readonly before: GraphSnapshot; readonly ops: readonly Operation[]; brings?: boolean; readonly digests: Map<string, string> }>() };
  const copyHolds = (seat: Principal, since: number, held: string | undefined, back: HeldBack | undefined): boolean => {
    if (held === undefined) return false;
    if (wire.sighted(seat) && readsSightClock(store.policy)) return false;
    if (store.log.length - 1 - since > limitsHeldBy(store).copyReach) return false;
    // The log as it stands: its length and the op it ends with, so a log restored to the same length is weighed again.
    const standing = `${store.log.length}\u0000${store.log.length > store.log.horizon ? (store.log.opsFrom(store.log.length - 1)[0]?.id ?? "") : ""}`;
    if (copiesWeighed.at !== standing) {
      copiesWeighed.at = standing;
      copiesWeighed.weighed.clear();
    }
    try {
      const key = `${sightKeyOf(store, seat)}\u0000${since}`;
      const Graphs = store.graph.constructor as typeof Graph;
      let one = copiesWeighed.weighed.get(key);
      if (!one) {
        const ops = wire.since(seat, since);
        const graph = Graphs.from(store.schema, wire.seenFor(seat).snapshot() as never, { validate: false });
        for (const op of [...ops].reverse()) graph.applyPrimitives(inverted(op.primitives), { restoring: true } as never);
        one = { before: graph.snapshot() as GraphSnapshot, ops, digests: new Map() };
        if (copiesWeighed.weighed.size >= 16) copiesWeighed.weighed.clear();
        copiesWeighed.weighed.set(key, one);
      }
      const backKey = back === undefined ? "" : JSON.stringify(back);
      let digest = one.digests.get(backKey);
      if (digest === undefined) {
        digest = heldDigestOf(one.before, hostKept, namesField(back));
        if (one.digests.size >= 8) one.digests.clear();
        one.digests.set(backKey, digest);
      }
      if (digest !== held) return false;
      if (one.brings === undefined) {
        const again = Graphs.from(store.schema, one.before as never, { validate: false });
        for (const op of one.ops) again.applyPrimitives(op.primitives);
        one.brings = sameSnapshot(again.snapshot() as GraphSnapshot, wire.seenFor(seat).snapshot() as GraphSnapshot);
      }
      return one.brings;
    } catch {
      return false;
    }
  };

  /** The host's hold, in its sentence, or nothing: the app takes changes (FR-66). */
  const heldNow = (): string | undefined => {
    const sentence = options.held?.();
    return typeof sentence === "string" && sentence.length > 0 ? sentence : undefined;
  };
  /** What the host's `limit` says of a change, before it is judged; nothing when it has none. */
  const limitOf = async (seat: Principal, via: string, change: Change, bytes: number): Promise<LimitAnswer | undefined> =>
    options.limit ? options.limit({ seat, via, t: change.t, bytes, calls: change.t === "call" ? change.calls : [] }) : undefined;

  /**
   * ONE CHANGE, JUDGED AS ITS SEAT — the socket's and `POST /graview/ops`'s
   * alike, so the two can never disagree. A stale write is a conflict and
   * nothing is written (FR-05); then through the store, under the seat and
   * the host's channel (never the client's, FR-52), in the batch the client
   * named or one minted here; then flushed. `applied` runs between the
   * store taking it and the flush, for the socket to move its cursor.
   */
  /** How long a change waits for the host's answers on the links it writes before it lands without them. */
  const LINK_ANSWER_MS = 10_000;
  /*
   * Where the host checks the links a change writes (`StoreOptions.refusesLinkTo`), each change waits for its answers, and
   * the changes land one at a time in the order they came, so none lands over another while it waits. A store whose host
   * checks no link lands each in the same turn, as before: nothing is awaited.
   */
  let linkTurn: Promise<unknown> = Promise.resolve();
  const land = (seat: Principal, via: string, change: Change, bytes: number, applied?: (ops: readonly Operation[]) => void): Promise<Landing> => {
    // One of the host's acts is asked of the host, as the seat, never applied here (Graview HQ feature:f-host-backed-kinds).
    if (options.kindHost && change.t === "call" && change.calls.some((call) => isHostAct(served, call))) return landOnHost(options.kindHost, seat, via, change, applied);
    // A link to a record the app's host keeps is judged by the host as this seat, as another app's link is by its host (Graview HQ feature:f-host-backed-kinds).
    const hostLinks = options.kindHost && linksTheHost(store as unknown as Store<AnySchema>) ? options.kindHost : undefined;
    if (!checksLinks(store as unknown as Store<AnySchema>) && !hostLinks) return landNow(seat, via, change, bytes, undefined, applied);
    // The next change's turn comes once this one is applied (or refused), not once it is saved.
    let release!: () => void;
    const done = new Promise<void>((settle) => (release = settle));
    const turn = linkTurn.then(async () => {
      // An answer not in by the deadline is no answer: the change is refused the link, and the store is not held.
      const asked = change.t === "call" ? askLinks(store as unknown as Store<AnySchema>, change.calls, { author: seat, ...(change.lineage !== undefined ? { lineage: change.lineage as Lineage } : {}), ...(hostLinks ? { host: hostLinkJudge(hostLinks, served, seat) } : {}) }).catch(() => undefined) : Promise.resolve(undefined);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const links = await Promise.race([asked, new Promise<undefined>((settle) => (timer = setTimeout(() => settle(undefined), LINK_ANSWER_MS)))]);
      clearTimeout(timer);
      return landNow(seat, via, change, bytes, links ?? new Map(), (ops) => {
        release();
        applied?.(ops);
      });
    });
    linkTurn = Promise.race([done, turn.then(() => undefined, () => undefined)]);
    return turn.finally(release);
  };

  /**
   * ONE OF THE HOST'S ACTS, FROM A SOCKET OR A POST (Graview HQ
   * feature:f-host-backed-kinds): alone in its change, judged and asked of
   * the host by `actOnHost`, and the one op of history it leaves kept as any
   * op is — held from the others until it is flushed. A limit the host says
   * is a wait; any other refusal is said as it is.
   */
  /*
   * ONE LANDING OF A BATCH AT A TIME. The host may take its deadline to
   * answer; a page whose socket dropped meanwhile sends the same batch
   * again on the next, before the first has landed for the log to say so.
   * The second waits for the first and is answered as it was.
   */
  const hostLanding = new Map<string, Promise<Landing>>();
  const landOnHost = (binding: HostBinding, seat: Principal, via: string, change: Change, applied?: (ops: readonly Operation[]) => void): Promise<Landing> => {
    const named = typeof change.batch === "string" && change.batch.length > 0 ? `${seat.kind}\u0000${seat.id ?? ""}\u0000${change.batch}` : undefined;
    const inFlight = named === undefined ? undefined : hostLanding.get(named);
    if (inFlight) return inFlight;
    const landing = landOnHostOnce(binding, seat, via, change, applied);
    if (named === undefined) return landing;
    hostLanding.set(named, landing);
    return landing.finally(() => hostLanding.delete(named));
  };
  const landOnHostOnce = async (binding: HostBinding, seat: Principal, via: string, change: Change, applied?: (ops: readonly Operation[]) => void): Promise<Landing> => {
    if (change.calls.length !== 1) return { refusal: { reason: "invalid", sentence: "One of the host's acts is sent alone." } };
    const batch = typeof change.batch === "string" && change.batch.length > 0 ? change.batch : mintServed("batch");
    let done;
    try {
      done = await actOnHost(binding, served, seat, change.calls[0]!, {
        // The batch is the client's for this change, and the same when it sends it again: the host may answer a request once.
        requestId: batch,
        via,
        batch,
        land: (op, inBatch) => {
          if (options.flush) taking = wire.lastSeq() + 1;
          try {
            return store.append([op], inBatch ? { batch: inBatch } : {});
          } finally {
            taking = undefined;
          }
        },
      });
    } catch (error) {
      if (error instanceof HostBusy) return { limited: { retryAfter: error.retryAfterMs, sentence: error.sentence } };
      // Whether the host did it is not known: kept and sent again under the same batch, never refused for a second press.
      if (error instanceof HostUnreached) return { limited: { unavailable: error.sentence } };
      if (error instanceof LimitError) return { limited: { refuse: error.message } };
      const worded = options.refusal?.(error, change.calls, { seat, via });
      return { refusal: worded ?? wireRefusalOf(served, error) };
    }
    if (options.flush) flying = [...flying, ...done.ops];
    applied?.(done.ops);
    const flushed = await durable(done.ops);
    return { result: { ops: done.ops, batch: done.batch }, saved: "saved" in flushed ? flushed.saved : undefined, hostChanged: done.changed };
  };

  /*
   * THE HOST'S RECORDS, AS EACH SOCKET'S SEAT IS SERVED THEM (Graview HQ
   * feature:f-host-backed-kinds): what each socket was last sent of each
   * kind, by version, so a read again sends only what changed. Kept while
   * the socket is, never across seats.
   */
  const hostSent = new WeakMap<object, { readonly seat: string; readonly kinds: Map<string, { readonly versions: Map<string, string>; readonly cut: boolean; readonly outside: Set<string> }> }>();
  /*
   * ONE READ AT A TIME FOR EACH SOCKET: the welcome's, the timer's, a
   * change the host told and the read again before an act's ack each wait
   * for the one before, so a read begun earlier never lands after a newer
   * one and puts back what a press had just changed.
   */
  const hostReading = new WeakMap<object, Promise<void>>();
  /*
   * WHAT EACH SOCKET LAST READ PAST ITS SEAT'S CUT (Graview HQ
   * feature:f-host-window-rereads-bounded): a read of the window asks the
   * host again for at most `pastCut` (the tier's, `HOST_PAST_CUT_MOST` by default) of the records its served
   * records link past the cut, and judges the rest again from this, as the
   * seat. Kept while the socket is, for its one seat, and begun again by a
   * hello.
   */
  const hostPast = new WeakMap<object, PastTheCut>();
  const keptPastTheCut = (peer: LivePeer): PastTheCut => {
    let kept = hostPast.get(peer);
    if (!kept) hostPast.set(peer, (kept = pastTheCut()));
    return kept;
  };
  const sendHost = (peer: LivePeer, seat: Principal, asked: { readonly kind?: string; readonly ids?: readonly string[]; readonly linked?: boolean } = {}, afresh = false): Promise<void> => {
    const next = (hostReading.get(peer) ?? Promise.resolve())
      .then(() => {
        if (afresh) {
          hostSent.delete(peer);
          hostPast.delete(peer);
        }
        return sendHostNow(peer, seat, asked);
      })
      .catch(() => undefined);
    hostReading.set(peer, next);
    return next;
  };
  const sendHostNow = async (peer: LivePeer, seat: Principal, asked: { readonly kind?: string; readonly ids?: readonly string[]; readonly linked?: boolean }): Promise<void> => {
    const binding = options.kindHost;
    if (!binding) return;
    /*
     * Read whole, past a cut the records the seat's own records link are
     * read too, by id as the seat (Graview HQ
     * feature:f-host-links-after-0-3-5); read by ids, only those a change
     * linked on a record the seat is served (`readLinkedPastTheCut`).
     */
    const linked = asked.ids === undefined || asked.linked === true;
    // The host said a whole kind changed (`hostChanged`, an act's answer): what was kept of it past the cut is asked again first, not served as it was (Graview HQ feature:f-host-window-rereads-bounded).
    if (asked.kind !== undefined && asked.ids === undefined) touchPastTheCut(keptPastTheCut(peer), seat, asked.kind);
    const parts = await readHostWindow(binding, served, seat, { ...(asked.kind !== undefined ? { kind: asked.kind } : {}), ...(asked.ids !== undefined ? { ids: asked.ids } : {}), ...(linked ? { linked: true } : {}), kept: keptPastTheCut(peer) }).catch(() => [] as HostWindowPart[]);
    // What was sent is the seat's: a socket whose seat changed is sent its window whole again.
    const seatKey = JSON.stringify(seat);
    let sent = hostSent.get(peer);
    if (!sent || sent.seat !== seatKey) hostSent.set(peer, (sent = { seat: seatKey, kinds: new Map() }));
    const kinds = sent.kinds;
    for (const part of parts) {
      // A socket that is gone, or not yet welcomed, is sent nothing.
      if (peer.cursor === undefined) return;
      if (part.unreached !== undefined) {
        // The next read that reaches the host is sent whole, which is what says it was reached again.
        kinds.delete(part.kind);
        say(peer, { t: "host", ...part });
        continue;
      }
      const had = kinds.get(part.kind);
      if (part.whole) {
        const versions = new Map(part.records.map((record) => [record.id, record.version]));
        const cut = part.cut === true;
        const outside = new Set(part.outside ?? []);
        // What was read past the cut changed: sent whole, so the page says "no access" of exactly what was read and not served.
        if (!had || had.cut !== cut || had.outside.size !== outside.size || [...outside].some((id) => !had.outside.has(id))) {
          kinds.set(part.kind, { versions, cut, outside });
          say(peer, { t: "host", ...part });
          continue;
        }
        const records = part.records.filter((record) => had.versions.get(record.id) !== record.version);
        const gone = [...had.versions.keys()].filter((id) => !versions.has(id));
        kinds.set(part.kind, { versions, cut, outside });
        if (records.length > 0 || gone.length > 0) say(peer, { t: "host", kind: part.kind, records, ...(gone.length > 0 ? { gone } : {}) });
        continue;
      }
      const versions = had?.versions ?? new Map<string, string>();
      const outside = had?.outside ?? new Set<string>();
      const records = part.records.filter((record) => versions.get(record.id) !== record.version);
      const gone = (part.gone ?? []).filter((id) => versions.has(id));
      // Read past the cut by id for the first time: said, so one not served reads "no access" there.
      const newlyOutside = had?.cut ? (part.outside ?? []).filter((id) => !outside.has(id)) : [];
      for (const record of records) versions.set(record.id, record.version);
      for (const id of gone) versions.delete(id);
      for (const id of newlyOutside) outside.add(id);
      kinds.set(part.kind, { versions, cut: had?.cut ?? false, outside });
      if (records.length > 0 || gone.length > 0 || newlyOutside.length > 0) say(peer, { t: "host", kind: part.kind, records, ...(gone.length > 0 ? { gone } : {}), ...(newlyOutside.length > 0 ? { outside: newlyOutside } : {}) });
    }
  };
  /*
   * A LINK MADE TO A HOST'S RECORD PAST A SEAT'S CUT (Graview HQ
   * feature:f-host-links-after-0-3-5): the window the socket holds stops at
   * the most, so a record a change now links, that the seat is served the
   * linking record of, is read by its id as that seat and sent, and reads
   * by its name or "no access" as one within the window does.
   */
  const readLinkedPastTheCut = (peer: LivePeer, seat: Principal, ops: readonly Operation[]): void => {
    if (!options.kindHost) return;
    const sent = hostSent.get(peer);
    if (!sent || sent.seat !== JSON.stringify(seat)) return;
    const cutKinds = [...sent.kinds].filter(([, kind]) => kind.cut);
    if (cutKinds.length === 0) return;
    const written = hostIdsWrittenFor(served, seat, ops);
    for (const [kind, had] of cutKinds) {
      const all = [...(written.get(kind) ?? [])];
      // Linked again by a changed record: asked again at the next read of the window, whatever its age (Graview HQ feature:f-host-window-rereads-bounded).
      touchPastTheCut(keptPastTheCut(peer), seat, kind, all.filter((id) => had.outside.has(id)));
      // Within the bound: what is left is read at the next read of the window, never read first.
      const ids = all.filter((id) => !had.versions.has(id) && !had.outside.has(id)).slice(0, limitsHeldBy(store).pastCut);
      if (ids.length > 0) void sendHost(peer, seat, { kind, ids, linked: true });
    }
  };
  /** The ops of the log after `from` through `to` that are not among `ops`: what a catch-up sent beyond the change at hand, none from behind the horizon. */
  const newlySent = (from: number | undefined, to: number | undefined, ops: readonly Operation[]): readonly Operation[] => {
    if (from === undefined || to === undefined || to <= from || from + 1 < store.log.horizon) return [];
    const already = new Set(ops.map((op) => op.seq));
    return store.log.opsFrom(from + 1).filter((op) => op.seq <= to && !already.has(op.seq));
  };
  /** Whether a socket's seat is the one a host's change names: the same kind of author with the same id. */
  const sameSeat = (one: Principal, other: Principal): boolean => one.kind === other.kind && one.id === other.id;

  const landNow = async (seat: Principal, via: string, change: Change, bytes: number, links: LinkAnswers | undefined, applied?: (ops: readonly Operation[]) => void): Promise<Landing> => {
    // Judged against what has landed, after any wait for the host's answers, in the same turn as the change itself.
    if (change.t === "call") {
      const conflicts = wire.conflictsOf(seat, change.calls, change.base, via);
      if (conflicts.length > 0) return { conflicts };
    }
    const batch = typeof change.batch === "string" && change.batch.length > 0 ? change.batch : mintServed(change.t === "undo" ? "undo" : "batch");
    let result: { readonly ops: readonly Operation[]; readonly batch: string };
    // A host that publishes from the store's own subscription does so inside the apply: hold from here.
    if (options.flush) taking = wire.lastSeq() + 1;
    try {
      // The host's caps on what it would do, asked of the store's own plan before anything is kept.
      const admit = options.admit;
      const admitting = admit
        ? (planned: PlannedChange) => {
            const answer = admit({ seat, via, t: change.t, bytes, calls: change.t === "call" ? change.calls : [] }, planned);
            if (answer) throw new NotAdmitted(answer);
          }
        : undefined;
      // What the caller read, so a whole write over a field typed together merges with what was typed since (Roadmap f-collab-text).
      const base = Array.isArray(change.base)
        ? (change.base as FieldRevision[]).filter((entry) => entry && typeof entry.node === "string" && typeof entry.field === "string" && typeof entry.rev === "number")
        : [];
      const applying = {
        author: seat,
        via,
        ...(change.intent ? { intent: change.intent } : {}),
        batch,
        ...(admitting ? { admit: admitting } : {}),
        ...(change.lineage !== undefined ? { lineage: change.lineage as Lineage } : {}),
        ...(base.length > 0 ? { base } : {}),
        ...(links ? { links } : {}),
      };
      result = change.t === "undo" ? store.undo(change.batches, applying) : store.applyAll(change.calls, applying);
    } catch (error) {
      taking = undefined;
      if (error instanceof NotAdmitted) return { limited: error.answer };
      // Over the app's own limits: refused `limit` as a host's cap is, in the sentence that names the limit.
      if (error instanceof LimitError) return { limited: { refuse: error.message } };
      const worded = options.refusal?.(error, change.calls, { seat, via });
      return { refusal: worded ?? wireRefusalOf(store as unknown as Store<AnySchema>, error) };
    }
    // Being written: nobody else hears it until it is (`heldFrom`).
    if (options.flush) flying = [...flying, ...result.ops];
    taking = undefined;
    applied?.(result.ops);
    const flushed = await durable(result.ops);
    return { result, saved: "saved" in flushed ? flushed.saved : undefined };
  };

  /** A change as the socket's message says it. */
  const changeOf = (message: Extract<LiveClientMessage, { t: "call" | "undo" }>): Change => ({
    t: message.t,
    calls: message.t === "call" && Array.isArray(message.calls) ? message.calls : [],
    batches: message.t === "undo" && Array.isArray(message.batches) ? message.batches : [],
    intent: typeof message.intent === "string" && message.intent.length > 0 ? message.intent : undefined,
    batch: message.batch,
    base: message.t === "call" ? message.base : undefined,
    claimed: claimOfVia(message.via),
    lineage: message.lineage,
  });

  /** What a change came through: the host's word, or a claim its `viaOf` accepts (FR-52). */
  const viaFor = (peer: ServedSocket, change: Change): string => {
    const judged = options.viaOf?.(peer, change.claimed);
    return typeof judged === "string" && judged.length > 0 ? judged : peer.via;
  };

  /**
   * THE HOST'S WORD ON A SOCKET'S CALL (FR-45, FR-46) — its `limit`'s, or
   * its `admit`'s: refused at a cap, unavailable for a while, or busy, when
   * every later call waits behind it.
   */
  const sayLimited = (peer: LivePeer, cid: string, limited: LimitAnswer): LiveReceived => {
    if ("refuse" in limited) {
      delete peer.held;
      say(peer, { t: "refused", cid, reason: limited.reason ?? "limit", sentence: limited.refuse });
    } else if ("unavailable" in limited) {
      // Not for a while, and no wait to name: refused `unavailable`, which the client keeps and sends again, backing off.
      delete peer.held;
      say(peer, { t: "refused", cid, reason: "unavailable", sentence: limited.unavailable });
    } else {
      const retryAfter = Math.max(0, Math.ceil(limited.retryAfter));
      peer.held = { cid, until: Date.now() + retryAfter };
      say(peer, { t: "busy", cid, retryAfter, ...(limited.sentence ? { sentence: limited.sentence } : {}) });
    }
    return { cursor: peer.cursor! };
  };
  /** The same word over HTTP: 413 `limit` (401 `unauthenticated`, 403 `quota`), 503 `unavailable`, or 429 with `Retry-After`. */
  const limitedReply = (limited: LimitAnswer, said: Record<string, unknown>): WireAnswer => {
    if ("refuse" in limited) {
      const reason = limited.reason ?? "limit";
      return reply(reason === "quota" ? 403 : reason === "unauthenticated" ? 401 : 413, { error: limited.refuse, refused: true, reason, ...said });
    }
    if ("unavailable" in limited) return reply(503, { error: limited.unavailable, refused: true, reason: "unavailable", ...said });
    const retryAfter = Math.max(0, Math.ceil(limited.retryAfter));
    return reply(429, { error: limited.sentence ?? `The store is busy: send it again in ${retryAfter} ms.`, busy: true, retryAfter }, { "retry-after": String(Math.ceil(retryAfter / 1000)) });
  };

  /** A call or an undo from a socket, past its claim and the host's limit: judged as its seat, exactly as `POST /graview/ops` judges it. */
  const answer = async (peer: LivePeer, seat: Principal, cid: string, change: Change, via: string, bytes: number): Promise<LiveReceived> => {
    catchUp(peer, undefined, seat);
    const prior = peer.cursor!;
    /*
     * Every op before this call's went down this socket before it landed;
     * its own go in the ack. Unless one before it is held back as not
     * durable: then the cursor stays, and they go down after the flush.
     */
    const landing = await land(seat, via, change, bytes, (own) => {
      if (own.length === 0 || heldFrom(own[0]!.seq) === undefined) peer.cursor = Math.min(wire.lastSeq(), wire.servedSeq(seat) - 1);
    });
    // What it would do is over the host's caps: nothing was kept.
    if (landing.limited) return sayLimited(peer, cid, landing.limited);
    if (landing.conflicts) {
      say(peer, { t: "conflict", cid, sentence: conflictSentence(landing.conflicts), conflicts: [...landing.conflicts] });
      return { cursor: peer.cursor! };
    }
    if (landing.refusal) {
      say(peer, { t: "refused", cid, ...landing.refusal });
      return { cursor: peer.cursor! };
    }
    const { result, saved } = landing;
    // What one of the host's acts changed is read again for this seat before its ack: its page never shows the value from before its own press.
    if (saved && landing.hostChanged) for (const changed of landing.hostChanged) await sendHost(peer, seat, changed);
    if (!saved) {
      // Not durable: refused `unavailable`, which the client keeps and sends again; nothing is acked and the cursor does not move.
      peer.cursor = prior;
      say(peer, { t: "refused", cid, reason: "unavailable", sentence: UNSAVED });
      return { cursor: prior };
    }
    return acked(peer, seat, cid, result.batch, result.ops, saved);
  };

  /** The ack of ops that are durable: what was held back before them goes first, so none is skipped. */
  const acked = (peer: LivePeer, seat: Principal, cid: string, batch: string, own: readonly Operation[], saved: readonly Operation[] | undefined): LiveReceived => {
    const first = own[0]?.seq;
    if (first !== undefined) {
      sendUpTo(peer, Math.min(first - 1, wire.servedSeq(seat) - 1), undefined, seat);
      // A reader of an app that publishes is acked its own, and its cursor stays where it is served (Roadmap f-publishing-lifecycle).
      peer.cursor = Math.max(peer.cursor!, Math.min(own.at(-1)!.seq, wire.servedSeq(seat) - 1));
    }
    const ops = wire.shown(seat, own);
    say(peer, { t: "ack", cid, seq: cursorAt(ops.at(-1)?.seq ?? peer.cursor!), batch, ops });
    settle(peer, seat, own);
    readLinkedPastTheCut(peer, seat, own);
    return { cursor: peer.cursor!, ...(saved && saved.length > 0 ? { landed: saved } : {}) };
  };

  /** The host's build a socket — or a route's request — is served by (FR-44): its own, else the protocol's word for it. */
  const buildFor = (peer: ServedSocket): string | undefined =>
    peer.hostBuild ?? (typeof options.build === "function" ? options.build(peer) : options.build);
  /** Which declaration, and which build, answered (FR-43, FR-44): on every route's answer a poll reads. */
  const answering = (asked: WireAsked): { version: number; build?: string; held?: string } => {
    const build = buildFor({ seat: asked.seat, via: asked.via, ...(asked.build ? { hostBuild: asked.build } : {}) });
    // And whether the app is held (FR-66): a poller learns it, and its end, from any answer.
    const held = heldNow();
    return { version: options.version ?? 1, ...(build ? { build } : {}), ...(held ? { held } : {}) };
  };
  const reply = (status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): WireAnswer => ({ status, body, headers });

  return {
    store,
    open: (seat, via, opening = {}) => ({ seat, via, ...(opening.build ? { hostBuild: opening.build.slice(0, 64) } : {}) }),
    async receive(peer, text, who = [], peers = [peer]) {
      let message: LiveClientMessage;
      try {
        message = JSON.parse(text) as LiveClientMessage;
      } catch {
        say(peer, { t: "error", sentence: "A message on the live wire is one JSON object." });
        return peer.cursor !== undefined ? { cursor: peer.cursor } : {};
      }
      const unchanged = (): LiveReceived => (peer.cursor !== undefined ? { cursor: peer.cursor } : {});
      if (!message || typeof message !== "object") return unchanged();
      // Who this socket is, on this message: its seat, or the principal its key names now.
      const seat = principalOf(peer);
      if (!seat) {
        lost(peer);
        return {};
      }
      const served: ServedSocket = { seat, via: peer.via, ...(peer.hostBuild ? { hostBuild: peer.hostBuild } : {}) };
      switch (message.t) {
        case "hello": {
          /*
           * ANOTHER CODEC, OR A PROTOCOL NO LONGER SERVED (FR-44). Neither is
           * welcomed, and neither has its cursor set, so its calls are
           * refused rather than read as something they are not.
           */
          if (typeof message.wire === "string" && message.wire !== LIVE_WIRE) {
            say(peer, { t: "error", sentence: `This socket speaks ${LIVE_WIRE}, not ${message.wire}: say hello in ${LIVE_WIRE}, or open the socket the ${message.wire} host serves.` });
            return unchanged();
          }
          const speaks = typeof message.protocol === "number" && Number.isFinite(message.protocol) ? message.protocol : 1;
          if (options.minProtocol !== undefined && speaks < options.minProtocol) {
            delete peer.cursor;
            say(peer, {
              t: "reload",
              reason: `This app was updated: its server no longer speaks protocol ${speaks} of the live wire, only ${options.minProtocol} and later. Reload the page; changes not yet sent are offered again after it.`,
              protocol: options.minProtocol,
            });
            return {};
          }
          // The host's own half of the wire, numbered by the host: an older page reloads onto a build that speaks it.
          const hostSpeaks = typeof message.hostProtocol === "number" && Number.isFinite(message.hostProtocol) ? message.hostProtocol : 0;
          if (options.minHostProtocol !== undefined && hostSpeaks < options.minHostProtocol) {
            delete peer.cursor;
            say(peer, {
              t: "reload",
              reason: "This app was updated, and this page is from before it. Reload the page; changes not yet sent are offered again after it.",
              protocol: options.minProtocol ?? WIRE_PROTOCOL,
              hostProtocol: options.minHostProtocol,
            });
            return {};
          }
          if (typeof message.build === "string" && message.build.length > 0) peer.build = message.build.slice(0, 64);
          // The op format it reads, said or not: a hello again on the same socket says it again.
          if (typeof message.opFormat === "number" && Number.isInteger(message.opFormat) && message.opFormat > 0) peer.opFormat = message.opFormat;
          else delete peer.opFormat;
          const asked = seqAt(message.seq);
          // Behind the horizon, or past where the seat is served: the whole state, never a skip (`behind`).
          // A page that read nothing (-1) is behind a horizon past 0 as any other is: what it never read is not in the log to send.
          /*
           * And where the clock or a far record moves sight: what the seat was
           * sent before it left may hold a record that left its sight since
           * with no op the seat is served, so it is sent the state again.
           */
          const movesUnseen = wire.sighted(seat) && (readsSightClock(store.policy) || movedElsewhere(store.policy).length > 0);
          /*
           * A PAGE THAT SAYS WHAT ITS SEAT WAS JUDGED UNDER (`sight`, Graview
           * HQ feature:f-reconnect-sends-missed-ops) is sent the ops it missed
           * whenever they bring it to exactly what it is served now, and the
           * whole state when its seat is judged under anything else now or a
           * record left its sight while it was away (`copyHolds`). A page that
           * says nothing is judged as before: where anything can move sight
           * unseen, the whole state.
           */
          const sightSaid = typeof message.sight === "string" ? message.sight : undefined;
          const heldSaid = typeof message.held === "string" ? message.held : undefined;
          const backSaid = message.back === undefined ? undefined : heldBackOf(message.back);
          const reader = store.publishing?.mode === "on-publish" && readsPublished(store.publishing, seat);
          const caughtUpBy = (from: number): boolean => {
            if (wire.behind(seat, from)) return false;
            // Made for another version of the app: a migration moves records with no op the seat is served.
            if (typeof message.doc === "number" && message.doc !== (options.version ?? 1)) return false;
            // A sighted seat's page that does not say what it holds may hold a record that left its sight unseen: the whole state.
            if (sightSaid === undefined || heldSaid === undefined || reader) return !wire.sighted(seat) && !movesUnseen;
            return sightSaid === sightKeyOf(store, seat) && copyHolds(seat, from, heldSaid, backSaid) && (message.back === undefined || backSaid !== undefined);
          };
          const seq = asked !== undefined && caughtUpBy(asked) ? asked : undefined;
          peer.cursor = wire.servedSeq(seat) - 1;
          // Its own key, built from the seat, so the client can leave itself out of who is here (FR-47).
          peer.participant ??= participantKey({ kind: seat.kind, ...(seat.id ? { id: seat.id } : {}), session: mintSession() });
          const participant = peer.participant;
          const build = buildFor(served);
          const held = heldNow();
          const said = { protocol: WIRE_PROTOCOL, wire: LIVE_WIRE, version: options.version ?? 1, participant, ...(build ? { build } : {}), ...(held ? { held } : {}), sight: sightKeyOf(store, seat) };
          if (seq === undefined) {
            const seen = wire.seenFor(seat);
            holding(peer, seen.snapshot().nodes);
            say(peer, {
              t: "welcome",
              ...said,
              seq: cursorAt(peer.cursor!),
              ops: [],
              ...wire.servedOf(seat),
              state: {
                version: options.version ?? 1,
                ...openedGraph(seen),
                ...openedLog(seat),
                migrated: [...(options.migrated ?? [])],
                enabledModules: wire.enabledModules(),
                ...(store.chat ? {} : { chat: false as const }),
                ...(store.talk ? { talk: store.talk } : {}),
              },
            });
          } else {
            // Caught up to what is written: an op still being flushed, or one a flush failed, comes once it holds.
            const held = heldFrom();
            if (held !== undefined) peer.cursor = Math.max(Math.floor(seq), held - 1);
            say(peer, { t: "welcome", ...said, seq: cursorAt(peer.cursor!), ops: wire.since(seat, seq).filter((op) => op.seq <= peer.cursor!), ...wire.servedOf(seat) });
            // Caught up from where it was: it holds what the seat is served now, as far as anything here can say.
            if (wire.sighted(seat)) holding(peer, wire.seenFor(seat).snapshot().nodes);
          }
          const others = heldBySockets(who, [peer, ...peers]).filter((presence) => presence.participant !== peer.participant);
          if (others.length > 0) say(peer, { t: "presence", who: wire.whoFor(seat, others) });
          // The host's records come after the welcome, never inside it: the app's own records never wait for the host.
          if (options.kindHost) {
            // A hello begins again: its window is sent whole.
            void sendHost(peer, seat, {}, true);
          }
          return { cursor: peer.cursor };
        }
        case "call":
        case "undo": {
          const cid = String(message.cid ?? "");
          // A cid is kept while its call is busy: a long one would crowd the host's attachment.
          if (cid.length > MAX_CID) {
            say(peer, { t: "refused", cid, reason: "invalid", sentence: `A call's cid is at most ${MAX_CID} characters; this one is ${cid.length}. Name it again shorter.` });
            return unchanged();
          }
          if (peer.cursor === undefined) {
            say(peer, { t: "refused", cid, reason: "invalid", sentence: "Say hello first: the live wire answers calls once it knows what the client has." });
            return {};
          }
          /*
           * SENT AGAIN AFTER IT LANDED: answered with what it made, before the
           * host is asked anything. A call whose ack was lost is never told
           * busy, capped or unavailable for a change already made — and only
           * ever with the asking seat's own ops (`claim`).
           */
          const change = changeOf(message);
          const claim = wire.claim(message.batch, seat);
          if (claim.refusal) {
            catchUp(peer, undefined, seat);
            if (peer.held?.cid === cid) delete peer.held;
            say(peer, { t: "refused", cid, ...claim.refusal });
            return { cursor: peer.cursor };
          }
          if (claim.answered) {
            if (peer.held?.cid === cid) delete peer.held;
            // Landed, but a flush failed it: flushed again, and acked only once it holds.
            if (unsavedIn(claim.answered)) {
              const flushed = await durable([]);
              if (!("saved" in flushed)) {
                catchUp(peer, undefined, seat);
                say(peer, { t: "refused", cid, reason: "unavailable", sentence: UNSAVED });
                return { cursor: peer.cursor };
              }
              catchUp(peer, undefined, seat);
              return acked(peer, seat, cid, message.batch as string, claim.answered, flushed.saved);
            }
            catchUp(peer, undefined, seat);
            say(peer, { t: "ack", cid, seq: cursorAt(claim.answered.at(-1)!.seq), batch: message.batch as string, ops: wire.shown(seat, claim.answered) });
            settle(peer, seat, claim.answered);
            return { cursor: peer.cursor };
          }
          /*
           * HELD (FR-66): no change is taken for now, and the host said why.
           * Refused `unavailable` in its sentence before its limit is asked:
           * the client keeps the change and sends it on release.
           */
          const holding = heldNow();
          if (holding) {
            if (peer.held?.cid === cid) delete peer.held;
            catchUp(peer, undefined, seat);
            say(peer, { t: "refused", cid, reason: "unavailable", sentence: holding });
            return { cursor: peer.cursor };
          }
          /*
           * BUSY IS NOT REFUSED (FR-45). A call made after one that was told
           * to wait waits too, whatever the rate says now: the client sends
           * them again in the order it made them, the held one first.
           */
          const now = Date.now();
          if (peer.held && peer.held.cid !== cid) {
            say(peer, { t: "busy", cid, retryAfter: Math.max(0, peer.held.until - now) });
            return { cursor: peer.cursor };
          }
          const via = viaFor(served, change);
          const bytes = bytesOf(text);
          const limited = await limitOf(seat, via, change, bytes);
          if (limited) return sayLimited(peer, cid, limited);
          delete peer.held;
          return answer(peer, seat, cid, change, via, bytes);
        }
        case "here": {
          const told = message.presence;
          if (!told || typeof told.participant !== "string" || typeof told.stop !== "string") {
            say(peer, { t: "error", sentence: "A presence is a participant and a stop." });
            return unchanged();
          }
          // A seat bounded by another's sight only looks: it is said to nobody as somebody here (Graview HQ feature:f-seat-bounded-by-another-seat).
          if (isBounded(seat)) return unchanged();
          // Held by this socket: it stands while the socket does, with no heartbeat to keep it.
          const presence: Presence = { ...presenceFrom(told, seat, new Date(), peer.participant, mayLeadDeck(store, seat)), held: "socket" };
          peer.participant = presence.participant;
          return { ...unchanged(), presence };
        }
        case "bye":
          if (!peer.participant) return unchanged();
          delete peer.participant;
          return { ...unchanged(), presence: null };
        default:
          // A message this server does not know is ignored, never refused (docs/stability.md).
          return unchanged();
      }
    },
    async hostRead(peers, asked = {}) {
      if (!options.kindHost) return;
      const reading: Promise<void>[] = [];
      for (const peer of peers) {
        if (peer.cursor === undefined) continue;
        const seat = principalOf(peer);
        if (!seat || (asked.seat && !sameSeat(seat, asked.seat))) continue;
        reading.push(sendHost(peer, seat, { ...(asked.kind !== undefined ? { kind: asked.kind } : {}), ...(asked.ids !== undefined ? { ids: asked.ids } : {}) }));
      }
      await Promise.all(reading);
    },
    async hostWindow(seat) {
      return options.kindHost ? readHostWindow(options.kindHost, served, seat, { linked: true }) : [];
    },
    publish(ops, peers) {
      const sight = aSight();
      for (const peer of peers) {
        if (peer.cursor === undefined) continue;
        const seat = principalOf(peer, sight);
        if (!seat) lost(peer);
        else {
          const from = peer.cursor;
          catchUp(peer, ops, seat, sight);
          settle(peer, seat, ops, sight);
          /*
           * A reader of an app that publishes is sent at a publish the ops
           * it was not served before: the links they made are read now, not
           * at the next read of the window (Graview HQ
           * feature:f-host-window-rereads-bounded). Which of them it is
           * served is judged by `hostIdsWrittenFor`, as the seat.
           */
          readLinkedPastTheCut(peer, seat, [...ops, ...newlySent(from, peer.cursor, ops)]);
        }
      }
    },
    tell(said, peers) {
      const sight = aSight();
      const all = [...peers];
      const who = heldBySockets(said, all);
      for (const peer of all) {
        if (peer.cursor === undefined) continue;
        const seat = principalOf(peer, sight);
        if (!seat) {
          lost(peer);
          continue;
        }
        say(peer, { t: "presence", who: wire.whoFor(seat, who.filter((presence) => presence.participant !== peer.participant)) });
      }
    },
    async post(text, asked) {
      const said = answering(asked);
      let body: { calls?: unknown; undo?: unknown; intent?: unknown; batch?: unknown; base?: unknown; via?: unknown; lineage?: unknown; opFormat?: unknown };
      try {
        body = text.length === 0 ? {} : (JSON.parse(text) as typeof body);
      } catch {
        return reply(400, { error: "A change is one JSON object: { calls } to make, or { undo } to take back.", reason: "invalid" });
      }
      if (!body || typeof body !== "object") return reply(400, { error: "A change is one JSON object: { calls } to make, or { undo } to take back.", reason: "invalid" });
      const undo = Array.isArray(body.undo) ? (body.undo as string[]) : undefined;
      // The op format the answer is read in: the body's word (`openRemote` says it there), else the request's.
      const reads = typeof body.opFormat === "number" ? body.opFormat : asked.opFormat;
      const change: Change = {
        t: undo ? "undo" : "call",
        calls: !undo && Array.isArray(body.calls) ? (body.calls as MutationCall[]) : [],
        batches: undo ?? [],
        intent: typeof body.intent === "string" && body.intent.length > 0 ? body.intent : undefined,
        batch: body.batch,
        base: undo ? undefined : body.base,
        claimed: claimOfVia(body.via),
        lineage: body.lineage,
      };
      const via = viaFor({ seat: asked.seat, via: asked.via, ...(asked.build ? { hostBuild: asked.build } : {}) }, change);
      // Sent again after its answer was lost — or offered again on a new declaration, or after a reload (FR-43, FR-44, FR-49): only ever the asker's own ops.
      const claim = wire.claim(change.batch, asked.seat);
      if (claim.refusal) return reply(409, { error: claim.refusal.sentence, refused: true, reason: claim.refusal.reason, ...said });
      if (claim.answered) {
        // Landed, but a flush failed it: flushed again, and answered only once it holds.
        if (unsavedIn(claim.answered)) {
          const flushed = await durable([]);
          if (!("saved" in flushed)) return reply(503, { error: UNSAVED, refused: true, reason: "unavailable", ...said });
          return { ...reply(200, { ops: opsFor(reads, wire.shown(asked.seat, claim.answered), served), batch: change.batch, ...said }), landed: flushed.saved };
        }
        return reply(200, { ops: opsFor(reads, wire.shown(asked.seat, claim.answered), served), batch: change.batch, ...said });
      }
      /*
       * THE HOST'S LIMITS, BEFORE ANYTHING IS JUDGED. Busy is 429 and the
       * change is kept to send again (FR-45); a hard cap is refused, `limit`,
       * and the change is taken back (FR-46); unavailable is 503, kept.
       */
      // Held (FR-66): 503 `unavailable` in the hold's sentence, and the answer says `held`.
      const holding = heldNow();
      if (holding) return reply(503, { error: holding, refused: true, reason: "unavailable", ...said });
      const bytes = bytesOf(text);
      const limited = await limitOf(asked.seat, via, change, bytes);
      if (limited) return limitedReply(limited, said);
      const landing = await land(asked.seat, via, change, bytes);
      // What it would do is over the host's caps (its `admit`): nothing was kept.
      if (landing.limited) return limitedReply(landing.limited, said);
      // A stale write is a conflict, not a loss (FR-05): theirs and yours, by name, and nothing written.
      if (landing.conflicts) return reply(409, { error: conflictSentence(landing.conflicts), refused: true, conflict: true, conflicts: landing.conflicts, ...said });
      // The policy's own sentence rather than a bare 403, because that sentence is the product.
      if (landing.refusal) {
        const { sentence, ...why } = landing.refusal;
        return reply(409, { error: sentence, refused: true, ...why, ...said });
      }
      // Not durable: refused `unavailable`, which the client keeps and sends again.
      if (!landing.saved) return reply(503, { error: UNSAVED, refused: true, reason: "unavailable", ...said });
      // An act may make what its own seat may not see: that op goes back withheld, as it would on a poll.
      return { ...reply(200, { ops: opsFor(reads, wire.shown(asked.seat, landing.result.ops), served), batch: landing.result.batch, ...said }), landed: landing.saved };
    },
    state(asked) {
      const sight = sightKeyOf(store, asked.seat);
      /*
       * OPENED ON A COPY THE PAGE KEPT (`kept`, Graview HQ
       * feature:f-page-keeps-its-copy): the ops since it, and where they end,
       * when they bring it to exactly what the seat is served now; else the
       * whole state below, with why the copy was dropped.
       */
      const dropped = asked.kept ? copyDropped(asked.seat, asked.kept) : undefined;
      if (asked.kept && dropped === undefined) {
        const ops = wire.since(asked.seat, asked.kept.since);
        return reply(200, {
          ...answering(asked),
          sight,
          since: opsFor(asked.opFormat, ops, served),
          through: cursorAt(ops.at(-1)?.seq ?? asked.kept.since),
          ...wire.servedOf(asked.seat),
          ...markOf(store, asked.seat),
          migrated: [...(options.migrated ?? [])],
          enabledModules: wire.enabledModules(),
          ...(store.chat ? {} : { chat: false as const }),
          ...(store.talk ? { talk: store.talk } : {}),
        }, { ...NOT_KEPT });
      }
      const seen = wire.seenFor(asked.seat);
      const opened = openedLog(asked.seat);
      return reply(200, {
        ...answering(asked),
        sight,
        ...(dropped ? { dropped } : {}),
        ...(asked.whole ? { snapshot: seen.snapshot() } : openedGraph(seen)),
        ...opened,
        log: opsFor(asked.opFormat, opened.log, served),
        cursor: cursorAt(opened.log.at(-1)?.seq ?? (opened.horizon ?? 0) - 1),
        ...wire.servedOf(asked.seat),
        // The seat's own mark on the ids it mints, so the ids its page mints are the ones made here.
        ...markOf(store, asked.seat),
        migrated: [...(options.migrated ?? [])],
        enabledModules: wire.enabledModules(),
        // Chat off, where the host turned it off (Graview HQ feature:f-host-turns-chat-off): the page opens its store the same way.
        ...(store.chat ? {} : { chat: false as const }),
        // The host's rooms (Graview HQ feature:f-talk-to-the-app): the page folds the same ones in.
        ...(store.talk ? { talk: store.talk } : {}),
      }, { ...NOT_KEPT });
    },
    fields(ids, asked) {
      const fieldsPage = limitsHeldBy(store).fieldsPage;
      if (!Array.isArray(ids) || ids.length > fieldsPage) return reply(400, { error: `Ask for at most ${fieldsPage} records at once.`, refused: true, reason: "invalid", ...answering(asked) });
      // The seat's own view, exactly as `state` serves it: a record it may not see is not in it, a field it may not see is not on the record.
      const seen = wire.seenFor(asked.seat);
      const above = options.openDeferAbove !== undefined && options.openDeferAbove > 0 ? options.openDeferAbove : DEFERRED_PREVIEW_CHARS;
      const values: Record<string, Record<string, string>> = {};
      for (const id of new Set(ids)) {
        if (typeof id !== "string") continue;
        const node = seen.graph.getNode(id) as Record<string, unknown> | undefined;
        if (!node) continue;
        for (const [field, value] of Object.entries(node)) if (defersField(field, value, above)) (values[id] ??= {})[field] = value;
      }
      const at = wire.servedSeq(asked.seat) - 1;
      return reply(200, { values, cursor: cursorAt(at), ...answering(asked) }, { ...NOT_KEPT });
    },
    since(seq, asked) {
      const ops = wire.since(asked.seat, seq);
      const cursor = cursorAt(ops.at(-1)?.seq ?? seq);
      // A client the ops cannot catch up — behind the horizon, or past where it is now served — is told to take the state.
      // (The ops after the horizon still come, so a client that predates `reset` sees the gap and takes the state as it did.)
      if (wire.behind(asked.seat, seq)) return reply(200, { ops: opsFor(asked.opFormat, ops, served), cursor, reset: true, ...wire.horizonOf(), ...wire.servedOf(asked.seat, false), ...answering(asked) });
      // Nothing new in the log, nothing new of its stops: a poll with no ops does not work them out.
      return reply(200, { ops: opsFor(asked.opFormat, ops, served), cursor, ...wire.servedOf(asked.seat, ops.length > 0), ...answering(asked) });
    },
    declared(peers) {
      for (const peer of peers) {
        if (peer.cursor === undefined) continue;
        delete peer.cursor;
        say(peer, { t: "declaration", version: options.version ?? 1 });
      }
    },
    heldChanged(peers) {
      // The same words for every seat: a hold names nothing in the store.
      const text = JSON.stringify({ t: "held", sentence: heldNow() ?? null } satisfies LiveServerMessage);
      for (const peer of peers) if (peer.cursor !== undefined) sayText(peer, text);
    },
    floor(peers) {
      let lowest: number | undefined;
      for (const peer of peers) if (peer.cursor !== undefined && (lowest === undefined || peer.cursor < lowest)) lowest = peer.cursor;
      return lowest === undefined ? undefined : lowest + 1;
    },
  };
}

/** Whether a field of a record is one the seat's sight keeps from it (Roadmap f-field-sight): when it was last written is not the seat's to learn either. */
function keptField(lens: SeatLens, id: string, field: string): boolean {
  const kind = lens.kindOf(id);
  return kind !== undefined && lens.kept?.({ id, kind })?.(field) === true;
}

/** `{ mark }`, the seat's own mark on the ids it mints (`Store.seatMarkOf`); nothing for a seat that is nobody. */
function markOf(store: { seatMarkOf(seat: Principal): string | undefined }, seat: Principal): { mark?: string } {
  const mark = store.seatMarkOf(seat);
  return mark === undefined ? {} : { mark };
}
