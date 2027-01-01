import { isAnyRecordRelation, isHostRelation, isLinkedTarget, linkedRelations, linkedTargetOf, TOUCHED_FIELDS } from "@graview/core";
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
  // A `fields` that is no plain object of lists hands no kind any field.
  if (!isPlainObject(fields)) return new Set();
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

const isPlainObject = (said: unknown): said is Record<string, unknown> => {
  if (typeof said !== "object" || said === null || Array.isArray(said)) return false;
  const proto = Object.getPrototypeOf(said);
  return proto === Object.prototype || proto === null;
};

/** What a `fields` is read as when it names a kind the view is not handed, or is no plain object: every kind cut to what it is. */
const EVERY_KIND_CUT = Object.freeze([]) as unknown as Readonly<Record<string, readonly string[]>>;

/**
 * THE READS A HOST JUDGES BY, FAILING CLOSED. A `fields` that names a kind
 * not among those the view may be handed (a kind misspelled, or one renamed
 * and not carried), or that is no plain object of lists of names, would
 * otherwise leave the kind it meant handed whole; it is read instead as
 * cutting every kind to its id, kind and name. A host that mounts a view
 * its check never judged (a frame) reads by this.
 */
export function sealedReads<R extends ReadsFields | undefined>(schema: KindsDeclared & { readonly kinds: readonly string[] }, reads: R): R {
  const fields = (reads as { readonly fields?: unknown } | undefined)?.fields;
  if (fields === undefined) return reads;
  const known = new Set(schema.kinds);
  // A kind of another app, or of the app's host, that a relation of this app links (`@nick/org/person`, `app`): it lists the fields its records linked to are handed (`linkedHanded`).
  const far = farKindsLinked(schema);
  const sound = isPlainObject(fields) && Object.entries(fields).every(([kind, list]) => (known.has(kind) || far.kinds.has(kind) || (far.any && isLinkedTarget(kind))) && Array.isArray(list) && list.every((one) => typeof one === "string"));
  return sound ? reads : ({ ...reads, fields: EVERY_KIND_CUT } as R);
}

/** The kinds of other apps and of the app's host that a relation of this app links, as `reads.fields` lists them (`listedAs`); and whether one links any record in any app. */
export function farKindsLinked(schema: KindsDeclared & { readonly kinds: readonly string[] }): { readonly kinds: ReadonlySet<string>; readonly any: boolean } {
  const kinds = new Set<string>();
  let any = false;
  for (const kind of schema.kinds) {
    for (const [, relation] of linkedRelations(schema.tryDefinition(kind as never) as never)) {
      if (isAnyRecordRelation(relation)) any = true;
      else for (const one of relation.kinds) kinds.add(isHostRelation(relation) ? one : linkedTargetOf({ address: relation.address, kind: one }));
    }
  }
  return { kinds, any };
}

/** Every name one computed value of a kind says (`computedSays`, `@graview/core/blocks`): the fields it is worked out from among them. `undefined` where that cannot be told. */
export type ComputedSays = (kind: string, name: string) => ReadonlySet<string> | undefined;

/** The kinds as a view's reads are judged against: each kind's stored fields and computed values. */
interface KindsDeclared {
  tryDefinition(kind: never): unknown;
  /** Every kind, so a value worked out from one the view is handed nothing of is judged too; without them, those listed and the one asked. */
  readonly definitions?: readonly { readonly kind?: unknown }[];
}

const NONE: ReadonlySet<string> = new Set();
const UNREAD = new WeakMap<object, WeakMap<object, Map<string, ReadonlySet<string>>>>();

/**
 * THE COMPUTED VALUES A VIEW LISTS AND IS NOT HANDED (`reads.fields`). A
 * value worked out from a field says that field, so a computed value the
 * view lists is handed only where it lists every field the value is worked
 * out from: of the value's own kind, and of any kind whose fields it lists.
 * So is a value of a kind it lists nothing for, handed whole, that says a
 * field of a kind it lists. One worked out from a value left out is left
 * out too, and one whose expression cannot be read, or with nothing to read
 * it by (`says`), is left out. Empty where the view lists no fields at all.
 */
