import { UNSET, writesOf, type Primitive } from "../graph/primitives.js";
import { untouchedPrimitive } from "../graph/touched.js";
import type { AnyGraphNode, GraphEdge } from "../graph/types.js";
import { actingAs } from "../permissions/policy.js";
import type { Principal } from "../permissions/types.js";
import { serveAlong, type FieldWriter, type Timeline } from "./served.js";
import { DECLINES } from "./tidying.js";
import { unseatedOp } from "../binding-served.js";
import type { Author, Operation } from "./types.js";
import type { BusyMarks } from "./busy-held.js";
import { busyPiece, presentPiece } from "../serving-part.js";

/**
 * A LOG A SEAT MAY NOT FULLY SEE IS REDACTED, NOT GAPPED (FR-16).
 *
 * A store that keeps some records from a seat cannot simply drop the ops
 * that touched them: a log is contiguous by construction (undo, replay and
 * `OperationLog.from` all count on it), and a hole would also say less than
 * the truth — something did happen there. So the op stays, as a WITHHELD
 * op: its place in the log and nothing that says what it was.
 */

/** What a withheld op says it was, wherever it is read out. */
export const WITHHELD_INTENT = "A change you cannot see";

/** Who a withheld op says made it: nobody this seat may be told about. */
export const WITHHELD_AUTHOR: Author = { kind: "system", id: "withheld", name: "Someone" };

/** Whether an op is one a store withheld from the seat reading it. */
export function isWithheld(op: Pick<Operation, "withheld">): boolean {
  return op.withheld === true;
}

/** The record ids a primitive touches: the ones it writes. */
export const touchedBy: (primitive: Primitive) => readonly string[] = writesOf;

/**
 * WHAT ONE SEAT IS SERVED (FR-55): the judgment a log is redacted by.
 * `sees` is the seat's sight — the ids it may be told. `shows` is what it
 * is served: a record it sees, unless a field the record cannot do without
 * names one it may not see. `served` is a record as the seat receives it,
 * and `optional` says whether a kind's field may be left off one. A bare
 * `(id) => boolean` is a lens that clears nothing: a record whose field
 * names an unseen id is not served at all.
 */
export interface SeatLens {
  readonly sees: (id: string) => boolean;
  /** Which seats a person is bound to this reader may be told (`seatsKept`): none, unless said. */
  readonly keepsSeat?: (seat: string) => boolean;
  readonly shows: (id: string) => boolean;
  readonly served: <N extends { readonly id: string; readonly kind: string }>(node: N) => N | undefined;
  /** A record as the seat is served it, given who wrote each field's value: the seat's own words are served as written (FR-55). */
  readonly servedWith: <N extends { readonly id: string; readonly kind: string }>(node: N, writer: FieldWriter) => N | undefined;
  /** The seat whose words these are — the person, for an agent acting for one. */
  readonly actor?: string;
  readonly optional: (kind: string, field: string) => boolean;
  /**
   * WHICH FIELDS OF A RECORD ITS SIGHT KEEPS FROM THE SEAT (Roadmap
   * f-field-sight), and the log as a seat so kept is served it: set by
   * `@graview/core/field-sight` on the lens it makes.
   */
  readonly kept?: (node: { readonly id: string; readonly kind: string }) => ((field: string) => boolean) | undefined;
  readonly redact?: (ops: readonly Operation[]) => Operation[];
  /** The kind of a record, by id, when it is known: for a patch, whose primitive does not say. */
  readonly kindOf: (id: string) => string | undefined;
  /** The store's graph now and the log that led to it, so an op is judged where it stood (`serveAlong`). */
  readonly timeline?: Timeline;
  /**
   * THIS LENS AS OF NOW, ITS JUDGMENTS KEPT: each id judged once, each
   * record served once, for one reading of a store that does not change
   * while it is read — a log redacted, a snapshot served. A lens follows
   * the store as it is asked (FR-51); a pinned one is thrown away after the
   * reading it was made for, so it never answers for a store that moved.
   */
  readonly pin?: () => SeatLens;
  /**
   * WHETHER ANYTHING IS KEPT FROM THIS SEAT AT ALL (`hidesFrom`), when the
   * lens can say. When nothing is, a log is served to it as it is (FR-67):
   * no judgment of what a record or a link was can withhold an op from a
   * seat that may see everything.
   */
  readonly hides?: () => boolean;
  /** Whether the seat is told when each record was made and last touched, and by whom (`toldTouches`): absent, it is. */
  readonly toldTouches?: () => boolean;
  /** A record whose four name a seat since bound to a person, said as that person (`seatView`). */
  readonly reboundTouches?: <N extends object>(node: N) => N;
  /** The app as it is now, for a seat served nothing of its past (`servesPast`): absent, the seat is served the past its sight shows. */
  readonly present?: PresentNow;
  /** What the store keeps as Busy, for a seat served it as it read once kept so (`busyOp`): absent or undefined, nothing is. */
  readonly busy?: () => BusyMarks | undefined;
  /** A room's messages as a seat served the app as it is now is served them, and the changes that write them (`talkApart`): absent, as they are. */
  readonly talk?: TalkApart;
}

