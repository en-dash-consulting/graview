/**
 * `@graview/core/linked` — RECORDS IN ANOTHER APP, READ AS THE VIEWER (FR-171).
 *
 * A relation may go to a kind in another app (`"to": ["@nick/house/house"]`);
 * the record that links keeps which one (`house:h1`) and the host reads the
 * far record as whoever is looking (`LinkedRecords`, on `@graview/core`).
 * This entry is what a host and a face need beyond that, fetched when a
 * link is first drawn or a host first serves one:
 *
 * - `linkedRecordsOver` — the host over apps it holds in memory: each far
 *   record read through the far store's `seenBy(viewer)`, so a viewer is
 *   told only what they may see there, and refused an app they may not
 *   open. The tests read two compiled documents through it; a host serving
 *   many apps answers the same shape from its own store.
 * - `readLinkedRecord` — one record of a store, as a viewer is told it;
 *   `findLinkedRecords` — the records a link may pick, by core's search as
 *   the viewer, archived ones never;
 *   `walkLinkedRecord` — one step on from it, in its own app, as the viewer.
 * - `linkedChange`, `recordLinkedChange` — a far value's change, kept in the
 *   READING app's history: an op authored by the far app (`system`,
 *   `app:<address>`, via `app:<address>`) on each record that links it,
 *   naming what changed and nothing of its value — on the records whose
 *   link was written by the seat the change was read as (`linkWriterOf`).
 * - `linkedAppsOf`, `watchLinkedApps` — the far apps a store's values link,
 *   their kinds and who wrote the links, kept as the values change: what a
 *   host's index of who links whom is built from, `@*` values included.
 * - `linkedRelationWords` — a relation to another app, said: what
 *   `describe_app` and the agent's tools tell a model.
 */
// A host serves seats: a sight that hides a field shows the rest, never nothing (`@graview/core/field-sight`).
import "./field-sight.js";
import "./publishing.js";
import { labelOf } from "./schema/define-node.js";
import { isTouchedField } from "./graph/touched.js";
import { touchesSaid, valuesSaid } from "./touches-said.js";
import { humanizeField } from "./schema/define-node.js";
import { readableFields, whoIn } from "./schema/reading.js";
import { computedValues } from "./document/computed-values.js";
import { search as searchStore } from "./search.js";
import { linkedRelations, linkedRefsOf, linkedValue, MOST_WALKED, type LinkedWalk, type LinkedWalkAnswer, type LinkedWalked, type LinkedRead, type LinkedReader, type LinkedRecord, type LinkedRecordAnswer, type LinkedRecordRef, type LinkedRecords, type LinkedRelation, type LinkedSearch, type LinkedViewer } from "./schema/linked.js";
import type { AnySchema } from "./schema/schema.js";
import type { AnyNodeDefinition } from "./schema/types.js";
import type { Principal } from "./permissions/types.js";
import { boundsMade, personOf } from "./permissions/policy.js";
import type { Operation } from "./ops/types.js";
import { isAnyRecordRelation, isHostRef, isHostRelation, linkedKeyOf, linksInto, parseLinkedKey } from "./schema/linked.js";
import { refuseHostLinksJudgedElsewhere } from "./host-links-judged.js";
import { FAR_KEPT, LINK_STATE, LINK_WRITERS, linkWriteKey, type ApplyOptions, type ApplyResult, type LinkAnswers, type LinkWrite, type Store } from "./store.js";
import type { MutationCall } from "./mutations/types.js";
import { writersOf } from "./ops/writers.js";

export type { LinkedRead, LinkedReader, LinkedRecord, LinkedRecordAnswer, LinkedRecordRef, LinkedRecords, LinkedRelation, LinkedSearch, LinkedViewer, LinkedWalk, LinkedWalkAnswer, LinkedWalked };

/** An app a host holds, as far records are read from it. */
export interface LinkedHome {
  /** The far app's store: its records, its policy and its sights. */
  readonly store: Store<AnySchema>;
  /** What the app is called, as a history line says where a change came from. */
  readonly name?: string;
  /** Whether a viewer may open the app at all; everyone, when unsaid. */
  readonly opens?: (viewer: LinkedViewer) => boolean;
  /** Where a record opens in the app: a path on the host or an http(s) address. */
  readonly href?: (ref: LinkedRecordRef) => string;
}

