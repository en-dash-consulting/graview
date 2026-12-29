import { isBindingAct, rootOfChain } from "../binding-served.js";
import { PERSON_SEAT } from "../graph/archived.js";
import { GraphError } from "../graph/graph.js";
import type { Primitive } from "../graph/primitives.js";
import { madeOwnPerson } from "../permissions/policy.js";
import { PUBLISHING } from "../publish.js";
import { TYPING } from "../text/typing-hook.js";
import { inverseOf } from "./inverse.js";
import type { LogReading } from "./log.js";
import { DECLINES, type KeptDecline } from "./tidying.js";
import type { Operation } from "./types.js";
import { isWithheld } from "./withheld.js";
import { knownAcrossCopies } from "../across-copies.js";

export interface UndoBlock {
  /** The op that read something the undo target wrote. */
  readonly op: Operation;
  /** The node ids it read that the target wrote. */
  readonly overlap: readonly string[];
}

/**
 * WHY AN UNDO WAS REFUSED, AS A CODE A HOST READS instead of the sentence
 * (HQ feature:f-core-exports-visitor-key-helpers). One a cause, closed:
 *
 * - `nothing-to-undo` — no batch given, or nothing live in it: already
 *   undone, or never applied.
 * - `not-after-horizon` — a batch the log holds no op of past its undo
 *   horizon: archived, or never made.
 * - `puts-back-before-horizon` — an undo, a redo or a Restore to here that
 *   would put back a change made before the undo horizon.
 * - `publish-before-horizon` — a publish whose predecessor is behind it.
 * - `across-declaration-change` — done before the app's declaration
 *   changed.
 * - `declaration-change` — a change to the declaration itself, taken back
 *   as a job of its own.
 * - `unseen` — a change the seat cannot see, or part of one.
 * - `depends-on-unseen` — a later change the seat cannot see depends on it.
 * - `depends-on-later` — a later operation the seat sees depends on it
 *   (`includeBatches` names what to bring along).
 * - `binding-changed` — the record was removed, or whose record it is
 *   changed, since.
 * - `moved-to-another-person` — what it linked was moved to another
 *   person's record since.
 * - `module-toggle` — turning a module off or on.
 * - `sent-out` — what a connection sent out.
 * - `host-acted` — records kept outside this app.
 *
 * A code says no more than the sentence beside it does: a seat refused
 * over a change it cannot see is told `unseen` or `depends-on-unseen`,
 * never the code the change itself would have been refused with.
 */
export type UndoRefusalCode =
  | "nothing-to-undo"
  | "not-after-horizon"
  | "puts-back-before-horizon"
  | "publish-before-horizon"
  | "across-declaration-change"
  | "declaration-change"
  | "unseen"
  | "depends-on-unseen"
  | "depends-on-later"
  | "binding-changed"
  | "moved-to-another-person"
  | "module-toggle"
  | "sent-out"
  | "host-acted";

/** Every `UndoRefusalCode`, in the order the check judges them. */
export const UNDO_REFUSAL_CODES: readonly UndoRefusalCode[] = Object.freeze([
  "nothing-to-undo",
  "not-after-horizon",
  "unseen",
  "module-toggle",
  "sent-out",
  "host-acted",
  "publish-before-horizon",
  "puts-back-before-horizon",
  "across-declaration-change",
  "declaration-change",
  "binding-changed",
  "moved-to-another-person",
  "depends-on-unseen",
  "depends-on-later",
] as const);

export type UndoCheck =
  | { readonly ok: true; readonly ops: readonly Operation[] }
  | {
      readonly ok: false;
      readonly ops: readonly Operation[];
      readonly blockedBy: readonly UndoBlock[];
      /** Batches that would have to come along for the undo to be legal. */
      readonly includeBatches: readonly string[];
      readonly message: string;
      /**
       * Why, as a refusal's code (FR-46): `missing` when there is nothing
       * live to take back, `forbidden` when it is a change the seat cannot
       * see. Absent, the undo is blocked (`invalid`).
       */
      readonly reason?: "missing" | "forbidden";
      /** Which cause refused it (`UndoRefusalCode`), for a host to read instead of the sentence. */
      readonly code: UndoRefusalCode;
    };