/** A room's messages, and the changes that write them, as a seat told no account but its own is served them (`talkApart`). */
export interface TalkApart {
  readonly node: <N extends { readonly id: string; readonly kind: string }>(message: N) => N;
  readonly primitives: (primitives: readonly Primitive[], lens: SeatLens) => readonly Primitive[];
  readonly ops: (ops: readonly Operation[], lens: SeatLens) => readonly Operation[];
}

/**
 * THE APP AS IT IS NOW, AS ONE SEAT IS SERVED IT: what a log is served by
 * to a seat that is served nothing of the app's past (`presentOnly`).
 */
export interface PresentNow {
  /** A record as the seat is served it now, or undefined where it is not there or not served. */
  readonly node: (id: string) => ({ readonly id: string; readonly kind: string } & Record<string, unknown>) | undefined;
  /** Whether a link is there now. */
  readonly linked: (edge: GraphEdge) => boolean;
  /** Whether the seat made this change itself. */
  readonly own: (op: Operation) => boolean;
  /** Who made a change, as such a seat is told it: by nobody's account, the same name for the same author within this app. */
  readonly someone: (author: Author) => Author;
  /** A batch as such a seat is told it of a change it did not make: the same for one batch within this app, and no session it may tie to anybody. */
  readonly batchApart: (batch: string) => string;
  /** Whether the seat made any change of a batch, whoever else wrote in it: absent, judged by the changes served with it. */
  readonly ownsBatch?: (batch: string) => boolean;
  /** Whether a suggestion, by its op's id, still waits for an answer. */
  readonly waiting: (suggestion: string) => boolean;
}

/** Whether any field of a record — not its id or kind — names what `sees` says no to. */
const fieldsNameUnseen = (node: object, sees: (id: string) => boolean): boolean =>
  Object.entries(node).some(([key, value]) => key !== "id" && key !== "kind" && namesUnseen(value, sees));

/** A lens over a bare sight: it serves a record whole or not at all. */
export function lensOf(seeing: SeatLens | ((id: string) => boolean)): SeatLens {
  if (typeof seeing !== "function") return seeing;
  const sees = seeing;
  const served = <N extends { readonly id: string; readonly kind: string }>(node: N) => (sees(node.id) && !fieldsNameUnseen(node, sees) ? node : undefined);
  return {
    sees,
    shows: sees,
    served,
    servedWith: served,
    optional: () => false,
    kindOf: () => undefined,
  };
}

/**
 * WHETHER A VALUE NAMES ANYTHING THE SEAT MAY NOT SEE (FR-55): any string
 * in it, at any depth, a value or a key, that is an unseen record's id. An
 * id is minted from a label, so an id a seat is served is the name of what
 * it was kept from.
 */
export function namesUnseen(value: unknown, sees: (id: string) => boolean): boolean {
  if (typeof value === "string") return !sees(value);
  if (value === null || typeof value !== "object") return false;
  // Walked without copying: a served log asks this of every op in it.
  if (Array.isArray(value)) {
    for (let at = 0; at < value.length; at++) if (namesUnseen(value[at], sees)) return true;
    return false;
  }
  for (const key in value) {
    if (!Object.hasOwn(value, key)) continue;
    if (!sees(key) || namesUnseen((value as Record<string, unknown>)[key], sees)) return true;
  }
  return false;
}