export function computedUnread(reads: ReadsFields | undefined, schema: KindsDeclared, says: ComputedSays | undefined, kind: string): ReadonlySet<string> {
  if (!listsFields(reads)) return NONE;
  const bySchema = UNREAD.get(schema) ?? new WeakMap<object, Map<string, ReadonlySet<string>>>();
  UNREAD.set(schema, bySchema);
  const key = reads as object;
  let byKind = bySchema.get(key);
  if (!byKind) bySchema.set(key, (byKind = new Map()));
  // Kept by what it reads with as well: a host with no reader says none.
  const cacheKey = `${says ? "" : "\u0000"}${kind}`;
  const known = byKind.get(cacheKey);
  if (known) return known;
  const unread = everyComputedUnread(reads, schema, says, kind);
  for (const [one, names] of unread) byKind.set(`${says ? "" : "\u0000"}${one}`, names);
  const out = unread.get(kind) ?? NONE;
  byKind.set(cacheKey, out);
  return out;
}

/** Each kind's computed values a view lists, which say a field of a listed kind it does not read: worked out for every listed kind together, so a value worked out from another kind's left out is left out too. */
function everyComputedUnread(reads: ReadsFields | undefined, schema: KindsDeclared, says: ComputedSays | undefined, asked: string): Map<string, Set<string>> {
  const fields = (reads?.fields ?? {}) as Readonly<Record<string, unknown>>;
  const kinds = isPlainObject(fields) ? Object.keys(fields) : [];
  // The kind asked of too, where it lists nothing for it, and every other kind: their values are judged against the kinds it lists, so one worked out from another kind's value left out is left out too.
  const every = (schema.definitions ?? []).flatMap((definition) => (typeof definition.kind === "string" ? [definition.kind] : []));
  const judged = [...new Set([...kinds, asked, ...every])];
  const declared = new Map<string, { readonly stored: ReadonlySet<string>; readonly computed: ReadonlySet<string> }>();
  for (const kind of judged) {
    const definition = schema.tryDefinition(kind as never) as { readonly fields?: { readonly shape?: object }; readonly computed?: object } | undefined;
    // Who made or last changed a record is a field to list like any (`TOUCHED_FIELDS`).
    declared.set(kind, { stored: new Set([...Object.keys(definition?.fields?.shape ?? {}), ...TOUCHED_FIELDS]), computed: new Set(Object.keys(definition?.computed ?? {})) });
  }
  const cut = new Map<string, Set<string>>(judged.map((kind) => [kind, new Set<string>()]));
  const reachOf = kindsReached(schema, judged);
  // A name, by kind: one a kind the value may read holds as a field or a value, which the view does not read of it, or reads as a value left out; or a value left out of a kind it may read.
  const unreadName = (name: string, reached: ReadonlySet<string>): boolean =>
    !ALWAYS.has(name) &&
    (kinds.some((kind) => {
      if (!reached.has(kind)) return false;
      const shape = declared.get(kind)!;
      if (!shape.stored.has(name) && !shape.computed.has(name)) return false;
      return !readsField(reads, kind, name) || cut.get(kind)!.has(name);
    }) ||
      judged.some((kind) => reached.has(kind) && !kinds.includes(kind) && cut.get(kind)!.has(name)));
  for (let changed = true; changed; ) {
    changed = false;
    for (const kind of judged) {
      // Those it lists of a kind it lists fields of; every one of a kind it is handed whole.
      const listed = fieldsListed(reads, kind) ?? declared.get(kind)!.computed;
      for (const name of listed) {
        if (!declared.get(kind)!.computed.has(name) || cut.get(kind)!.has(name)) continue;
        const said = says?.(kind, name);
        const named = said && saidHere(schema, kind, said);
        if (named === undefined || [...named].some((one) => one !== name && unreadName(one, reachOf(kind, named))) || farUnread(reads, schema, kind, said!)) {
          cut.get(kind)!.add(name);
          changed = true;
        }
      }
    }
  }
  return cut;
}

