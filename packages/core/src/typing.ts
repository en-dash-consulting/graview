/**
 * `@graview/core/typing` — TEXT TYPED TOGETHER, MERGED (Roadmap
 * f-collab-text, phase 2).
 *
 * Loaded, every store reads a keystroke (`type-text`) against the text at
 * the revision its sender read and carries it over the splices taken since;
 * writes a whole value over a field typed together as the one splice that
 * makes the change — three ways, against the text at the revision
 * `ApplyOptions.base` names, so an agent's rewrite merges with somebody
 * typing; and carries an undo of one person's typing over everybody else's,
 * so a later keystroke on the field no longer stands in its way. Apart from
 * `@graview/core` so a page that only opens an app carries none of it: a
 * host that serves seats loads it (`@graview/ship`'s server entry does), and
 * a face loads it once a field typed together is focused.
 */
import { GraphError } from "./graph/graph.js";
import type { Primitive } from "./graph/primitives.js";
import { inverseOf } from "./ops/inverse.js";
import type { FieldConflict, FieldRevision } from "./ops/revisions.js";
import { typeTextMutation, typeTextVia } from "./mutations/type-text.js";
import type { Operation } from "./ops/types.js";
import { collaborativeFieldOf } from "./schema/collaborative-of.js";
import type { MutationCall } from "./mutations/types.js";
import { carried, firstText, splicesOn, textAt, wholeAsSplice, writesWhole } from "./text/since.js";
import type { TextSplice } from "./text/splice.js";
import { diffSplice } from "./text/diff.js";
import { transform } from "./text/transform.js";
import { TYPE_TEXT, TYPING, type TypingGap, type TypingStore } from "./text/typing-hook.js";

/**
 * A WHOLE VALUE WRITTEN OVER TEXT TYPED TOGETHER IS A SPLICE: a patch an
 * act, an edit, an agent or an import writes to such a field, where the
 * record holds text, is rewritten into the one splice that makes the change
 * — against the text the caller read at the revision `base` names for it,
 * else against the text now. A field that holds no text yet, or is cleared,
 * is written whole, as before. Read in order, so a record the same op made
 * or a field it already changed is read as it will be.
 */
function asSplices(store: TypingStore, primitives: readonly Primitive[], base?: readonly FieldRevision[]): Primitive[] {
  if (!primitives.some((one) => one.op === "patch-node")) return [...primitives];
  const made = new Set<string>();
  const touched = new Set<string>();
  const out: Primitive[] = [];
  for (const primitive of primitives) {
    if (primitive.op === "add-node") made.add(primitive.node.id);
    if (primitive.op !== "patch-node" || made.has(primitive.id)) {
      if (primitive.op === "splice-text") touched.add(`${primitive.id}\u0000${primitive.field}`);
      out.push(primitive);
      continue;
    }
    const record = store.graph.getNode(primitive.id) as ({ kind: string } & Record<string, unknown>) | undefined;
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    const splices: Primitive[] = [];
    for (const [field, value] of Object.entries(primitive.after)) {
      const current = record?.[field];
      const at = `${primitive.id}\u0000${field}`;
      if (typeof value === "string" && typeof current === "string" && current !== "" && !touched.has(at) && collaborativeFieldOf(store.schema, record?.kind, field)) {
        const claimed = base?.find((entry) => entry.node === primitive.id && entry.field === field);
        const splice = wholeAsSplice(current, value, claimed ? textAt(store.log.all(), store.log.horizon, primitive.id, field, claimed.rev, current) : undefined);
        if (splice) {
          splices.push({ op: "splice-text", id: primitive.id, field, ...splice });
          touched.add(at);
          continue;
        }
        // Merged, it changes nothing: written as the caller wrote it, a patch of what the field already holds.
      }
      before[field] = primitive.before[field];
      after[field] = value;
      touched.add(at);
    }
    if (Object.keys(after).length > 0) out.push(splices.length > 0 ? { op: "patch-node", id: primitive.id, before, after } : primitive);
    out.push(...splices);
  }
  return out;
}

/**
 * WHAT EACH OP OF AN UNDO PUTS BACK, newest first, as the store appends
 * them: its inverse, with each splice in it carried over every splice of
 * the same field that came after it — the rest of its own op, the log
 * since, and what the undo has put back already. So an undo of one
 * person's typing takes back only their words: text somebody else typed
 * since stays where it went, and text of theirs somebody else already
 * deleted shrinks out of what is taken back.
 */