/**
 * Whether an op touched, read or named anything `sees` says no to: then it
 * is withheld whole, because its sentence ("Book a test drive for Freya")
 * names what it touched as surely as its primitives do.
 */
export function touchesUnseen(op: Operation, sees: (id: string) => boolean): boolean {
  const unseen = (id: string) => !sees(id);
  return op.primitives.some((primitive) => touchedBy(primitive).some(unseen)) || [...op.writes, ...op.reads].some(unseen) || (op.mutation !== null && namesUnseen(op.mutation.args, sees));
}

/**
 * A PRIMITIVE AS A SEAT RECEIVES IT, or nothing (FR-55). One that touches a
 * record the seat is not served goes. A record it adds is served as the
 * seat's view serves it — a field naming an unseen record cleared, or the
 * primitive dropped when that field is one the record cannot do without,
 * so a client never adds a record that fails its own declaration. A patch
 * that wrote such a field says the field was cleared, as the view shows
 * it; one it cannot clear goes. A removal needs only the record's id.
 * A splice whose text names an unseen record goes.
 */
function servedPrimitive(primitive: Primitive, lens: SeatLens): Primitive | undefined {
  if (!touchedBy(primitive).every(lens.shows)) return undefined;
  switch (primitive.op) {
    case "add-node": {
      const node = lens.served(primitive.node);
      return node ? (node === primitive.node ? primitive : { op: "add-node", node }) : undefined;
    }
    case "remove-node": {
      const node = primitive.node;
      if (!fieldsNameUnseen(node, lens.sees)) return primitive;
      return { op: "remove-node", node: Object.fromEntries(Object.entries(node).filter(([key, value]) => key === "id" || key === "kind" || !namesUnseen(value, lens.sees))) as typeof node };
    }
    case "patch-node": {
      const kind = lens.kindOf(primitive.id);
      const after: Record<string, unknown> = {};
      for (const [field, value] of Object.entries(primitive.after)) {
        if (!namesUnseen(value, lens.sees)) after[field] = value;
        else if (kind !== undefined && lens.optional(kind, field)) after[field] = UNSET;
        else return undefined;
      }
      const before = Object.fromEntries(Object.entries(primitive.before).filter(([, value]) => !namesUnseen(value, lens.sees)));
      return { op: "patch-node", id: primitive.id, before, after };
    }
    case "add-edge":
    case "remove-edge":
      return namesUnseen(primitive.edge, lens.sees) ? undefined : primitive;
    case "splice-text":
      // Part of a text: one whose text is an unseen record's id goes, as a patch it could not clear does.
      return namesUnseen(primitive.removed, lens.sees) || namesUnseen(primitive.inserted, lens.sees) ? undefined : primitive;
  }
}

/**
 * THE OP AS A SEAT THAT MAY NOT SEE IT RECEIVES IT. Its id, seq, batch and
 * time stand, and a publish's seq it serves readers through
 * (`publishedThrough`); who made it, what it meant and the call go. Its
 * primitives keep the ones that touch only what the seat is served, as it
 * is served them (FR-55) — a change to a record the seat can see still
 * reaches it, or its copy of the graph would go stale, and no id of what it
 * may not see rides along in a field — and its reads and writes keep only
 * served ids, so an undo the seat asks for is still blocked by it where it
 * should be. A bare function judges ids alone: it says no seat quoted in
 * a text apart, so a host serving a seat kept apart from the others (one
 * that came by a link) passes its lens, never a function.
 */
export function withhold(op: Operation, seeing: SeatLens | ((id: string) => boolean), served?: readonly Primitive[]): Operation {
  const lens = lensOf(seeing);
  const primitives =
    served ??
    op.primitives.flatMap((primitive) => {
      const one = servedPrimitive(primitive, lens);
      return one ? [one] : [];
    });
  const kept = (id: string) => lens.shows(id) && isRecord(lens, id);
  return {
    id: op.id,
    seq: op.seq,
    batch: op.batch,
    author: WITHHELD_AUTHOR,
    intent: WITHHELD_INTENT,
    mutation: null,
    primitives,
    reads: op.reads.filter(kept),
    writes: op.writes.filter(kept),
    at: op.at,
    ...(op.undoes !== undefined ? { undoes: op.undoes } : {}),
    // How far readers are served, a seq and nothing else: a reader's page draws the app through it, as the server serves it (`servedBehind`).
    ...(op.publishedThrough !== undefined ? { publishedThrough: op.publishedThrough } : {}),
    withheld: true,
  };
}