/**
 * THE NAMES A COMPUTED VALUE SAYS AS NAMES OF THIS APP'S RECORDS: each
 * name, and each field it reads through a name (`owner.name`, as
 * `computedSays` says it) as that field — but not one it reads through a
 * relation to another app or to the app's host, which is that far kind's
 * to list (`farUnread`), whatever it shares a name with here.
 */
export function saidHere(schema: KindsDeclared, kind: string, said: ReadonlySet<string>): ReadonlySet<string> {
  const far = farRelations(schema, kind);
  const here = new Set<string>();
  for (const one of said) {
    const steps = one.split(".");
    if (steps.slice(0, -1).some((step) => far.has(step))) continue;
    here.add(steps.at(-1)!);
  }
  return here;
}

/** Each relation to another app's records or the host's, by its name, over this kind and every other: a name said along a path is judged by any it could be. */
function farRelations(schema: KindsDeclared, kind: string): Map<string, ReturnType<typeof linkedRelations> extends Iterable<[string, infer L]> ? L[] : never> {
  const far = new Map<string, never[]>();
  for (const one of new Set([kind, ...(schema.definitions ?? []).flatMap((definition) => (typeof definition.kind === "string" ? [definition.kind] : []))])) for (const [name, linked] of linkedRelations(schema.tryDefinition(one as never) as never)) far.set(name, [...(far.get(name) ?? []), linked as never]);
  return far as never;
}

/**
 * WHETHER A COMPUTED VALUE READS A FIELD OF A FAR RECORD THE VIEW DOES NOT
 * READ: a field it reads through a relation to another app or to the app's
 * host (`person.name`, or along a relation here, `tasks.person.name`, as
 * `computedSays` says it), of a kind whose list leaves that field out, or
 * of a kind it lists nothing for — handed by its id alone
 * (`linkedHanded`). Judged by the relation each is read through, never by
 * the bare name, which may be a field of this kind too.
 */
function farUnread(reads: ReadsFields | undefined, schema: KindsDeclared, kind: string, named: ReadonlySet<string>): boolean {
  const far = farRelations(schema, kind);
  for (const one of named) {
    const steps = one.split(".");
    for (let at = 0; at < steps.length - 1; at++) {
      const field = steps[at + 1]!;
      if (field === "id" || field === "kind") continue;
      for (const linked of far.get(steps[at]!) ?? []) {
        // A relation to any record in any app reaches kinds no list can name.
        if (isAnyRecordRelation(linked as never)) return true;
        const relation = linked as { readonly kinds: readonly string[]; readonly address?: string };
        for (const target of relation.kinds.map((each) => (isHostRelation(linked as never) ? each : linkedTargetOf({ address: relation.address as never, kind: each })))) {
          if (!fieldsListed(reads, target)?.has(field)) return true;
        }
      }
    }
  }
  return false;
}

/**
 * THE KINDS ONE COMPUTED VALUE MAY READ, from the names it says: its own
 * kind, each kind at either end of a relation it names, each kind it names,
 * and the people kinds (who made or touched a record is said as a person).
 * Every kind where a relation it could name goes to any kind, or the kinds
 * cannot be read.
 */