function undone(log: readonly Operation[], ops: readonly Operation[]): { readonly op: Operation; readonly primitives: readonly Primitive[] }[] {
  const putBack: Primitive[] = [];
  return [...ops]
    .sort((a, b) => b.seq - a.seq)
    .map((op) => {
      const inverse = inverseOf(op);
      if (!inverse.some((one) => one.op === "splice-text")) {
        putBack.push(...inverse);
        return { op, primitives: inverse };
      }
      const later = log.filter((one) => one.seq > op.seq).flatMap((one) => one.primitives);
      const count = op.primitives.length;
      const out: Primitive[] = [];
      inverse.forEach((one, at) => {
        if (one.op !== "splice-text") return void out.push(one);
        const splice = carried(one, splicesOn([...op.primitives.slice(count - at), ...later, ...putBack, ...out], one.id, one.field));
        if (splice.removed !== "" || splice.inserted !== "") out.push({ op: "splice-text", id: one.id, field: one.field, ...splice });
      });
      putBack.push(...out);
      return { op, primitives: out };
    });
}

/**
 * TYPING ON TEXT ONLY TYPED, SINCE, STANDS IN NOBODY'S WAY: a later op that
 * only splices, into fields the undone ops wrote no other way than by
 * splicing, read the record for its text, and the undo carries its inverse
 * over that typing. Text written whole since — or the record taken out —
 * still blocks an undo of typing into it, whatever that op read.
 */
function aside(targets: readonly Primitive[], later: Operation): true | readonly string[] {
  const wholes = (node: string, field: string) => targets.some((one) => writesWhole(one, node, field));
  // An undo of typing carried to nothing — its words deleted already — put nothing back, and is in nobody's way.
  if (later.undoes !== undefined && later.primitives.length === 0 && targets.some((one) => one.op === "splice-text")) return true;
  if (later.primitives.length > 0 && later.primitives.every((one) => one.op === "splice-text" && !wholes(one.id, one.field))) return true;
  return targets.flatMap((one) => (one.op === "splice-text" && later.primitives.some((other) => writesWhole(other, one.id, one.field)) ? [one.id] : []));
}

/**
 * A RUN OF TYPING THAT COULD NOT BE PLACED FOR SURE: what others changed
 * in the text while this client was away reached it only as the text it
 * left, and that change meets the run, or could have been made on either
 * side of it. Theirs stands, nothing of the run is put where it may not
 * belong, and the person is told, with the text they showed as theirs to
 * put back.
 */
export class TypingConflict extends GraphError {
  constructor(readonly conflicts: readonly FieldConflict[]) {
    super("While you were away, others changed the text where you were typing, so what you typed was not placed in it: keep theirs, or put yours back over it.");
    this.name = "TypingConflict";
  }
}

/**
 * WHERE IN `before` THE CHANGE THAT MADE `after` COULD HAVE BEEN MADE, read
 * every way the two texts allow, as the first and last offsets it may
 * touch. Text added beside the same text ("Hello world" to "Hello world
 * world") reads as made at any of several places, and all of them count.
 */
function unsureSpan(before: string, after: string): readonly [number, number] {
  const most = Math.min(before.length, after.length);
  let prefix = 0;
  while (prefix < most && before.charCodeAt(prefix) === after.charCodeAt(prefix)) prefix++;
  let suffix = 0;
  while (suffix < most && before.charCodeAt(before.length - 1 - suffix) === after.charCodeAt(after.length - 1 - suffix)) suffix++;
  // Overlapping, the shorter text is all of the other but a stretch: that stretch, added or taken out, may sit anywhere the two agree.
  const [from, to] = prefix + suffix >= most ? [most - suffix, prefix + Math.max(0, before.length - after.length)] : [prefix, before.length - suffix];
  const said = diffSplice(before, after);
  return [Math.max(0, Math.min(from, said.at)), Math.max(to, said.at + said.removed.length)];
}

type Run = { readonly batch: string; readonly node: string; readonly field: string; splice: TextSplice };