/**
 * Every op of a log as a seat receives it: what it may see as it is, the
 * rest withheld in place. An op is withheld when it touches a record the
 * seat is not served, or names one it may not see ANYWHERE — its call, its
 * sentence, its author, a field value in a primitive or its inverse
 * (FR-55). One withheld already is withheld again under this seat's lens.
 * A bare function judges ids alone: it says no seat quoted in a text apart,
 * so a host serving a seat kept apart from the others (one that came by a
 * link) passes its lens, never a function.
 */
export function redact(ops: readonly Operation[], seeing: SeatLens | ((id: string) => boolean)): Operation[] {
  const lens = lensOf(seeing);
  return presentOnly(redactSighted(ops, lens), lens, undefined, ops);
}

/** `redact` but for what a seat served only the present is kept from (`presentOnly`): as its sight alone serves the ops. `busy: false` leaves what is kept as Busy to the caller, which serves it over these (`busyOps`). */
export function redactSighted(ops: readonly Operation[], seeing: SeatLens | ((id: string) => boolean), options?: { readonly busy: false }): Operation[] {
  // One reading of the store, whatever its length: every id and record judged once in it.
  const given = lensOf(seeing);
  // What is kept as Busy is served as it read once kept so, whatever else is kept from the seat (`busyOp`).
  const busy = options?.busy === false ? undefined : given.busy?.();
  // A seat from whom nothing is kept is served the log as it is (FR-67).
  if (given.hides?.() === false) return busy ? [...busyPiece().busyOps(ops, busy)] : [...ops];
  const lens = given.pin?.() ?? given;
  // And no seat a person is bound to, in any op: that is the host's alone (Roadmap f-invite-binds-existing-person).
  let served = undoesFollow(judgedOps(ops, lens), lens).map((op) => unseatedOp(op, lens.keepsSeat)).map((op) => (lens.toldTouches?.() === false ? untouchedOp(op) : op)).map(saysOnlyWhatItServes);
  // A room's messages as a seat that came by the link is served them, where it is served the past (`talkApart`): a seat served only the present is served them so later (`presentOnly`).
  if (given.talk && !given.present) served = given.talk.ops(served, lens) as Operation[];
  return busy ? [...busyPiece().busyOps(served, busy)] : served;
}

/**
 * A LOG AS A SEAT SERVED ONLY THE PRESENT RECEIVES IT (`servesPast`): what
 * `@graview/core/serving` serves it by (`ops/present-only.ts`). A seat whose
 * lens has no `present` is served the ops as given. `given`, the ops as the
 * store keeps them, one for one: each withheld op not the seat's own is
 * served under its batch apart (`PresentNow.batchApart`).
 */
export function presentOnly(ops: readonly Operation[], lens: SeatLens, latest?: Latest, given?: readonly Operation[]): Operation[] {
  if (!lens.present) return [...ops];
  // The piece serves a room's messages as the seat is served them first (`talkApart`).
  return presentPiece().presentOnly(ops, lens, latest, given);
}

/** Where in a list of ops each field, record and link was last written: what a seat served only the present is served the value by. */
export interface Latest {
  readonly fields: Map<string, number>;
  readonly adds: Map<string, number>;
  /** And each link's: only the op that made it last serves it, and one before is served again once a later one takes it away or makes it again. */
  readonly edges?: Map<string, number>;
}

/**
 * A WITHHELD OP SAYS ONLY THE RECORDS ITS SERVED PRIMITIVES TOUCH (Graview
 * HQ feature:f-sight-binds-the-owner): a record the seat sees that the op
 * read or wrote only through what is kept — the two people a hidden match
 * joins — is not said beside it, or the withheld op would say who drew
 * whom. Judged last, as it leaves: what the seat's lens weighed it by is
 * the op as withheld.
 */
