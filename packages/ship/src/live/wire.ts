import { argumentWords, lowerFirst } from "@graview/core/words";
import { type AnySchema, type Author, type Primitive, type FieldConflict, type FieldRevision, FieldRevisions, InvalidArguments, type MutationCall, type Operation, type Presence, type Principal, type SeatLens, type Store, TYPE_TEXT, UnknownMutationError, type WireRefusal, applySplice, isSharedSeat, visitorAskerOf, hidesFrom, isUnset, namedAuthors, namesUnseen, redact, refusalOf, seatLens, seenBy, seesId, sha256Hex, toldTouches, visitorsApart } from "@graview/core";
import { type ServedHeld, busyServedTo, heldServedTo, servesPast } from "@graview/core/seat";
import { ownServedTo } from "@graview/core/field-sight";
import { pastOf } from "@graview/core/past";
import { type ServedStops, servedStops } from "@graview/core/tidying";
import { type Cursor, cursorAt } from "../cursor.js";
import { type BatchClaim, authoredBy, isClientBatch, mintTag } from "./batches.js";
import { leftOutOf } from "./sockets.js";
import { whoFor } from "./presence.js";

/*
 * WINDOWS AND SIGHT: the wire over a store — what each seat is served of
 * its graph and log, the fields its sight keeps, and a refusal in the words
 * a page shows. Moved whole from `../live-protocol.ts`, which exports again
 * what it exported.
 */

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
  /** A batch's ops answered again (`claim`), as the seat is served them now. */
  replayed(principal: Principal, ops: readonly Operation[]): Operation[];
  /** The ops after `seq` the seat is served, as it sees them: through its served seq. */
  since(principal: Principal, seq: number): Operation[];
  /**
   * Whether a client that has every op through `seq` must take the whole
   * state instead of the ops after it: when the ops between it and the
   * horizon were compacted away (FR-23), or when it holds ops past where
   * the seat is now served (a publish taken back), or when a change since
   * takes a link away that it is served without (`keptLinkDropped`).
   */
  behind(principal: Principal, seq: number): boolean;
  /** Whether a change among these, up to where the seat is served, takes away a link a page may hold that the seat is served without (`busyServedTo`): that page takes the state. */
  keptLinkDropped(principal: Principal, ops: readonly Operation[]): boolean;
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
export const WITHHELD_KEYS = new WeakMap<object, string>();

/**
 * EACH STORE'S OPAQUE BATCHES, BY KEY: a keyed hash per batch, made once
 * for every route and socket over the store rather than once per protocol
 * made over it — a protocol is made again on every wake.
 */