/** An undo check that said no. */
export type UndoRefused = Extract<UndoCheck, { readonly ok: false }>;

/**
 * AN UNDO THAT CANNOT RUN, AND WHY (FR-18): a later op read what it wrote
 * (`blockedBy` names each, with what it read), it would reach back across a
 * declaration change or behind the undo horizon (FR-23), or there was
 * nothing live to undo. `check` is the `canUndo` answer it was refused on,
 * so a host can offer to bring the blocking batches along
 * (`check.includeBatches`) without asking again.
 *
 * Still a `GraphError`: a caller that caught those before catches this.
 */
export class UndoBlockedError extends GraphError {
  constructor(readonly check: UndoRefused) {
    super(check.message);
    this.name = "UndoBlockedError";
  }

  /** Which cause refused it (`UndoRefusalCode`): read this, never the sentence. */
  get code(): UndoRefusalCode {
    return this.check.code;
  }

  /** The ops in the way, with what each read that the undo would take back. */
  get blockedBy(): readonly UndoBlock[] {
    return this.check.blockedBy;
  }
}

/**
 * The refusal of taking back `op` when the root of its chain, as the log
 * holds it (`root`), still undoes a change the log no longer holds: that
 * change was made before the undo horizon at `horizon`, and cannot be judged
 * as the act it was. Undefined when the chain begins inside the log, and
 * for a stop the checkpoint kept (`declines`), which `@graview/core/tidying`
 * judges by what it kept of it where it is loaded. Every store says it in these words, the memory store and the
 * port alike.
 */
export function behindTheHorizon(op: Operation, root: Operation, horizon: number, declines?: Readonly<Record<string, KeptDecline>>): UndoRefused | undefined {
  if (root.undoes === undefined) return undefined;
  if (DECLINES.undoRefusal && Object.values(declines ?? {}).some((kept) => kept.id === root.id && kept.stop !== undefined)) return undefined;
  return {
    ok: false,
    ops: [],
    blockedBy: [],
    includeBatches: [],
    reason: "missing",
    code: "puts-back-before-horizon",
    message: `Cannot undo "${op.intent}" here: the change it puts back was made before the undo horizon at op ${horizon}, and undo does not reach behind it.`,
  };
}

/**
 * Undoing an op out of order is legal exactly when no later live op read
 * something it wrote. That is a checkable condition rather than a policy —
 * so when it fails the framework can name the blocking op and offer to bring
 * it along, instead of refusing or corrupting state.
 */