/**
 * WHAT OTHERS CHANGED WHERE THE SERVER'S LOG NO LONGER SAYS (`Store.adopt`
 * past a horizon): for each field this client typed into, the text it
 * confirmed last — what it showed, its own runs taken back — against the
 * server's text where its log begins — the snapshot, the log's own ops
 * taken back. Their difference is one splice of somebody else's, carried
 * over the runs as a landed op's is, when every run lies clear of wherever
 * that change could have been made. Otherwise, or when either text cannot
 * be read, or a run answered here may be in that change already, or
 * something else of this client's waits on the field among the runs (an
 * undo of one), every run on the field is a conflict. A record this client
 * made while away has no gap.
 */
function overTheGap(
  typed: readonly Run[],
  rolledBack: readonly Operation[],
  landed: readonly Operation[],
  settled: ReadonlySet<string>,
  gap: TypingGap,
): { readonly over: readonly Pick<Operation, "batch" | "primitives">[]; readonly conflicts: ReadonlyMap<string, Error> } {
  const splices: Primitive[] = [];
  const conflicts = new Map<string, Error>();
  const fields = new Map(typed.map((one) => [`${one.node}\u0000${one.field}`, one] as const));
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  for (const [at, { node, field }] of fields) {
    // A record this client made while away, which the server does not hold: nobody else could have typed in it, so there is no gap to carry over.
    if (gap.theirs(node, field) === undefined && !gap.readable(node, field) && rolledBack.some((op) => !settled.has(op.batch) && op.primitives.some((one) => one.op === "add-node" && one.node.id === node))) continue;
    const runs = typed.filter((one) => one.node === node && one.field === field);
    // Anything else of this client's on the field among the runs (an undo of one, an act's write) moves the text under them, where the runs read here do not.
    const touches = (one: Primitive) => (one.op === "splice-text" && one.id === node && one.field === field) || writesWhole(one, node, field);
    const besides = rolledBack.some((op) => (op.mutation?.name !== TYPE_TEXT || op.undoes !== undefined) && op.primitives.some(touches));
    const yours = gap.mine(node, field);
    const base = textAt(rolledBack, 0, node, field, rolledBack[0]!.seq - 1, text(yours))?.then;
    const there = gap.readable(node, field) ? textAt(gap.log, gap.horizon, node, field, gap.horizon - 1, text(gap.theirs(node, field)))?.then : undefined;
    const unheard = runs.some((one) => settled.has(one.batch) && !landed.some((op) => op.batch === one.batch));
    let placed = base !== undefined && there !== undefined && !unheard && !besides;
    if (placed && base !== there) {
      let [from, to] = unsureSpan(base!, there!);
      for (const { splice } of runs) {
        if (splice.at + splice.removed.length < from) {
          from += splice.inserted.length - splice.removed.length;
          to += splice.inserted.length - splice.removed.length;
        } else if (splice.at <= to) {
          placed = false;
          break;
        }
      }
      if (placed) splices.push({ op: "splice-text", id: node, field, ...diffSplice(base!, there!) });
    }
    if (!placed) {
      const rev = gap.log.at(-1)?.seq ?? gap.horizon - 1;
      conflicts.set(at, new TypingConflict([{ node, field, theirs: gap.theirs(node, field), yours, by: "Someone", rev, saw: gap.saw }]));
    }
  }
  return { over: splices.length > 0 ? [{ batch: "", primitives: splices }] : [], conflicts };
}

/**
 * A CLIENT'S OWN TYPING, CARRIED OVER WHAT THE SERVER SAYS (Roadmap
 * f-collab-text, phase 3). A client keeps its keystrokes shown and pending
 * while the server is asked, and when the server's ops land under them
 * (`Store.rebase`) each keystroke is carried over every splice they took
 * on its field — the client's half of the transform, so it reaches the
 * text the server will (TP1). A keystroke is applied again where it now
 * stands, against the text then (no `rev`), as the calls of its batch:
 *
 * - a landed op of somebody else's: each splice in it carried over this
 *   client's keystrokes on the field in order, and they over it;
 * - the server's op for one of this client's batches (an echo): that
 *   batch's keystrokes are what it made, and the ones after it already
 *   stand on it;
 * - a batch of this client's taken back with no echo (refused): the
 *   keystrokes after it carried over its inverse, so they no longer stand
 *   on what it typed.
 *
 * A batch that does anything but splice, or one on a field written whole
 * meanwhile, is left to be applied again by its calls, as before.
 */