// Who it acts for goes with it, so the far store's sight reads the delegation through as the near one's does.
const asPrincipal = (viewer: LinkedViewer): Principal =>
  boundsMade(viewer, (one, below, bound) =>
    ({
      kind: one.kind,
      ...(one.id === undefined ? {} : { id: one.id }),
      ...(one.roles ? { roles: one.roles } : {}),
      ...(below ? { onBehalfOf: below } : {}),
      // Bounded by another seat's sight there too (Graview HQ feature:f-seat-bounded-by-another-seat).
      ...(bound ? { boundBy: bound } : {}),
      // And the record the request was let in by (Graview HQ feature:f-principal-names-its-grant).
      ...(typeof one.credential === "string" ? { credential: one.credential } : {}),
      // A signed-out visitor, or one on a link, is one there too.
      ...(one.shared === true ? { shared: true } : {}),
      ...(one.linkVisitor === true ? { linkVisitor: true } : {}),
      // And served the app's past or not, as here (`servesPast`).
      ...(typeof one.seesPast === "boolean" ? { seesPast: one.seesPast } : {}),
      ...(typeof one.visitorKey === "string" ? { visitorKey: one.visitorKey } : {}),
    }) as unknown as LinkedViewer,
  ) as unknown as Principal;

const NOT_A_FIELD = new Set(["id", "kind"]);

/**
 * ONE RECORD OF A STORE, AS A VIEWER IS TOLD IT: read through the store's
 * `seenBy(viewer)`, so a record they may not see is null and a field kept
 * from them is not there — its label, its describe line, its card (a
 * glance, field by field, in words) and its values, computed ones too.
 */
export function readLinkedRecord(store: Store<AnySchema>, ref: LinkedRecordRef, viewer: LinkedViewer, options: { readonly href?: string; readonly app?: string } = {}): LinkedRecord | null {
  const seen = store.seenBy(asPrincipal(viewer));
  const node = seen.graph.getNode(ref.id) as ({ id: string; kind: string } & Record<string, unknown>) | undefined;
  if (!node || node.kind !== ref.kind) return null;
  return recordOf(store, seen, node, ref.address, options);
}

function recordOf(store: Store<AnySchema>, seen: Store<AnySchema>, held: { id: string; kind: string } & Record<string, unknown>, address: string, options: { readonly href?: string; readonly app?: string }): LinkedRecord {
  // Who made or touched it, as another app is told it: a person's record, or a word, never an account (`touchesSaid`).
  const node = touchesSaid(store)(held);
  const definition = seen.schema.tryDefinition(node.kind) as AnyNodeDefinition | undefined;
  const values = valuesSaid(store)(computedValues(seen.schema, seen.graph as never, node as never, { timeZone: seen.appTimeZone }).values);
  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) if (!NOT_A_FIELD.has(key) && value !== undefined) fields[key] = value;
  for (const [key, value] of Object.entries(values)) fields[key] = typeof value === "object" && value !== null && !Array.isArray(value) ? (value as { label: string }).label : value;
  const label = labelOf(definition, node);
  const describe = (definition as { describe?: (n: unknown) => string } | undefined)?.describe?.(node)?.trim();
  const card = readableFields(node, definition, { glance: true, limit: 4, said: [label], who: whoIn(seen.graph as never, seen.schema) })
    .filter((field) => !field.files && !field.app)
    .map((field) => ({ label: field.label, text: field.value }));
  return {
    address,
    kind: node.kind,
    id: node.id,
    label,
    ...(describe ? { describe } : {}),
    ...(card.length > 0 ? { card } : {}),
    fields,
    ...(options.href ? { href: options.href } : {}),
    ...(options.app ? { app: options.app } : {}),
  };
}

/**
 * THE HOST, OVER APPS IT HOLDS IN MEMORY (FR-171): every answer as the
 * viewer. An address it does not hold, or a record not there for this
 * viewer, is null; an app the viewer may not open is `{ denied: true }`,
 * for a record and for a search alike — nothing of it is said.
 */