export function checkUndo(
  log: LogReading,
  batchIds: readonly string[],
  options: UndoCheckOptions = {},
): UndoCheck {
  const targets = new Set(batchIds);
  const undone = log.undoneIds();
  const all = log.all();
  const ops = all.filter((op) => targets.has(op.batch) && !undone.has(op.id) && !madeOwnPerson(op));

  /*
   * NOT BEHIND THE UNDO HORIZON (FR-23). A compacted log holds nothing
   * before its checkpoint, so a batch it holds no op of is behind the
   * horizon, or was never made: either way there is nothing here to put
   * back, and the sentence names where history stops.
   */
  const horizon = [...log.epochs()].reverse().find((epoch) => epoch.horizon);
  if (horizon) {
    const held = new Set(all.map((op) => op.batch));
    const behind = batchIds.filter((id) => !held.has(id));
    if (behind.length > 0) {
      return {
        ok: false,
        ops,
        blockedBy: [],
        includeBatches: [],
        reason: "missing",
        code: "not-after-horizon",
        message: `Cannot undo ${behind.map((id) => `batch ${id}`).join(", ")}: it is not after the undo horizon at op ${horizon.seq}${horizon.at ? ` (${horizon.at})` : ""}. What was done before the horizon is archived, and undo does not reach behind it.`,
      };
    }
  }

  if (ops.length === 0) {
    return {
      ok: false,
      ops,
      blockedBy: [],
      includeBatches: [],
      reason: "missing",
      code: "nothing-to-undo",
      message:
        batchIds.length === 0
          ? "No batch given to undo"
          : `Nothing live to undo in ${batchIds.join(", ")} — already undone, or never applied`,
    };
  }

  /*
   * NOT A CHANGE YOU CANNOT SEE (FR-16). A withheld op is only what this
   * seat was served of it, and taking it back is for somebody who can see
   * it; the
   * sentence says so without saying what it was.
   */
  if (ops.some(isWithheld)) {
    return {
      ok: false,
      ops,
      blockedBy: [],
      includeBatches: [],
      reason: "forbidden",
      code: "unseen",
      message: ops.every(isWithheld)
        ? "Cannot undo a change you cannot see: only somebody who can see it can take it back."
        : "Cannot undo this here: part of it is a change you cannot see, and only somebody who can see it can take it back.",
    };
  }

  /*
   * NOT A MODULE TURNED OFF OR ON (FR-12). It touches no record, so there
   * is nothing to put back, and the workspace's set is changed by turning
   * the module the other way — which is the host's to do.
   */
  if (ops.some((op) => op.enabledModules !== undefined)) {
    return {
      ok: false,
      ops,
      blockedBy: [],
      includeBatches: [],
      code: "module-toggle",
      message: "Cannot undo turning a module off or on: it is changed by turning the module the other way.",
    };
  }

  /*
   * NOT WHAT A CONNECTION SENT OUT (Roadmap f-sync-guest-changes-in-history).
   * The op changed nothing here, and what it says went out went out: an
   * invitation is in somebody's inbox. The guests change by changing them
   * here, which the next pass sends.
   */
  if (ops.some((op) => op.sentOut !== undefined)) {
    return {
      ok: false,
      ops,
      blockedBy: [],
      includeBatches: [],
      code: "sent-out",
      message: ops.every((op) => op.sentOut === undefined || op.sentOut.refused)
        ? "Nothing to take back: nothing went out."
        : "Nothing to take back: an invitation already went out. Change the guests here, and the next pass sends that.",
    };
  }

  /*
   * NOT ONE OF THE HOST'S ACTS (Graview HQ feature:f-host-backed-kinds). It
   * changed records the host keeps, which this app never held: what it did
   * is the host's to take back, by an act of its own where it has one.
   */
  if (ops.some((op) => op.hostActed !== undefined)) {
    return { ok: false, ops, blockedBy: [], includeBatches: [], code: "host-acted", message: "This changed records kept outside this app, which it can't take back here." };
  }

  /*
   * NOT A PUBLISH WHOSE PREDECESSOR IS BEHIND THE UNDO HORIZON (Roadmap
   * f-publishing-lifecycle, FR-23): said by `@graview/core/publishing`,
   * loaded wherever a store of an app that publishes is served.
   */
  const unpublishable = horizon && ops.some((op) => op.publishedThrough !== undefined) ? PUBLISHING.undo?.(log, ops, horizon) : undefined;
  if (unpublishable) return { ok: false, ops, blockedBy: [], includeBatches: [], code: "publish-before-horizon", message: unpublishable };

  /*
   * NOT PUTTING BACK A CHANGE MADE BEFORE THE UNDO HORIZON (FR-23). An undo
   * of an undo is judged as the change at the root of its chain, and a
   * compacted log may no longer hold that change: the checkpoint keeps the
   * graph it made, not the act, nor who made it. A stop is the one it keeps
   * enough of (`Epoch.declines`), and `@graview/core/tidying` judges it.
   */
  if (ops.some((op) => op.undoes !== undefined)) {
    const byId = new Map(all.map((op) => [op.id, op] as const));
    const begins = horizon?.seq ?? all[0]?.seq ?? 0;
    for (const op of ops) {
      const refused = behindTheHorizon(op, rootOfChain(op, (id) => byId.get(id)), begins, horizon?.declines);
      if (refused) return { ...refused, ops };
    }
  }

  const writes = new Set<string>();
  for (const op of ops) for (const id of op.writes) writes.add(id);
  const earliest = Math.min(...ops.map((op) => op.seq));

  /*
   * NOT ACROSS A DECLARATION CHANGE (FR-27). An op from before the change
   * carries an inverse written in the old declaration's words: putting it
   * back would write the old shape into the new graph. The change is named,
   * since it is what stands in the way, not anything a person did since.
   */
  const crossed = log.epochs().find((epoch) => epoch.change !== undefined && epoch.seq > earliest);
  if (crossed) {
    const before = ops.find((op) => op.seq < crossed.seq)!;
    return {
      ok: false,
      ops,
      blockedBy: [],
      includeBatches: [],
      code: "across-declaration-change",
      // The upgrade itself stood in its own way: "it was done before the declaration changed (migration 1→2 …)", of migration 1→2 (W-185).
      message: `Cannot undo "${before.intent}": ${before.intent === crossed.change ? "it changed the declaration" : `it was done before the declaration changed (${crossed.change})`}, and undo does not reach back across that change.`,
    };
  }

  /*
   * A CHANGE TAKEN BACK SINCE STANDS IN NOBODY'S WAY (Roadmap f-playback):
   * an undo whose target also came after the earliest op here puts back
   * what its target found, so the two leave the graph as if neither was
   * made. Bringing the undo along would put its target back, which is why
   * it is never offered as a batch to include; it simply does not block.
   */
  const seqOf = new Map(all.map((op) => [op.id, op.seq]));
  const targetPrimitives = ops.flatMap((op) => op.primitives);
  const spliced = new Set(targetPrimitives.flatMap((one) => (one.op === "splice-text" ? [`${one.id}\u0000${one.field}`] : [])));
  const seatOnly = seatOnlyIn(targetPrimitives);
  // The records whose seat mark the undo itself puts back: a later binding of one of them still stands in its way.
  const seatsPutBack = new Set([...writes].filter((id) => ops.some((op) => movesSeat(op, id))));
  const blockedBy: UndoBlock[] = [];
  for (const op of all) {
    if (op.seq <= earliest) continue;
    if (targets.has(op.batch)) continue;
    if (undone.has(op.id)) continue;
    if (op.undoes !== undefined && (seqOf.get(op.undoes) ?? -1) > earliest) continue;
    // Typing on text the undo only typed stands aside, where `@graview/core/typing` carries the undo over it; text written whole since blocks (`aside`).
    const typed = TYPING.aside?.(targetPrimitives, op);
    // Only on text typed together: a long text an act rewrote part of is a splice too (`longTextAsSplices`), and a later change to it stands in the way as any write does.
    const typedAside = typed === true && op.primitives.every((one) => one.op !== "splice-text" || options.typedTogether?.(one.id, one.field) !== false);
    if (typedAside) continue;
    // A splice puts back only the text it found: any later write of the field, read or not, stands in its way.
    const respliced = op.primitives.flatMap((one) => (spliced.size > 0 && writtenFieldsOf(one).some((field) => spliced.has(`${idOf(one)}\u0000${field}`)) ? [idOf(one)!] : []));
    /*
     * A LATER BINDING STANDS ASIDE (Roadmap f-rebind-after-acting): an op
     * that only says whose record a person is — a binding, an ending, a
     * move — changed nothing an earlier edit of the record wrote, so taking
     * that edit back is as open as it was before, unless the undo puts a
     * seat mark back itself.
     */
    const laterSeatOnly = seatOnlyIn(op.primitives);
    // Served to a seat that may not be told whose record it is, a binding keeps its name and none of its primitives: it stands aside all the same. One that moved links as well (Roadmap f-rebind-follow-ups) changed what an earlier act wrote, and does not.
    const binds = isBindingAct(op.mutation?.name) && op.primitives.every((primitive) => primitive.op === "patch-node" && seatOnlyIn([primitive]).has(primitive.id));
    // The records a binding said whose they are, a person's link moved between them or not: an earlier edit of either stands as it was. The far end of a link it moved does not.
    const named = isBindingAct(op.mutation?.name) ? ["from", "to", "record", "seat"].map((arg) => (op.mutation!.args as Record<string, unknown> | undefined)?.[arg]) : [];
    const personOf = isBindingAct(op.mutation?.name) ? (id: string) => movesSeat(op, id) || named.includes(id) : () => false;
    const overlap = [...new Set([...op.reads.filter((id) => writes.has(id) && (!seatOnly.has(id) || movesSeat(op, id)) && !((laterSeatOnly.has(id) || binds || personOf(id)) && !seatsPutBack.has(id))), ...(typed === true ? [] : (typed ?? [])), ...respliced])];
    if (overlap.length > 0) blockedBy.push({ op, overlap });
  }

  if (blockedBy.length === 0) return { ok: true, ops };

  /*
   * A BINDING IN THE WAY IS SAID IN WORDS (Roadmap f-unbind-person): only
   * whose record it is, or the record itself, can stand in its way, and a
   * host shows the sentence to an owner.
   */
  const byId = new Map(all.map((op) => [op.id, op]));
  if (ops.every((op) => isBindingAct(rootOfChain(op, (id) => byId.get(id)).mutation?.name))) {
    return {
      ok: false,
      ops,
      blockedBy,
      includeBatches: [],
      code: "binding-changed",
      message: "This cannot be taken back: the record was removed, or whose record it is changed, since.",
    };
  }

  /*
   * A LATER MOVE OF A PERSON (Roadmap f-rebind-follow-ups) took what this
   * act linked to them along to their right record. It is never brought
   * along: taking back whose record a person is goes by its own rules.
   */
  const moved = blockedBy.find((b) => isBindingAct(b.op.mutation?.name) && b.op.primitives.some((one) => one.op === "add-edge" || one.op === "remove-edge") && b.overlap.some((id) => !seatsPutBack.has(id)));
  if (moved) {
    return { ok: false, ops, blockedBy, includeBatches: [], code: "moved-to-another-person", message: `Cannot undo "${ops[0]!.intent}" on its own: what it linked was moved to another person's record since.` };
  }

  /*
   * A LATER CHANGE YOU CANNOT SEE is said to be one, and nothing more: not
   * its sentence, its id or what it read (FR-16). It cannot come along
   * either, so no batch is offered while one stands in the way.
   */
  const named = blockedBy
    .filter((b) => !isWithheld(b.op))
    .map((b) => `"${b.op.intent}" (op ${b.op.id}, read ${b.overlap.join(", ")})`)
    .join("; ");
  if (blockedBy.some((b) => isWithheld(b.op))) {
    return {
      ok: false,
      ops,
      blockedBy,
      includeBatches: [],
      code: "depends-on-unseen",
      message: `Cannot undo on its own — ${named ? `a later operation depends on it: ${named}; and ` : ""}a later change you cannot see depends on it, which only somebody who can see it can take back.`,
    };
  }
  const includeBatches = [...new Set(blockedBy.map((b) => b.op.batch))];
  return {
    ok: false,
    ops,
    blockedBy,
    includeBatches,
    code: "depends-on-later",
    message: `Cannot undo on its own — a later operation depends on it: ${named}. Include ${includeBatches
      .map((id) => `batch ${id}`)
      .join(", ")} to undo them together.`,
  };
}

