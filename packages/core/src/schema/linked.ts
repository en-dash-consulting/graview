import { isAppAddress } from "./app-address.js";
import { seatOf } from "../seat-of.js";

/*
 * Nothing of zod here: the rule language reads a link through this module,
 * and a page that judges a rule carries no zod for it. A schema's
 * definition is read where zod keeps it; the schema a link is kept in is
 * `linked-schema.ts`'s.
 */
const defOf = (schema: unknown): Record<PropertyKey, unknown> | undefined =>
  typeof schema === "object" && schema !== null ? (schema as { _zod?: { def?: Record<PropertyKey, unknown> } })._zod?.def : undefined;

/*
 * A RELATION TO A KIND IN ANOTHER APP (FR-171, the full relation).
 *
 * 0.1.29's `app-link` field named another app. This names a RECORD there:
 * a relation whose `to` is `@<app address>/<kind>` —
 *
 *   "edges": { "forHouse": { "to": ["@nick/house/house"], "cardinality": "one" } }
 *
 * — and linking one picks a record in that app; the far document is never
 * touched. The record that links keeps which one, as a value of its own
 * (`house:h1`, the far kind and its id), so the edit that sets it, its undo,
 * its history and who may see it are the reading app's like any field's.
 * What the far record IS — its card, its describe line, the fields this
 * viewer may see there — is the host's to say, as the viewer
 * (`LinkedRecords`); a viewer who may not open the far app sees "linked
 * record (no access)" and nothing of it.
 *
 * This module is what a page builds a document's fields with, and what the
 * rule language reads a link through, so it holds that and no more. What
 * draws one is `@graview/primitives`'s, fetched with the first one drawn;
 * the in-memory host, the history of a far change and the words for a
 * relation are `@graview/core/linked`'s.
 */

