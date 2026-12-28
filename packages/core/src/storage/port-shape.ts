import type { AnySchema } from "../schema/schema.js";
import type { GraviewApp } from "../app.js";
import { keptShapeOf } from "./port-store.js";

/*
 * WHAT A PORT IS WRITTEN UNDER, FROM THE DECLARATION ALONE (docs/storage-port.md,
 * D10). What the kept indexes read of a declaration — its kinds, which are
 * the people, each kind's required fields and their choices, and the fields
 * F keeps (a `where` sight's, a `unique` field's) — is kept with the port
 * the first time it is written (`SHAPE_KEY`), and `openPortStore` refuses a
 * port kept under another. `portShapeOf` says it of a declaration without a
 * port, and `comparePortShapes` says of two whether a port written under
 * the one opens under the other: as it is, once F is built again alone
 * (`rebuildFieldIndex`), or only built again from the log.
 */

/** What changed between two declarations' shapes, as the kept indexes read them. */
export type PortShapeChange = "kinds" | "people kinds" | "required fields" | "choices" | "fields the field index keeps";

/** Whether a port written under one declaration opens under another, and what differs. */
export interface PortShapeCompared {
  /** Whether `openPortStore` opens the port as it is. */
  readonly opens: boolean;
  /** Where it does not: whether building F again alone (`rebuildFieldIndex`) is enough; otherwise the port is built again from the log. */
  readonly fieldIndexAlone: boolean;
  /** What differs, in the order the shape says it; none where it opens. */
  readonly changes: readonly PortShapeChange[];
}

/** The shape of an app's declaration as a port keeps it: the text `openPortStore` compares with the one the port was written under. */
export function portShapeOf<S extends AnySchema>(app: Pick<GraviewApp<S>, "schema" | "policy">): string {
  return keptShapeOf(app as never).said;
}

type KindPart = readonly [kind: string, people: boolean, required: readonly (readonly [field: string, choices: readonly string[]])[]];

/** @internal A shape as kept: each kind's part, and what F keeps (kind, then its fields). */
export function splitShape(said: string): { readonly kinds: readonly KindPart[]; readonly rest: string; readonly kept: readonly (readonly [string, readonly string[]])[] } {
  const parts = JSON.parse(said) as unknown[];
  const last = parts.at(-1);
  // F's part is two long, its fields a list; a kind's is three (its name, whether it is the people, its required fields), so a kind named "F" is not it.
  const hasF = Array.isArray(last) && last.length === 2 && last[0] === "F" && Array.isArray(last[1]);
  const kinds = (hasF ? parts.slice(0, -1) : parts) as KindPart[];
  return { kinds, rest: JSON.stringify(kinds), kept: hasF ? (last[1] as [string, string[]][]) : [] };
}

/** Each kind's fields in F, in one order. */
const keptSaid = (kept: readonly (readonly [string, readonly string[]])[]): string => JSON.stringify([...kept].map(([kind, fields]) => [kind, [...fields].sort()]).sort((a, b) => (a[0]! < b[0]! ? -1 : a[0]! > b[0]! ? 1 : 0)));

/** Whether a shape kept with a port (`written`, a shape `portShapeOf` said) opens under a declaration whose shape is `now`; each a declaration, or the shape it says. */
export function comparePortShapes<S extends AnySchema>(written: string | Pick<GraviewApp<S>, "schema" | "policy">, now: string | Pick<GraviewApp<S>, "schema" | "policy">): PortShapeCompared {
  const was = typeof written === "string" ? written : portShapeOf(written);
  const is = typeof now === "string" ? now : portShapeOf(now);
  if (was === is) return { opens: true, fieldIndexAlone: false, changes: [] };
  const a = splitShape(was);
  const b = splitShape(is);
  const changes = new Set<PortShapeChange>();
  const byKind = (parts: readonly KindPart[]) => new Map(parts.map((part) => [part[0], part]));
  const before = byKind(a.kinds);
  const after = byKind(b.kinds);
  if (before.size !== after.size || [...before.keys()].some((kind) => !after.has(kind))) changes.add("kinds");
  for (const [kind, part] of before) {
    const other = after.get(kind);
    if (!other) continue;
    if (part[1] !== other[1]) changes.add("people kinds");
    if (JSON.stringify(part[2].map(([field]) => field)) !== JSON.stringify(other[2].map(([field]) => field))) changes.add("required fields");
    // The choices of each field required under both.
    const choicesOf = new Map(other[2].map(([field, choices]) => [field, JSON.stringify(choices)]));
    if (part[2].some(([field, choices]) => choicesOf.has(field) && choicesOf.get(field) !== JSON.stringify(choices))) changes.add("choices");
  }
  if (keptSaid(a.kept) !== keptSaid(b.kept) || JSON.stringify(a.kept) !== JSON.stringify(b.kept)) changes.add("fields the field index keeps");
  const ordered = (["kinds", "people kinds", "required fields", "choices", "fields the field index keeps"] as const).filter((change) => changes.has(change));
  return { opens: false, fieldIndexAlone: a.rest === b.rest, changes: ordered };
}