export function linkedRecordsOver(homes: Readonly<Record<string, LinkedHome>>, options: { readonly open?: LinkedRecords["open"] } = {}): LinkedRecords {
  const homeOf = (address: string): LinkedHome | undefined => (Object.hasOwn(homes, address) ? homes[address] : undefined);
  return {
    async resolve(ref, viewer) {
      const home = homeOf(ref.address);
      if (!home) return null;
      if (home.opens && !home.opens(viewer)) return { denied: true };
      return readLinkedRecord(home.store, ref, viewer, { ...(home.href ? { href: home.href(ref) } : {}), ...(home.name ? { app: home.name } : {}) });
    },
    async find(search, viewer) {
      const home = homeOf(search.address);
      if (!home) return [];
      if (home.opens && !home.opens(viewer)) return { denied: true };
      return findLinkedRecords(home.store, search, viewer, { ...(home.href ? { href: home.href } : {}), ...(home.name ? { app: home.name } : {}) });
    },
    async walk(walk, viewer) {
      const home = homeOf(walk.from.address);
      if (!home) return null;
      if (home.opens && !home.opens(viewer)) return { denied: true };
      return walkLinkedRecord(home.store, walk, viewer, { ...(home.href ? { href: home.href } : {}), ...(home.name ? { app: home.name } : {}) });
    },
    ...(options.open ? { open: options.open } : {}),
  };
}

/**
 * THE RECORDS A LINK MAY PICK IN A STORE, AS A VIEWER FINDS THEM (HQ
 * feature:f-universe-host-carries-cross-app): with words, core's search over
 * the store as the viewer is served it — every field they may read, ranked
 * as that app's own Find box ranks — and with none, the first few of the
 * kinds asked. An archived record is never one, asked for or not (a link
 * set to it would point at something set aside). At most `limit`.
 */
export function findLinkedRecords(store: Store<AnySchema>, search: LinkedSearch, viewer: LinkedViewer, options: { readonly href?: (ref: LinkedRecordRef) => string | undefined; readonly app?: string } = {}): LinkedRecord[] {
  const principal = asPrincipal(viewer);
  const seen = store.seenBy(principal);
  const limit = Math.max(0, Math.floor(search.limit));
  const kinds = search.kinds.filter((kind) => (seen.schema.kinds as readonly string[]).includes(kind));
  const said = (node: { id: string; kind: string } & Record<string, unknown>): LinkedRecord => {
    const href = options.href?.({ address: search.address, kind: node.kind, id: node.id });
    return recordOf(store, seen, node, search.address, { ...(href ? { href } : {}), ...(options.app ? { app: options.app } : {}) });
  };
  if (limit === 0 || kinds.length === 0) return [];
  const words = search.query.trim();
  if (!words) {
    const found: LinkedRecord[] = [];
    for (const kind of kinds) {
      for (const node of seen.graph.nodesOfKind(kind as never) as unknown as ({ id: string; kind: string } & Record<string, unknown>)[]) {
        if (found.length >= limit) return found;
        found.push(said(node));
      }
    }
    return found;
  }
  // `is:archived` asks the search for the archived alone; a link never offers one, so those hits are dropped with the rest.
  const result = searchStore(seen, words, { principal, kinds, limit: limit * 2, archived: false, everyCondition: true });
  const found: LinkedRecord[] = [];
  for (const hit of result.hits) {
    if (found.length >= limit) break;
    if (hit.about !== "node" || hit.archived || !kinds.includes(hit.kind)) continue;
    const node = seen.graph.getNode(hit.id) as ({ id: string; kind: string } & Record<string, unknown>) | undefined;
    if (node && !seen.graph.isArchived(node.id)) found.push(said(node));
  }
  return found;
}

/**
 * ONE STEP ON FROM A RECORD OF A STORE, AS A VIEWER IS TOLD IT (HQ
 * feature:f-linked-records-in-views): the records the relation joins to it,
 * out of it or into it, read through the store's `seenBy(viewer)` — so a
 * record they may not see is not reached, and one they may not see the
 * start of reaches nothing — each as `readLinkedRecord` says it, at most
 * `MOST_WALKED`. Null when the record is not there for them, or the
 * relation is none of the app's.
 */
export function walkLinkedRecord(store: Store<AnySchema>, walk: LinkedWalk, viewer: LinkedViewer, options: { readonly href?: (ref: LinkedRecordRef) => string | undefined; readonly app?: string } = {}): readonly LinkedRecord[] | null {
  const seen = store.seenBy(asPrincipal(viewer));
  const from = seen.graph.getNode(walk.from.id) as { kind: string } | undefined;
  if (!from || from.kind !== walk.from.kind || !(seen.schema.edgeKinds as readonly string[]).includes(walk.relation)) return null;
  const reached = (walk.direction === "out" ? seen.graph.out(walk.from.id, walk.relation as never) : seen.graph.in(walk.from.id, walk.relation as never)) as unknown as ({ id: string; kind: string } & Record<string, unknown>)[];
  return reached.slice(0, MOST_WALKED).map((node) => {
    const href = options.href?.({ address: walk.from.address, kind: node.kind, id: node.id });
    return recordOf(store, seen, node, walk.from.address, { ...(href ? { href } : {}), ...(options.app ? { app: options.app } : {}) });
  });
}