export function saysOnlyWhatItServes(op: Operation): Operation {
  if (op.withheld !== true || (op.reads.length === 0 && op.writes.length === 0)) return op;
  const touched = new Set(op.primitives.flatMap(touchedBy));
  const reads = op.reads.filter((id) => touched.has(id));
  const writes = op.writes.filter((id) => touched.has(id));
  return reads.length === op.reads.length && writes.length === op.writes.length ? op : { ...op, reads, writes };
}

/**
 * NOR WHEN A RECORD WAS MADE OR TOUCHED, AND BY WHOM (`touched.ts`), to a
 * seat that is told none of them (`toldTouches`): none rides in what an op
 * carries, and each op says it stamps nothing (`stamps: false`), so what
 * the seat folds of its log holds none either, as what it is served does.
 */
function untouchedOp(op: Operation): Operation {
  const primitives = op.primitives.map(untouchedPrimitive);
  const inverse = op.inverse?.map(untouchedPrimitive);
  return { ...op, primitives, ...(inverse ? { inverse } : {}), stamps: false };
}

/**
 * AN UNDO OF WHAT A SEAT MAY NOT SEE IS WITHHELD WITH IT: its sentence quotes
 * what it took back. Asked of the store's own log, down the chain, so a slice
 * (a socket's push, a poll) answers as the whole log does; one whose target
 * the log no longer holds cannot be vouched for, so its sentence goes too.
 */
function undoesFollow(served: readonly Operation[], lens: SeatLens): Operation[] {
  let byId: Map<string, Operation> | undefined;
  const kept = (op: Operation): boolean => {
    const log = lens.timeline?.log.all();
    if (!log) return false;
    byId ??= new Map(log.map((one) => [one.id, one]));
    for (let at = op.undoes; at !== undefined; ) {
      // On a timeline that holds part of the log, the change taken back is asked of it (`Timeline.find`).
      const target = byId.get(at) ?? lens.timeline?.find?.(at);
      if (!target) return true;
      if (judgedOps([target], lens)[0]!.withheld) return true;
      at = target.undoes;
    }
    return false;
  };
  // A seat from whom nothing is kept (`toldTouches`) may be told any sentence: an undo is served it as it is, whatever it took back.
  if (lens.toldTouches?.() === true) return [...served];
  return served.map((op) => (op.undoes === undefined || op.withheld || DECLINES.liftTold?.(op, lens as never) || !kept(op) ? op : withhold(op, lens, op.primitives)));
}

/** The ops as this seat is served each on its own. */
function judgedOps(ops: readonly Operation[], lens: SeatLens): Operation[] {
  if (lens.redact) return lens.redact(ops);
  /*
   * ALONG THE STORE'S HISTORY, when the lens knows it: each primitive judged
   * by whether its record was served just before it and just after, so the
   * ops a seat is served fold to the snapshot it is served (`serveAlong`).
   */
  if (lens.timeline) {
    const judge = {
      served: (node: AnyGraphNode, writer: FieldWriter) => lens.servedWith(node, writer),
      edgeClean: (edge: GraphEdge) => !namesUnseen(edge, lens.sees),
      sees: lens.sees,
      names: (value: unknown) => namesUnseen(value, lens.sees),
    };
    return serveAlong(ops, lens.timeline, judge).map(({ op, primitives, faithful }) => (!op.withheld && faithful ? whole(op, lens, primitives) : undefined) ?? withhold(op, lens, primitives));
  }
  return ops.map((op) => (!op.withheld && !touchesUnseen(op, lens.shows) ? whole(op, lens) : undefined) ?? withhold(op, lens));
}

/**
 * AN OP SERVED WHOLE, when what it did is all the seat's to know: as it is
 * when it names nothing hidden, and with its reads and writes trimmed of
 * what is hidden when that is the only place it does — what it looked at
 * is not the seat's to be told, what it did is. A string its primitives are
 * served with, as the seat is served them, is the seat's to read anywhere
 * in it — a field value the seat wrote, in a patch and in the inverse that
 * would put it back — and so is its call, when the call was the seat's own
 * (FR-55). Otherwise its call, sentence, author and inverse are not
 * trimmed: an act's sentence is made from its call ("Compare with Freya
 * Davies"), so one that names a hidden record anywhere withholds the op.
 */
