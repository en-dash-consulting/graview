// What only a server serves a seat through (`@graview/core/serving`): every store this opens or serves can serve every seat.
import "@graview/core/serving";
import { askLinks, checksLinks, linksTheHost, refuseHostLinksJudgedElsewhere } from "@graview/core/linked";
import { sentenceToSeat, participantKey, readsPublished, seenBy, mayLeadDeck, WIRE_PROTOCOL, type AnySchema, type FieldRevision, type MutationCall, type Operation, type PlannedChange, type Presence, type Principal, type Store, type Lineage, type LinkAnswers, toldTouches, rowsTouchedBy, isBounded, movedElsewhere, readsSightClock, deferLongText, defersField, DEFERRED_PREVIEW_CHARS, type DeferredFields } from "@graview/core";
import type { GraphSnapshot } from "./snapshot.js";
import { holdToLimits, LimitError, limitsHeldBy } from "@graview/core/limits";
// What a host binding reads and acts through comes with the binding (`HostBinding.door`): a server handed none carries none of it.
import { HostBusy, HostUnreached, isHostAct, type HostBinding } from "@graview/core/host";
// Whether a seat bounded by another's sight was served less than the seat alone (Graview HQ feature:f-seat-bounded-by-another-seat), said beside what it is served.
import { servesPast, sightKeyOf } from "@graview/core/seat";
import { historyFullFor } from "./history-full.js";
// What a seat is served keeps the fields its sight keeps (Roadmap f-field-sight): the protocol judges them.
import "@graview/core/publishing";
// And a vote on a suggestion (Roadmap f-suggestion-votes): the op a vote keeps is made where the log is.
import { cursorAt, seqAt } from "./cursor.js";
import { heldBackOf } from "./held-digest.js";
import { bytesOf, conflictSentence, LIVE_WIRE, type LimitAnswer, type LiveClientMessage, type LiveServerMessage } from "./live.js";
export { FIELDS_MOST } from "./live/shape.js";
export { COPY_REACH, keptOf, opsFor, opFormatOf } from "./live/copies.js";
export { presenceFrom, ownsParticipant, visitorPresence, announcePresence, presenceSeenBy, whoFor } from "./live/presence.js";
export { isClientBatch, serverBatchIds, authoredBy } from "./live/batches.js";
export { wireOf, wireRefusalOf } from "./live/wire.js";
export { seatOfTab } from "./live/sockets.js";
export type { LiveSocketState, ServedSocket, LivePeer, LiveReceived, LiveProtocolOptions, LiveProtocol, WireAsked, WireAnswer } from "./live/shape.js";
export type { KeptCopy, CopyDropped } from "./live/copies.js";
export type { BatchClaim } from "./live/batches.js";
export type { Wire } from "./live/wire.js";
import { type LiveSocketState, type ServedSocket, MAX_CID, type LivePeer, type LiveReceived, type LiveProtocolOptions, NOT_KEPT, NotAdmitted, type LiveProtocol, type WireAsked, type WireAnswer, type Change, type Landing, claimOfVia } from "./live/shape.js";
import { opsFor, copiesOf } from "./live/copies.js";
import { presenceFrom, heldBySockets, mintSession, sessionOf } from "./live/presence.js";
import { serverBatchIds } from "./live/batches.js";
import { wireOf, wireRefusalOf, markOf } from "./live/wire.js";
import { sayTo, sayText, type Sight, aSight, leftOutOf, seatKeyOf, lost } from "./live/sockets.js";
import { pagesHeldOf } from "./live/pages-held.js";
import { hostWindowsOf } from "./live/host-windows.js";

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
        if (options.flush) await options.flush(handing, rowsTouchedBy(options.store.graph, handing));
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
  const { holds, holding, same, folded, weighingOf, movesUntouched } = pagesHeldOf({ store, wire });
  /**
   * AFTER A PUSH: whether this socket's page still holds what its seat is
   * served, and if not, the whole state sent (`reset`). Only for a seat
   * kept from something, served the head: a reader of an app that
   * publishes is served what was published, which moves by a publish.
   */
  const settle = (peer: LivePeer, seat: Principal, ops: readonly Operation[], sight?: Sight): void => {
    if (peer.cursor === undefined) return;
    // A seat served the present alone is told of no link taken away (`presentOnly`): a page that held it is sent the state again.
    if (!servesPast(seat) && ops.some((op) => op.primitives.some((primitive) => primitive.op === "remove-edge"))) return reset(peer, seat);
    // A link taken away with a record kept as Busy, served without it: the page that held it takes the state.
    if (wire.keptLinkDropped(seat, ops)) return reset(peer, seat);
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
  const { copyHolds, copyDropped } = copiesOf({ options, store, wire });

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
      const asked = change.t === "call" ? askLinks(store as unknown as Store<AnySchema>, change.calls, { author: seat, ...(change.lineage !== undefined ? { lineage: change.lineage as Lineage } : {}), ...(hostLinks ? { host: hostLinks.door.linkJudge(hostLinks, served, seat) } : {}) }).catch(() => undefined) : Promise.resolve(undefined);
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
      done = await binding.door.act(binding, served, seat, change.calls[0]!, {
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
      // Over the host's limits: refused `limit`, in the one sentence every seat is told of it.
      if (error instanceof LimitError) return { limited: { refuse: sentenceToSeat(error) } };
      const worded = options.refusal?.(error, change.calls, { seat, via });
      return { refusal: worded ?? wireRefusalOf(served, error) };
    }
    if (options.flush) flying = [...flying, ...done.ops];
    applied?.(done.ops);
    const flushed = await durable(done.ops);
    return { result: { ops: done.ops, batch: done.batch }, saved: "saved" in flushed ? flushed.saved : undefined, hostChanged: done.changed };
  };
  const { sendHost, readLinkedPastTheCut } = hostWindowsOf({ options, served, say, store });
  /** The ops of the log after `from` through `to` that are not among `ops`: what a catch-up sent beyond the change at hand, none from behind the horizon. */
  const newlySent = (from: number | undefined, to: number | undefined, ops: readonly Operation[]): readonly Operation[] => {
    if (from === undefined || to === undefined || to <= from || from + 1 < store.log.horizon) return [];
    const already = new Set(ops.map((op) => op.seq));
    return store.log.opsFrom(from + 1).filter((op) => op.seq <= to && !already.has(op.seq));
  };
  /** Whether a socket's seat is the one a host's change names: the same kind of author with the same id. */
  const sameSeat = (one: Principal, other: Principal): boolean => one.kind === other.kind && one.id === other.id;

  /*
   * WHAT A READER SERVED BEHIND THE HEAD WAS TOLD ITS OWN CHANGE DID, by
   * its batch: each op as its view judged it over what was published, said
   * in place of the head's whenever those ops are sent it (an ack, an
   * answer, the answer again) — the ids and seqs the head's, what they did
   * never a value waiting to be published. The latest few hundred.
   */
  const told = new Map<string, readonly Operation[]>();
  const keepTold = (batch: string, ops: readonly Operation[]): void => {
    told.delete(batch);
    told.set(batch, ops);
    if (told.size > 500) told.delete(told.keys().next().value!);
  };
  const asTold = (seat: Principal, ops: readonly Operation[]): Operation[] => {
    const served = wire.servedSeq(seat);
    if (!ops.some((op) => op.seq >= served && !op.withheld)) return [...ops];
    const seen = seenBy(store as unknown as Store<AnySchema>, seat).graph;
    // Typing is said whole, as the seat is served the field: never a splice another reader of an older format would have rebuilt from the head.
    const whole = (list: readonly Operation["primitives"][number][]): Operation["primitives"][number][] =>
      list.map((one) => {
        if (one.op !== "splice-text") return one;
        const value = (seen.getNode(one.id) as Record<string, unknown> | undefined)?.[one.field];
        const side = value === undefined ? {} : { [one.field]: value };
        return { op: "patch-node", id: one.id, before: side, after: side };
      });
    const at = new Map<string, number>();
    return ops.map((op) => {
      if (op.seq < served || op.withheld) return op;
      const index = at.get(op.batch) ?? 0;
      at.set(op.batch, index + 1);
      const one = told.get(op.batch)?.[index];
      // An op told the seat, said as it was told; any other (one the head made beyond what was judged, or one no longer kept here) says nothing of what it did.
      if (one && (one.mutation?.name ?? null) === (op.mutation?.name ?? null)) {
        const primitives = whole(one.primitives);
        return { ...op, author: one.author ?? op.author, intent: one.intent, mutation: one.mutation, primitives, inverse: one.inverse ? whole(one.inverse) : undefined, reads: one.reads, writes: one.writes, batchIntent: undefined } as unknown as Operation;
      }
      return { ...op, intent: "A change", mutation: null, primitives: [], inverse: [], reads: [], writes: [], batchIntent: undefined } as unknown as Operation;
    });
  };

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
      /*
       * A SEAT SERVED BEHIND THE HEAD (a reader of an app that publishes)
       * lands through the app as it is served: judged over what was
       * published, done at the head as the head does it. Its ops are the
       * head's, by their ids and seqs there, each saying what it did as the
       * seat was told it — never a value waiting to be published.
       */
      const reader = wire.servedSeq(seat) < store.log.length ? seenBy(store as unknown as Store<AnySchema>, seat) : undefined;
      if (reader) {
        const from = store.log.length;
        const told = change.t === "undo" ? reader.undo(change.batches, applying) : reader.applyAll(change.calls, applying);
        result = { batch: told.batch, ops: store.log.opsFrom(from).filter((op) => op.batch === told.batch) };
        keepTold(told.batch, told.ops);
      } else result = change.t === "undo" ? store.undo(change.batches, applying) : store.applyAll(change.calls, applying);
    } catch (error) {
      taking = undefined;
      if (error instanceof NotAdmitted) return { limited: error.answer };
      // Over the app's own limits: refused `limit` as a host's cap is, in the one sentence every seat is told of it, never the app's totals.
      if (error instanceof LimitError) return { limited: { refuse: sentenceToSeat(error) } };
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
  const acked = (peer: LivePeer, seat: Principal, cid: string, batch: string, own: readonly Operation[], saved: readonly Operation[] | undefined, again = false): LiveReceived => {
    const first = own[0]?.seq;
    if (first !== undefined) {
      sendUpTo(peer, Math.min(first - 1, wire.servedSeq(seat) - 1), undefined, seat);
      // A reader of an app that publishes is acked its own, and its cursor stays where it is served (Roadmap f-publishing-lifecycle).
      peer.cursor = Math.max(peer.cursor!, Math.min(own.at(-1)!.seq, wire.servedSeq(seat) - 1));
    }
    const ops = asTold(seat, again ? wire.replayed(seat, own) : wire.shown(seat, own));
    say(peer, { t: "ack", cid, seq: cursorAt(ops.at(-1)?.seq ?? peer.cursor!), batch, ops, ...historyFor(seat) });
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
  /** How full the app's history is, for the seat a change is answered to alone, and only one that may change the app (`historyFullFor`). */
  const historyFor = (seat: Principal): { historyFull?: string } => {
    const said = historyFullFor(served, seat, options.mayChangeTheApp);
    return said ? { historyFull: said } : {};
  };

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
          peer.participant ??= participantKey({ kind: seat.kind, ...(seat.id ? { id: seat.id } : {}), session: sessionOf(seat, mintSession()) });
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
              return acked(peer, seat, cid, message.batch as string, claim.answered, flushed.saved, true);
            }
            catchUp(peer, undefined, seat);
            say(peer, { t: "ack", cid, seq: cursorAt(claim.answered.at(-1)!.seq), batch: message.batch as string, ops: asTold(seat, wire.replayed(seat, claim.answered)), ...historyFor(seat) });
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
      return options.kindHost ? options.kindHost.door.readWindow(options.kindHost, served, seat, { linked: true }) : [];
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
          return { ...reply(200, { ops: opsFor(reads, asTold(asked.seat, wire.replayed(asked.seat, claim.answered)), served), batch: change.batch, ...said, ...historyFor(asked.seat) }), landed: flushed.saved };
        }
        return reply(200, { ops: opsFor(reads, asTold(asked.seat, wire.replayed(asked.seat, claim.answered)), served), batch: change.batch, ...said, ...historyFor(asked.seat) });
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
      return { ...reply(200, { ops: opsFor(reads, asTold(asked.seat, wire.shown(asked.seat, landing.result.ops)), served), batch: landing.result.batch, ...said, ...historyFor(asked.seat) }), landed: landing.saved };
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
