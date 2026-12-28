import type { Primitive } from "../graph/primitives.js";
import { diffSplice } from "./diff.js";

/**
 * A LONG TEXT REWRITTEN KEEPS ONLY WHAT CHANGED (Graview HQ
 * feature:f-long-text-edit-keeps-the-change).
 *
 * An act that sets a text field writes the whole value, and a patch keeps
 * the value before beside the value after: an agent that rewrote one
 * sentence of an 18,000-character summary left an op of every character
 * twice over. Where the field held long text and is set to long text, the
 * write is kept as the one splice that makes the change instead (`diffSplice`:
 * what the two share at the start and at the end is left alone), and its
 * inverse is that splice turned round, as every splice's is. The graph it
 * folds to is the same; the log keeps the change.
 *
 * Long is `LONG_TEXT` UTF-16 code units, on both sides: a short field is
 * cheap to keep whole, and a field cleared, or written for the first time,
 * is written whole as before. So is a text written over with another, where
 * the splice would keep more than half of the two: a picture's data, a
 * rewrite from the top. Then nothing is saved, and the write reads as the
 * whole write it was.
 */
export const LONG_TEXT = 1024;

/** Whether a whole write of `after` over `before` is kept as a splice. */
export const isLongTextWrite = (before: unknown, after: unknown): before is string =>
  typeof before === "string" && typeof after === "string" && before !== after && before.length >= LONG_TEXT && after.length >= LONG_TEXT;

/**
 * These primitives with each whole write of long text over long text kept
 * as a splice. Read in order, against the record as the graph holds it now:
 * a record these primitives made, a field an earlier one of them already
 * wrote, a patch whose `before` is not what the record holds, and a field
 * `whole` says to write whole are left as they are.
 */
export function longTextAsSplices(
  primitives: readonly Primitive[],
  graph: { getNode(id: string): unknown },
  whole?: (id: string, field: string) => boolean,
): readonly Primitive[] {
  if (!primitives.some((one) => one.op === "patch-node" && Object.values(one.after).some((value) => typeof value === "string" && value.length >= LONG_TEXT))) return primitives;
  const made = new Set<string>();
  const touched = new Set<string>();
  const out: Primitive[] = [];
  for (const primitive of primitives) {
    if (primitive.op === "add-node" || primitive.op === "remove-node") made.add(primitive.node.id);
    if (primitive.op === "splice-text") touched.add(`${primitive.id}\u0000${primitive.field}`);
    if (primitive.op !== "patch-node" || made.has(primitive.id)) {
      out.push(primitive);
      continue;
    }
    const record = graph.getNode(primitive.id) as Record<string, unknown> | undefined;
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    const splices: Primitive[] = [];
    for (const [field, value] of Object.entries(primitive.after)) {
      const at = `${primitive.id}\u0000${field}`;
      const current = record?.[field];
      const splice = !touched.has(at) && primitive.before[field] === current && isLongTextWrite(current, value) && !whole?.(primitive.id, field) ? diffSplice(current, value as string) : undefined;
      // Kept as a splice where it keeps at most half of the two: a text written over with another (a picture's data, a rewrite from the top) stays whole.
      if (splice && 2 * (splice.removed.length + splice.inserted.length) <= (current as string).length + (value as string).length) {
        splices.push({ op: "splice-text", id: primitive.id, field, ...splice });
      } else {
        before[field] = primitive.before[field];
        after[field] = value;
      }
      touched.add(at);
    }
    if (splices.length === 0) {
      out.push(primitive);
      continue;
    }
    if (Object.keys(after).length > 0) out.push({ op: "patch-node", id: primitive.id, before, after });
    out.push(...splices);
  }
  return out;
}