export const OPAQUE_BATCHES = new WeakMap<object, Map<string, Map<string, string>>>();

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
  // Which visitor did what is the host's and that visitor's (`visitorsApart`), as a seat's view serves it.
  const visitorsKept = (principal: Principal, ops: readonly Operation[]): Operation[] => [...visitorsApart(principal, ops)];
  /*
   * Withheld in place (FR-16), no id the seat may not see in any of them (FR-55), and no session it may not see —
   * and an author bound to a person said as that record, never as the account (Roadmap f-invite-binds-existing-person).
   */
  const shownAtHead = (principal: Principal, ops: readonly Operation[]): Operation[] => {
    // What is kept as Busy is served withheld, under no session's batch, as a withheld op is below.
    if (!sighted(principal)) return visitorsKept(principal, unattributed(principal, busyServedTo(store, principal, ops), (_op, at) => ops[at]?.author));
    const lens = seatLens(store, principal);
    return visitorsKept(principal, [...namedAuthors(store, lens, unattributed(principal, redact(ops, lens), (_op, at) => ops[at]?.author))]);
  };
  /*
   * AND TO A SEAT SERVED BEHIND THE HEAD (a reader of an app that
   * publishes), its own ops past where it is served say what each record
   * was as it was served it: never a value only the head holds.
   */
  const shown = (principal: Principal, ops: readonly Operation[]): Operation[] => {
    const out = shownAtHead(principal, ops);
    const served = servedTo(principal);
    if (served >= store.log.length || !out.some((op) => op.seq >= served)) return out;
    const seen = seenBy(store, principal).graph;
    const was = (id: string): Record<string, unknown> | undefined => seen.getNode(id) as Record<string, unknown> | undefined;
    const asServed = (primitive: Primitive, side: "before" | "after"): Primitive => {
      if (primitive.op === "patch-node") {
        const node = was(primitive.id);
        const fields = Object.fromEntries(Object.keys(primitive[side]).map((field) => [field, node?.[field]]).filter(([, value]) => value !== undefined));
        return { ...primitive, [side]: fields };
      }
      if ((primitive.op === "remove-node" && side === "before") || (primitive.op === "add-node" && side === "after")) return { ...primitive, node: (was(primitive.node.id) ?? { id: primitive.node.id, kind: primitive.node.kind }) as never };
      return primitive;
    };
    const made = (op: Operation): Set<string> => new Set(op.primitives.flatMap((one) => (one.op === "add-node" ? [one.node.id] : [])));
    const named = (op: Operation, ids: readonly string[]): readonly string[] => ids.filter((id) => was(id) !== undefined || made(op).has(id));
    return out.map((op) =>
      op.seq < served
        ? op
        : {
            ...op,
            primitives: op.primitives.map((one) => asServed(one, "before")),
            ...(op.inverse ? { inverse: op.inverse.map((one) => asServed(one, "after")) } : {}),
            reads: named(op, op.reads),
            writes: named(op, op.writes),
          },
    );
  };
  /** Who wrote one op, as this seat is told it: by name, else by id as it is served, else "Someone". */
  const writerOf = (lens: SeatLens | undefined, wrote: Operation | undefined, principal: Principal): string => {
    if (!servesPast(principal) && !(wrote && !isSharedSeat(principal) && authoredBy(wrote.author, principal))) return "Someone";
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
      const served = servedTo(author);
      const servedBehind = served < store.log.length;
      const at = (servedBehind ? revsServedTo(served) : current()).of(node, field);
      const wrote = at >= store.log.horizon ? store.log.opsFrom(at)[0] : undefined;
      out.push({
        node,
        field,
        theirs: ((lens || servedBehind ? seenBy(store, author) : store).graph.getNode(node) as Record<string, unknown> | undefined)?.[field],
        yours: undefined,
        by: writerOf(lens, wrote, author),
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
  /*
   * WHERE A SEAT IS SERVED BEHIND THE HEAD (a reader of an app that
   * publishes), each field's revision as it was served: the last write
   * before where it is served. Read once for each place it may be served.
   */
  let servedRevs: { readonly key: string; readonly revs: FieldRevisions } | undefined;
  const revsServedTo = (served: number): FieldRevisions => {
    const key = `${served}:${store.log.horizon}`;
    if (servedRevs?.key !== key) servedRevs = { key, revs: FieldRevisions.of(served > store.log.horizon ? store.log.opsFrom(store.log.horizon).filter((op) => op.seq < served) : [], { horizon: store.log.horizon }) };
    return servedRevs.revs;
  };
  const links = (op: Operation): string[] => op.primitives.flatMap((primitive) => (primitive.op === "remove-edge" ? [`${primitive.edge.kind} ${primitive.edge.from} ${primitive.edge.to}`] : []));
  const keptLinkDropped = (principal: Principal, ops: readonly Operation[]): boolean => {
    const served = servedTo(principal);
    const keeping = ops.filter((op) => op.keptBusy !== undefined && op.seq < served && links(op).length > 0);
    if (keeping.length === 0) return false;
    return busyServedTo(store, principal, keeping).some((op, at) => {
      const still = new Set(links(op));
      const dropped = keeping[at]!.primitives.filter((primitive) => primitive.op === "remove-edge" && !still.has(`${primitive.edge.kind} ${primitive.edge.from} ${primitive.edge.to}`));
      if (dropped.length === 0) return false;
      // Only a link the seat was sent: one with an end it did not see as the change was made never was (FR-55).
      const sees = sighted(principal) ? seesId(pastOf(store, keeping[at]!.seq), principal) : () => true;
      return dropped.some((primitive) => primitive.op === "remove-edge" && sees(primitive.edge.from) && sees(primitive.edge.to));
    });
  };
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
    behind: (principal, seq) => Number.isFinite(seq) && (Math.floor(seq) + 1 < store.log.horizon || (Math.floor(seq) >= servedTo(principal) && servedTo(principal) < store.log.length) || keptLinkDropped(principal, store.log.opsFrom(Math.max(0, Math.floor(seq) + 1)))),
    keptLinkDropped: (principal, ops) => keptLinkDropped(principal, ops),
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
    seenFor: (principal) => store.seenBy(principal),
    seenLog(principal) {
      const log = seenBy(store, principal).log.all();
      // Which visitor did what is the host's and that visitor's (`visitorsApart`), however the seat's view was held.
      const all = store.log.all();
      // Unsighted, an op is withheld only where it is kept as Busy (`busyServedTo`): it too names no session.
      if (!sighted(principal)) return visitorsKept(principal, log.some((op) => op.withheld) ? unattributed(principal, log, (op, at) => (all[at]?.id === op.id ? all[at]!.author : all.find((one) => one.id === op.id)?.author)) : log);
      // The seat's log holds every op in its place: who made one is the store's op at the same place.
      return visitorsKept(principal, unattributed(principal, log, (op, at) => (all[at]?.id === op.id ? all[at]!.author : all.find((one) => one.id === op.id)?.author)));
    },
    whoFor: (principal, who) => whoFor(store, principal, who),
    replayed(principal, ops) {
      if (isSharedSeat(principal) && visitorAskerOf(principal) === undefined) return [];
      if (servesPast(principal)) return shown(principal, ops);
      const served = new Map(this.seenLog(principal).map((op) => [op.id, op]));
      return ops.flatMap((op) => served.get(op.id) ?? []);
    },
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
      /*
       * WHERE THE SEAT IS SERVED BEHIND THE HEAD (a reader of an app that
       * publishes): stale against what it was served, the write that made
       * it so one it was served, and theirs as it was served it. A field
       * written only since is no conflict with what it read.
       */
      const served = servedTo(author);
      const servedBehind = served < store.log.length;
      const asServed = servedBehind ? revsServedTo(served) : revs;
      const stale = asServed.stale(claimed);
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
        for (const primitive of (servedBehind ? seenBy(store, author) : store).previewAll(calls, { author, ...(via !== undefined ? { via } : {}) }).primitives) {
          if (primitive.op === "patch-node") for (const [field, value] of Object.entries(primitive.after)) yours.set(`${primitive.id}\u0000${field}`, isUnset(value) ? undefined : value);
          // A long text rewritten in part is a splice (`longTextAsSplices`): yours is the text it leaves, of the text this seat was served.
          else if (primitive.op === "splice-text") {
            const key = `${primitive.id}\u0000${primitive.field}`;
            const text = yours.has(key) ? yours.get(key) : ((servedBehind ? seenBy(store, author) : store).graph.getNode(primitive.id) as Record<string, unknown> | undefined)?.[primitive.field];
            try {
              yours.set(key, typeof text === "string" ? applySplice(text, primitive) : undefined);
            } catch {
              yours.set(key, undefined);
            }
          }
        }
      } catch {
        return [];
      }
      return stale.map((entry) => {
        const rev = asServed.of(entry.node, entry.field);
        const wrote = rev >= store.log.horizon ? store.log.opsFrom(rev)[0] : undefined;
        // Theirs as the seat's view serves the record: a field naming what it may not see is cleared there too (FR-55).
        const theirs = ((lens || servedBehind ? seenBy(store, author) : store).graph.getNode(entry.node) as Record<string, unknown> | undefined)?.[entry.field];
        const mine = yours.get(`${entry.node}\u0000${entry.field}`);
        return {
          node: entry.node,
          field: entry.field,
          theirs,
          yours: lens && namesUnseen(mine, lens.sees) ? undefined : mine,
          by: writerOf(lens, wrote, author),
          rev,
          saw: entry.rev,
        };
      });
    },
  };
}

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

/** Whether a field of a record is one the seat's sight keeps from it (Roadmap f-field-sight): when it was last written is not the seat's to learn either. */
export function keptField(lens: SeatLens, id: string, field: string): boolean {
  const kind = lens.kindOf(id);
  return kind !== undefined && lens.kept?.({ id, kind })?.(field) === true;
}

/** `{ mark }`, the seat's own mark on the ids it mints (`Store.seatMarkOf`); nothing for a seat that is nobody. */
export function markOf(store: { seatMarkOf(seat: Principal): string | undefined }, seat: Principal): { mark?: string } {
  const mark = store.seatMarkOf(seat);
  return mark === undefined ? {} : { mark };
}