/**
 * THE RECORDS AN UNDO ONLY SAYS WHOSE RECORD THEY ARE OF (Roadmap
 * f-unbind-person): each one its primitives touch only by the seat mark.
 * Taking that back changes nothing a later edit of the record read, so such
 * an edit does not stand in its way; a later op that moved the mark, made
 * the record or removed it still does.
 */
/** What a store tells an undo check of its declaration. */
export interface UndoCheckOptions {
  /**
   * Whether a field of a record is typed together (`collaborativeFieldOf`):
   * only there does later typing stand aside for an undo of typing. Unsaid,
   * every splice is taken to be typing, as it was before long text was kept
   * as a splice.
   */
  readonly typedTogether?: (id: string, field: string) => boolean;
}

/** The record a primitive writes a field of, for a patch or a splice. */
const idOf = (one: Primitive): string | undefined => (one.op === "patch-node" || one.op === "splice-text" ? one.id : one.op === "add-node" || one.op === "remove-node" ? one.node.id : undefined);
/** The fields a primitive writes: a patch's, a splice's own, or every one of a record made or taken out. */
const writtenFieldsOf = (one: Primitive): readonly string[] =>
  one.op === "patch-node" ? Object.keys(one.after) : one.op === "splice-text" ? [one.field] : one.op === "add-node" || one.op === "remove-node" ? Object.keys(one.node) : [];

