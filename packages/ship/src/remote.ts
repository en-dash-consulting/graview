import {
  attachFriction,
  FIELD_SIGHT,
  FieldRevisions,
  foldPresence,
  ReceiveError,
  recordFriction,
  refusalOf,
  REMOTE_PRESENCE_TTL_MS,
  samePresence,
  Store,
  tickEachDay,
  tickEachSightFlip,
  FORMATS,
  TYPE_TEXT,
  WIRE_PROTOCOL,
  writtenBy,
  type AnySchema,
  type FieldConflict,
  type FieldRevision,
  type GraviewApp,
  type MutationCall,
  type ServedHeld,
  type Operation,
  type Presence,
  type PresenceChannel,
  type Principal,
  type Via,
  type Lineage,
  type WireRefusal,
  EMPTY_DIFF,
  ActRefusal,
  holdHostRecords,
  markServed,
  type TalkOptions,
  setDeferredFiller,
  type DeferredFields,
  type FilledValues,
  type Graph,
  inverseOf,
} from "@graview/core";
import { FIELDS_PATH, idsQuery } from "./fields-path.js";
import type { ServedStops } from "@graview/core/tidying";
import type { StorageLike } from "./browser-adapter.js";
import { cursorAt, seqAt } from "./cursor.js";
import { FRICTION_PATH } from "./remote-friction.js";
import { copyKeyOf, type KeptCopies } from "./kept-copy.js";
import { heldDigestOf } from "./held-digest.js";
import { LIVE_PATH, LIVE_SUBPROTOCOL, LIVE_WIRE, type LiveClientMessage, type LiveServerMessage } from "./live.js";
import type { RemoteTyping, TypingInsides } from "./remote-typing.js";
import { boundSaid, SEAT_HEADERS, SERVE_KEY, servedAddress } from "./seat-headers.js";
import type { GraphSnapshot } from "./snapshot.js";

/**
 * THE OTHER END OF THE WIRE: a store whose graph lives on a server.
 *
 * The browser still holds a real `Store` — the scene, the strip, the rules
 * and the routed face all read it the way they always have — but it does not
 * own the truth. A call goes to the server, which judges it under this
 * seat's principal and answers with the op it produced; the op lands here by
 * `store.rebase`, under whatever is still pending, with its own id, author
 * and sequence, and the interface updates exactly as it does for a local
 * change.
 *
 * Everyone else's ops arrive the same way: on a poll, or — `live: true` —
 * pushed down a WebSocket the moment they land (FR-05). Two browsers open on
 * the same roster see each other at once, and neither of them has a second
 * way to write the graph.
 *
 * A call carries the revision of every field it changes, as this client
 * last saw it (FR-05). One that somebody else changed meanwhile comes back
 * as a conflict, naming the field, theirs and yours, and the person
 * chooses: keep theirs, or send theirs over with `useMine`. Nothing is
 * overwritten without anybody knowing.
 *
 * Undo is the interesting case and it needed no special handling: `undo`
 * produces ordinary calls, and they go down the same wire and are judged by
 * the same policy — what you may undo is what you may have done, decided on
 * the server rather than trusted from the client.
 */