/** The fields whose values differ between two readings of one far record, in the order the later one holds them. */
export function linkedChange(before: LinkedRecord, after: LinkedRecord): readonly string[] {
  const keys = [...new Set([...Object.keys(after.fields), ...Object.keys(before.fields)])];
  // When it was last touched changes with every change, and is no change of its own (`touched.ts`).
  return keys.filter((key) => !isTouchedField(key) && JSON.stringify(before.fields[key]) !== JSON.stringify(after.fields[key]));
}

/** A far record's change, as its host tells the app that reads it. */
export interface LinkedChange {
  readonly ref: LinkedRecordRef;
  /** Which of its fields changed; their values are the far app's, and not kept here. */
  readonly fields: readonly string[];
  /**
   * WHOSE READING IT IS: the seat the far record was read as, which is the
   * writer of the links it is kept on (`linkWriterOf`). Only the records
   * whose link this seat wrote are told of it; another writer's links are
   * told of the change as that writer reads it.
   */
  readonly writer: string;
  /** What the far app is called, as the history says where the change came from; its address when unsaid. */
  readonly app?: string;
  /** When it changed there; the store's clock when unsaid. */
  readonly at?: string;
}

/** Each link a record's relation holds, by the value kept for it, and who wrote it there; kept for one log as it goes. */
interface ElementWriters {
  first: Operation | undefined;
  /** The last op read, so a log cut back and grown again is read again. */
  last: Operation | undefined;
  seen: number;
  readonly fields: Map<string, Map<string, string | undefined>>;
}
const ELEMENT_WRITERS = new WeakMap<object, ElementWriters>();

const elementsOf = (value: unknown): readonly string[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]).filter((one): one is string => typeof one === "string");

/** Who wrote each link of each relation to another app, read from the log since it was last read (`linkWriterOf`). */
function elementWriters(store: Store<AnySchema>): ElementWriters {
  const ops = store.log.all();
  let index = ELEMENT_WRITERS.get(store.log);
  // A log cut back or compacted is read again from its start.
  if (!index || index.first !== ops[0] || index.seen > ops.length || (index.seen > 0 && ops[index.seen - 1] !== index.last)) ELEMENT_WRITERS.set(store.log, (index = { first: ops[0], last: undefined, seen: 0, fields: new Map() }));
  if (index.seen === ops.length) return index;
  const writers = writersOf(store.log);
  const kindOf = new Map<string, string>();
  for (let at = index.seen; at < ops.length; at++) {
    // Its own seq: a log may hold ops behind its horizon (`heldBehindOf`), whose seqs are not in a row with its own.
    const seq = ops[at]!.seq;
    for (const primitive of ops[at]!.primitives) {
      if (primitive.op === "remove-node") {
        for (const key of [...index.fields.keys()]) if (key.startsWith(`${primitive.node.id}\u0000`)) index.fields.delete(key);
        continue;
      }
      if (primitive.op !== "add-node" && primitive.op !== "patch-node") continue;
      const id = primitive.op === "add-node" ? primitive.node.id : primitive.id;
      const kind = primitive.op === "add-node" ? primitive.node.kind : (kindOf.get(id) ?? (store.graph.getNode(id)?.kind as string | undefined));
      if (kind === undefined) continue;
      kindOf.set(id, kind as string);
      const written = primitive.op === "add-node" ? primitive.node : primitive.after;
      for (const field of linkedRelations(store.schema.tryDefinition(kind as string)).keys()) {
        if (!Object.hasOwn(written, field)) continue;
        const key = `${id}\u0000${field}`;
        const held = index.fields.get(key);
        // What it held before, where this log never said: the value the change replaced, all of it its field's writer's words then.
        const before = held ?? new Map(elementsOf(primitive.op === "patch-node" ? primitive.before[field] : undefined).map((one) => [one, writers.writerAt(id, `${field}\u0000${one}`, seq) ?? writers.writerAt(id, field, seq)] as const));
        const now = new Map<string, string | undefined>();
        // A link kept is its first writer's still; a link new here is this change's (an undo's, the words it puts back).
        for (const one of elementsOf((written as Record<string, unknown>)[field])) now.set(one, before.has(one) ? before.get(one) : writers.writerAt(id, field, seq + 1));
        index.fields.set(key, now);
      }
    }
  }
  index.seen = ops.length;
  index.last = ops[ops.length - 1];
  return index;
}