function seatOnlyIn(primitives: readonly Primitive[]): ReadonlySet<string> {
  const only = new Map<string, boolean>();
  const onlySeat = (fields: object) => Object.keys(fields).every((field) => field === PERSON_SEAT);
  for (const primitive of primitives) {
    if (primitive.op === "patch-node") only.set(primitive.id, (only.get(primitive.id) ?? true) && onlySeat(primitive.after) && onlySeat(primitive.before));
    else if (primitive.op === "add-node" || primitive.op === "remove-node") only.set(primitive.node.id, false);
    else if (primitive.op === "add-edge" || primitive.op === "remove-edge") for (const end of [primitive.edge.from, primitive.edge.to]) only.set(end, false);
    else only.set(primitive.id, false);
  }
  return new Set([...only].filter(([, seat]) => seat).map(([id]) => id));
}

/** Whether an op made, removed or moved the seat mark of this record. */
function movesSeat(op: Operation, id: string): boolean {
  return op.primitives.some((primitive) => ((primitive.op === "add-node" || primitive.op === "remove-node") && primitive.node.id === id) || (primitive.op === "patch-node" && primitive.id === id && (Object.hasOwn(primitive.after, PERSON_SEAT) || Object.hasOwn(primitive.before, PERSON_SEAT))));
}