/** As much of a WebSocket as the live wire needs: the platform's own, or a host's or a test's. */
export interface LiveSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { readonly data: unknown }) => void) | null;
  onclose: ((event: { readonly code: number; readonly reason: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

/** What `/graview/state` answers a seat: the graph, the log that led to it, and what the host says about itself. */
export interface RemoteState {
  readonly version: number;
  readonly snapshot: GraphSnapshot;
  readonly log: readonly Operation[];
  readonly migrated?: readonly string[];
  /** Which modules the server has on (FR-12); absent from a server before it. */
  readonly enabledModules?: readonly string[];
  /** False where the server's host turned chat off (Graview HQ feature:f-host-turns-chat-off); absent, on. */
  readonly chat?: false;
  /** The rooms the server's host supplied (Graview HQ feature:f-talk-to-the-app); absent, none. */
  readonly talk?: TalkOptions;
  /** Where the server's log begins, when it was compacted (FR-23). */
  readonly horizon?: number;
  /** The stops standing that this log may not hold, as this seat may be told (`servedStops`); absent where there are none, or from a server before them. */
  readonly stops?: ServedStops["stops"];
  readonly stoppedKinds?: ServedStops["kinds"];
  /** The host's build (FR-44); absent from a server before it, or a host that says none. */
  readonly build?: string;
  /** The host's hold, in its sentence (FR-66); absent while it takes changes, or from a server before it. */
  readonly held?: string;
  /** Whether this seat is told when each record was made and touched, and by whom (`toldTouches`); absent from a server before them. */
  readonly toldTouches?: boolean;
  /**
   * The ids of the records served that are this seat's own, where its page
   * cannot read its links to its own record (`ownServedTo`): absent where it
   * can, where no sight shows it a record for being its own, or from a
   * server before it. A record that is not the seat's is never named.
   */
  readonly own?: readonly string[];
  /** The roles this seat holds in the records served, where its page cannot read the memberships they are held by (`heldServedTo`): absent where the app reads none, or from a server before it. Read on the page as `servedHeld`. */
  readonly heldRoles?: readonly ServedHeld[];
  /** The seat's own mark on the ids it mints (`Store.seatMarkOf`), so the ids this page mints are the ones its host makes; absent for nobody, or from a server before it. */
  readonly mark?: string;
  /** Something this seat alone would see was left out of what it is served, its sight bounded by another's (`Principal.boundBy`); absent where nothing was. Read on the page as `servedLeftOut`. */
  readonly leftOut?: true;
  /** The fields of `snapshot` sent as previews, by record id (the host's `openDeferAbove`); absent where none were. Fetched whole by `fillDeferred`. */
  readonly deferred?: DeferredFields;
  /** The key of what this seat is judged under (`sightKeyOf`), kept beside a page's copy and said back when it opens on it or comes back; absent from a server before it. */
  readonly sight?: string;
  /** Why the copy a page opened on was dropped (`CopyDropped`): this state is served in its place. Absent where it opened on none, or its copy held. */
  readonly dropped?: string;
}

/** The longest list of held-back long texts a page names when it opens on its copy: past it, it asks for the whole state. */
const COPY_BACK_MOST = 6000;

/** A long text a page holds back is held as its first words already: said as it stands. */
const asHeld = (text: string): string => text;

/** How long the store stays still before its copy is written again: a burst of changes is one write. */
const COPY_QUIET_MS = 1500;

/** A kept copy read back, or undefined where it is none this page wrote (another format, or not JSON). */
function keptStateOf(text: string | null): KeptState | undefined {
  if (text === null) return undefined;
  try {
    const kept = JSON.parse(text) as Partial<KeptState>;
    const state = kept.state;
    if (kept.v !== 1 || typeof kept.doc !== "number" || typeof kept.sight !== "string" || typeof kept.through !== "number" || typeof kept.held !== "string") return undefined;
    if (!state || !state.snapshot || !Array.isArray(state.snapshot.nodes) || !Array.isArray(state.snapshot.edges) || !Array.isArray(state.log)) return undefined;
    return kept as KeptState;
  } catch {
    return undefined;
  }
}

/** What `/graview/state` answers a page that opened on a copy that still holds: the ops since it, and where they end, beside what the host says about itself. */
type DeltaAnswer = Omit<RemoteState, "snapshot" | "log" | "deferred" | "horizon" | "dropped"> & { readonly since: readonly Operation[]; readonly through: string };

/** A page's copy as it is kept (`KeptCopies`): what it is of, and the state it opens on. */
interface KeptState {
  readonly v: 1;
  readonly doc: number;
  readonly sight: string;
  readonly through: number;
  readonly last?: string;
  /** What the copy holds (`heldDigestOf`), said when it opens on it. */
  readonly held: string;
  readonly state: Pick<RemoteState, "snapshot" | "log" | "horizon" | "deferred">;
}

export interface RemoteOptions<S extends AnySchema> {
  readonly app: GraviewApp<S>;
  /** Where the server is: `http://localhost:5196`, say. */
  readonly url: string;
  /**
   * Who is at this keyboard. Sent with every call; the server judges by it.
   * Hand the seat the host serves: the page shows what it was served as
   * that seat, and only as that seat (its roles too) does it take the
   * host's word for a record an `own`, `via` or `mine` sight shows through
   * a person record it was not served. Without one, such records are
   * judged here by links the page never holds, and are not shown.
   */
  readonly principal?: Principal;
  /**
   * How often to ask for everybody else's ops, in milliseconds. 0 never asks.
   * A live client polls only while its socket is down.
   */
  readonly pollMs?: number;
  readonly fetch?: typeof fetch;
  readonly storeOptions?: Record<string, unknown>;
  /**
   * WHAT SOMEBODY COULD NOT DO, POSTED TO THE SERVER (Roadmap f-friction-log):
   * a search that found nothing, an act refused, a question left
   * unanswered, recorded through `recordFriction` and kept by the host at
   * `/graview/friction`, the author the session's. On unless `false`;
   * never for a visitor; and a host that keeps none is asked once.
   */
  readonly friction?: boolean;
  /**
   * Headers sent with every request — a gateway's `authorization`, a
   * tenant, whatever the host in front of `graview serve` asks for. The
   * framework never reads them; the host's `seatOf` does. This is the seam
   * where a hosted store's own auth goes without the framework knowing it.
   */
  readonly headers?: Readonly<Record<string, string>>;
  /**
   * What the calls come through: `web` unless said (FR-06). Sent as
   * `SEAT_HEADERS.via`, which a server believes exactly where it believes
   * the seat headers; a server that asks its own `seatOf` says the channel
   * itself (FR-52).
   */
  readonly via?: Via;
  /**
   * THE LIVE WIRE (FR-05): hold a WebSocket to the server's `LIVE_PATH`,
   * and have every op pushed down it as it lands. Calls go down it too.
   * While it is down, the client polls and posts as it would without it,
   * and reconnects, catching up from the last op it has.
   */
  readonly live?: boolean;
  /**
   * How to open the socket: the platform's `WebSocket` by default, with the
   * headers where the runtime can send them (Node 22 can; a page cannot,
   * and its seat rides in the query, which only a store trusting seat
   * headers reads).
   */
  readonly socket?: (url: string, headers: Readonly<Record<string, string>>, protocols: readonly string[]) => LiveSocketLike;
  /**
   * ASK FOR SHIP'S CODEC BY NAME (FR-44): the platform socket sends
   * `LIVE_SUBPROTOCOL` as its WebSocket subprotocol. Off by default,
   * because a browser fails the handshake with a server that does not
   * answer it; `serveStore` answers it, and a Worker answers it with
   * `liveSubprotocol(request)`. A `socket` factory is handed the same
   * list and decides itself. `hello.wire` names the codec either way.
   */
  readonly subprotocol?: boolean;
  /**
   * THE DECLARATION A VERSION NAMES (FR-43). Told `{ t: "declaration" }`,
   * or welcomed on a version other than the one it opened on, the client
   * asks this for the app at the server's version and opens again on it:
   * `onDeclaration` hands over the new remote store, and the calls still
   * on the way are offered again under it, or refused in words. The host
   * says how: a TS app imports its next declaration, a document-declared
   * app fetches and compiles its document. Absent, the client reloads the
   * page as `reload` does, carrying what it had not sent.
   */
  readonly resolveApp?: (version: number) => GraviewApp<AnySchema> | Promise<GraviewApp<AnySchema>>;
  /**
   * THE HOST'S POLICY, IN THE BROWSER TOO. A call is judged here before the
   * server is asked, under the app this store is built from; a host whose
   * own store judges by more than the declaration says — Graview Cloud adds
   * a sight, an app's owners see everything — shapes that app here the same
   * way, or the browser refuses what the server would allow. Applied to
   * `app` and to every app `resolveApp` gives. The server judges regardless:
   * this only keeps the two in agreement.
   */
  readonly localApp?: (app: GraviewApp<AnySchema>) => GraviewApp<AnySchema>;
  /**
   * THE FIRST ANSWER, HANDED. What `/graview/state` answers this seat, when
   * the host already sent it beside the document (`graview preview` does):
   * the store opens on it without asking, a round trip the page no longer
   * waits on before it draws — half a second of a phone's network. Read
   * once, for the first store; a store opened again on a new declaration
   * asks the server.
   */
  readonly state?: RemoteState;
  /**
   * THE HOST'S BUILD THIS PAGE RUNS (FR-44), an opaque string said in
   * `hello`. A server on another build keeps serving it; `onBuild` is told
   * once, so the page can offer a reload when it suits the person.
   */
  readonly build?: string;
  /**
   * THE HOST'S OWN PROTOCOL THIS PAGE SPEAKS (FR-44), said in `hello`
   * beside ship's `WIRE_PROTOCOL`: a number the host moves when its half
   * of the wire changes. A server below whose `minHostProtocol` it is
   * answers `reload`, and this page reloads carrying what it had not sent.
   */
  readonly hostProtocol?: number;
  /**
   * WHERE UNSENT CALLS WAIT ACROSS A RELOAD (FR-44). When the server
   * answers `reload`, every call not yet answered is written to `storage`
   * under `key`, and the next `openRemote` with the same key offers them
   * again once it is open. `sessionStorage` in a page, a `Map` in a test.
   * Without it they are refused in words before the page reloads.
   */
  readonly carry?: { readonly storage: StorageLike; readonly key: string };
  /** How to reload the page when the server asks: `location.reload()` in a page by default. */
  readonly reloadPage?: () => void;
  /** How long `openRemote({ live: true })` waits for the socket's welcome before it opens polling. 3000 by default. */
  readonly openTimeoutMs?: number;
  /**
   * The modules on, for a server that does not say (FR-12). The server's
   * word wins: its state names the set it serves, and an op of its that
   * turns one off or on reaches this client like any other.
   */
  readonly enabledModules?: readonly string[];
  /**
   * How long to wait before each attempt to open the socket again (FR-49):
   * a function of the attempt (0 first, reset once a socket is welcomed)
   * that answers in milliseconds, or `{ min, max, factor }` for the
   * jittered exponential default — `min * factor ** attempt`, at most
   * `max`, give or take a quarter. 250, 10000 and 2 unless said.
   */
  readonly backoff?: RemoteBackoff;
  /**
   * A HEARTBEAT DOWN THE SOCKET, opted into, in milliseconds (FR-49). A
   * server holds a socket's presence for as long as the socket is open
   * (`held: "socket"`), so by default the socket says `here` only when where
   * this client stands changes — an idle tab says nothing, and a host that
   * hibernates is not woken for it. Given, an unchanged presence is said
   * again on the heartbeat, no oftener than this: for a host that still
   * keeps a socket's presence by time. A polling client says it with every
   * poll whatever this says, so `pollMs` paces it.
   */
  readonly presenceEveryMs?: number;
  /**
   * Whether anybody is looking (FR-49). While it answers false, this
   * client's presence is not said — on the socket or the poll — and lapses
   * where others see it. In a page it is `document.visibilityState` unless
   * said; where there is no document, always true.
   */
  readonly visible?: () => boolean;
  /**
   * THE PAGE KEEPS ITS COPY (Graview HQ feature:f-page-keeps-its-copy):
   * where (`keptCopies()` in a page) and under what key (the app's, say;
   * the seat is joined to it, so a copy is one person's). Given, and with no
   * `state` handed, the store opens on the copy by asking only for the ops
   * since — drawn only once the server's answer says the copy still holds,
   * else from the whole state that answer brings — and keeps the copy
   * current as it goes. Nothing is kept for a visitor or a seat with no id.
   * Drop every copy on sign-out (`copies.forget()`).
   */
  readonly copy?: { readonly copies: KeptCopies; readonly key: string };
}

/**
 * How a client is reaching its server now (FR-49): not yet, yes, or not at
 * the moment — and `held` (FR-66): reached, and the host takes no changes
 * for now (`held()` says why).
 */
export type RemoteStatus = "connecting" | "online" | "offline" | "held";

/** What happened to a client since it opened, as counts for a host's beacon (FR-49). */
export interface RemoteCounters {
  /** Times it was offline and came back online. */
  readonly reconnects: number;
  /** Times the server's ops landed under calls of this client's still pending. */
  readonly rebases: number;
  /** Stale writes: calls of this client's refused because a field moved since it last saw it. */
  readonly conflicts: number;
  /** Times it could not catch up and took the server's whole state (FR-53). */
  readonly resyncs: number;
}

/** A reconnect delay (FR-49): the attempt's own, in ms, or the bounds of the jittered default. */
export type RemoteBackoff = ((attempt: number) => number) | { readonly min?: number; readonly max?: number; readonly factor?: number };

/** A stale write, as this client is told of it: the fields that moved, and the person's two answers. */
export interface RemoteConflict {
  /** In words: "Ana changed label to “Book the church hall” while you were editing; yours was …" */
  readonly sentence: string;
  readonly conflicts: readonly FieldConflict[];
  /** Leave it as they made it. Nothing more is sent. */
  keepTheirs(): void;
  /** Make the same change again, over theirs: the calls are applied and sent again without the old revisions. */
  useMine(): void;
}

export interface RemoteStore<S extends AnySchema> {
  readonly store: Store<S>;
  /** The server's version, and what opening it had to migrate. */
  readonly version: number;
  readonly migrated: readonly string[];
  /** Send calls to the server and take back the ops it made. Throws the policy's own sentence. */
  send(calls: readonly MutationCall[], options?: { intent?: string; batch?: string }): Promise<readonly Operation[]>;
  /** Ask for everything appended since this browser last looked. */
  pull(): Promise<readonly Operation[]>;
  /**
   * Told when the server refused something this browser had already shown.
   * The change is taken back before the listener runs; what is left is
   * saying so, in the policy's own words. A conflict nobody listens for
   * with `onConflict` is told here too, in its sentence.
   *
   * The second argument says why as a code a program can branch on
   * (FR-46): `forbidden`, `missing`, `invalid` or `limit`, with `wouldNeed`
   * when the policy knows who could. Busy is never told here: a change the
   * host asked to wait is kept, and sent again (FR-45) — and so is one
   * refused `unavailable`, which waits out the spell, backing off.
   */
  onRefusal(listener: (sentence: string, refusal: RemoteRefusal) => void): () => void;
  /**
   * Told when a change this browser had already shown was refused as a
   * stale write (FR-05): somebody changed a field it changes since this
   * browser last saw it. The change is taken back first — theirs stands —
   * and the listener is handed the way to put yours over it.
   */
  onConflict(listener: (conflict: RemoteConflict) => void): () => void;
  /** The revision this client knows a field at: the seq of the op that last wrote it, or -1. */
  revision(node: string, field: string): number;
  /** The last op of the server's this client has. */
  seq(): number;
  /**
   * THIS CLIENT'S OWN KEY in who is here, as the server built it from the
   * seat (FR-47): said in the socket's welcome, or in the answer to a poll's
   * `here`. Undefined until one of them has, or from a server before it.
   * Who is here, as `presence` tells it, never includes it.
   */
  participant(): string | undefined;
  /** How everybody else's ops reach this client now: pushed down the socket, or on the poll. */
  transport(): "socket" | "poll";
  /**
   * Whether the server is being reached (FR-49). `online` once a welcome or
   * an answer has landed; `offline` while a socket that was welcomed is down
   * and nothing has been heard since, or when a poll or a call does not
   * reach the server. A live client is `connecting` until its socket is
   * welcomed or its first poll lands. An answer that refuses is an answer:
   * the server was reached.
   */
  status(): RemoteStatus;
  /** Told each time the status changes — the offline banner's switch. Returns the way to stop listening. */
  onStatus(listener: (status: RemoteStatus) => void): () => void;
  /**
   * WHY THE HOST TAKES NO CHANGES FOR NOW (FR-66), in its own sentence —
   * "This app is read-only while it is being repaired." — or undefined
   * while it takes them. Said by the server on the socket, in its welcome
   * and on every answer a poll reads, so a page opened during a hold knows
   * at once. While it stands `status()` is `held`, and a change made
   * meanwhile stays shown and pending, waiting on the hold rather than the
   * network: not refused, not backed off, and sent on release.
   */
  held(): string | undefined;
  /**
   * Told when the host holds the app (its sentence) and when it releases it
   * (`null`) — the read-only banner's switch. A listener added during a
   * hold is told at once. Returns the way to stop listening.
   */
  onHeld(listener: (sentence: string | null) => void): () => void;
  /** How often this client reconnected, rebased, met a conflict and resynced — counts only. */
  counters(): RemoteCounters;
  /**
   * The calls sent and not yet answered: shown here and waiting for the
   * server's verdict. A call made while the server cannot be reached counts
   * here until it is back and has answered; it is not taken back meanwhile.
   */
  pending(): number;
  /**
   * Resolves once every call sent so far has been answered — accepted and
   * landed, or refused and taken back. A browser never waits for this; a
   * host that must report the server's verdict before it exits (an MCP
   * seat, `graview apply`) does.
   */
  settled(): Promise<void>;
  /**
   * WHO IS HERE, over the same poll — or the socket. Saying where you are
   * rides on the next heartbeat and the answer carries everybody else — no
   * round trip of its own, nothing written to the store, the adapter or
   * the log. Its `onWho` tells a listener added late who is here already,
   * at once, as `onBuild` does.
   */
  readonly presence: PresenceChannel;
  /** Who else is here now, as this client was last told: never itself. */
  who(): readonly Presence[];
  /**
   * THE DECLARATION CHANGED ON THE SERVER (FR-43): handed a new remote
   * store, opened on the server's migrated state under the app
   * `resolveApp` gave for `version`, with this one's unanswered calls
   * offered again on it. This one is closed: mount the new one. A call
   * that no longer fits is told on `onRefusal`, in words.
   *
   * THE HOST'S WIRING GOES WITH IT. Every listener put on this store —
   * `onRefusal`, `onConflict`, `onStatus`, `onBuild`, `presence.onWho` and
   * `onDeclaration` itself — is carried to the new one, and to each after
   * it, and `counters()` run on rather than starting again; the way to stop
   * listening a host was handed stops it on whichever store is current. So
   * a host writes its listeners once: one added again on the new store is
   * told twice.
   */
  onDeclaration(listener: (next: RemoteStore<AnySchema>, version: number) => void): () => void;
  /**
   * THE SERVER RUNS ANOTHER BUILD (FR-44): told once, with its build, when
   * its welcome names one other than `build`. A listener added after it
   * was noticed is told at once. The client keeps working.
   */
  onBuild(listener: (build: string) => void): () => void;
  /**
   * TYPING INTO A FIELD TYPED TOGETHER (Roadmap f-collab-text, phase 3):
   * what an editor calls a keystroke at a time. Each is shown at once; a
   * run of them goes to the server as one `type-text`, at most one run per
   * field on its way, the rest held and carried over what others type
   * until it is their turn — so two people typing into one text converge
   * character for character. Loads `@graview/core/typing` the first time,
   * so a page carries none of it until somebody types. One per field: asked
   * again, the same one.
   */
  typing(node: string, field: string): Promise<RemoteTyping>;
  /**
   * LONG TEXT SENT AS PREVIEWS, FETCHED WHOLE (Graview HQ
   * feature:f-page-keeps-its-copy): the records named, at once, in pages
   * side by side; with none named, every record still held back, a page at
   * a time at idle. Resolves once each page has been put in the store
   * (`Store.fill`) or could not be. A page's shell asks after its first
   * draw; a runtime with no page begins at open. `whenFilled(store, ids)`
   * asks the same.
   */
  fillDeferred(ids?: readonly string[]): Promise<void>;
  close(): void;
}

/** A call on its way, as it is carried to a store on a new declaration or across a reload (FR-43, FR-44). */
interface Carried {
  readonly calls: readonly MutationCall[];
  readonly intent?: string;
  /** The batch it was sent in: a server that already has it answers with its ops rather than making it again. */
  readonly batch?: string;
  /** What it claimed to come through — `view:<name>` — sent as a claim the server may believe or not. */
  readonly via?: Via;
  /** What it was based on (FR-172). */
  readonly lineage?: Lineage;
}

/** A call this client let go of for a new declaration or a reload: not refused, so nothing is taken back or said. */
class Superseded extends Error {
  constructor(message: string) {
    super(message);
    this.name = "Superseded";
  }
}

/** "rename (Version 2 has no …)": a call that no longer fits, named in a sentence. */
/** What a change was based on, carried along when it said (FR-172). */
const lined = (from: { readonly lineage?: Lineage } | undefined) => (from?.lineage ? { lineage: from.lineage } : {});

const named = (carried: Carried, error: unknown): string =>
  `${carried.calls.map((call) => call.name.replace(/-/g, " ")).join(", ")} (${error instanceof Error ? (error.message.split("\n")[0] ?? "") : String(error)})`;

/** Calls kept across a reload, as the next page reads them: read once, then forgotten. */
function takeCarried(carry: RemoteOptions<AnySchema>["carry"]): Carried[] {
  if (!carry) return [];
  try {
    const raw = carry.storage.getItem(carry.key);
    if (raw === null) return [];
    carry.storage.removeItem(carry.key);
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((one): one is Carried => !!one && Array.isArray((one as Carried).calls)) : [];
  } catch {
    return [];
  }
}

/** A refusal as the client is told it: the reason, the sentence and who could (FR-46). */
export type RemoteRefusal = WireRefusal;

/**
 * WHAT `send` THROWS, AND WHAT A TAKEN-BACK CHANGE WAS REFUSED WITH: the
 * server's sentence as the message, and `refusal` for a program to branch
 * on (FR-46).
 */
export class RemoteRefusedError extends Error {
  constructor(readonly refusal: RemoteRefusal) {
    super(refusal.sentence);
    this.name = "RemoteRefusedError";
  }
}

/** A server before FR-46 says no reason: read one from the status it answered with. */
const REASON_BY_STATUS: Readonly<Record<number, RemoteRefusal["reason"]>> = { 401: "forbidden", 403: "forbidden", 404: "missing", 413: "limit" };

/** A refusal that is a stale write: the server's sentence, and the fields that moved. */
class StaleWrite extends Error {
  constructor(
    message: string,
    readonly conflicts: readonly FieldConflict[],
  ) {
    super(message);
    this.name = "StaleWrite";
  }
}

/** A request that never reached the server: the network refused it, or a gateway said the server is away. */
class Unreached extends Error {
  constructor(message: string) {
    super(message);
    this.name = "Unreached";
  }
}

/** What a gateway in front of a server says when the server behind it is not there. */
const AWAY = new Set([502, 503, 504]);

/** A 503 that is the host saying it takes no changes for a while (reason `unavailable`), not a gateway saying it is away. */
async function unavailableSaid(response: Response): Promise<boolean> {
  try {
    return ((await response.clone().json()) as { reason?: unknown }).reason === "unavailable";
  } catch {
    return false;
  }
}

/**
 * Opens a store from a server and keeps it in step with it.
 *
 * `seed` is deliberately absent: what is on the server is what there is. A
 * client that seeded would be a client that could overwrite everybody's
 * roster by being the first to load.
 */
/** A counter nobody else is using: this client's own, provisional ids. */
function localIds(): () => string {
  const who = Math.random().toString(36).slice(2, 8);
  let at = 0;
  return () => `local-${who}-${++at}`;
}

const OPEN = 1;

/*
 * THE HOST'S WIRING, carried from a remote store to each one that replaces
 * it on a new declaration (FR-43): every listener a host put on the first,
 * the counters, and the build already noticed. A host writes its listeners
 * once; an unsubscribe it was handed stops them on whichever store is
 * current.
 */
interface Wiring {
  readonly refusals: Set<(sentence: string, refusal: RemoteRefusal) => void>;
  readonly conflicts: Set<(conflict: RemoteConflict) => void>;
  readonly statuses: Set<(status: RemoteStatus) => void>;
  /** Told when the host holds the app and releases it (FR-66). */
  readonly helds: Set<(sentence: string | null) => void>;
  readonly builds: Set<(build: string) => void>;
  readonly who: Set<(who: readonly Presence[]) => void>;
  readonly declarations: Set<(next: RemoteStore<AnySchema>, version: number) => void>;
  readonly tally: { reconnects: number; rebases: number; conflicts: number; resyncs: number };
  /** The status the listeners were last told, so a store that replaces another does not tell them `online` again. */
  told?: RemoteStatus;
  /** Another build, once noticed: told once across every store. */
  otherBuild?: string;
  /** The hold the listeners were last told (FR-66), so a store that replaces another tells them only a change. */
  toldHeld?: string;
}

const freshWiring = (): Wiring => ({
  refusals: new Set(),
  conflicts: new Set(),
  statuses: new Set(),
  helds: new Set(),
  builds: new Set(),
  who: new Set(),
  declarations: new Set(),
  tally: { reconnects: 0, rebases: 0, conflicts: 0, resyncs: 0 },
});

export async function openRemote<S extends AnySchema>(options: RemoteOptions<S>): Promise<RemoteStore<S>> {
  return (await opening(options, takeCarried(options.carry), "This app was updated while your changes were on the way.", freshWiring())).remote;
}

/**
 * The remote store, and what the store it replaces needs from it: the
 * sentences about carried calls nobody has heard yet, for it to tell
 * when the new store's own listeners are not there (FR-43).
 */
async function opening<S extends AnySchema>(
  given: RemoteOptions<S>,
  offered: readonly Carried[],
  lostSaid: string,
  wiring: Wiring,
): Promise<{ remote: RemoteStore<S>; unheard(): RemoteRefusal[] }> {
  // The address `graview serve` printed carries its run's key: the key goes in a header, and the address is where the store is.
  const { key, ...at } = servedAddress(given.url, given.headers);
  const options: RemoteOptions<S> = { ...given, ...at };
  const call = options.fetch ?? fetch;
  const headers: Record<string, string> = { "content-type": "application/json", ...(options.headers ?? {}) };
  // Who, and through what: a claim only a server that trusts the seat headers believes (FR-06, FR-52).
  const seat = { ...seatHeaders(options.principal), [SEAT_HEADERS.via]: options.via ?? "web" };
  Object.assign(headers, seat);
  const live = options.live === true;
  /** Undefined: the socket says `here` only on a change, because the server holds it while the socket is open. */
  const presenceEveryMs = options.presenceEveryMs;
  const visible = options.visible ?? pageVisible;

  /*
   * WHETHER THE SERVER IS BEING REACHED (FR-49), for a host's banner. Every
   * request after the first goes through `reach`, which says so either way;
   * the socket says so on its welcome and when a welcomed socket drops.
   */
  let status: Exclude<RemoteStatus, "held"> = "connecting";
  const statusListeners = wiring.statuses;
  const tally = wiring.tally;
  /** Calls that could not reach the server, each waiting to be sent again once it is back. */
  const held: { again(): void; give(error: unknown): void }[] = [];
  /*
   * THE HOST'S HOLD (FR-66): its sentence while it takes no changes, said
   * on the socket, in a welcome and on every answer a poll reads. Beside
   * whether the server is reached, not instead of it: a held server that
   * drops is offline, and held again if it says so when it is back.
   */
  let holding: string | undefined;
  /** Posts waiting on the hold over HTTP, each sent again on release. */
  const onRelease: (() => void)[] = [];
  const shown = (): RemoteStatus => (status === "online" && holding !== undefined ? "held" : status);
  const tellStatus = () => {
    const now = shown();
    // A store that replaced another and comes online says nothing its listeners were not already told.
    if (wiring.told === now) return;
    wiring.told = now;
    for (const told of [...statusListeners]) told(now);
  };
  const become = (next: Exclude<RemoteStatus, "held">) => {
    if (next === status || retiring) return;
    if (status === "offline" && next === "online") tally.reconnects++;
    status = next;
    tellStatus();
    if (next === "online") for (const waiting of held.splice(0)) waiting.again();
  };
  /** The host said whether it holds the app: its sentence, or nothing — it takes changes. */
  const hearHeld = (said: unknown) => {
    if (retiring) return;
    const next = typeof said === "string" && said.length > 0 ? said : undefined;
    const changed = next !== holding;
    holding = next;
    tellHeld();
    if (!changed) return;
    tellStatus();
    if (next !== undefined) return;
    // Released: what waited on the hold goes now, in the order it was made.
    for (const again of onRelease.splice(0)) again();
    if (busyTimer) clearTimeout(busyTimer);
    sendBusy();
  };
  /** The listeners told the hold as it is now, once: a store that replaced another tells them only a change. */
  const tellHeld = () => {
    if (wiring.toldHeld === holding) return;
    wiring.toldHeld = holding;
    for (const told of [...wiring.helds]) told(holding ?? null);
  };
  const reach = async (url: string, init: RequestInit): Promise<Response> => {
    let response: Response;
    try {
      response = await call(url, init);
    } catch (error) {
      // A live client whose socket is up is reaching the server, whatever one request met.
      if (!socketReady()) become("offline");
      throw new Unreached(error instanceof Error ? error.message : String(error));
    }
    // A host that takes no changes for a while is reached, and says so: not away (FR-46).
    if (response.status === 503 && (await unavailableSaid(response))) {
      become("online");
      return response;
    }
    if (AWAY.has(response.status)) {
      if (!socketReady()) become("offline");
      throw new Unreached(`The server is away (${response.status})`);
    }
    become("online");
    return response;
  };

  const fetchState = async (first = false): Promise<RemoteState> => {
    // Asked again after a gap, whole: what this page holds of its long text, and typing in it, never goes back to previews (`openDeferAbove`).
    const url = `${options.url}/graview/state?opFormat=${FORMATS.op}${first ? "" : "&whole=1"}`;
    const reached = first ? await call(url, { headers }) : await reach(url, { headers });
    if (!reached.ok) throw new Error(((await reached.json().catch(() => ({}))) as { error?: string }).error ?? `The server refused (${reached.status})`);
    return (await reached.json()) as RemoteState;
  };
  /*
   * OPENED ON THE COPY THIS PAGE KEPT (Graview HQ feature:f-page-keeps-its-copy):
   * the server is told what the copy is of and answers the ops since, when
   * they bring it to exactly what the seat is served now — or the whole
   * state, which is what opens then. Nothing of the copy is read into a
   * store before that answer: a copy from a wider sight is never drawn.
   */
  const keeping = options.copy && options.principal?.id !== undefined && options.principal.kind !== "visitor" ? { copies: options.copy.copies, key: copyKeyOf(options.copy.key, options.principal), generation: options.copy.copies.generation?.().catch(() => undefined) } : undefined;
  let delta: DeltaAnswer | undefined;
  const openState = async (): Promise<RemoteState> => {
    const read = keeping ? await keeping.copies.read(keeping.key).catch(() => null) : null;
    const kept = keptStateOf(read);
    // One that cannot be read is dropped now, not left on the disk until it is written over.
    if (keeping && read !== null && !kept) void keeping.copies.write(keeping.key, null).catch(() => {});
    if (!kept) return fetchState(true);
    const back = kept.state.deferred && Object.keys(kept.state.deferred).length > 0 ? JSON.stringify(kept.state.deferred) : undefined;
    // So many long texts held back that naming them would not fit an address: the whole state.
    if (back !== undefined && back.length > COPY_BACK_MOST) return fetchState(true);
    const asked = new URLSearchParams({ opFormat: String(FORMATS.op), since: cursorAt(kept.through), doc: String(kept.doc), sight: kept.sight, held: kept.held, ...(back !== undefined ? { back } : {}), ...(kept.last ? { last: kept.last } : {}) });
    const reached = await call(`${options.url}/graview/state?${asked}`, { headers });
    if (!reached.ok) throw new Error(((await reached.json().catch(() => ({}))) as { error?: string }).error ?? `The server refused (${reached.status})`);
    const answer = (await reached.json()) as RemoteState | DeltaAnswer;
    if (!("since" in answer) || !Array.isArray(answer.since)) {
      // Dropped: gone from the disk at once, and kept again from the whole state this answer brings.
      void keeping!.copies.write(keeping!.key, null).catch(() => {});
      return answer as RemoteState;
    }
    delta = answer;
    return { ...answer, ...kept.state, version: answer.version } as RemoteState;
  };
  const state = options.state ?? (await openState());
  // A polling client has its first answer; a live one is connecting until its socket is welcomed.
  if (!live) status = "online";
  // Opened during a hold — or on a new declaration after one ended: known from the first answer (FR-66).
  holding = typeof state.held === "string" && state.held.length > 0 ? state.held : undefined;
  tellHeld();
  const enabledModules = state.enabledModules ?? options.enabledModules;

  // The app as the host judges it (`localApp`), so the browser refuses only what the server would.
  const app = (options.localApp ? options.localApp(options.app as unknown as GraviewApp<AnySchema>) : options.app) as unknown as GraviewApp<S>;
  const store = new Store<S>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    invariants: app.invariants ?? [],
    // Whose page this is: what it offers and judges is that seat's, never a host's.
    ...(options.principal ? { principal: options.principal } : {}),
    // A link to a record the app's host keeps is judged by the server, which asks the host as this seat (Graview HQ feature:f-host-backed-kinds).
    hostLinksJudgedByServer: true,
    ...(app.policy ? { policy: app.policy } : {}), ...(app.publishing ? { publishing: app.publishing } : {}), ...(app.tidying ? { tidying: app.tidying } : {}),
    ...(app.modules ? { modules: app.modules } : {}),
    ...(enabledModules ? { enabledModules } : {}),
    // Chat as the server has it (Graview HQ feature:f-host-turns-chat-off): off there, off here, so the page offers nothing the server refuses.
    ...(state.chat === false ? { chat: false } : {}),
    // The host's rooms as the server has them (Graview HQ feature:f-talk-to-the-app): the same message kind, acts and sights here.
    ...(state.talk ? { talk: state.talk } : {}),
    ...(app.intelligence ? { intelligence: app.intelligence } : {}),
    // The app's day, as the server's store reads it (Roadmap f-app-time-zone): the browser and the server agree on today().
    ...(app.brand?.timeZone ? { timeZone: app.brand.timeZone } : {}),
    /*
     * The snapshot AND the log: the snapshot is the graph, the log is the
     * history that led to it. Folding the log alone would lose whatever the
     * server was seeded with, which was never an operation.
     */
    snapshot: state.snapshot,
    // Long text the host sent as its first words: held back until it is fetched (`fillDeferred`).
    ...(state.deferred ? { deferred: state.deferred } : {}),
    log: state.log,
    // A compacted server hands over its tail: this log begins where that one does (FR-23).
    ...(state.horizon !== undefined ? { horizon: state.horizon } : {}),
    /*
     * IDS THIS CLIENT CANNOT SHARE WITH ANYBODY.
     *
     * A store's default id is a monotonic counter, which is exactly right
     * for a test and exactly wrong for a second writer: two stores both
     * start at one, so this browser's first optimistic op and the server's
     * first op are both `op1` — and `receive` then drops the server's as
     * one it already had. The change silently never arrived, on whichever
     * browser happened to have acted once.
     *
     * The ops this store mints are PROVISIONAL anyway: the server's own is
     * what stays. Prefixing them says so, and makes the collision
     * impossible rather than unlikely.
     */
    ids: localIds(),
    // The page acts as its own seat: the ids it mints carry the mark its host keeps for that seat, so they are the ones made there.
    ...(state.mark !== undefined ? { seatMarks: () => state.mark } : {}),
    ...(options.storeOptions ?? {}),
  });
  // Made from what its seat is served: never read as the host's own store, whoever it was given; told the four as its server says (`offersTouches`), and which records are its own where it says (`servedOwn`).
  markServed(store, state.toldTouches, state.own, state.leftOut === true, state.heldRoles);
  /*
   * What the host served this seat is what it may see: a sight that hides a
   * field was judged there (Roadmap f-field-sight). THIS store shows what it
   * holds — never another the same page holds whole, which still fails
   * closed unless field sight is loaded.
   */
  FIELD_SIGHT.served.add(store);
  // What somebody could not do goes to the host's door: never a visitor's (a form's answer), never where the host turned it off.
  // Posted and never awaited, the author the session's; a host that keeps none (410), or a server before the door (404), is not asked again.
  let frictionKept = options.friction !== false && options.principal?.kind !== "visitor";
  if (frictionKept)
    attachFriction(store, (event) => {
      if (frictionKept) void call(`${options.url}${FRICTION_PATH}`, { method: "POST", headers, body: JSON.stringify({ event }) }).then((answer) => void (frictionKept = answer.status !== 404 && answer.status !== 410), () => {});
    });
  // The day turning judges the rules that read the clock again, as the browser reads it (FR-176).
  const stopDays = tickEachDay(store);
  // A sight that reads the clock takes a record off this page as it flips, before the host's reset arrives (Graview HQ feature:f-sights-say-a-control-plane).
  const stopSights = tickEachSightFlip(store);
  const stopTicking = () => {
    stopDays();
    stopSights();
  };

  let seen = state.log.at(-1)?.seq ?? (state.horizon ?? 0) - 1;
  /** The key of what this seat was last judged under, as the server said it: said back in every hello, and kept beside the copy. */
  let sight = typeof state.sight === "string" ? state.sight : undefined;
  /** Every field's revision as the server's ops this client has say it (FR-05). */
  let revisions = FieldRevisions.of(state.log, { horizon: state.horizon ?? 0 });

  /*
   * PRESENCE, beside the log and never in it. `mine` is the last word this
   * browser said about itself; it goes out with every poll (or down the
   * socket) while it stands, and what comes back is folded into `known` for
   * whoever is listening.
   */
  let mine: Presence | null = null;
  /** The key the server holds this client under, as its welcome or its last `here` said (FR-47). */
  let self: string | undefined;
  let known = new Map<string, Presence>();
  const whoListeners = wiring.who;
  /** Set when a list of who is here arrives; read when a dropped socket's held presences lapse. */
  let heardWho = false;
  const heard = (who: readonly Presence[]) => {
    if (retiring) return;
    heardWho = true;
    const next = foldPresence(new Map(), who, Date.now(), REMOTE_PRESENCE_TTL_MS, mine?.participant);
    // Never yourself, under the key you made or the one the server built for you.
    if (self !== undefined) next.delete(self);
    let changed = next.size !== known.size;
    if (!changed) for (const [participant, presence] of next) if (!samePresence(presence, known.get(participant))) changed = true;
    known = next;
    if (!changed) return;
    for (const listener of [...whoListeners]) listener([...known.values()]);
  };

  /*
   * THE LOG READS `[confirmed…, pending…]`. `pending` is this browser's own
   * batches, applied here and not yet answered, oldest first. Whatever
   * arrives from the server lands UNDER them by `store.rebase`: the pending
   * tail is rolled back, the server's ops land in its order, and the
   * pending calls are applied again on top, heard as one change. A batch
   * the server has answered or refused is dropped, so its provisional op
   * never sits in the log beside the server's op for the same press.
   *
   * `provisional` is every batch whose provisional ops may still be in the
   * log: a batch is dropped once, and only while it is, because a
   * client's batch id is the one the server's op lands in too, and
   * dropping it again would cut the server's op.
   */
  const pending: string[] = [];
  const provisional = new Set<string>();
  const settle = (batch: string) => {
    const at = pending.indexOf(batch);
    if (at >= 0) pending.splice(at, 1);
  };
  /** Socket calls not yet answered, by cid: what was sent, and how to tell the sender. */
  const waiting = new Map<string, { message: LiveClientMessage; mine?: string; resolve(answer: { ops: readonly Operation[]; batch?: string }): void; reject(error: unknown): void }>();
  /** Tells whoever sent a batch the server has now answered, with the ops it landed as. */
  const tellAnswered = (batch: string, ops: readonly Operation[]) => {
    const answered = waiting.get(batch);
    if (!answered) return;
    waiting.delete(batch);
    answered.resolve({ ops: ops.filter((op) => op.batch === batch), batch });
  };
  /** Set while the client takes the server's whole state; what arrives meanwhile waits for it, in order. */
  let resyncing: Promise<void> | undefined;
  let meanwhile: { readonly ops: readonly Operation[]; readonly drop: readonly string[] }[] = [];
  const land = (ops: readonly Operation[], drop: readonly string[] = []): readonly Operation[] => {
    if (ops.length === 0 && drop.length === 0) return [];
    if (resyncing) {
      meanwhile.push({ ops, drop });
      return [];
    }
    /*
     * NEVER NUMBERED OUT OF THE SERVER'S ORDER (FR-53). `rebase` lands each
     * op at the end of this log, so ops that begin past the next seq this
     * client has would be numbered as if the ones between never happened.
     * They begin there when the server compacted past where this client
     * left off: `/graview/since` and the welcome begin at the horizon, and
     * the ops between are in no answer. The client takes the state instead.
     */
    const first = Math.min(...ops.filter((op) => op.seq > seen).map((op) => op.seq));
    if (Number.isFinite(first) && first > seen + 1) {
      meanwhile.push({ ops, drop });
      resync();
      return [];
    }
    /*
     * A client names the batch its call lands in (FR-49), so an op of the
     * server's in one of its pending batches IS that batch's answer —
     * pushed, polled, or caught up on after a reconnect, before its answer arrived.
     */
    const echoed = pending.filter((batch) => ops.some((op) => op.batch === batch));
    const dropping = [...new Set([...drop, ...echoed])].filter((batch) => provisional.has(batch));
    let landed: readonly Operation[];
    const under = pending.filter((batch) => !echoed.includes(batch));
    try {
      landed = store.rebase({ confirmed: ops, pending: under, drop: dropping }).confirmed;
    } catch (error) {
      // An op of the server's that does not fit here: this copy drifted, and is as it was. The server's state is the truth.
      if (!(error instanceof ReceiveError)) throw error;
      meanwhile.push({ ops, drop });
      resync();
      return [];
    }
    for (const batch of echoed) settle(batch);
    if (ops.some((op) => op.seq > seen) && under.some((batch) => !dropping.includes(batch))) tally.rebases++;
    if (ops.length > 0) {
      seen = Math.max(seen, ...ops.map((op) => op.seq));
      revisions.note(ops);
      caughtUp();
      keepCopy();
    }
    for (const batch of dropping) provisional.delete(batch);
    for (const batch of echoed) tellAnswered(batch, ops);
    // Typed elsewhere into text still held back here: the splice left the preview, and the whole text is fetched again now.
    const stale = ops.flatMap((op) => op.primitives.flatMap((one) => (one.op === "splice-text" && store.isDeferred(one.id, one.field) ? [one.id] : [])));
    if (stale.length > 0) void fillDeferred([...new Set(stale)]);
    /*
     * A STOP LIFTED, on this page or another, as ops: what the host said of the
     * stops this log does not hold no longer stands, so it is asked again. An
     * undo of an op this log does not hold may be one, while it says any.
     */
    const lifted = ops.some((op) => op.lineage?.liftedStop === true || (op.undoes !== undefined && (store.log.get(op.undoes)?.lineage?.stopsKind === true || (store.log.get(op.undoes) === undefined && (store.stopsServed?.stops.length ?? 0) > 0))));
    if (lifted) resync();
    return landed;
  };

  /*
   * THE SERVER'S WHOLE STATE, ADOPTED (FR-53): fetched, taken as this
   * store's graph and log by `store.adopt`, and this client's unanswered
   * batches applied again on top. A batch the state already holds (a live
   * client's, landed before its ack came) is answered, not applied twice.
   * What arrived while the state was on its way lands after it; whatever
   * the state already holds is skipped. A state that cannot be fetched
   * leaves the client as it was, and the next answer that cannot land asks
   * again.
   */
  /** What the host says of the stops this page's log does not hold: for its tray, its bell and its way back. */
  const hearStops = (said: Pick<RemoteState, "stops" | "stoppedKinds" | "toldTouches" | "own" | "leftOut" | "heldRoles">): void => {
    if (typeof said.toldTouches === "boolean") markServed(store, said.toldTouches, said.own, said.leftOut === true, said.heldRoles);
    const stops = said.stops ?? [];
    const kinds = said.stoppedKinds ?? [];
    if (stops.length === 0 && kinds.length === 0 && !store.stopsServed) return;
    store.stopsServed = stops.length > 0 || kinds.length > 0 ? { stops, kinds } : undefined as never;
    store.notify(EMPTY_DIFF as never, []);
  };
  if (state.stops || state.stoppedKinds) store.stopsServed = { stops: state.stops ?? [], kinds: state.stoppedKinds ?? [] };
  const resync = (): void => {
    if (resyncing) return;
    // What an earlier state offered and was never answered stands in the way of no conflict from here on.
    offeredYours.clear();
    resyncing = track(
      fetchState()
        .then((next) => {
          // A state on another declaration is not this store's to adopt: the client opens on it instead (FR-43).
          if (moved(next)) {
            meanwhile = [];
            return;
          }
          hearStops(next);
          heardSight(next.sight);
          const held = new Set(next.log.map((op) => op.batch));
          const answered = pending.filter((batch) => held.has(batch));
          for (const batch of answered) settle(batch);
          const adopted = store.adopt({
            snapshot: next.snapshot as never,
            ...(next.deferred ? { deferred: next.deferred } : {}),
            log: next.log,
            ...(next.horizon !== undefined ? { horizon: next.horizon } : {}),
            pending: [...pending],
            drop: [...provisional].filter((batch) => !pending.includes(batch)),
          });
          // Typing that could not be placed for sure in what the state holds: said, not lost (Graview HQ feature:f-typing-carried-over-a-compacted-log).
          tellUnplaced(adopted.refused);
          // The only provisional ops in the log now are the ones applied again.
          provisional.clear();
          for (const op of adopted.pending) provisional.add(op.batch);
          seen = next.log.at(-1)?.seq ?? (next.horizon ?? 0) - 1;
          revisions = FieldRevisions.of(next.log, { horizon: next.horizon ?? 0 });
          tally.resyncs++;
          caughtUp();
          // What the state sent as previews again is fetched again, once fetching has begun.
          if (fillBegun && store.deferredIds().length > 0) void fillDeferred();
          keepCopy();
          for (const batch of answered) tellAnswered(batch, next.log);
        })
        .then(
          () => {
            resyncing = undefined;
            const later = meanwhile;
            meanwhile = [];
            for (const { ops, drop } of later) land(ops, drop);
          },
          () => {
            // Not reached, or not adopted: as it was. What waited comes again from `seen`.
            resyncing = undefined;
            meanwhile = [];
          },
        ),
    );
  };

  /*
   * EVERY ANSWER A POLL READS SAYS WHICH DECLARATION AND WHICH BUILD
   * (FR-43, FR-44). One on another declaration is not landed here: the
   * client opens on the new one, exactly as a socket's `declaration` makes
   * it, and its calls on the way go with it.
   */
  const moved = (answer: { readonly version?: unknown; readonly build?: unknown; readonly held?: unknown }): boolean => {
    if (typeof answer.build === "string") noticeBuild(answer.build);
    // Whether the host holds the app, said on every answer that says the version (FR-66).
    if (typeof answer.version === "number") hearHeld(answer.held);
    if (typeof answer.version !== "number" || answer.version === state.version) return false;
    void declarationChanged(answer.version);
    return true;
  };

  const since = async (seq: number): Promise<Operation[]> => {
    const response = await reach(`${options.url}/graview/since?seq=${cursorAt(seq)}&opFormat=${FORMATS.op}`, { headers });
    const answer = (await response.json()) as { ops?: Operation[]; version?: number; build?: string; reset?: boolean; stops?: RemoteState["stops"]; stoppedKinds?: RemoteState["stoppedKinds"]; toldTouches?: boolean; own?: readonly string[]; heldRoles?: readonly ServedHeld[]; leftOut?: true };
    if (moved(answer)) return [];
    // Said on an answer that brings ops: one with none says nothing of stops, and what was said stands.
    if ((answer.ops?.length ?? 0) > 0) hearStops(answer);
    else if (typeof answer.toldTouches === "boolean") markServed(store, answer.toldTouches, undefined, answer.leftOut === true);
    // The ops cannot catch this client up (behind the horizon, or past where its seat is now served): it takes the state.
    if (answer.reset === true) {
      resync();
      return [];
    }
    return answer.ops ?? [];
  };

  /** Asks for what is new, and waits for a resync the answer started, so the store is the server's when it returns. */
  const pull = async (): Promise<readonly Operation[]> => {
    const landed = await pulled();
    if (resyncing) await resyncing;
    return landed;
  };
  const pulled = async (): Promise<readonly Operation[]> => {
    // Presence rides the poll only while somebody is looking (FR-49).
    if (mine && !socketReady() && visible()) {
      // The op format it reads, as `/graview/since` says it: the ops since ride the answer (FR-210).
      const response = await reach(`${options.url}/graview/here?opFormat=${FORMATS.op}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ presence: mine, seq: cursorAt(seen) }),
      });
      const answer = (await response.json()) as { who: Presence[]; ops?: Operation[]; participant?: string; version?: number; build?: string };
      if (moved(answer)) return [];
      if (typeof answer.participant === "string") self = answer.participant;
      heard(answer.who ?? []);
      return land(answer.ops ?? []);
    }
    return land(await since(seen));
  };

  /** The server's batch for each provisional one this browser minted, so an undo names what the server has. */
  const batches = new Map<string, string>();
  /** Each provisional batch's post, so an undo of it waits until the server has named it. */
  const answers = new Map<string, Promise<unknown>>();
  /** Provisional batches let go of without ever being sent — a run of typing that came to change nothing — so an undo of one is let go of too. */
  const letGo = new Set<string>();
  /** Typing batches sent and not yet answered: what the server says of one decides it, not this page. */
  const transmitted = new Set<string>();
  /** A run on its way that the whole state left unplaced here: what this page showed, for the conflict the server's answer may raise. */
  const unplaced = new Map<string, { readonly node: string; readonly field: string; readonly yours: unknown; readonly later?: () => void }>();
  /** A typed field's conflict told and not yet chosen: the text it offers as yours, so the same text is not offered twice. */
  const offeredYours = new Map<string, unknown>();
  /** Runs the whole state left unplaced and said: nothing of them is in the log, so a reload or a new declaration carries none of them. */
  const leftUnplaced = new Set<string>();
  const fieldKey = (node: string, field: string) => `${node}\u0000${field}`;
  /** What each provisional batch asked for, so a conflict's `useMine` can ask again. */
  const asked = new Map<string, { calls: readonly MutationCall[]; intent?: string; via?: Via; lineage?: Lineage }>();
  /** Every post not yet answered, so `settled` can wait for the verdicts. */
  const inFlight = new Set<Promise<unknown>>();
  const track = <T>(promise: Promise<T>): Promise<T> => {
    inFlight.add(promise);
    void promise.finally(() => inFlight.delete(promise)).catch(() => {});
    return promise;
  };

  /** `via` is what the call was applied with — a guest view's `view:<name>` — sent as a claim the host may judge (FR-52). */
  type Body = { calls?: readonly MutationCall[]; undo?: readonly string[]; intent?: string; batch?: string; base?: readonly FieldRevision[]; via?: string; lineage?: Lineage };

  /*
   * `mine` names the provisional batch this post answers, when the call was
   * applied here first: the server's op lands and the provisional one is
   * dropped, in one rebase. `send` never applies first, so its answer
   * lands under whatever is pending.
   */
  /*
   * ONE POST AT A TIME, IN THE ORDER THE CHANGES WERE MADE. The server
   * judges them in the order they reach it, and a post that has to wait —
   * the host is busy (FR-45), or the server cannot be reached (FR-49) —
   * must not be overtaken by one made after it. So a post waits in its
   * turn and goes again from there, and the posts behind it wait for it.
   */
  let lane: Promise<unknown> = Promise.resolve();
  /** How many times in a row the host said it takes no changes for a while: the backoff's attempt. */
  let unavailableTries = 0;
  const post = (body: Body, mine?: string): Promise<{ ops: readonly Operation[]; batch?: string }> => {
    const turn = lane.then(() => posted(body, mine));
    lane = turn.catch(() => {});
    return turn;
  };
  /** Resolves once the server is reached again (FR-49); rejects if the client closes first. */
  const backOnline = (): Promise<void> => new Promise((again, give) => held.push({ again, give }));
  const posted = async (body: Body, mine?: string): Promise<{ ops: readonly Operation[]; batch?: string }> => {
    type Answer = { ops?: Operation[]; batch?: string; error?: string; conflict?: boolean; conflicts?: FieldConflict[]; reason?: RemoteRefusal["reason"]; wouldNeed?: string[]; retryAfter?: number; version?: number; build?: string; held?: string };
    let response: Response;
    let answer: Answer;
    for (;;) {
      try {
        response = await reach(`${options.url}/graview/ops`, {
          method: "POST",
          headers,
          // The op format its answer is read in (0.1.43): a field a server before it ignores.
          body: JSON.stringify({ ...body, opFormat: FORMATS.op }),
        });
      } catch (error) {
        /*
         * NOT REFUSED, NOT REACHED (FR-49). A call the server never heard is
         * not taken back as if it had been refused: it stays shown, counts as
         * pending, and goes again — down the socket or over HTTP, whichever is
         * up — the moment the server is reached again. Posts batch-named, so
         * one the server did hear is answered with the ops it made.
         */
        if (!(error instanceof Unreached) || closed) throw error;
        await backOnline();
        if (socketReady()) return viaSocket(body, mine);
        continue;
      }
      answer = (await response.json().catch(() => ({}))) as Answer;
      /*
       * HELD (FR-66): the host takes no changes for now and said why. The
       * change waits on the hold, not the network — kept, never backed off
       * — and goes again on release, which a poll or the socket hears. A
       * client that hears neither (no poll, no socket) asks again after a
       * backoff, as it would have.
       */
      if (response.status === 503 && answer.reason === "unavailable" && typeof answer.held === "string" && !closed) {
        // Answered on another declaration: carried with the rest, below.
        if (typeof answer.version === "number" ? moved(answer) : (hearHeld(answer.held), false)) break;
        if (holding !== undefined && (every > 0 || live)) {
          await new Promise<void>((again) => onRelease.push(again));
          if (closed) throw new Superseded("The client closed.");
          if (socketReady()) return viaSocket(body, mine);
          continue;
        }
      }
      /*
       * ONE WAY TO WAIT, IN THE POST LANE. Not for a while (FR-46): a 503
       * whose reason is `unavailable` — the host takes no changes now and
       * cannot say how long — waits a backoff, as a reconnect would. Busy
       * (FR-45): a 429 waits what it asks, `Retry-After` read in seconds and
       * a JSON `retryAfter` in milliseconds (`retryAfterMs`). Either way the
       * change stays shown and pending, refused by nobody, and goes again.
       */
      let wait: number;
      if (response.status === 503 && answer.reason === "unavailable" && !closed) wait = backoffFor(options.backoff, unavailableTries++);
      else {
        unavailableTries = 0;
        if (response.status !== 429 || closed) break;
        wait = retryAfterMs(response.headers.get("retry-after"), answer.retryAfter);
      }
      await new Promise((later) => setTimeout(later, wait));
      if (socketReady()) return viaSocket(body, mine);
    }
    /*
     * Answered on another declaration, or after this store was let go: the
     * call goes with the rest to the store on the new one, under its batch,
     * where the server answers it once (FR-43).
     */
    if (retiring || moved(answer)) throw new Superseded("The app was changed.");
    if (!response.ok) {
      // The policy's own sentence, carried across the wire unchanged: a
      // refusal a person can read is the whole point of having one.
      const sentence = answer.error ?? `The server refused (${response.status})`;
      if (answer.conflict) throw new StaleWrite(sentence, answer.conflicts ?? []);
      throw new RemoteRefusedError({
        reason: answer.reason ?? REASON_BY_STATUS[response.status] ?? "invalid",
        sentence,
        ...(answer.wouldNeed?.length ? { wouldNeed: answer.wouldNeed } : {}),
      });
    }
    let ops: readonly Operation[] = answer.ops ?? [];
    /*
     * ONE OP NEVER JUMPS ANOTHER. Somebody else's op may have landed on the
     * server between this client's last look and its call: the answer's
     * ops then start past the next seq this client has, and taking them in
     * as they are would number them out of the server's order — and the
     * next poll, asking from past them, would never bring the one between.
     * So the gap is asked for first, and lands with them.
     */
    const first = ops[0]?.seq;
    if (first !== undefined && first > seen + 1) ops = await since(seen);
    if (mine !== undefined) {
      if (answer.batch) batches.set(mine, answer.batch);
      settle(mine);
    }
    land(ops, mine !== undefined ? [mine] : []);
    return { ops: answer.ops ?? [], ...(answer.batch ? { batch: answer.batch } : {}) };
  };

  /* ── THE SOCKET (FR-05) ─────────────────────────────────────────────── */

  let socket: LiveSocketLike | undefined;
  /** Set once the server has said welcome on the socket now open. */
  let welcomed = false;
  let closed = false;
  let attempts = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let counter = 0;
  let saidAt = 0;
  let said: Presence | null = null;
  let opened: () => void = () => {};
  const openedLive = new Promise<void>((done) => {
    opened = done;
  });
  const socketReady = (): boolean => live && welcomed && socket?.readyState === OPEN;
  const say = (message: LiveClientMessage): boolean => {
    if (!socketReady()) return false;
    try {
      socket!.send(JSON.stringify(message));
      return true;
    } catch {
      return false;
    }
  };
  const sayWhere = (force = false) => {
    if (!mine || !socketReady() || !visible()) return;
    // Unchanged: said again only on a heartbeat the host opted into. The server holds it while the socket is open.
    if (!force && said && samePresence(mine, said) && (presenceEveryMs === undefined || Date.now() - saidAt < presenceEveryMs)) return;
    if (say({ t: "here", presence: mine })) {
      said = mine;
      saidAt = Date.now();
    }
  };

  /*
   * CALLS THE HOST ASKED TO WAIT (FR-45), by cid. They stay shown and
   * pending, and go again together once the wait is over, in the order
   * they were made; a call made meanwhile joins them rather than going
   * ahead of them.
   */
  const busy = new Set<string>();
  let busyTimer: ReturnType<typeof setTimeout> | undefined;
  const sendBusy = () => {
    busyTimer = undefined;
    // Held (FR-66): nothing goes until the host takes changes again; release sends them.
    if (holding !== undefined) return;
    const again = [...waiting.entries()].filter(([cid]) => busy.has(cid));
    busy.clear();
    for (const [, waiter] of again) say(waiter.message);
  };
  const hold = (cid: string, retryAfter: number) => {
    if (!waiting.has(cid)) return;
    busy.add(cid);
    if (busyTimer) clearTimeout(busyTimer);
    busyTimer = setTimeout(sendBusy, Math.max(0, retryAfter));
  };

  /** A call kept while the app is held (FR-66): with the rest, in order, sent on release and not before. */
  const park = (cid: string) => {
    if (waiting.has(cid)) busy.add(cid);
  };

  /** A call down the socket; its answer lands when it comes, in the order the server said it. */
  const viaSocket = (body: Body, mine?: string): Promise<{ ops: readonly Operation[]; batch?: string }> =>
    new Promise((resolve, reject) => {
      const cid = mine ?? `send-${++counter}`;
      const message: LiveClientMessage = body.undo
        ? { t: "undo", cid, batches: body.undo, ...(body.intent ? { intent: body.intent } : {}), ...(body.batch ? { batch: body.batch } : {}), ...(body.via ? { via: body.via } : {}), ...lined(body) }
        : {
            t: "call",
            cid,
            calls: body.calls ?? [],
            ...(body.intent ? { intent: body.intent } : {}),
            ...(body.batch ? { batch: body.batch } : {}),
            ...(body.base?.length ? { base: body.base } : {}),
            ...(body.via ? { via: body.via } : {}),
            ...lined(body),
          };
      waiting.set(cid, { message, ...(mine !== undefined ? { mine } : {}), resolve, reject });
      // Behind calls the host asked to wait, or while the app is held (FR-66): it goes with them.
      if (busy.size > 0 || holding !== undefined) {
        busy.add(cid);
        return;
      }
      // Not open: it goes when the socket is back, after the welcome has caught this client up.
      say(message);
    });

  /** Down the socket when it is up, over HTTP when it is not. */
  const transmit = (body: Body, mine?: string) => (socketReady() ? viaSocket(body, mine) : post(body, mine));

  const hear = (message: LiveServerMessage) => {
    switch (message.t) {
      case "welcome": {
        hearStops(message);
        noticeBuild(message.build);
        // Back on a server whose declaration moved while this socket was away (FR-43): its ops are not this store's to fold.
        if (typeof message.version === "number" && message.version !== state.version) {
          void declarationChanged(message.version);
          return;
        }
        welcomed = true;
        attempts = 0;
        heardSight(message.sight);
        if (typeof message.participant === "string") self = message.participant;
        // Held, or not, as of this welcome: a hold released while this socket was away ends here (FR-66).
        hearHeld(message.held);
        // The whole state in place of the ops: this client is behind the horizon, or holds what its seat is no longer served. It takes the state.
        if (message.state) resync();
        else land(message.ops ?? []);
        // Whatever was sent and never answered goes again: the server answers a batch it already has with its ops.
        busy.clear();
        if (busyTimer) clearTimeout(busyTimer);
        busyTimer = undefined;
        // Unless the app is held: then they wait for its release (FR-66).
        if (holding !== undefined) for (const cid of waiting.keys()) busy.add(cid);
        else for (const waiter of waiting.values()) say(waiter.message);
        sayWhere(true);
        // And what could not reach the server at all goes after it.
        become("online");
        opened();
        return;
      }
      case "ops":
        if (typeof message.toldTouches === "boolean") markServed(store, message.toldTouches, message.own, message.leftOut === true, message.heldRoles);
        land(message.ops ?? []);
        return;
      case "ack": {
        const waiter = waiting.get(message.cid);
        if (!waiter) {
          land(message.ops ?? []);
          return;
        }
        waiting.delete(message.cid);
        unavailableTries = 0;
        if (waiter.mine !== undefined) {
          batches.set(waiter.mine, message.batch);
          settle(waiter.mine);
        }
        land(message.ops ?? [], waiter.mine !== undefined ? [waiter.mine] : []);
        waiter.resolve({ ops: message.ops ?? [], batch: message.batch });
        return;
      }
      case "refused":
      case "conflict": {
        const waiter = waiting.get(message.cid);
        if (!waiter) return;
        // Not for a while, and not final (FR-46): kept, and sent again after a backoff, with every call made behind it.
        if (message.t === "refused" && message.reason === "unavailable") {
          // Held (FR-66): it waits on the hold, not a backoff, and goes on release.
          if (holding !== undefined) park(message.cid);
          else hold(message.cid, backoffFor(options.backoff, unavailableTries++));
          return;
        }
        waiting.delete(message.cid);
        waiter.reject(
          message.t === "conflict"
            ? new StaleWrite(message.sentence, message.conflicts ?? [])
            : new RemoteRefusedError({
                // A server before FR-46 says no reason.
                reason: message.reason ?? "invalid",
                sentence: message.sentence,
                ...(message.wouldNeed?.length ? { wouldNeed: [...message.wouldNeed] } : {}),
              }),
        );
        return;
      }
      case "busy":
        // Not now, and not refused (FR-45): kept, and sent again after the wait.
        if (typeof message.cid === "string") hold(message.cid, typeof message.retryAfter === "number" ? message.retryAfter : 1000);
        return;
      case "presence":
        heard(message.who ?? []);
        return;
      case "held":
        hearHeld(message.sentence);
        return;
      case "host":
        heardFromHost(message);
        return;
      case "declaration":
        if (typeof message.version === "number" && message.version !== state.version) void declarationChanged(message.version);
        return;
      case "reload":
        reloadOntoNewer(typeof message.reason === "string" ? message.reason : "This app was updated.");
        return;
      case "error":
        // The host lost who this socket is: a new socket's upgrade tells it again, and what was not answered is sent again there.
        if (message.reopen === true && socket) {
          const was = socket;
          dropped(was);
          try {
            was.close(1000, "Opening again.");
          } catch {
            // Already closing.
          }
        }
        return;
      default:
        return;
    }
  };

  /* ── SKEW AND CHANGE (FR-43, FR-44) ─────────────────────────────────── */

  /** Set once this store has been let go of, for a new declaration or a reload: it acts on nothing more. */
  let retiring = false;
  const declarationListeners = wiring.declarations;
  const buildListeners = wiring.builds;
  const noticeBuild = (build: string | undefined) => {
    if (retiring || wiring.otherBuild !== undefined || !options.build || typeof build !== "string" || build.length === 0 || build === options.build) return;
    wiring.otherBuild = build;
    for (const listener of [...buildListeners]) listener(build);
  };

  /** Every call this client applied that the server has not answered, oldest first; and how many undos are. */
  const unanswered = (): { carried: Carried[]; undos: number } => {
    const carried: Carried[] = [];
    let undos = 0;
    for (const batch of pending) {
      // Said already as a conflict, and nothing of it is in the log: not carried, nor counted as an undo.
      if (leftUnplaced.has(batch) && !store.log.all().some((op) => op.batch === batch)) continue;
      const made = asked.get(batch);
      if (made) carried.push({ calls: made.calls, ...(made.intent ? { intent: made.intent } : {}), ...(made.via ? { via: made.via } : {}), ...lined(made), batch });
      else undos++;
    }
    return { carried, undos };
  };
  const undosSaid = (undos: number, why: string) =>
    `${why} while ${undos === 1 ? "an undo of yours was" : "undos of yours were"} on the way; ${undos === 1 ? "it was" : "they were"} not made.`;

  /** Lets this store go: what it waits for is let go too, never said to be refused, and its socket closes without a goodbye. */
  const retire = (why: string) => {
    retiring = true;
    // Where this page stands is the next store's to say now: closing this one later must not say it left.
    mine = null;
    const superseded = new Superseded(why);
    for (const waiter of waiting.values()) waiter.reject(superseded);
    waiting.clear();
    if (timer) clearInterval(timer);
    closed = true;
    if (retry) clearTimeout(retry);
    if (busyTimer) clearTimeout(busyTimer);
    if (lapse) clearTimeout(lapse);
    // A post waiting for the server to be reached again goes with the rest instead.
    for (const waiting of held.splice(0)) waiting.give(superseded);
    // So does one waiting on a hold: it wakes, finds the store let go, and is carried (FR-66).
    for (const again of onRelease.splice(0)) again();
    const was = socket;
    socket = undefined;
    welcomed = false;
    try {
      was?.close(1000, why);
    } catch {
      // Already gone.
    }
    opened();
  };

  /*
   * THE DECLARATION CHANGED (FR-43). The host's `resolveApp` names the app
   * at the server's version; a remote store is opened on it — the
   * server's migrated state — and handed to `onDeclaration`, with every
   * call this one had on the way offered again there under the batch it
   * was sent in, so one the server already made is not made twice.
   */
  async function declarationChanged(version: number): Promise<void> {
    if (retiring) return;
    if (!options.resolveApp) {
      reloadOntoNewer(`This app was changed on its server (version ${version}); reload the page to carry on.`);
      return;
    }
    const { carried, undos } = unanswered();
    const resolveApp = options.resolveApp;
    const standing = mine;
    retire("The app was changed.");
    try {
      const resolved = await resolveApp(version);
      // The host's wiring goes with it: its listeners, the counters, the build it was told of.
      const { state: _handed, ...asked } = options as unknown as RemoteOptions<AnySchema>;
      const next = await opening({ ...asked, app: resolved }, carried, "The app was changed while your changes were on the way.", wiring);
      if (standing) next.remote.presence.here(standing);
      for (const listener of [...declarationListeners]) listener(next.remote, version);
      const said = [...(undos > 0 ? [refused(undosSaid(undos, "The app was changed"))] : []), ...next.unheard()];
      for (const refusal of said) for (const told of refusals) told(refusal.sentence, refusal);
    } catch (error) {
      const sentence = `The app was changed, but the new version could not be opened: ${error instanceof Error ? error.message : String(error)}`;
      for (const told of refusals) told(sentence, refused(sentence));
    }
  }

  /*
   * THE SERVER NO LONGER SERVES THIS PAGE'S PROTOCOL (FR-44). Every call
   * not yet answered is kept in `carry`, the page reloads, and the next
   * `openRemote` with the same key offers them again. Without `carry`
   * they are refused in words first, so nobody believes they were made.
   */
  function reloadOntoNewer(reason: string): void {
    if (retiring) return;
    const { carried, undos } = unanswered();
    retire(reason);
    let kept = false;
    if (options.carry && carried.length > 0) {
      try {
        options.carry.storage.setItem(options.carry.key, JSON.stringify(carried));
        kept = true;
      } catch {
        // Storage full or refused: the reload still happens, and the calls are said lost below.
      }
    }
    const said: string[] = [];
    if (!kept && carried.length > 0) {
      said.push(`${reason} ${carried.length === 1 ? "A change of yours was" : `${carried.length} changes of yours were`} not sent; make ${carried.length === 1 ? "it" : "them"} again after the page reloads.`);
    }
    if (undos > 0) said.push(undosSaid(undos, "This app was updated"));
    for (const sentence of said) for (const told of refusals) told(sentence, refused(sentence));
    (options.reloadPage ?? pageReload)();
  }

  const connect = () => {
    if (closed || !live) return;
    const url = `${options.url.replace(/^http/, "ws").replace(/\/$/, "")}${LIVE_PATH}`;
    const { "content-type": _json, ...carried } = headers;
    let made: LiveSocketLike;
    try {
      made = options.socket ? options.socket(url, carried, [LIVE_SUBPROTOCOL]) : platformSocket(url, carried);
    } catch {
      return reconnect();
    }
    socket = made;
    welcomed = false;
    made.onopen = () => {
      if (socket !== made) return;
      // From the last op this client has: the welcome brings exactly the ones after it.
      // Which codec, which protocol and which build this page speaks (FR-44).
      made.send(JSON.stringify({ t: "hello", seq: cursorAt(seen), ...(sight !== undefined ? { sight } : {}), ...(sight !== undefined && !resyncing ? heldNow() : {}), doc: state.version, protocol: WIRE_PROTOCOL, wire: LIVE_WIRE, opFormat: FORMATS.op, ...(options.build ? { build: options.build.slice(0, 64) } : {}), ...(options.hostProtocol !== undefined ? { hostProtocol: options.hostProtocol } : {}) } satisfies LiveClientMessage));
    };
    made.onmessage = (event) => {
      if (socket !== made) return;
      let message: LiveServerMessage;
      try {
        message = JSON.parse(String(event.data)) as LiveServerMessage;
      } catch {
        return;
      }
      hear(message);
    };
    made.onclose = () => dropped(made);
    made.onerror = () => {
      // The close follows; that is where reconnecting is decided.
    };
  };
  /*
   * WHAT A DROPPED SOCKET WAS TOLD STANDS NO LONGER ON THE SERVER'S WORD. A
   * presence held by somebody's socket stands while the server lists it,
   * and this client hears the server no longer. Unless a list comes within
   * `REMOTE_PRESENCE_TTL_MS` — a welcome after a reconnect, a poll — the
   * held ones are let go, as a word that old would be.
   */
  let lapse: ReturnType<typeof setTimeout> | undefined;
  const lapseHeld = () => {
    heardWho = false;
    if (lapse) clearTimeout(lapse);
    lapse = setTimeout(() => {
      lapse = undefined;
      if (heardWho || closed) return;
      const kept = new Map([...known].filter(([, presence]) => presence.held !== "socket"));
      if (kept.size === known.size) return;
      known = kept;
      for (const listener of whoListeners) listener([...known.values()]);
    }, REMOTE_PRESENCE_TTL_MS);
    (lapse as { unref?: () => void }).unref?.();
  };
  /** A socket gone — closed, or one the host no longer knows: forgotten, and another opened after a backoff. */
  /*
   * THE HOST'S RECORDS THIS PAGE'S SEAT WAS SERVED (Graview HQ
   * feature:f-host-backed-kinds), held beside the store's graph: every read
   * of a kind the app keeps in its host answers from them, and nothing is
   * saved. A socket that drops leaves them said as from before it.
   */
  const hostKinds = store.schema.definitions.flatMap((definition) => ((definition as { readonly host?: string }).host !== undefined ? [definition.kind as string] : []));
  function heardFromHost(part: Extract<LiveServerMessage, { t: "host" }>): void {
    if (hostKinds.length === 0 || typeof part.kind !== "string" || !Array.isArray(part.records)) return;
    const { t: _t, ...window } = part;
    holdHostRecords(store.graph, hostKinds).fold(window);
    store.reread();
  }
  function hostRecordsStale(): void {
    if (hostKinds.length === 0) return;
    holdHostRecords(store.graph, hostKinds).staleAll();
    store.reread();
  }

  function dropped(made: LiveSocketLike): void {
    if (socket !== made) return;
    const wasUp = welcomed;
    socket = undefined;
    welcomed = false;
    said = null;
    // A socket that never opened says nothing a poll does not; one that was up and dropped is the server gone.
    if (wasUp) {
      become("offline");
      lapseHeld();
      hostRecordsStale();
    }
    reconnect();
  }
  const reconnect = () => {
    if (closed) return;
    const wait = backoffFor(options.backoff, attempts);
    attempts++;
    retry = setTimeout(connect, wait);
  };

  /*
   * APPLIED HERE FIRST, DECIDED THERE.
   *
   * `store.apply` is synchronous — the scene, the strip and the routed face
   * all expect the graph to have moved by the time the press returns — and
   * the network is not. So the local store applies optimistically and the
   * server is told; what comes back is the SERVER's op, which is the one
   * that stays, with the id, author and sequence everybody else will see.
   *
   * And a refusal takes the optimism back. The alternative — leaving the
   * hopeful change on screen and logging the refusal to a console — is the
   * one behavior that would make this whole design a lie: the interface
   * would be showing a graph the server does not have.
   */
  const appliedAll = store.applyAll.bind(store);
  const undone = store.undo.bind(store);
  /*
   * A PREVIEW IS JUDGED AS ITS APPLY WOULD BE (FR-56): as whoever is at this
   * keyboard, by default, as `applyAll` below is. It goes nowhere — it is a
   * rehearsal on this browser's store, and nothing of it is kept or sent.
   */
  const previewedAll = store.previewAll.bind(store);
  store.previewAll = ((calls, previewOptions) =>
    previewedAll(calls, { ...(options.principal ? { author: options.principal } : {}), ...previewOptions })) as typeof store.previewAll;
  const refusals = wiring.refusals;
  /** What became of carried calls before anybody listened: told to the first listener (FR-43, FR-44). */
  let unheard: RemoteRefusal[] = [];
  /** A change of this client's that did not survive a new declaration or a reload: `invalid`, it no longer fits (FR-46). */
  const refused = (sentence: string): RemoteRefusal => ({ reason: "invalid", sentence });
  const conflictListeners = wiring.conflicts;
  /** Set while `useMine` sends a change again: it goes without the revisions it was refused for. */
  let overriding = false;
  /** `./remote-typing.js`, once a field has been typed into: what a whole write over typed text, and a run that conflicts, are read with. */
  let typingLoaded: typeof import("./remote-typing.js") | undefined;
  /*
   * A refusal takes the optimism back: the provisional batch is dropped
   * by a rebase, which rolls it back and applies whatever is still pending
   * again on top. Nothing is undone, so nothing is judged a second time
   * and nothing is added to the log: the press simply never happened here,
   * as it never happened there.
   */
  const takeBack = async (batch: string, error: unknown): Promise<void> => {
    // Let go of for a new declaration or a reload: carried, not refused (FR-43, FR-44).
    if (error instanceof Superseded || retiring) return;
    const refusal = error instanceof RemoteRefusedError ? error.refusal : refusalOf(error);
    const reason = refusal.sentence;
    // A run of typing that conflicts: what this page showed is "yours" (Roadmap f-collab-text).
    const kept = unplaced.get(batch);
    unplaced.delete(batch);
    const typed = error instanceof StaleWrite ? typingLoaded?.yoursOf(store as unknown as Store<AnySchema>, asked.get(batch)?.calls ?? [], kept?.yours) : undefined;
    // Refused for another reason: the runs the whole state left unplaced behind it are said now.
    if (!(error instanceof StaleWrite)) kept?.later?.();
    settle(batch);
    try {
      land([], [batch]);
    } catch {
      // A take-back that cannot run leaves the interface wrong, and
      // saying so is still better than saying nothing.
    }
    const made = asked.get(batch);
    asked.delete(batch);
    // An act the server refused is what somebody could not do — in the act's name and the refusal's code, with the kind it was on.
    const first = made?.calls[0];
    if (first && !(error instanceof StaleWrite)) {
      const arg = store.allMutations().find((one) => one.name === first.name)?.subject?.arg;
      const kind = arg && store.graph.getNode((first.args as Record<string, string>)[arg]!)?.kind;
      recordFriction(store, { type: "refused", act: first.name, code: refusal.reason, ...(kind ? { kind } : {}) }, options.principal);
    }
    if (error instanceof StaleWrite) tally.conflicts++;
    /*
     * A stale write means this client is behind: theirs is on the server
     * and not yet here. A socket has already pushed it; a poller asks, so
     * what stands on screen when the person chooses is theirs.
     */
    if (error instanceof StaleWrite && !socketReady()) await pull().catch(() => []);
    // Taking the server's whole state: the person chooses once theirs is what stands here.
    if (error instanceof StaleWrite && resyncing) await resyncing;
    if (error instanceof StaleWrite && conflictListeners.size > 0) {
      // The same text offered already, by the conflict the whole state raised for the runs behind this one: not again.
      if (typed && offeredYours.has(fieldKey(typed.node, typed.field)) && offeredYours.get(fieldKey(typed.node, typed.field)) === typed.yours) return;
      let chosen = false;
      if (typed) offeredYours.set(fieldKey(typed.node, typed.field), typed.yours);
      const answered = () => typed && offeredYours.get(fieldKey(typed.node, typed.field)) === typed.yours && offeredYours.delete(fieldKey(typed.node, typed.field));
      const conflict: RemoteConflict = {
        sentence: reason,
        conflicts: typed ? error.conflicts.map((one) => (one.node === typed.node && one.field === typed.field ? { ...one, yours: typed.yours } : one)) : error.conflicts,
        keepTheirs() {
          chosen = true;
          answered();
        },
        useMine() {
          if (chosen || !made) return;
          chosen = true;
          answered();
          overriding = true;
          try {
            store.applyAll(typed ? [typed.over(seen)] : made.calls, { ...(made.intent ? { intent: made.intent } : {}), ...(made.via ? { via: made.via } : {}), ...lined(made) });
          } finally {
            overriding = false;
          }
        },
      };
      for (const told of conflictListeners) told(conflict);
      return;
    }
    for (const told of refusals) told(reason, refusal);
  };
  /*
   * TYPING THE WHOLE STATE LEFT UNPLACED (Graview HQ
   * feature:f-typing-carried-over-a-compacted-log): what others changed
   * while this page was away reached it only as the state's text, and a
   * run waiting here could not be placed in it for sure, so `adopt` left
   * it out. A run not yet sent is told as a conflict — theirs
   * stands, and `useMine` puts the text this page showed back over it. A
   * run on its way is the server's to answer: what this page showed is
   * kept for the conflict that answer may raise.
   */
  const tellUnplaced = (left: readonly { readonly batch: string; readonly error: unknown }[]): void => {
    const byError = new Map<Error, string[]>();
    for (const { batch, error } of left) {
      if (!(error instanceof Error) || error.name !== "TypingConflict" || !Array.isArray((error as { conflicts?: unknown }).conflicts)) continue;
      byError.set(error, [...(byError.get(error) ?? []), batch]);
    }
    for (const [error, batches] of byError) {
      // Its batches are let go of by their field's typing, which finds nothing of them in the log (`wireOf`'s `drop`), even while one is still being typed.
      const fields = (error as unknown as { conflicts: readonly FieldConflict[] }).conflicts;
      const flying = batches.filter((batch) => transmitted.has(batch));
      for (const batch of batches) if (!transmitted.has(batch)) leftUnplaced.add(batch);
      if (flying.length === 0) {
        sayUnplaced(error.message, fields);
        continue;
      }
      // One conflict a field: the server's, should it raise one for the run on its way; this one only if it lands that run instead.
      const waiting = batches.length > flying.length;
      flying.forEach((batch, at) => {
        const first = fields[0]!;
        unplaced.set(batch, { node: first.node, field: first.field, yours: first.yours, ...(at === 0 && waiting ? { later: () => sayUnplaced(error.message, fields) } : {}) });
      });
    }
  };
  const sayUnplaced = (sentence: string, all: readonly FieldConflict[]): void => {
    // Offered already, in a conflict the person has not answered yet (the server's, for the run that went first): not again.
    const fields = all.filter((one) => !offeredYours.has(fieldKey(one.node, one.field)) || offeredYours.get(fieldKey(one.node, one.field)) !== one.yours);
    if (fields.length === 0) return;
    for (const one of fields) offeredYours.set(fieldKey(one.node, one.field), one.yours);
    const answered = () => {
      for (const one of fields) if (offeredYours.get(fieldKey(one.node, one.field)) === one.yours) offeredYours.delete(fieldKey(one.node, one.field));
    };
    tally.conflicts++;
    if (conflictListeners.size === 0) {
      answered();
      for (const listener of refusals) listener(sentence, refused(sentence));
      return;
    }
    let chosen = false;
    const conflict: RemoteConflict = {
      sentence,
      conflicts: fields,
      keepTheirs() {
        chosen = true;
        answered();
      },
      useMine() {
        if (chosen) return;
        chosen = true;
        answered();
        overriding = true;
        try {
          store.applyAll(
            fields.map(({ node, field, yours }) => {
              const theirs = (store.graph.getNode(node) as Record<string, unknown> | undefined)?.[field];
              return { name: TYPE_TEXT, args: { node, field, at: 0, remove: typeof theirs === "string" ? theirs.length : 0, insert: typeof yours === "string" ? yours : "", rev: seen } };
            }),
          );
        } finally {
          overriding = false;
        }
      },
    };
    for (const listener of conflictListeners) listener(conflict);
  };
  /*
   * EVERY WAY THE GRAPH CHANGES GOES DOWN THE WIRE. `apply` is one call;
   * `applyAll` is a whole gesture — a seat's plan lands as one batch — and
   * `undo` is a take-back. The first version patched `apply` alone, so a
   * robot's plans and undos stayed in the browser that made them while its
   * single presses traveled: two windows on one roster disagreed about
   * exactly the changes an agent had made.
   */
  /*
   * A WHOLE WRITE OVER TEXT TYPED TOGETHER (Roadmap f-collab-text), which a
   * store with `@graview/core/typing` loaded wrote as a splice: the server
   * is told where this page last read the log, so it merges what this page
   * changed three ways with what was typed since — never stale, as a server
   * compares no revision of such a field. A field this page's own pending
   * changes wrote is merged against the text now.
   */
  const mergedOver = (ops: readonly Operation[], skip: ReadonlySet<string>): FieldRevision[] =>
    ops.flatMap((op) =>
      op.mutation?.name === TYPE_TEXT
        ? []
        : op.primitives.flatMap((one) => (one.op === "splice-text" && !skip.has(one.id) && !skip.has(`${one.id}\u0000${one.field}`) ? [{ node: one.id, field: one.field, rev: seen }] : [])),
    );
  /** Whether a gesture is one of the host's acts: those are never applied here. */
  const hostActIn = (calls: readonly MutationCall[]): boolean => hostKinds.length > 0 && calls.some((call) => (store.declaredAct(call.name) as { readonly host?: string } | undefined)?.host !== undefined);
  /**
   * ONE OF THE HOST'S ACTS, PRESSED ON THIS PAGE: nothing of the host's is
   * changed here, so it is held as one line of history with no change —
   * taken back with the rest of a refused gesture, and in place of the
   * server's own op once it is acked. The server asks the host, as this
   * seat, and sends its records read again before the ack.
   */
  const hostActPending = (calls: readonly MutationCall[], applyOptions: Parameters<typeof store.applyAll>[1]): ReturnType<typeof store.applyAll> => {
    if (calls.length !== 1) throw new ActRefusal("One of the host's acts is sent alone.", "invalid");
    const call = calls[0]!;
    const act = store.declaredAct(call.name);
    const author = (applyOptions?.author ?? options.principal ?? { kind: "human" }) as Principal;
    const ops = store.append([{ author, intent: applyOptions?.intent ?? act?.title ?? call.name, mutation: call, primitives: [], ...(applyOptions?.via ? { via: applyOptions.via } : {}) }]);
    return { ops, batch: ops[0]!.batch, diff: EMPTY_DIFF, primitives: [], reads: [], writes: [], intent: ops[0]!.intent, introduces: [], resolves: [], violationsAfter: [] } as unknown as ReturnType<typeof store.applyAll>;
  };
  store.applyAll = ((asItWas, applyOptions) => {
    /*
     * What this browser's earlier presses, still pending, wrote: a field
     * one of them changed is this browser's own to change again, not a
     * revision anybody else could have moved.
     */
    const earlier = writtenBy(store.log.all().filter((op) => provisional.has(op.batch)));
    /*
     * As WHOEVER IS AT THIS KEYBOARD, by default.
     *
     * The local store carries the app's policy, so a call with no author is
     * judged as an anonymous human — who, in an app with a policy, may do
     * nothing. Every surface that threads a principal is unaffected; what
     * this fixes is the one that does not, which would otherwise meet a
     * refusal about a person who is not sitting there.
     */
    // One of the host's acts changes nothing here: it is kept as a line of history while the server asks the host (Graview HQ feature:f-host-backed-kinds).
    const result = hostActIn(asItWas) ? hostActPending(asItWas, applyOptions) : appliedAll(asItWas, {
      ...(options.principal ? { author: options.principal } : {}),
      ...applyOptions,
    });
    /*
     * THE SAME RECORD ON THE SERVER, WHEN IT CAN BE (Roadmap f-1-0-client-ids).
     * A call that made a record here under an id this page minted — nobody
     * asked for one — says that id as a hint (`mintedHint`): the server
     * makes the record under it when it is free, so the rebase keeps it,
     * and mints as ever when somebody took it meanwhile (`-2`), a later
     * call of the same change following it there. Two people adding
     * "Groceries" at once both land. An `id` the caller asked for is a
     * demand, sent as it was, and refused when taken.
     */
    const calls = asItWas.map((call, at) => {
      const hint = result.minted?.[at];
      return hint === undefined || call.args?.["id"] !== undefined ? call : { ...call, mintedHint: hint };
    });
    pending.push(result.batch);
    provisional.add(result.batch);
    asked.set(result.batch, { calls, ...(applyOptions?.intent ? { intent: applyOptions.intent } : {}), ...(applyOptions?.via ? { via: applyOptions.via } : {}), ...lined(applyOptions) });
    // The revision of each field this changes, as this browser saw it — unless the person chose theirs over it.
    const base = overriding ? [] : [...revisions.baseFor(result.ops, earlier, (node, field) => store.collaborative(node, field)), ...mergedOver(result.ops, earlier)];
    answers.set(
      result.batch,
      track(
        transmit(
          {
            calls,
            ...(applyOptions?.intent ? { intent: applyOptions.intent } : {}),
            batch: result.batch,
            ...(base.length > 0 ? { base } : {}),
            ...(applyOptions?.via ? { via: applyOptions.via } : {}),
            ...lined(applyOptions),
          },
          result.batch,
        ).catch((error: unknown) => takeBack(result.batch, error)),
      ),
    );
    return result;
  }) as typeof store.applyAll;
  // `apply` is `applyAll` of one — and it must go through the patched one.
  store.apply = ((callMade, applyOptions) => store.applyAll([callMade], applyOptions)) as typeof store.apply;
  store.undo = ((batchIds, undoOptions) => {
    const ids = typeof batchIds === "string" ? [batchIds] : batchIds;
    /*
     * A provisional batch the server has answered is not in this log any
     * more: the server's op for it is. So it is undone by the name it
     * became, here as there.
     */
    const result = undone(
      ids.map((id) => batches.get(id) ?? id),
      {
        ...(options.principal ? { author: options.principal } : {}),
        ...undoOptions,
      },
    );
    pending.push(result.batch);
    provisional.add(result.batch);
    /*
     * Named as the server knows them: a provisional batch by the one it
     * became, once the server has said what that is.
     */
    const before = Promise.allSettled(ids.map((id) => answers.get(id)));
    answers.set(
      result.batch,
      track(
        before
          .then(() => {
            /*
             * A run of typing that came to change nothing was let go of
             * here and never sent (Roadmap f-collab-text): an undo of it
             * alone undoes nothing, so it is let go of too, never sent to
             * be refused as naming a batch the server never had.
             */
            const named = ids.filter((id) => !letGo.has(id));
            if (named.length === 0) {
              settle(result.batch);
              asked.delete(result.batch);
              land([], [result.batch]);
              return;
            }
            return transmit(
              {
                undo: named.map((id) => batches.get(id) ?? id),
                ...(undoOptions?.intent ? { intent: undoOptions.intent } : {}),
                batch: result.batch,
                ...(undoOptions?.via ? { via: undoOptions.via } : {}),
                ...lined(undoOptions),
              },
              result.batch,
            );
          })
          .catch((error: unknown) => takeBack(result.batch, error)),
      ),
    );
    return result;
  }) as typeof store.undo;

  const send = async (
    calls: readonly MutationCall[],
    sending: { intent?: string; batch?: string } = {},
  ): Promise<readonly Operation[]> => {
    sendsOut++;
    try {
      return (await track(transmit({ calls, ...sending }))).ops;
    } finally {
      sendsOut--;
    }
  };
  /** `send` calls not yet answered: they apply nothing here first, so `pending` does not hold them. */
  let sendsOut = 0;

  const presence: PresenceChannel = {
    here(next) {
      mine = next;
      sayWhere();
    },
    onWho(listener) {
      whoListeners.add(listener);
      // Told at once who is here already: a host that subscribes after the welcome is not shown an empty room.
      if (known.size > 0) listener([...known.values()]);
      return () => {
        whoListeners.delete(listener);
      };
    },
    leave() {
      if (!mine) return;
      const body = JSON.stringify({ participant: self ?? mine.participant });
      mine = null;
      if (say({ t: "bye" })) return;
      // A page on its way out gets one shot; a beacon is what survives it.
      const beacon = (globalThis as { navigator?: { sendBeacon?: (url: string, body: string) => boolean } }).navigator?.sendBeacon;
      // A beacon sends no header: the key rides in its query, as a page's socket's does.
      if (beacon) beacon.call((globalThis as { navigator?: unknown }).navigator, `${options.url}/graview/leave${key !== undefined ? `?${SERVE_KEY.param}=${encodeURIComponent(key)}` : ""}`, body);
      else void call(`${options.url}/graview/leave`, { method: "POST", headers, body }).catch(() => {});
    },
  };

  const every = options.pollMs ?? 800;
  const timer =
    every > 0 && typeof setInterval === "function"
      ? setInterval(() => {
          // A live client hears everything on its socket; it polls only while that is down.
          if (socketReady()) return;
          void pull().catch(() => {
            // A poll that cannot reach the server is a poll that will try
            // again; throwing here would take the interface down with the
            // connection.
          });
        }, every)
      : null;

  /*
   * LONG TEXT SENT AS PREVIEWS, FETCHED WHOLE (Graview HQ
   * feature:f-page-keeps-its-copy). `/graview/fields` answers the values
   * as they stood at a cursor. They go into the store only once this
   * client has landed every op up to it — an op between that the store
   * had not had would otherwise be laid over text that already holds it —
   * and the store takes a value only for a field still held back and not
   * changed since it was read (`Store.fill`).
   */
  const fillWaiters: { readonly seq: number; readonly go: () => void }[] = [];
  /*
   * KEEPING THE COPY CURRENT: written a moment after the store last moved,
   * and only while it holds nothing but what the server confirmed — no
   * provisional op, no state on its way. The host's own records are never
   * kept: they are sent again whole on every hello.
   */
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  function keepCopy(): void {
    if (!keeping || sight === undefined || retiring) return;
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(writeCopy, COPY_QUIET_MS);
  }
  function writeCopy(): void {
    copyTimer = undefined;
    if (!keeping || sight === undefined || retiring || closed) return;
    if (!confirmedOnly()) return keepCopy();
    const whole = store.snapshot() as GraphSnapshot;
    const nodes = hostKinds.length > 0 ? whole.nodes.filter((node) => !hostKinds.includes(node.kind)) : whole.nodes;
    const ids = new Set(nodes.map((node) => node.id));
    const snapshot: GraphSnapshot = { nodes, edges: whole.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)) };
    const deferred: Record<string, readonly string[]> = {};
    for (const id of store.deferredIds()) deferred[id] = store.deferredFieldsOf(id);
    const log = store.log.all();
    const kept: KeptState = {
      v: 1,
      doc: state.version,
      sight,
      through: seen,
      ...(log.at(-1)?.seq === seen ? { last: log.at(-1)!.id } : {}),
      held: heldDigestOf(snapshot, undefined, (id, field) => store.isDeferred(id, field), asHeld),
      state: {
        snapshot,
        // No history is kept: a page opening on its copy holds only the ops it is sent since.
        log: [],
        horizon: seen + 1,
        ...(Object.keys(deferred).length > 0 ? { deferred } : {}),
      },
    };
    const text = JSON.stringify(kept);
    const { copies, key, generation } = keeping;
    void (async () => {
      // Signed out since this store opened, in this tab or another: nothing is kept again, and what slipped in as it happened is dropped.
      const opened = await generation;
      if ((await copies.generation?.()) !== opened) return;
      await copies.write(key, text);
      if ((await copies.generation?.()) !== opened) await copies.write(key, null);
    })().catch(() => {});
  }
  /** Whether the store holds only what the server confirmed: no change of this page's unanswered, no state on its way. */
  function confirmedOnly(): boolean {
    return pending.length === 0 && provisional.size === 0 && !resyncing;
  }
  /** What this page holds now, as the server reads it (`heldDigestOf`), its host's records left out: said in a hello. */
  function heldNow(): { readonly held: string; readonly back?: Record<string, readonly string[]> } {
    const back: Record<string, readonly string[]> = {};
    for (const id of store.deferredIds()) back[id] = store.deferredFieldsOf(id);
    const held = heldDigestOf(confirmedSnapshot(), (kind) => hostKinds.includes(kind), (id, field) => store.isDeferred(id, field), asHeld);
    return { held, ...(Object.keys(back).length > 0 ? { back } : {}) };
  }
  /**
   * What the server confirmed, which is what it can weigh: this page's own
   * changes still unanswered are taken back off what it holds, last first.
   * Should one not come off cleanly, what is left differs from anything the
   * server served, and the page is sent the whole state — never ops alone.
   */
  function confirmedSnapshot(): GraphSnapshot {
    const own = store.log.all().filter((op) => provisional.has(op.batch));
    if (own.length === 0) return store.snapshot() as GraphSnapshot;
    const Graphs = store.graph.constructor as typeof Graph;
    const graph = Graphs.from(store.schema, store.snapshot() as never, { validate: false });
    for (const op of [...own].reverse()) {
      try {
        graph.applyPrimitives(inverseOf(op), { restoring: true } as never);
      } catch {
        // Left as it is: the digest then matches nothing the server holds.
      }
    }
    return graph.snapshot() as GraphSnapshot;
  }
  /** The server said what the seat is judged under now: a copy kept under anything else is dropped at once, and kept again from what is served. */
  function heardSight(said: unknown): void {
    if (typeof said !== "string" || said === sight) return;
    const was = sight;
    sight = said;
    if (keeping && was !== undefined) void keeping.copies.write(keeping.key, null).catch(() => {});
  }

  function caughtUp(): void {
    for (const waiter of [...fillWaiters]) {
      if (waiter.seq > seen) continue;
      fillWaiters.splice(fillWaiters.indexOf(waiter), 1);
      waiter.go();
    }
  }
  const fetching = new Map<string, Promise<void>>();
  let fillBegun = false;
  const fetchFields = async (ids: readonly string[]): Promise<void> => {
    const response = await reach(`${options.url}${FIELDS_PATH}?${idsQuery(ids)}`, { headers });
    if (!response.ok) return;
    const answer = (await response.json()) as { values?: FilledValues; cursor?: unknown; version?: number; build?: string };
    if (moved(answer)) return;
    const at = seqAt(answer.cursor as never);
    if (at !== undefined && at > seen) {
      const reached = await new Promise<boolean>((go) => {
        const timer = setTimeout(() => go(false), FILL_WAIT_MS);
        fillWaiters.push({ seq: at, go: () => (clearTimeout(timer), go(true)) });
      });
      // Never caught up to where they were read: left held back, and asked again.
      if (!reached) return;
    }
    if (resyncing) await resyncing;
    if (closed) return;
    store.fill(answer.values ?? {}, at !== undefined ? { seq: at } : {});
  };
  const fillDeferred = async (ids?: readonly string[], again = true): Promise<void> => {
    if (ids === undefined) fillBegun = true;
    const held = new Set(store.deferredIds());
    const wanted = [...new Set(ids ?? held)].filter((id) => held.has(id));
    const jobs: Promise<void>[] = [];
    const fresh: string[] = [];
    for (const id of wanted) {
      const on = fetching.get(id);
      if (on) jobs.push(on);
      else fresh.push(id);
    }
    for (let from = 0; from < fresh.length; from += FILL_PAGE) {
      const page = fresh.slice(from, from + FILL_PAGE);
      // Asked for by name: at once. Every record: at idle, a page at a time, so it never stands in front of what the person is doing.
      const job: Promise<void> = (ids === undefined ? idle() : Promise.resolve())
        .then(() => fetchFields(page))
        .catch(() => {})
        .finally(() => {
          for (const id of page) if (fetching.get(id) === job) fetching.delete(id);
        });
      for (const id of page) fetching.set(id, job);
      jobs.push(job);
      if (ids === undefined) await job;
    }
    await Promise.all(jobs);
    // Asked by name, and still held back: a fetch already on its way was read before a change, or never caught up. Asked once more, now.
    const left = ids === undefined || !again ? [] : wanted.filter((id) => store.deferredFieldsOf(id).length > 0);
    if (left.length > 0) await fillDeferred(left, false);
  };
  setDeferredFiller(store, fillDeferred);
  // With no page to draw first (an agent's or a script's client), the whole text is fetched from the start.
  if (typeof (globalThis as { document?: unknown }).document === "undefined" && store.deferredIds().length > 0) void fillDeferred();

  /*
   * THE OPS SINCE THE COPY, landed on it before anything draws or the socket
   * says where this page stands; then the copy is kept again from here.
   */
  if (delta) {
    land(delta.since);
    delta = undefined;
  }
  keepCopy();

  if (live) {
    connect();
    let waited: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([openedLive, new Promise<void>((done) => (waited = setTimeout(done, options.openTimeoutMs ?? 3000)))]);
    clearTimeout(waited);
  }

  /*
   * CALLS CARRIED HERE — from the store this one replaces, or across a
   * reload — offered again now it is open, each under the batch it was
   * sent in. One the server's log already holds landed before the change
   * and is not made twice; one that no longer fits is named, in words.
   */
  if (offered.length > 0 && !retiring) {
    // What they write over may have opened as its first words: the records they name are filled first, so they land over the whole text.
    const held = new Set(store.deferredIds());
    if (held.size > 0) {
      const naming = new Set<string>();
      const walk = (value: unknown, depth = 0): void => {
        if (typeof value === "string") {
          if (held.has(value)) naming.add(value);
        } else if (value && typeof value === "object" && depth < 6) for (const one of Object.values(value)) walk(one, depth + 1);
      };
      for (const one of offered) walk(one.calls.map((call) => call.args));
      if (naming.size > 0) await fillDeferred([...naming]);
    }
    const lost: string[] = [];
    const landed = new Set(store.log.all().map((op) => op.batch));
    for (const one of offered) {
      if (one.batch !== undefined && landed.has(one.batch)) continue;
      try {
        store.applyAll(one.calls, { ...(one.intent ? { intent: one.intent } : {}), ...(one.batch ? { batch: one.batch } : {}), ...(one.via ? { via: one.via } : {}), ...lined(one) });
      } catch (error) {
        lost.push(named(one, error));
      }
    }
    if (lost.length > 0) {
      unheard.push(refused(`${lostSaid} ${lost.length === 1 ? "One no longer fits and was not made" : `${lost.length} no longer fit and were not made`}: ${lost.join("; ")}.`));
    }
  }

  /*
   * TYPING TOGETHER, ON DEMAND (Roadmap f-collab-text, phase 3): the runs a
   * field's typing holds and sends are `./remote-typing.ts`'s, loaded with
   * `@graview/core/typing` the first time a field is typed into.
   */
  const typings = new Map<string, Promise<RemoteTyping>>();
  // What the door is handed of this store's insides; it makes its wire of them (`wireOf`).
  const typingInsides = (): TypingInsides => ({
    store: store as unknown as Store<AnySchema>,
    author: options.principal,
    appliedAll: appliedAll as never,
    pending,
    provisional,
    asked,
    answers,
    letGo,
    sent: (batch, calls) => {
      transmitted.add(batch);
      return track(
        transmit({ calls, batch }, batch)
          .finally(() => transmitted.delete(batch))
          .then(
            (answer) => {
              // Landed by the server after all: the runs the whole state left unplaced behind it are said now.
              const kept = unplaced.get(batch);
              unplaced.delete(batch);
              kept?.later?.();
              return answer;
            },
            (error: unknown) => takeBack(batch, error),
          ),
      );
    },
    settle,
    land,
    seen: () => seen,
    taking: () => resyncing,
    gone: () => closed || retiring,
  });


  const remote: RemoteStore<S> = {
    store,
    fillDeferred,
    typing(node, field) {
      const key = `${node}\u0000${field}`;
      let one = typings.get(key);
      if (!one) {
        one = import("./remote-typing.js").then((loaded) => {
          typingLoaded = loaded;
          return loaded.typingOf(node, field, loaded.wireOf(typingInsides()));
        });
        typings.set(key, one);
      }
      return one;
    },
    version: state.version,
    migrated: state.migrated ?? [],
    send,
    pull,
    onRefusal(listener) {
      refusals.add(listener);
      const told = unheard;
      unheard = [];
      for (const refusal of told) listener(refusal.sentence, refusal);
      return () => refusals.delete(listener);
    },
    onDeclaration(listener) {
      declarationListeners.add(listener);
      return () => declarationListeners.delete(listener);
    },
    onBuild(listener) {
      buildListeners.add(listener);
      if (wiring.otherBuild !== undefined) listener(wiring.otherBuild);
      return () => buildListeners.delete(listener);
    },
    onConflict(listener) {
      conflictListeners.add(listener);
      return () => conflictListeners.delete(listener);
    },
    revision: (node, field) => revisions.of(node, field),
    seq: () => seen,
    participant: () => self,
    transport: () => (socketReady() ? "socket" : "poll"),
    status: shown,
    onStatus(listener) {
      statusListeners.add(listener);
      return () => statusListeners.delete(listener);
    },
    held: () => holding,
    onHeld(listener) {
      wiring.helds.add(listener);
      if (holding !== undefined) listener(holding);
      return () => wiring.helds.delete(listener);
    },
    counters: () => ({ ...tally }),
    who: () => [...known.values()],
    pending: () => pending.length + sendsOut,
    async settled() {
      // Whatever is in flight now — and whatever a settling handler put in flight after it.
      while (inFlight.size > 0) await Promise.allSettled([...inFlight]);
    },
    presence,
    close() {
      if (timer) clearInterval(timer);
      stopTicking();
      presence.leave();
      closed = true;
      if (retry) clearTimeout(retry);
      if (busyTimer) clearTimeout(busyTimer);
      if (lapse) clearTimeout(lapse);
      for (const waiting of held.splice(0)) waiting.give(new Error("The client closed before the server could be reached."));
      for (const again of onRelease.splice(0)) again();
      const was = socket;
      socket = undefined;
      welcomed = false;
      try {
        was?.close(1000, "Closed.");
      } catch {
        // Already gone.
      }
    },
  };
  return {
    remote,
    unheard() {
      const told = unheard;
      unheard = [];
      return told;
    },
  };

  /** The platform's WebSocket, with the headers where the runtime can send them. */
  function platformSocket(url: string, carried: Readonly<Record<string, string>>): LiveSocketLike {
    const Socket = (globalThis as { WebSocket?: new (url: string, init?: unknown) => LiveSocketLike }).WebSocket;
    if (!Socket) throw new Error("This runtime has no WebSocket; the client polls instead.");
    const page = typeof (globalThis as { document?: unknown }).document !== "undefined";
    const protocols = options.subprotocol ? [LIVE_SUBPROTOCOL] : [];
    if (!page) {
      try {
        return new Socket(url, { headers: carried, ...(protocols.length > 0 ? { protocols } : {}) });
      } catch {
        // A runtime whose WebSocket takes protocols only: the seat rides in the query, as a page's does.
      }
    }
    const withSeat = new URL(url);
    for (const [name, value] of Object.entries(seat)) withSeat.searchParams.set(name, value);
    if (key !== undefined) withSeat.searchParams.set(SERVE_KEY.param, key);
    return protocols.length > 0 ? new Socket(withSeat.toString(), protocols) : new Socket(withSeat.toString());
  }
}

/** How many records one `/graview/fields` asks for. */
const FILL_PAGE = 50;
/** How long a page of long text waits for the ops it was read after, before it is asked again later. */
const FILL_WAIT_MS = 10_000;
/** Once the page is idle, or at the next turn where nothing says so. */
function idle(): Promise<void> {
  const on = globalThis as { requestIdleCallback?: (run: () => void, options?: { timeout: number }) => unknown };
  return new Promise((go) => (on.requestIdleCallback ? on.requestIdleCallback(() => go(), { timeout: 2000 }) : setTimeout(go, 0)));
}

/**
 * HOW LONG A 429 ASKS TO WAIT, IN MILLISECONDS (FR-45). The `Retry-After`
 * header is read as HTTP says — delta SECONDS, or an HTTP date — and the
 * JSON `retryAfter` as ship documents it, MILLISECONDS, the finer of the
 * two. A JSON wait under 50 beside a header that says the same number of
 * seconds is a host that said seconds in the body too (`retryAfter: 2`,
 * `Retry-After: 2` — two "milliseconds" is a retry storm, not a wait): the
 * header wins. Ship's own handler says a short wait as, say, 30 in the body
 * and 1 in the header, which is read as the 30 ms it means. Neither said:
 * a second.
 */
function retryAfterMs(header: string | null | undefined, json: unknown, now: number = Date.now()): number {
  let fromHeader: number | undefined;
  const said = header?.trim();
  if (said) {
    if (/^\d+(\.\d+)?$/.test(said)) fromHeader = Number(said) * 1000;
    else {
      const date = Date.parse(said);
      if (Number.isFinite(date)) fromHeader = Math.max(0, date - now);
    }
  }
  const fromJson = typeof json === "number" && Number.isFinite(json) && json >= 0 ? json : undefined;
  const secondsInTheBody = fromJson !== undefined && fromJson < 50 && fromHeader !== undefined && Math.abs(fromJson * 1000 - fromHeader) < 1000;
  if (fromJson !== undefined && !secondsInTheBody) return fromJson;
  return fromHeader ?? 1000;
}

/** The page's own reload, where there is a page. */
function pageReload(): void {
  (globalThis as { location?: { reload?: () => void } }).location?.reload?.();
}

/** Whether a page is being looked at; a runtime with no document always is. */
function pageVisible(): boolean {
  const page = (globalThis as { document?: { visibilityState?: string } }).document;
  return page?.visibilityState !== "hidden";
}

/** How long before reconnect attempt `attempt` (FR-49): the host's own, or jittered exponential. */
function backoffFor(backoff: RemoteBackoff | undefined, attempt: number): number {
  if (typeof backoff === "function") return Math.max(0, backoff(attempt));
  const { min = 250, max = 10_000, factor = 2 } = backoff ?? {};
  return Math.min(max, min * factor ** attempt) * (0.75 + Math.random() * 0.5);
}

/**
 * A principal as the headers a TRUSTED server reads (`trustSeatHeaders`):
 * who, as what, by what name, and for whom. A server that does not trust
 * headers ignores every one of them and asks its own `seatOf`.
 */
export function seatHeaders(principal: Principal | undefined): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!principal) return headers;
  if (principal.id) headers[SEAT_HEADERS.seat] = principal.id;
  if (principal.roles?.length) headers[SEAT_HEADERS.roles] = principal.roles.join(",");
  if (principal.kind !== "human") headers[SEAT_HEADERS.kind] = principal.kind;
  if (principal.name) headers[SEAT_HEADERS.name] = encodeURIComponent(principal.name);
  if (principal.profile) (headers[SEAT_HEADERS.profile] = principal.profile.id), (headers[SEAT_HEADERS.profileName] = encodeURIComponent(principal.profile.name));
  const person = principal.onBehalfOf;
  if (person?.profile) (headers[SEAT_HEADERS.forProfile] = person.profile.id), (headers[SEAT_HEADERS.forProfileName] = encodeURIComponent(person.profile.name));
  if (person?.id) headers[SEAT_HEADERS.for] = person.id;
  if (person?.roles?.length) headers[SEAT_HEADERS.forRoles] = person.roles.join(",");
  if (person?.name) headers[SEAT_HEADERS.forName] = encodeURIComponent(person.name);
  // A visitor's seat, and the one visitor behind it.
  for (const [seat, name] of [[principal, SEAT_HEADERS.visitor], [person, SEAT_HEADERS.forVisitor]] as const) {
    if (seat && (seat.shared || seat.kind === "visitor" || seat.linkVisitor)) headers[name] = `${seat.shared ? "s" : ""}${seat.kind === "visitor" ? "v" : ""}${seat.linkVisitor ? "l" : ""}:${encodeURIComponent(seat.visitorKey ?? "")}`;
  }
  // The record each came in on (`Principal.credential`).
  if (principal.credential) headers[SEAT_HEADERS.credential] = encodeURIComponent(principal.credential);
  if (person?.credential) headers[SEAT_HEADERS.forCredential] = encodeURIComponent(person.credential);
  // The seat whose sight bounds this one, and the one bounding the person it acts for: every part of each its sight reads.
  if (principal.boundBy) headers[SEAT_HEADERS.within] = boundSaid(principal.boundBy);
  if (person?.boundBy) headers[SEAT_HEADERS.forWithin] = boundSaid(person.boundBy);
  return headers;
}