/**
 * WHO WROTE A LINK A RECORD'S RELATION HOLDS: the seat that put that value
 * there — the person, for an agent or a workflow acting for one — kept as
 * long as the link stays, whoever writes the relation's other links later;
 * or, with no `value`, whoever wrote the relation's whole value last.
 * Undefined where the log does not say (a record seeded with no op). A far
 * record a link names is read as its writer, for this app's history and
 * notices, and a link whose writer is unknown is read as nobody.
 */
export function linkWriterOf(store: Store<AnySchema>, id: string, relation: string, value?: string): string | undefined {
  if (value === undefined) return writersOf(store.log).writerAt(id, relation, store.log.length);
  const held = elementWriters(store).fields.get(`${id}\u0000${relation}`);
  // A value written before the log's horizon is its field's writer's then, as a checkpoint keeps it.
  if (held === undefined) return writersOf(store.log).writerAt(id, `${relation}\u0000${value}`, store.log.length) ?? writersOf(store.log).writerAt(id, relation, store.log.length);
  if (held.has(value)) return held.get(value);
  // A record named whole however its address was spelled.
  const whole = (one: string) => {
    const ref = parseLinkedKey(one);
    return ref ? linkedKeyOf(ref) : one;
  };
  const wanted = whole(value);
  for (const [one, writer] of held) if (whole(one) === wanted) return writer;
  return undefined;
}

/** The records of a store that link a far record, the relation each links it by, and who wrote that link. */
export function recordsLinking(store: Store<AnySchema>, ref: LinkedRecordRef): readonly { readonly id: string; readonly relation: string; readonly writer: string | undefined }[] {
  // A relation to any app's records keeps it named whole, so it links it only where its value names this app too.
  const kept = (link: LinkedRelation) => (isAnyRecordRelation(link) ? linkedKeyOf(ref) : linkedValue(ref));
  const found: { id: string; relation: string; writer: string | undefined }[] = [];
  for (const kind of store.schema.kinds as readonly string[]) {
    for (const [relation, link] of linkedRelations(store.schema.tryDefinition(kind))) {
      if (isHostRelation(link) || !linksInto(link, ref)) continue;
      for (const node of store.graph.nodesOfKind(kind as never, { archived: "all" }) as unknown as Record<string, unknown>[]) {
        if (!linkedRefsOf(node[relation], link).some((one) => (isAnyRecordRelation(link) ? linkedKeyOf(one) : linkedValue(one)) === kept(link))) continue;
        const id = node["id"] as string;
        found.push({ id, relation, writer: linkWriterOf(store, id, relation, kept(link)) });
      }
    }
  }
  return found;
}

/**
 * A FAR VALUE'S CHANGE, KEPT IN THE READING APP'S HISTORY (FR-171): one op
 * on each record that links the far record by a link `change.writer`
 * wrote, in one batch, authored by the far app — `{ kind: "system", id:
 * "app:<address>", name }`, via `app:<address>` — saying which of its
 * fields changed and nothing of their values, which are the far app's to
 * show to whoever may see them. The fields are those the writer may see
 * there (the host read the record as them): a link is never told more
 * than its writer could read. It reads the linking record and writes
 * nothing: the reading app's own values are as they were, and its
 * Activity and the record's history say "Buy it outright: the linked
 * house changed in House — list price". Nothing is kept when no record
 * links it by that writer's link or nothing changed.
 */
export function recordLinkedChange(store: Store<AnySchema>, change: LinkedChange): readonly Operation[] {
  if (change.fields.length === 0 || !change.writer) return [];
  const linking = recordsLinking(store, change.ref).filter((one) => one.writer === change.writer);
  if (linking.length === 0) return [];
  const app = change.app ?? change.ref.address;
  const what = change.fields.map((field) => humanizeField(field).toLowerCase()).join(", ");
  const author = { kind: "system" as const, id: `app:${change.ref.address}`, name: app };
  return store.append(
    [...new Set(linking.map(({ id }) => id))].map((id) => {
      const node = store.graph.getNode(id) as ({ id: string; kind: string } & Record<string, unknown>) | undefined;
      const label = node ? labelOf(store.schema.tryDefinition(node.kind) as AnyNodeDefinition | undefined, node) : id;
      return {
        primitives: [],
        author,
        // The far kind's noun is its own app's: the record is said as the link it is.
        intent: `${label}: the linked record changed in ${app} — ${what}`,
        reads: [id],
        writes: [],
        via: `app:${change.ref.address}`,
        ...(change.at ? { at: change.at } : {}),
      };
    }),
  );
}