/** A kind in another app, as a relation's `to` names it: `@` + the app's address + `/` + the kind. */
export const LINKED_TARGET = /^@(?:https?:\/\/[^\s<>"'`\\#?]+|[A-Za-z0-9][\w.~-]*(?:\/[\w.~-]+)*)\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/**
 * THE APP AND THE KIND A RELATION'S TARGET NAMES — or undefined when it names
 * a kind of this document. The address is what an app-link field would
 * hold for that app: `@nick/house/house` is the kind `house` of `@nick/house`;
 * `@app_kf5eydr9z58jzf/house` of the app with that id; `@https://x.dev/a/house`
 * of the app at `https://x.dev/a`.
 */
export function parseLinkedTarget(target: string): { readonly address: string; readonly kind: string } | undefined {
  if (typeof target !== "string" || !target.startsWith("@") || !LINKED_TARGET.test(target)) return undefined;
  const cut = target.lastIndexOf("/");
  const body = target.slice(0, cut);
  const kind = target.slice(cut + 1);
  // `@owner/app` keeps its @, as an app-link holds it; an id or an http(s) address does not have one.
  const address = /^@https?:\/\//.test(body) || !body.includes("/") ? body.slice(1) : body;
  return isAppAddress(address) ? { address, kind } : undefined;
}

/** Whether a relation's target is a kind in another app. */
export const isLinkedTarget = (target: unknown): target is string => typeof target === "string" && parseLinkedTarget(target) !== undefined;

/*
 * A RELATION TO ANY RECORD IN ANY APP (Graview HQ feature:f-any-record-reference).
 *
 * Where a relation's one target is `@*` —
 *
 *   "edges": { "bookmarks": { "to": ["@*"], "cardinality": "many" } }
 *
 * — it names no app and no kind: what it keeps names both, a record named
 * whole (`@nick/house/house:h1`, `linkedKeyOf`), so each value may be a
 * record of another app. It is read, drawn, judged and found like any
 * relation to another app; only where it goes is the value's to say. Its
 * relation's `address` is `ANY_APP` and its `kinds` are empty.
 */
export const ANY_RECORD_TARGET = "@*";

/** The address a relation to any record in any app is kept under: no app of its own. */
export const ANY_APP = "*";

/** Whether a relation goes to any record in any app, its values naming each record whole. */
export const isAnyRecordRelation = (relation: Pick<LinkedRelation, "address">): boolean => relation.address === ANY_APP;

/** A relation to another app's kinds, as its declaration says it. */
export interface LinkedRelation {
  /** The other app's address: `@nick/house`, an app id, or an http(s) address; `ANY_APP` (`*`) where it goes to any record in any app. */
  readonly address: string;
  /** Its kinds the relation may link; none where it goes to any record in any app. */
  readonly kinds: readonly string[];
  readonly cardinality: "one" | "many";
  /** The relation's own sentence, where the declaration gave one. */
  readonly description?: string;
  /** To a kind this app's host keeps (`HOST_ADDRESS`): read from the seat's own window, never asked of another app. */
  readonly host?: true;
}

/*
 * A RELATION TO A KIND THIS APP'S HOST KEEPS (Graview HQ
 * feature:f-host-backed-kinds). Declared as any relation, `"to": ["app"]`,
 * where every kind it names says `host`: it is kept as a link to another
 * app is, a value on the record that links (`app:a1`), never a link of the
 * graph, so the app's store, log and export hold only the id. What the far
 * record is, is read from the host's records the seat was served, and from
 * nothing else. Its address is no app's (it is not one `isAppAddress`
 * reads), so no resolver of other apps is ever asked for one.
 */
export const HOST_ADDRESS = "~host";

/** Whether a relation goes to a kind this app's host keeps. */
export const isHostRelation = (relation: Pick<LinkedRelation, "address"> & { readonly host?: true }): boolean => relation.host === true && relation.address === HOST_ADDRESS;

/** The kinds a declaration says its host keeps (`host` on a kind), by name. */
export const hostedKindsOf = (document: { readonly kinds?: Readonly<Record<string, { readonly host?: string | undefined }>> }): ReadonlySet<string> =>
  new Set(Object.entries(document.kinds ?? {}).flatMap(([kind, spec]) => (spec?.host !== undefined ? [kind] : [])));

/** Whether a far record named by a link is one this app's host keeps. */
export const isHostRef = (ref: Pick<LinkedRecordRef, "address">): boolean => ref.address === HOST_ADDRESS;

/** One record in another app: which app, which kind, which id. */
export interface LinkedRecordRef {
  readonly address: string;
  readonly kind: string;
  readonly id: string;
}

/*
 * WHAT A LINK KEEPS: `<kind>:<id>` — the far kind and the id its app knows
 * it by. A kind is a word with no colon, so the first colon divides them.
 */
const KEPT = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*:\S[^\n]{0,199}$/;

/** A kind of another app as a relation's `to` names it: `@nick/house/house`, `@app_kf5eydr9z58jzf/house`. */
export const linkedTargetOf = (ref: Pick<LinkedRecordRef, "address" | "kind">): string => `${ref.address.startsWith("@") ? "" : "@"}${ref.address}/${ref.kind}`;

/** A far record named whole, where this app's records are named among its own: its kind as the relation names it, and its id — `@nick/house/house:h1`. */
export const linkedKeyOf = (ref: LinkedRecordRef): string => `${linkedTargetOf(ref)}:${ref.id}`;

/** What a link keeps for a far record: `house:h1`. */
export const linkedValue = (ref: Pick<LinkedRecordRef, "kind" | "id">): string => `${ref.kind}:${ref.id}`;

/** What a link by this relation keeps for a far record: `house:h1`, or the record named whole where the relation goes to any app (`@nick/house/house:h1`). */
export const linkedValueIn = (relation: Pick<LinkedRelation, "address">, ref: LinkedRecordRef): string => (isAnyRecordRelation(relation) ? linkedKeyOf(ref) : linkedValue(ref));

/** The longest value naming a record whole: an address, a kind and an id. */
const MOST_KEY = 600;

/**
 * THE RECORD A VALUE NAMES WHOLE (`@nick/house/house:h1`,
 * `@https://x.dev/a/house:h1`): a well-formed app address (as
 * `@graview/core/app-address` reads one), a kind and an id — or undefined.
 * The target is everything before the first colon after which what came
 * before names an app's kind, so an id may hold a colon and an http(s)
 * address its scheme and port.
 */
export function parseLinkedKey(value: unknown): LinkedRecordRef | undefined {
  if (typeof value !== "string" || !value.startsWith("@") || value.length > MOST_KEY) return undefined;
  for (let at = value.indexOf(":"); at > 0; at = value.indexOf(":", at + 1)) {
    const target = parseLinkedTarget(value.slice(0, at));
    if (!target) continue;
    const id = value.slice(at + 1);
    return /^\S[^\n]{0,199}$/.test(id) ? { address: target.address, kind: target.kind, id } : undefined;
  }
  return undefined;
}

/** The far record a kept value names, read against its relation; undefined when it names none. */
export function linkedRefOf(value: unknown, relation: Pick<LinkedRelation, "address" | "kinds">): LinkedRecordRef | undefined {
  if (isAnyRecordRelation(relation)) {
    const ref = parseLinkedKey(value);
    return ref && (relation.kinds.length === 0 || relation.kinds.includes(ref.kind)) ? ref : undefined;
  }
  if (typeof value !== "string" || !KEPT.test(value)) return undefined;
  const at = value.indexOf(":");
  const kind = value.slice(0, at);
  return relation.kinds.includes(kind) ? { address: relation.address, kind, id: value.slice(at + 1) } : undefined;
}

/** Every far record a link's value names — one, or each of many — in order. */
export function linkedRefsOf(value: unknown, relation: Pick<LinkedRelation, "address" | "kinds">): readonly LinkedRecordRef[] {
  const values = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
  return values.flatMap((one) => {
    const ref = linkedRefOf(one, relation);
    return ref ? [ref] : [];
  });
}

/*
 * WHICH FIELDS HOLD A LINK TO ANOTHER APP: a mark on the schema's def, as an
 * app-link is marked, carrying the relation — so a clone shares it, a
 * wrapper holds it inside, and every face, tool and checker reads the
 * relation from the field the record keeps it in.
 */
const LINKED = Symbol.for("@graview/core:linked");

/** Marks a schema as holding links to records of another app. */
export const markLinked = <T extends object>(schema: T, relation: LinkedRelation): T => (Object.defineProperty(defOf(schema)!, LINKED, { value: relation, enumerable: true }), schema);

/** The relation to another app a field holds — under optional, default and nullable — or undefined. */
export function linkedRelationOf(schema: unknown): LinkedRelation | undefined {
  const def = defOf(schema) as { [LINKED]?: LinkedRelation; innerType?: unknown } | undefined;
  return def ? (def[LINKED] ?? linkedRelationOf(def.innerType)) : undefined;
}

/** A definition's relations to other apps, by the field each is kept in. */
export function linkedRelations(definition: { readonly fields?: unknown } | undefined): ReadonlyMap<string, LinkedRelation> {
  const shape = (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape ?? {};
  const found = new Map<string, LinkedRelation>();
  for (const [field, schema] of Object.entries(shape)) {
    const relation = linkedRelationOf(schema);
    if (relation) found.set(field, relation);
  }
  return found;
}

/** A relation as a document declares it: where it goes, how many, and its sentence. */
interface DeclaredRelation {
  readonly to: readonly string[] | "*";
  readonly cardinality?: "one" | "many" | undefined;
  readonly description?: string | undefined;
}

/**
 * The relation to another app a document's relation declares, or undefined
 * for one within the document. Only a relation whose every target is a kind
 * of ONE other app is one (`graview check` says `linked-mixed` and
 * `linked-apps` of the rest).
 */
export function linkedRelationOfSpec(edge: DeclaredRelation): LinkedRelation | undefined {
  if (edge.to === "*" || edge.to.length === 0) return undefined;
  // Any record in any app: `@*` alone (`graview check` says `linked-any-alone` of it beside another target).
  if (edge.to.includes(ANY_RECORD_TARGET)) return edge.to.length === 1 ? anyRecordRelation(edge) : undefined;
  const targets = edge.to.map(parseLinkedTarget);
  if (targets.some((target) => !target)) return undefined;
  const address = targets[0]!.address;
  if (targets.some((target) => target!.address !== address)) return undefined;
  return { address, kinds: [...new Set(targets.map((target) => target!.kind))], cardinality: edge.cardinality ?? "many", ...(edge.description ? { description: edge.description } : {}) };
}

/** What a value of a relation to another app is, said where one is refused. */
export const linkedValueWords = (relation: Pick<LinkedRelation, "address" | "kinds">): string =>
  relation.address === HOST_ADDRESS
    ? `a record of ${relation.kinds.join(" or ")} the app's host keeps, as "<kind>:<id>"`
    : isAnyRecordRelation(relation)
    ? `a record in another app, named whole as "@<app address>/<kind>:<id>", like "@nick/house/house:h1"`
    : `a record of ${relation.kinds.join(" or ")} in ${relation.address}, as "<kind>:<id>"`;

/** A relation to any record in any app, as a declaration says it: how many, and its sentence. */
export const anyRecordRelation = (said: { readonly cardinality?: "one" | "many" | undefined; readonly description?: string | undefined } = {}): LinkedRelation => ({
  address: ANY_APP,
  kinds: [],
  cardinality: said.cardinality ?? "many",
  ...(said.description ? { description: said.description } : {}),
});

/** Whether a relation goes to a record of the app at `address`: any relation to any app does; one to an app's kinds where it is that app and the kind is one of them. */
export const linksInto = (relation: Pick<LinkedRelation, "address" | "kinds">, ref: Pick<LinkedRecordRef, "address" | "kind">): boolean =>
  isAnyRecordRelation(relation) ? relation.kinds.length === 0 || relation.kinds.includes(ref.kind) : relation.address === ref.address && relation.kinds.includes(ref.kind);

/** Whether a document's relation reaches out of the document at all: any of its targets names another app. */
export const reachesAnotherApp = (edge: DeclaredRelation): boolean => edge.to !== "*" && edge.to.some((target) => typeof target === "string" && target.startsWith("@"));

/**
 * The relation to kinds this app's host keeps a stored kind's relation
 * declares, where every kind it names is one of `hosted` — or undefined.
 * A kind the host keeps declares none of these: its own relations are the
 * host's (`hosted` says nothing of it here; `from` does).
 */
export function hostRelationOfSpec(edge: DeclaredRelation, hosted: ReadonlySet<string> | undefined, from?: string): LinkedRelation | undefined {
  if (!hosted || hosted.size === 0 || edge.to === "*" || edge.to.length === 0) return undefined;
  if (from !== undefined && hosted.has(from)) return undefined;
  if (!edge.to.every((target) => typeof target === "string" && hosted.has(target))) return undefined;
  return { address: HOST_ADDRESS, kinds: [...new Set(edge.to)], cardinality: edge.cardinality ?? "many", host: true, ...(edge.description ? { description: edge.description } : {}) };
}

/**
 * A document kind's relations within the document, its relations to other
 * apps aside — and, where `hosted` names the kinds its host keeps, those to
 * them from a kind kept here (`hostRelationOfSpec`), which are kept as links.
 */
export function localEdges<E extends DeclaredRelation>(edges: Readonly<Record<string, E>> | undefined, hosted?: ReadonlySet<string>, from?: string): Record<string, E> {
  return Object.fromEntries(Object.entries(edges ?? {}).filter(([, edge]) => !reachesAnotherApp(edge) && !hostRelationOfSpec(edge, hosted, from)));
}

/** A document kind's relations to other apps, by name — and to kinds its host keeps, where `hosted` names them. */
export function linkedEdges(edges: Readonly<Record<string, DeclaredRelation>> | undefined, hosted?: ReadonlySet<string>, from?: string): Map<string, LinkedRelation> {
  const found = new Map<string, LinkedRelation>();
  for (const [name, edge] of Object.entries(edges ?? {})) {
    const relation = linkedRelationOfSpec(edge) ?? hostRelationOfSpec(edge, hosted, from);
    if (relation) found.set(name, relation);
  }
  return found;
}

/** A far record as the host says it to one viewer. */
export interface LinkedRecord {
  readonly address: string;
  readonly kind: string;
  readonly id: string;
  /** What it is called in its own app: its label there. */
  readonly label: string;
  /** Its describe line there, where its kind has one. */
  readonly describe?: string;
  /** Its card's lines there — a glance at it, field by field, in words — after its title. */
  readonly card?: readonly { readonly label: string; readonly text: string }[];
  /** The fields this viewer may see there, as values, for an expression to walk (`forHouse.listPrice`). Nothing they may not see. */
  readonly fields: Readonly<Record<string, unknown>>;
  /** Where it opens in its own app: a path on the host or an http(s) address. */
  readonly href?: string;
  /** Its app's name, as the host says it. */
  readonly app?: string;
}

/** The host's answer for one far record and one viewer: the record; `{ denied: true }` when they may not open its app; null when there is no such record. */
export type LinkedRecordAnswer = LinkedRecord | { readonly denied: true } | null;

/**
 * Who is looking, as the host is told: a principal — and the person it acts
 * for, where it acts for one (`onBehalfOf`), so the far app judges it as the
 * near one does: an agent sees what both may, and a system seat acting for
 * somebody is never the system.
 */
export type LinkedViewer = {
  readonly kind: string;
  readonly id?: string | undefined;
  readonly roles?: readonly string[] | undefined;
  readonly onBehalfOf?: LinkedViewer | undefined;
  /** The seat whose sight bounds this viewer's (`Principal.boundBy`): the far app is read as both see it. */
  readonly boundBy?: LinkedViewer | undefined;
  /** The record the viewer's request was let in by (`Principal.credential`): the far app's sight of it reads it as the near one's does. */
  readonly credential?: string | undefined;
  /** The seat a host serves signed-out visitors as (`Principal.shared`), on a link and not a member (`linkVisitor`), and which visitor (`visitorKey`): the far app reads it as the near one does. */
  readonly shared?: true | undefined;
  readonly linkVisitor?: true | undefined;
  readonly visitorKey?: string | undefined;
  /** Whether it is served the app's past (`Principal.seesPast`), as the near app said. */
  readonly seesPast?: boolean | undefined;
};

/** What linking asks the host for: records of these kinds in that app, matching words. */
export interface LinkedSearch {
  readonly address: string;
  readonly kinds: readonly string[];
  /** Words a person typed; empty for the first few. */
  readonly query: string;
  readonly limit: number;
}

/**
 * THE HOST'S WAY TO READ ANOTHER APP'S RECORDS (FR-171), beside `resolveApp`
 * and handed where it is — `mount`, `<Embed>`, `GraviewProvider` and the
 * routed face (`PagesApp`) — as `linkedRecords`. Every call is AS THE VIEWER:
 * what it answers is what that viewer may see in the far app, and a viewer
 * who may not open that app is answered `{ denied: true }`. A throw is
 * taken as null.
 */
export interface LinkedRecords {
  /** One far record: its label, describe line, card and the fields this viewer may see; denied; or null. */
  resolve(ref: LinkedRecordRef, viewer: LinkedViewer): Promise<LinkedRecordAnswer>;
  /** The records a link may pick, for this viewer: at most `limit`, best first; denied when they may not open the app. */
  find(search: LinkedSearch, viewer: LinkedViewer): Promise<readonly LinkedRecord[] | { readonly denied: true }>;
  /**
   * ONE STEP ON FROM A FAR RECORD, INSIDE ITS OWN APP (`out(person,
   * 'owner')`, `in(person, 'owner')`): the records a relation of that app
   * joins to it, as this viewer sees them there — never one they may not
   * see — at most `MOST_WALKED`; denied when they may not open the app;
   * null when the host cannot walk there. Where a host leaves it out, a walk
   * from a far record reads as not read.
   */
  walk?(walk: LinkedWalk, viewer: LinkedViewer): Promise<LinkedWalkAnswer>;
  /**
   * THE NAVIGATION SEAM: open the far record in its own app. Where a host
   * gives it, pressing a linked record calls it rather than following its
   * `href` (an app on the same host opening in place); otherwise the
   * record's `href` is followed.
   */
  open?(ref: LinkedRecordRef, viewer: LinkedViewer): void;
}

/** A walk from a far record: one relation of its own app, out of it or into it. */
export interface LinkedWalk {
  readonly from: LinkedRecordRef;
  readonly direction: "out" | "in";
  /** The relation, as the far app declares it. */
  readonly relation: string;
}

/** The host's answer for one walk and one viewer: the records reached; `{ denied: true }` when they may not open the app; null when it cannot walk there. */
export type LinkedWalkAnswer = readonly LinkedRecord[] | { readonly denied: true } | null;

/** The most records one walk from a far record is answered with. */
export const MOST_WALKED = 200;

/** A walk as an expression reads it, at once: the records reached once answered; `denied`; or `unread`, as a far record is. */
export type LinkedWalked = { readonly records: readonly LinkedRecord[] } | { readonly denied: true } | { readonly unread: true };

/**
 * A FAR RECORD AS AN EXPRESSION READS IT, at once: the host's answer once it
 * is in; `denied`; or `unread` — not asked yet, not answered yet, no host to
 * ask, or no such record. An expression never waits and never throws for
 * one: it reads nothing, and says which.
 */
export type LinkedRead = { readonly record: LinkedRecord } | { readonly denied: true } | { readonly unread: true };

/**
 * How the rule language reads a far record: at once, from what has been
 * answered — and, where the host can walk on inside the far app, how it
 * walks on from one (`walk`), at once too.
 */
export type LinkedReader = ((ref: LinkedRecordRef) => LinkedRead) & { readonly walk?: (walk: LinkedWalk) => LinkedWalked };

/*
 * WHERE A GRAPH'S FAR RECORDS ARE READ FROM, for whoever is looking at it:
 * a page registers its store's graph once, with the reader of its viewer,
 * and every computed field, rule and template judged over that graph walks
 * a link through it. A seat's own graph (`store.seenBy`) is registered by
 * whoever serves the seat. A graph with none reads every far record unread.
 */
const READERS = new WeakMap<object, LinkedReader>();

/** A graph that reads another as it is (a seat's view while nothing is kept from it): what is registered on one is registered on the other too, as it was when the view handed the other itself. */
const READS_AS = new WeakMap<object, object>();

/** What the graph behind held before a graph that reads it set its own reader there. */
const BEFORE = new WeakMap<object, LinkedReader | undefined>();

/** Say that `graph` reads `behind` as it is, so a reader registered on it reads far records for `behind` too. */
export function readsAs(graph: object, behind: object): void {
  READS_AS.set(graph, behind);
}

/** Read far records through `reader` for every expression judged over `graph`; undefined stops. */
export function readLinkedThrough(graph: object, reader: LinkedReader | undefined): void {
  const behind = READS_AS.get(graph);
  const was = READERS.get(graph);
  if (reader) READERS.set(graph, reader);
  else READERS.delete(graph);
  if (behind === undefined) return;
  // The graph behind reads through this one's reader while it is set, and gets back what it held before once this one takes its own back.
  if (reader) {
    if (!BEFORE.has(graph)) BEFORE.set(graph, READERS.get(behind));
    READERS.set(behind, reader);
    return;
  }
  const before = BEFORE.get(graph);
  BEFORE.delete(graph);
  // Only where it still reads through what this one set: one set on it since stays.
  if (was === undefined || READERS.get(behind) !== was) return;
  if (before !== undefined) READERS.set(behind, before);
  else READERS.delete(behind);
}

/**
 * SOMETHING READ BESIDE A STORE'S GRAPH ANSWERED: every reader of the store
 * — the store behind a seat's view too — reads again (`Store.reread`).
 * Nothing changes and nothing is written, so a page holding only its seat's
 * view may ask it.
 */
export function rereadLinked(store: object): void {
  ((seatOf(store as never)?.store ?? store) as { reread?(): void }).reread?.();
}

/** The reader a graph's far records are read through, if any. */
export const linkedReaderOf = (graph: object): LinkedReader | undefined => {
  const own = READERS.get(graph);
  if (own !== undefined) return own;
  const behind = READS_AS.get(graph);
  return behind === undefined ? undefined : READERS.get(behind);
};