function kindsReached(schema: KindsDeclared, judged: readonly string[]): (kind: string, named: ReadonlySet<string>) => ReadonlySet<string> {
  const every = new Set(judged);
  const ends = new Map<string, Set<string>>();
  const people: string[] = [];
  let anywhere = false;
  for (const kind of judged) {
    const definition = schema.tryDefinition(kind as never) as { readonly people?: unknown; readonly edges?: Readonly<Record<string, { readonly to?: unknown }>> } | undefined;
    if (definition?.people === true) people.push(kind);
    // A relation kept as a field — to another app's records, or the host's — is walked as no declared relation is: every kind is judged.
    if (linkedRelations(definition as never).size > 0) anywhere = true;
    for (const [relation, edge] of Object.entries(definition?.edges ?? {})) {
      const to = edge?.to;
      if (!Array.isArray(to)) anywhere = true;
      const both = ends.get(relation) ?? new Set<string>();
      both.add(kind);
      for (const one of Array.isArray(to) ? to : []) if (typeof one === "string") both.add(one);
      ends.set(relation, both);
    }
  }
  // Without every kind to read, or with a relation to any kind, a name is judged against every kind, as it always was.
  if (anywhere || !schema.definitions) return () => every;
  return (kind, named) => {
    const reached = new Set<string>([kind, ...people]);
    for (const name of named) {
      for (const one of ends.get(name) ?? []) reached.add(one);
      if (every.has(name)) reached.add(name);
    }
    return reached;
  };
}

/** A record's computed values as a view that lists its kind's fields is handed them: those it lists and may be handed (`computedUnread`). */
export function computedRead<V extends Readonly<Record<string, unknown>>>(reads: ReadsFields | undefined, schema: KindsDeclared, says: ComputedSays | undefined, kind: string, values: V): V {
  const unread = computedUnread(reads, schema, says, kind);
  if (unread.size === 0) return values;
  return Object.fromEntries(Object.entries(values).filter(([name]) => !unread.has(name))) as V;
}

/**
 * THE FIELDS A KIND'S NAME IS WORKED OUT FROM, as its own label reads them
 * (each field it asks of a record that holds a word in every one); `undefined`
 * where the kind has no label of its own, or it cannot be told.
 */
export function labelReads(definition: unknown, kind: string): ReadonlySet<string> | undefined {
  const label = (definition as { readonly label?: unknown } | undefined)?.label;
  if (typeof label !== "function") return undefined;
  const read = new Set<string>();
  // Asked twice: of a record holding a word in every field, and of one holding none, so a fallback (`nickname ?? name`) is read both ways.
  let told = 0;
  let whole = false;
  for (const word of ["x", undefined]) {
    const own = { id: `${kind}:x`, kind } as Record<string, unknown>;
    const asked = (field: string | symbol): unknown => {
      if (typeof field !== "string") return undefined;
      if (Object.hasOwn(own, field)) return own[field];
      read.add(field);
      return word;
    };
    const record = new Proxy(own, {
      get: (_target, field) => asked(field),
      // A label that lists the record's keys (a spread, `Object.keys`, `JSON.stringify`) may read any field: every field of the kind.
      ownKeys: () => {
        whole = true;
        return Reflect.ownKeys(own);
      },
      has: (_target, field) => typeof field === "string",
      getOwnPropertyDescriptor: (_target, field) => (typeof field === "string" ? { value: asked(field), writable: false, enumerable: true, configurable: true } : undefined),
    });
    try {
      (label as (node: unknown) => unknown)(record);
      told += 1;
    } catch {
      // A label that cannot be asked so is read by the other.
    }
  }
  if (whole) for (const field of [...Object.keys((definition as { readonly fields?: { readonly shape?: object } } | undefined)?.fields?.shape ?? {}), ...TOUCHED_FIELDS]) read.add(field);
  return told > 0 ? read : undefined;
}

/** The fields a kind's name is worked out from that a view listing the kind's fields does not list: its records are handed a name worked out without them. Empty where it lists none of the kind's. */
export function labelUnread(reads: ReadsFields | undefined, definition: unknown, kind: string): readonly string[] {
  const listed = fieldsListed(reads, kind);
  if (listed === undefined) return [];
  return [...(labelReads(definition, kind) ?? [])].filter((field) => !listed.has(field));
}