/** One far app a store's values link: the address its values name, the kinds linked there, and who wrote the links. */
export interface LinkedApp {
  /** The far app's address as the values name it (`@nick/house`). */
  readonly address: string;
  /** Its kinds the values link, sorted. */
  readonly kinds: readonly string[];
  /** Who wrote the links (`linkWriterOf`), sorted; a link whose writer the log no longer knows names none. */
  readonly writers: readonly string[];
}

/**
 * THE FAR APPS A STORE'S VALUES LINK (HQ feature:f-universe-host-per-writer-links):
 * every app a relation to another app names in a value — a declared
 * relation's own app and each app a relation to any record in any app
 * (`@*`) names record by record — with the kinds linked there and who
 * wrote each link, archived records' links too. What a host's index of
 * who links whom (`UniverseHost.linkers`) is built from, so it never scans
 * values itself. Sorted by address.
 */
export function linkedAppsOf(store: Store<AnySchema>): readonly LinkedApp[] {
  const apps = new Map<string, { kinds: Set<string>; writers: Set<string> }>();
  for (const kind of store.schema.kinds as readonly string[]) {
    const relations = linkedRelations(store.schema.tryDefinition(kind));
    if (relations.size === 0) continue;
    for (const node of store.graph.nodesOfKind(kind as never, { archived: "all" }) as unknown as Record<string, unknown>[]) {
      for (const [relation, link] of relations) {
        // A link to the app's own host's records is no far app's: never said as one.
        if (isHostRelation(link)) continue;
        const refs = linkedRefsOf(node[relation], link);
        for (const ref of refs) {
          const writer = linkWriterOf(store, node["id"] as string, relation, isAnyRecordRelation(link) ? linkedKeyOf(ref) : linkedValue(ref));
          let app = apps.get(ref.address);
          if (!app) apps.set(ref.address, (app = { kinds: new Set(), writers: new Set() }));
          app.kinds.add(ref.kind);
          if (writer !== undefined) app.writers.add(writer);
        }
      }
    }
  }
  return [...apps]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([address, app]) => ({ address, kinds: [...app.kinds].sort(), writers: [...app.writers].sort() }));
}

/**
 * THE FAR APPS A STORE'S VALUES LINK, KEPT AS THEY CHANGE: `listener` is
 * told `linkedAppsOf(store)` now, and again after each change that alters
 * it — a link set or cleared, another writer, a record removed. A store
 * with no relation to another app is told once, an empty list. Answers
 * the function that stops it.
 */
export function watchLinkedApps(store: Store<AnySchema>, listener: (apps: readonly LinkedApp[]) => void): () => void {
  const linking = (store.schema.kinds as readonly string[]).some((kind) => linkedRelations(store.schema.tryDefinition(kind)).size > 0);
  let said = linkedAppsOf(store);
  listener(said);
  if (!linking) return () => {};
  return store.subscribe(() => {
    const now = linkedAppsOf(store);
    if (JSON.stringify(now) === JSON.stringify(said)) return;
    said = now;
    listener(now);
  });
}

/**
 * A RELATION TO ANOTHER APP, SAID — for `describe_app`, the agent's tools and
 * a person reading the declaration: where it goes, how many, and how one is
 * linked. "forHouse → one house in the app @nick/house (another app; link
 * one by setting forHouse to "house:<id>", an id the host's search finds)".
 */