export function whole(op: Operation, lens: SeatLens, served?: readonly Primitive[]): Operation | undefined {
  /*
   * A LINK IT IS NOT SERVED IS NO PART OF WHAT IT DID (FR-55): a removal
   * takes a record's links to what the seat may not see with it, and the
   * undo puts them back. Left out of the op and of what would put it back,
   * the op reads as it would had there been no such link. One that did
   * nothing else is withheld: who made it and why are not the seat's.
   */
  /*
   * WHAT WOULD PUT IT BACK names exactly what its primitives name — an
   * inverse is the same primitives turned round — so they are judged in
   * its place, unless a format-1 op kept an inverse of its own.
   */
  let putBack: readonly Primitive[] = op.inverse ?? op.primitives;
  if (served && served.length < op.primitives.length) {
    if (!served.length) return;
    putBack = putBack.filter((one) => touchedBy(one).every(lens.shows));
    // What puts it back is now its served primitives' own: a format-1 inverse it kept is of the whole op.
    const { inverse: _whole, ...rest } = op;
    op = { ...rest, primitives: served };
  }
  /*
   * WHAT IT READ, AS RECORDS THE SEAT SEES (FR-55). An act that looked for a
   * record that is not there read its absence, and one that looked for a
   * hidden one read nothing the seat may be told: both are left out alike,
   * or the reads of a seat's own act would say which guess was real.
   */
  const kept = (id: string) => lens.sees(id) && isRecord(lens, id);
  const reads = op.reads.filter(kept);
  /*
   * WHAT IT WROTE, AS ITS PRIMITIVES SAY IT (FR-67). An id it wrote that
   * names no record is the end of a link it served the seat — a repair
   * removing a dangling one — and stays: the primitive names it already.
   */
  const touched = new Set(op.primitives.flatMap(touchedBy));
  const writes = op.writes.filter((id) => kept(id) || (lens.sees(id) && touched.has(id)));
  const tidy = reads.length === op.reads.length && writes.length === op.writes.length ? op : { ...op, reads, writes };
  /*
   * ANOTHER AUTHOR'S SENTENCE, ONLY IF ITS READER SEES WHAT IT READ. A
   * sentence names records by their labels, which no id check catches;
   * the op says which records its `describe` read, and a seat that may not
   * see one of them is served the op withheld. The seat's own sentences
   * were worded from its own view.
   */
  const own = lens.actor !== undefined && actingAs(op.author as Principal).id === lens.actor;
  if (!own && op.described?.some((id) => !lens.sees(id))) return undefined;
  // One of the host's acts is its maker's alone (Graview HQ feature:f-host-backed-kinds): its sentence may name what the host serves no other seat.
  if (!own && op.hostActed !== undefined) return undefined;
  if (!namesUnseen(op, lens.sees)) return tidy;
  const said = new Set<string>();
  const collect = (value: unknown): void => {
    if (typeof value === "string") said.add(value);
    else if (Array.isArray(value)) for (const inner of value) collect(inner);
    else if (value !== null && typeof value === "object") for (const [key, inner] of Object.entries(value)) {
      said.add(key);
      collect(inner);
    }
  };
  /*
   * THE SEAT'S OWN WORDS EXCUSE ONLY WHAT IT WROTE. A value the primitives
   * are served with (the seat wrote it, or it would have been cleared) may
   * stand in the inverse that puts it back; the call may name what the
   * seat said only when the call is the seat's own. Another author's call,
   * sentence and name are judged by sight alone, whatever the seat wrote.
   */
  if (served) collect(served);
  const told = (id: string) => lens.sees(id) || said.has(id);
  if (namesUnseen(putBack, told)) return undefined;
  // The seat's own sentence is worded from its own call.
  if (own && op.mutation) collect([op.mutation.args, op.intent]);
  return namesUnseen({ ...tidy, primitives: [], inverse: [] }, own ? told : lens.sees) ? undefined : tidy;
}

/** Whether an id names a record the store knows — in the graph or its log — when the lens can say; a bare sight cannot, and keeps every id. */
function isRecord(lens: SeatLens, id: string): boolean {
  return lens.timeline === undefined || lens.kindOf(id) !== undefined;
}