function carriedTyping(rolledBack: readonly Operation[], landed: readonly Operation[], pending: readonly string[], gap?: TypingGap): ReadonlyMap<string, readonly MutationCall[] | Error> {
  const out = new Map<string, readonly MutationCall[] | Error>();
  const typed: Run[] = [];
  const untyped = new Set<string>();
  for (const op of rolledBack) {
    const only = op.primitives[0];
    const args = op.mutation?.args as { node?: string; field?: string } | undefined;
    // A keystroke is a splice, or — the first into an empty field — its text written whole, which is its insert at 0.
    const splice = op.mutation?.name !== TYPE_TEXT || op.primitives.length !== 1 || !only ? undefined : only.op === "splice-text" ? only : firstText(only, String(args?.node), String(args?.field));
    if (splice) typed.push({ batch: op.batch, node: String(args?.node), field: String(args?.field), splice });
    else untyped.add(op.batch);
  }
  if (typed.length === 0) return out;
  const key = (one: { node: string; field: string }) => `${one.node}\u0000${one.field}`;
  const whole = new Set<string>();
  const settled = new Set(rolledBack.map((op) => op.batch).filter((batch) => !pending.includes(batch)));
  let mine = typed;
  const { over, conflicts } = gap ? overTheGap(typed, rolledBack, landed, settled, gap) : { over: [], conflicts: new Map<string, Error>() };
  for (const op of [...over, ...landed]) {
    if (settled.has(op.batch)) {
      // The server's own op for a batch of this client's: it is what that batch typed.
      mine = mine.filter((one) => one.batch !== op.batch);
      continue;
    }
    for (const primitive of op.primitives) {
      if (primitive.op === "add-edge" || primitive.op === "remove-edge") continue;
      const id = primitive.op === "add-node" || primitive.op === "remove-node" ? primitive.node.id : primitive.id;
      for (const field of new Set(mine.filter((one) => one.node === id).map((one) => one.field))) {
        // A splice of somebody else's — or their first text into a field empty here too — carried over this client's keystrokes on the field, and they over it.
        let over: TextSplice | undefined = primitive.op === "splice-text" ? (primitive.field === field ? primitive : undefined) : firstText(primitive, id, field);
        for (const one of mine) {
          if (one.node !== id || one.field !== field) continue;
          if (over) [over, one.splice] = transform(over, one.splice);
          else if (writesWhole(primitive, one.node, one.field)) whole.add(key(one));
        }
      }
    }
  }
  // Taken back with no echo: what came after it no longer stands on it.
  mine.forEach((one, at) => {
    if (!settled.has(one.batch)) return;
    let back: TextSplice = { at: one.splice.at, removed: one.splice.inserted, inserted: one.splice.removed };
    for (const later of mine.slice(at + 1)) if (key(later) === key(one)) [back, later.splice] = transform(back, later.splice);
  });
  for (const batch of pending) {
    // A run that could not be placed for sure is not applied again where it stood: the conflict says so.
    const conflicted = typed.find((one) => one.batch === batch && conflicts.has(key(one)));
    if (conflicted) {
      out.set(batch, conflicts.get(key(conflicted))!);
      continue;
    }
    const ones = mine.filter((one) => one.batch === batch);
    if (ones.length === 0 || untyped.has(batch) || ones.some((one) => whole.has(key(one)))) continue;
    out.set(
      batch,
      ones.map((one) => ({ name: TYPE_TEXT, args: { node: one.node, field: one.field, at: one.splice.at, remove: one.splice.removed.length, insert: one.splice.inserted } })),
    );
  }
  return out;
}

TYPING.typeText = typeTextMutation;
TYPING.via = typeTextVia as never;
TYPING.collaborative = collaborativeFieldOf;
TYPING.asSplices = asSplices;
TYPING.undone = undone;
TYPING.aside = aside;
TYPING.carried = carriedTyping;

/*
 * The transform and the reading of which fields are typed together, for a
 * server and an editor: here, not on `@graview/core`, so a page that never
 * types carries none of it.
 */
export { compose as composeSplices, transform as transformSplices } from "./text/transform.js";
export { diffSplice } from "./text/diff.js";
export { collaborativeFieldOf, isCollaborativeField } from "./schema/collaborative-of.js";