export function linkedRelationWords(name: string, relation: LinkedRelation, editAct?: string): string {
  if (isAnyRecordRelation(relation)) {
    const many = relation.cardinality === "many";
    return `${name} → ${many ? "records" : "one record"} in any app (each read as the viewer; link ${many ? "them" : "one"} by setting ${name} to ${many ? "a list of " : ""}"@<app address>/<kind>:<id>"${editAct ? ` with ${editAct}` : ""}, the record named whole: its app's address, its kind and an id found there with find_linked)`;
  }
  const kinds = relation.kinds.join(" or ");
  const many = relation.cardinality === "many";
  // Kept by this app's host: read as the seat, and linked only where the host answers it for the seat linking it (Graview HQ feature:f-host-backed-kinds).
  if (isHostRelation(relation)) return `${name} → ${many ? "records of" : "one"} ${kinds}, kept by the app's host (read as the viewer; link ${many ? "them" : "one"} by setting ${name} to ${many ? "a list of " : ""}"${relation.kinds[0]}:<id>"${editAct ? ` with ${editAct}` : ""}, the id of a ${relation.kinds[0]} this seat can see)`;
  const how = `link ${many ? "them" : "one"} by setting ${name} to ${many ? "a list of " : ""}"${relation.kinds[0]}:<id>"${editAct ? ` with ${editAct}` : ""}, an id found in that app (find_linked)`;
  return `${name} → ${many ? "records of" : "one"} ${kinds} in the app ${relation.address} (another app, read as the viewer; ${how})`;
}

/** The host's check of a link, kept private on the store: read here, where it is asked. */
const linkCheckOf = (store: Store<AnySchema>) => (store as unknown as { readonly refusesLinkTo?: (link: LinkWrite) => string | undefined | Promise<string | undefined> }).refusesLinkTo;

/** Whether any kind of a store has a relation to another app: one with none writes no link to check. */
const linksAnywhere = (store: Store<AnySchema>): boolean => (store.schema.kinds as readonly string[]).some((kind) => linkedRelations(store.schema.tryDefinition(kind)).size > 0);

/** Whether a store's host checks the links a change writes (`StoreOptions.refusesLinkTo`) and any kind may write one: where not, a host need not wait for `askLinks`. */
export const checksLinks = (store: Store<AnySchema>): boolean => linkCheckOf(store) !== undefined && linksAnywhere(store);

/**
 * THE HOST'S ANSWER FOR EVERY LINK A CHANGE WRITES
 * (`StoreOptions.refusesLinkTo`), AWAITED (HQ
 * feature:f-universe-host-per-writer-links): the calls rehearsed as
 * `options.author` to find each record of another app they link, and the
 * host asked of each as that writing seat. Handed to `applyAll` as
 * `ApplyOptions.links`, the change is refused, in the host's words, where
 * the host refused a link; a link it writes that was not asked (the graph
 * moved meanwhile) is asked then, and refused if its answer would have to
 * wait. Nothing is applied or kept here. A host that keeps its own order of
 * changes asks here first and applies in its turn; `applyChecked` does both.
 */
export async function askLinks(store: Store<AnySchema>, calls: readonly MutationCall[], options: Pick<ApplyOptions, "author" | "lineage"> & { readonly host?: HostLinkJudge } = {}): Promise<LinkAnswers> {
  // A page's store judges no link to the host's records: one handed the host's judge is standing where the server should.
  if (options.host) refuseHostLinksJudgedElsewhere(store, "askLinks was handed the host's judge");
  const check = linkCheckOf(store);
  const host = options.host && linksTheHost(store) ? options.host : undefined;
  if ((!check && !host) || !linksAnywhere(store)) return new Map();
  const gathered: LinkWrite[] = [];
  const was = store[LINK_STATE];
  store[LINK_STATE] = { gathered };
  try {
    store.previewAll(calls, { ...(options.author ? { author: options.author } : {}), ...(options.lineage !== undefined ? { lineage: options.lineage } : {}) });
  } catch {
    // Refused for another reason: `applyAll` refuses it again, in its own words.
  } finally {
    store[LINK_STATE] = was;
  }
  const asked = new Map<string, LinkWrite>();
  const toHost = new Map<string, LinkWrite>();
  // A link to the host's records is asked of the host alone, as the seat: never of the resolver of other apps.
  for (const link of gathered) (isHostRef(link.ref) ? toHost : asked).set(linkWriteKey(link), link);
  const [far, kept] = await Promise.all([
    check ? Promise.all([...asked].map(async ([key, link]) => [key, await check(link)] as const)) : Promise.resolve([] as (readonly [string, string | undefined])[]),
    host && toHost.size > 0 ? host([...toHost.values()]) : Promise.resolve(new Map<string, string | undefined>()),
  ]);
  // Only an answer for a link that was asked: what the judge says of any other is not one.
  return new Map([...far, ...[...kept].filter(([key]) => toHost.has(key))]);
}

/** How the server that holds the host judges the links to its records a change writes: each link's key (`linkWriteKey`) and its refusal, or undefined where it may (`hostLinkJudge`, `@graview/core/host`). */
export type HostLinkJudge = (links: readonly LinkWrite[]) => Promise<ReadonlyMap<string, string | undefined>>;

