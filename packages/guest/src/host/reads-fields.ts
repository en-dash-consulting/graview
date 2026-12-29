import type { GuestNode } from "../protocol.js";

/*
 * THE FIELDS A VIEW READS (Graview HQ feature:f-view-declares-what-it-reads).
 *
 * A manifest's `reads.fields` lists, for a kind it is handed, the fields it
 * reads of that kind's records: `{ "task": ["title", "status"] }`. A record
 * of a kind it lists is handed with those fields and nothing else of what
 * it holds — its id, its kind and its name (`label`, as the host labels it
 * from what the seat sees) always — and a computed value, who made or last
 * changed it (`createdAt`, `updatedBy`, …) is a field to list like any.
 * A kind it does not list is handed as the seat sees it, whole, as before.
 * Whatever the view asks of a record — a page of a kind by `where` or
 * `order`, a field the host fills in, a file or a link to open — is judged
 * by the same list. It narrows the seat's sight and never widens it: the
 * record it cuts is the one the seat is served.
 *
 * Pure, and imports nothing that draws: a worker view's host, a frame's
 * and the headless check judge by it alike.
 */

/** What a manifest says it reads, `fields` among it. */
export interface ReadsFields {
  readonly kinds?: readonly string[];
  readonly edges?: readonly string[];
  readonly fields?: Readonly<Record<string, readonly string[]>>;
}

/** What every record is handed with, whatever its kind's list says: what it is, and what it is called. */
const ALWAYS = new Set(["id", "kind", "label"]);

/**
 * The fields a manifest lists for a kind, or undefined where it lists none
 * for that kind (handed whole). A list said as anything but names is read
 * as listing none of them: what cannot be read hands nothing.
 */
export function fieldsListed(reads: ReadsFields | undefined, kind: string): ReadonlySet<string> | undefined {
  const fields = (reads as { readonly fields?: unknown } | undefined)?.fields;
  if (fields === undefined) return undefined;
  // A `fields` that is no object of lists hands no kind any field.
  if (typeof fields !== "object" || fields === null || Array.isArray(fields)) return new Set();
  if (!Object.hasOwn(fields, kind)) return undefined;
  const listed = (fields as Record<string, unknown>)[kind];
  return new Set(Array.isArray(listed) ? listed.filter((one): one is string => typeof one === "string") : []);
}

/** Whether a view reads this field of a kind's records: always where it lists none for the kind, else only one it lists, and every record's id, kind and name. */
export function readsField(reads: ReadsFields | undefined, kind: string, field: string): boolean {
  if (ALWAYS.has(field)) return true;
  const listed = fieldsListed(reads, kind);
  return listed === undefined || listed.has(field);
}

/** Whether a manifest lists fields of any kind at all: where none, nothing is cut. */
export const listsFields = (reads: ReadsFields | undefined): boolean => (reads as { readonly fields?: unknown } | undefined)?.fields !== undefined;

/**
 * A RECORD AS A VIEW THAT LISTS ITS FIELDS IS HANDED IT: its id, its kind,
 * its name, what the host says of it to every view (`$mine`, `$by`), and of
 * what it holds only the fields listed for its kind. The record itself
 * where its kind lists none.
 */
export function cutToFieldsRead<N extends GuestNode>(reads: ReadsFields | undefined, node: N): N {
  if (!listsFields(reads) || typeof node !== "object" || node === null) return node;
  const listed = fieldsListed(reads, String(node.kind));
  if (listed === undefined) return node;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) if (ALWAYS.has(key) || key === "$mine" || key === "$by" || listed.has(key)) out[key] = value;
  return out as N;
}

/** Each of these records cut to what the view reads (`cutToFieldsRead`). */
export const cutAllToFieldsRead = <N extends GuestNode>(reads: ReadsFields | undefined, nodes: readonly N[]): N[] => (listsFields(reads) ? nodes.map((node) => cutToFieldsRead(reads, node)) : [...nodes]);
