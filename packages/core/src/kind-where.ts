/*
 * WHICH RECORDS, AND IN WHAT ORDER, judged alike wherever a kind is read a
 * page at a time (Graview HQ feature:f-page-opens-on-windows): over the
 * whole store (`@graview/core/kind-pages`, what `useKind` reads today) and
 * through the storage port (a list window narrowed by `where` and put in
 * `order`, `@graview/core/storage`). One judge, so a view reads the same
 * records in the same places on both pages.
 *
 * Every record is judged as the seat is served it: a field kept from the
 * seat is a field the record does not hold, so it matches nothing and sorts
 * as a missing value, last either way.
 */

/** One value `where` matches: a field's value, or for a relation the id of the record it links to. */
export type WhereValue = string | number | boolean;

/** One key of `where`, read against the kind. */
export type WhereTerm =
  | { readonly field: string; readonly values: readonly WhereValue[] }
  | { readonly relation: string; readonly direction: "out" | "in"; readonly values: readonly string[] };

/** One key of `order`: a field, and whether it is read the other way. */
export interface OrderTerm {
  readonly field: string;
  readonly down: boolean;
}

/** What a relation term reads of a record: the ids of the records the seat sees that the relation joins it to, that way. */
export type LinkedOf = (id: string, term: Extract<WhereTerm, { relation: string }>) => Iterable<string>;

/** Whether a record, as the seat is served it, holds every term of `where`: a field that holds a list matches where it holds one of the values. */
export function meetsWhere(node: { readonly id: string } & Readonly<Record<string, unknown>>, where: readonly WhereTerm[], linked: LinkedOf): boolean {
  for (const term of where) {
    if ("field" in term) {
      if (!Object.hasOwn(node, term.field)) return false;
      const value = node[term.field];
      const values = Array.isArray(value) ? value : [value];
      if (!values.some((one) => term.values.includes(one as WhereValue))) return false;
      continue;
    }
    let met = false;
    for (const id of linked(node.id, term))
      if (term.values.includes(id)) {
        met = true;
        break;
      }
    if (!met) return false;
  }
  return true;
}

/* Made at the first order asked for: nothing is made where this module is only carried. */
let collator: Intl.Collator | null | undefined;
const collate = (x: string, y: string): number => {
  collator ??= typeof Intl !== "undefined" ? new Intl.Collator("en", { numeric: true, sensitivity: "base" }) : null;
  return collator ? collator.compare(x, y) : x < y ? -1 : x > y ? 1 : 0;
};

/** Whether a value sorts as missing: none, null or empty words. */
export const missingValue = (value: unknown): boolean => value === undefined || value === null || value === "";

/** Two values in order: numbers by number, true after false, words as a person reads them, and a missing value last either way. */
export function compareValues(a: unknown, b: unknown): number {
  const missingA = missingValue(a);
  const missingB = missingValue(b);
  if (missingA || missingB) return missingA === missingB ? 0 : missingA ? 1 : -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return a === b ? 0 : a ? 1 : -1;
  return collate(String(a), String(b));
}

/** Two records' values of each term of `order`, in turn: 0 where every term ties, and the caller breaks the tie by the order the records were added in. */
export function compareByOrder(a: readonly unknown[], b: readonly unknown[], order: readonly OrderTerm[]): number {
  for (let at = 0; at < order.length; at++) {
    const x = a[at];
    const y = b[at];
    const by = compareValues(x, y);
    /* A missing value is last whichever way: only two held values turn. */
    if (by !== 0) return order[at]!.down && !missingValue(x) && !missingValue(y) ? -by : by;
  }
  return 0;
}

/** A record's values of each term of `order`, as it is served. */
export const orderValuesOf = (node: Readonly<Record<string, unknown>>, order: readonly OrderTerm[]): unknown[] => order.map((term) => node[term.field]);
