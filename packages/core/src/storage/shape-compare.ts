/*
 * TWO SHAPES A PORT IS WRITTEN UNDER, COMPARED (docs/storage-port.md, D10):
 * what `openPortStore` refuses a port by, and what `comparePortShapes`
 * (`port-shape.ts`, on `@graview/core/storage/migrate`) says of two
 * declarations, here over the shapes they say alone, so a host serving
 * through its port loads no more of it than the comparison.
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

/** Whether a port kept under the shape `was` opens under a declaration whose shape is `is`, and what differs: `comparePortShapes` over two shapes said. */
export function compareShapes(was: string, is: string): PortShapeCompared {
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
