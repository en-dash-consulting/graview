import { isMoment } from "./days.js";
import { storedAsWritten } from "./document/expr/written.js";
import type { Primitive } from "./graph/primitives.js";

/*
 * A DATE AND TIME AN EARLIER VERSION TOOK (Graview HQ
 * feature:f-core-datetime-reads-what-it-stored). Up to 0.4.10 a document's
 * `datetime` field took any words `Date.parse` read ("19592", "Dec 28,
 * 2026"); since 0.4.11 it takes only a moment written by its letters
 * (`isMoment`). What was stored before stays as it was stored: a store
 * loads it, a restore and a replay put it back, and a write to another
 * field of its record is not refused for it (`Graph.checkPatch`). A reader
 * reads it as no date and time — a rule, a computed value, a sight, a
 * list's sort, filter and groups — and `validateGraph` says it as
 * `moment-from-before`, not as a misfit. Only a write that sets the field
 * is held to `isMoment`: an act, an edit, an import.
 */

/** Whether a value is one a date and time field took before 0.4.11 and does not take now. */
export const momentFromBefore = (value: unknown): boolean => typeof value === "string" && !isMoment(value) && !Number.isNaN(Date.parse(value));

type Def = { readonly type?: string; readonly innerType?: unknown; readonly checks?: readonly { readonly _zod?: { readonly def?: { readonly fn?: unknown } } }[] };

/** Whether a field's schema is a document's date and time — it checks with `isMoment` — under optional, default and nullable. */
export function checksMoment(schema: unknown): boolean {
  let at = (schema as { _zod?: { def?: Def } } | undefined)?._zod?.def;
  for (let depth = 0; depth < 6 && at?.innerType !== undefined; depth++) at = (at.innerType as { _zod?: { def?: Def } })._zod?.def;
  return at?.type === "string" && (at.checks ?? []).some((check) => check._zod?.def?.fn === isMoment);
}

/** A date and time field's value as a reader reads it: a moment as it is (a lowercase `z` or a space before a zone too, `storedAsWritten`), anything else no value. */
export const momentOrNone = (value: unknown): unknown => (typeof value === "string" && !isMoment(storedAsWritten(value)) ? undefined : value);

/** A field's value as a list reads it, for its sort, filter and groups: a date and time field's as `momentOrNone` reads it, any other's as it is. */
export const readAsField = (schema: unknown, value: unknown): unknown => (checksMoment(schema) ? momentOrNone(value) : value);

/** A moment that stands in for one from before, to judge the rest of a write without it (`withMomentsNamed`). */
const STAND_IN = "2000-01-01";

/**
 * A write's primitives with each date and time an earlier version took
 * written as a moment instead, or undefined where they hold none: what
 * `verifyFold` judges an op by when the op itself is refused, so an op
 * that wrote one then folds as written, and an op refused for anything
 * else still does not.
 */
export function withMomentsNamed(
  shapeOf: (kind: string) => Readonly<Record<string, unknown>> | undefined,
  kindOf: (id: string) => string | undefined,
  primitives: readonly Primitive[],
): Primitive[] | undefined {
  let named = false;
  const name = (kind: string | undefined, fields: Readonly<Record<string, unknown>>): Record<string, unknown> => {
    const shape = kind === undefined ? undefined : shapeOf(kind);
    const out: Record<string, unknown> = { ...fields };
    for (const [field, value] of Object.entries(fields)) {
      if (!shape || !Object.hasOwn(shape, field) || !momentFromBefore(value) || !checksMoment(shape[field])) continue;
      out[field] = STAND_IN;
      named = true;
    }
    return out;
  };
  const written = primitives.map((primitive): Primitive => {
    if (primitive.op === "add-node") return { ...primitive, node: name(primitive.node.kind, primitive.node) as typeof primitive.node };
    if (primitive.op === "patch-node") return { ...primitive, after: name(kindOf(primitive.id), primitive.after) };
    return primitive;
  });
  return named ? written : undefined;
}