/** Whether any kind of a store links a record its host keeps. */
export const linksTheHost = (store: Store<AnySchema>): boolean => (store.schema.kinds as readonly string[]).some((kind) => [...linkedRelations(store.schema.tryDefinition(kind)).values()].some(isHostRelation));

/** `applyAll`, once the host has answered for every link the change writes (`askLinks`). A store whose host says nothing of links applies at once. */
export async function applyChecked<S extends AnySchema>(store: Store<S>, calls: readonly MutationCall[], options: ApplyOptions = {}): Promise<ApplyResult<S>> {
  return store.applyAll(calls, { ...options, links: await askLinks(store as unknown as Store<AnySchema>, calls, options) });
}

// A checkpoint keeps who wrote each link, link by link, so a log compacted behind it still reads each as its writer.
LINK_WRITERS.behind = (store, nodes) => {
  const behind: Record<string, Record<string, string>> = {};
  for (const node of nodes) {
    const relations = linkedRelations(store.schema.tryDefinition(node.kind));
    for (const field of relations.keys()) {
      for (const one of elementsOf((node as Record<string, unknown>)[field])) {
        const writer = linkWriterOf(store, node.id, field, one);
        if (writer !== undefined) (behind[node.id] ??= {})[`${field}\u0000${one}`] = writer;
      }
    }
  }
  return behind;
};

export { FAR_BATCH, isFarBatch } from "./store.js";
export { HOST_LINKS_JUDGED_ELSEWHERE, refuseHostLinksJudgedElsewhere } from "./host-links-judged.js";
export type { KeptFar } from "./ops/log.js";
import type { KeptFar } from "./ops/log.js";

/** What a checkpoint keeps of the changes from other apps behind it: what the one before kept, and each `far:` batch of `ops` it had not. */
function keptFar(ops: readonly Operation[], carried?: Readonly<Record<string, KeptFar>>): Record<string, KeptFar> {
  const kept: Record<string, KeptFar> = {};
  for (const [batch, one] of Object.entries(carried ?? {})) kept[batch] = one;
  for (const op of ops) {
    if (!op.batch.startsWith("far:") || Object.hasOwn(kept, op.batch)) continue;
    kept[op.batch] = { op: op.id, ...(op.author.id !== undefined ? { author: op.author.id } : {}), ...(forOf(op.author) !== undefined ? { for: forOf(op.author)! } : {}), ...(op.suggests !== undefined ? { suggested: true as const } : {}) };
  }
  return kept;
}

FAR_KEPT.behind = keptFar;


/** What a change from another app made here under its batch (`far:<key>`, `FAR_BATCH`): its first op, who made it and for whom, whether it waits as a suggestion, and its ops while the log still holds them. */
export interface FarMade {
  readonly op: string;
  readonly author?: string;
  readonly for?: string;
  readonly suggested: boolean;
  /** Empty once the change went behind the horizon: the checkpoint keeps only that it was made. */
  readonly ops: readonly Operation[];
}

/**
 * WHAT A FAR ACT'S KEY MADE HERE (Graview HQ
 * feature:f-far-act-made-once-everywhere): read from the log, or, past a
 * compaction, from what the checkpoint kept (`Epoch.far`); undefined for a
 * batch never made here. A door that makes a key once asks this first.
 */
/** Whom an author acted for: the person at the end of its chain of agents (`personOf`), none where it acts for nobody. */
const forOf = (author: { readonly onBehalfOf?: unknown }): string | undefined => (author.onBehalfOf ? personOf(author as Principal)?.id : undefined);

export function farMade(store: Pick<Store<AnySchema>, "log">, batch: string): FarMade | undefined {
  const ops = store.log.opsInBatch(batch);
  const first = ops[0];
  if (first) return { op: first.id, ...(first.author.id !== undefined ? { author: first.author.id } : {}), ...(forOf(first.author) !== undefined ? { for: forOf(first.author)! } : {}), suggested: first.suggests !== undefined, ops };
  const far = store.log.horizonEpoch()?.far;
  const kept = far && Object.hasOwn(far, batch) ? far[batch] : undefined;
  return kept ? { op: kept.op, ...(kept.author !== undefined ? { author: kept.author } : {}), ...(kept.for !== undefined ? { for: kept.for } : {}), suggested: kept.suggested === true, ops: [] } : undefined;
}