/**
 * The primitives an undo would apply: each op's inverse, newest first, so
 * dependent writes come apart in the order they went together. (An op's
 * inverse is its own primitives already reversed: `inverseOf`.) Given the
 * log they are in, each splice is carried over the typing since
 * (`undoneInverses`), as the store's undo puts it back.
 */
export function undoPrimitives(ops: readonly Operation[], log?: readonly Operation[]): Primitive[] {
  if (log) return undoneInverses(log, ops).flatMap((one) => [...one.primitives]);
  return [...ops].sort((a, b) => b.seq - a.seq).flatMap((op) => inverseOf(op));
}

/**
 * WHAT EACH OP OF AN UNDO PUTS BACK, newest first, as the store appends
 * them: its inverse — with each splice carried over the typing on its field
 * since, where `@graview/core/typing` is loaded, so an undo of one person's
 * typing takes back only their words.
 */
export function undoneInverses(log: readonly Operation[], ops: readonly Operation[]): { readonly op: Operation; readonly primitives: readonly Primitive[] }[] {
  return TYPING.undone ? TYPING.undone(log, ops) : [...ops].sort((a, b) => b.seq - a.seq).map((op) => ({ op, primitives: inverseOf(op) }));
}

// Known by what it is from whichever copy of core made it (`across-copies.ts`).
knownAcrossCopies(UndoBlockedError, "UndoBlockedError");
