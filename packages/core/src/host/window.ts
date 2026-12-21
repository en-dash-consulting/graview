import type { GraviewApp } from "../app.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { sees, sightOptions } from "../permissions/sight.js";
import { isHostRelation, linkedRefsOf, linkedRelations } from "../schema/linked.js";
import type { Policy } from "../permissions/types.js";
import { hidesFrom, seatLens } from "../seen.js";
import { hostNodeOf, type HostWindowPart } from "./held.js";
import { DEFAULT_LIMITS, limitsHeldBy } from "../limits.js";
import { compiledAsItsHostsOwn } from "./mark.js";
import type { HostRecord, KindHost } from "./types.js";

/*
 * THE HOST'S RECORDS, READ AS THE SEAT ASKING (Graview HQ
 * feature:f-host-backed-kinds). A host hands its `KindHost` to the framework
 * in code, and only for an app compiled under its mark for that app
 * (`bindKindHost`). Every read names the seat; a record is served only where
 * the host answered it for that seat AND the declaration's sight admits it,
 * its fields as that sight serves them. Nothing read is kept for another
 * seat, written to the store or its log. A host's, on no page.
 */

/** How long a call to the host is waited for when it says nothing (ms). */
export const HOST_DEADLINE_MS = 2_000;

/** How often an open page's host records are read again when the host says nothing (ms). */
export const HOST_REREAD_MS = 60_000;

/** One kind the host keeps, as a binding reads it: its collection and the fields its declaration names. */
interface BoundKind {
  readonly collection: string;
  readonly fields: ReadonlySet<string>;
}

/** A host handed to the one app compiled under its mark: what reads and acts go through. */
export interface HostBinding {
  readonly app: GraviewApp<AnySchema>;
  readonly host: KindHost;
  /** What the host is called where a person reads it ("Graview Cloud"): "the host" when unsaid. */
  readonly name: string;
  readonly kinds: ReadonlyMap<string, BoundKind>;
  readonly deadlineMs: number;
  readonly rereadEveryMs: number;
}

/**
 * HAND A HOST TO AN APP — only one compiled under its host's mark
 * (`compileDocument(raw, { system, app })`). Any other app, however it says
 * `host`, is refused here, so a builder's declaration can never reach the
 * host's records.
 */
export function bindKindHost(app: GraviewApp<AnySchema>, host: KindHost, options: { readonly name?: string } = {}): HostBinding {
  if (!compiledAsItsHostsOwn(app)) throw new TypeError("A host is handed only to the app compiled under its own mark for that app (systemDeclaration, @graview/core/host).");
  const kinds = new Map<string, BoundKind>();
  for (const definition of app.schema.definitions) {
    const collection = (definition as { readonly host?: string }).host;
    if (collection === undefined) continue;
    kinds.set(definition.kind, { collection, fields: new Set(Object.keys((definition.fields as { shape?: object }).shape ?? {})) });
  }
  const name = typeof options.name === "string" && options.name.trim().length > 0 ? options.name.trim() : "the host";
  const positive = (value: unknown, otherwise: number) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : otherwise);
  return { app, host, name, kinds, deadlineMs: positive(host.deadlineMs, HOST_DEADLINE_MS), rereadEveryMs: positive(host.rereadEveryMs, HOST_REREAD_MS) };
}

/** Asked of the host within its deadline: the answer, or a throw once it is past. */
export async function withinDeadline<T>(binding: HostBinding, ask: (signal: AbortSignal) => Promise<T>, outer?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  outer?.addEventListener("abort", stop, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      ask(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("deadline"));
        }, binding.deadlineMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", stop);
  }
}

/** The sentence a page says of a kind the host could not be read for. */
export const unreachedSentence = (binding: HostBinding, kind: string): string => {
  const definition = binding.app.schema.tryDefinition(kind) as { readonly plural?: string } | undefined;
  return `Couldn't reach ${binding.name} for your ${(definition?.plural ?? `${kind}s`).toLowerCase()}.`;
};

/** The store a seat's sight is judged in: what `seenBy` reads. */
type Judging = Parameters<typeof seatLens>[0];

/** The most of one kind a seat is read at once, one at the least: the `seatWindow` the store is held to (a host's tier, `@graview/core/limits`), else the default, `HOST_WINDOW_MOST`. */
const windowOf = (store: Judging): number => Math.max(1, limitsHeldBy(store).seatWindow);

/**
 * A HOST'S RECORD AS THIS SEAT IS SERVED IT, or nothing: only a field its
 * kind declares (a field the host keeps beyond it is not the app's to show),
 * then judged by the declaration's sight as any record is — a record the
 * sight does not reach is not served, and a field it keeps is cleared.
 */
export function servedHostRecord(binding: HostBinding, store: Judging, seat: Principal, kind: string, record: HostRecord | null | undefined): HostRecord | undefined {
  const bound = binding.kinds.get(kind);
  if (!bound || !record || typeof record.id !== "string" || record.id.length === 0 || typeof record.version !== "string") return undefined;
  const fields: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(record.fields ?? {})) if (bound.fields.has(field) && value !== undefined) fields[field] = value;
  const node = hostNodeOf(kind, { id: record.id, fields, version: record.version });
  if (!hidesFrom(store, seat)) return { id: record.id, fields, version: record.version };
  // The kind's sight first: a record the host answered is still no record the seat sees until a sight says it does.
  if (!sees((store as { readonly policy?: Policy }).policy, seat, node, store.graph as never, { ...sightOptions(store as never) })) return undefined;
  const served = seatLens(store, seat).served(node);
  if (!served) return undefined;
  const { id: _id, kind: _kind, ...kept } = served as unknown as Record<string, unknown>;
  return { id: record.id, fields: kept, version: record.version };
}

/**
 * WHAT THE SEAT IS SERVED OF THE STORE: its own view (`seenBy`), which
 * stops at the last publish for a reader of an app that publishes, judged
 * again record by record where the seat's sight keeps anything.
 */
function servedTo(store: Judging, seat: Principal): { readonly graph: unknown; readonly judged: ReturnType<typeof seatLens> | undefined } {
  const seenBy = (store as { seenBy?: (principal: Principal) => { readonly graph: unknown } }).seenBy;
  // A store that cannot say what the seat is served names no link to read.
  const graph = typeof seenBy === "function" ? seenBy.call(store, seat).graph : { nodesOfKind: () => [], getNode: () => undefined };
  return { graph, judged: hidesFrom(store, seat) ? seatLens(store, seat) : undefined };
}

/**
 * THE HOST'S RECORDS THIS SEAT'S OWN RECORDS LINK, by kind: every id a
 * record kept here links in a kind the host keeps, read only from the
 * records the seat is served and the fields it is served of them. An id
 * named here is a question to ask the host as the seat, never an answer.
 */
export function hostIdsLinkedFor(store: Judging, seat: Principal): Map<string, Set<string>> {
  const linked = new Map<string, Set<string>>();
  const seen = servedTo(store, seat);
  const graph = seen.graph as unknown as { nodesOfKind(kind: string): readonly ({ readonly id: string; readonly kind: string } & Record<string, unknown>)[] };
  const judged = seen.judged;
  const schema = store.schema as unknown as AnySchema;
  for (const definition of schema.definitions) {
    const relations = [...linkedRelations(definition as never)].filter(([, relation]) => isHostRelation(relation));
    if (relations.length === 0) continue;
    for (const node of graph.nodesOfKind(definition.kind as string)) {
      const served = judged ? (judged.served(node as never) as unknown as Record<string, unknown> | undefined) : node;
      if (!served) continue;
      for (const [field, relation] of relations) {
        for (const ref of linkedRefsOf(served[field], relation)) {
          const ids = linked.get(ref.kind) ?? new Set<string>();
          ids.add(ref.id);
          linked.set(ref.kind, ids);
        }
      }
    }
  }
  return linked;
}

/**
 * THE HOST'S RECORDS A CHANGE LINKED, AS THIS SEAT IS SERVED THE RECORDS
 * THAT LINK THEM, by kind: for each record the ops added or changed, the ids
 * its host relations name now, read only where the seat is served that
 * record and that field. What a server reads again past a seat's cut.
 */
export function hostIdsWrittenFor(store: Judging, seat: Principal, ops: readonly { readonly primitives: readonly { readonly op: string; readonly id?: string; readonly node?: { readonly id: string } }[] }[]): Map<string, Set<string>> {
  const linked = new Map<string, Set<string>>();
  const written = new Set<string>();
  for (const op of ops) for (const one of op.primitives) if (one.op === "add-node" && one.node) written.add(one.node.id);
  else if (one.op === "patch-node" && typeof one.id === "string") written.add(one.id);
  if (written.size === 0) return linked;
  const seen = servedTo(store, seat);
  const graph = seen.graph as unknown as { getNode(id: string): ({ readonly id: string; readonly kind: string } & Record<string, unknown>) | undefined };
  const judged = seen.judged;
  for (const id of written) {
    const node = graph.getNode(id);
    if (!node) continue;
    const relations = [...linkedRelations((store.schema as unknown as AnySchema).tryDefinition(node.kind) as never)].filter(([, relation]) => isHostRelation(relation));
    if (relations.length === 0) continue;
    const served = judged ? (judged.served(node as never) as unknown as Record<string, unknown> | undefined) : node;
    if (!served) continue;
    for (const [field, relation] of relations) {
      for (const ref of linkedRefsOf(served[field], relation)) {
        const ids = linked.get(ref.kind) ?? new Set<string>();
        ids.add(ref.id);
        linked.set(ref.kind, ids);
      }
    }
  }
  return linked;
}

/** Asked of the host by id as the seat, a window's most at a time: each served, and every id asked. */
async function readByIds(binding: HostBinding, store: Judging, seat: Principal, kind: string, ids: readonly string[], signal: AbortSignal | undefined): Promise<{ readonly records: HostRecord[]; readonly gone: string[]; readonly answers: Map<string, HostRecord | null> }> {
  const records: HostRecord[] = [];
  const gone: string[] = [];
  const answers = new Map<string, HostRecord | null>();
  const most = windowOf(store);
  for (let from = 0; from < ids.length; from += most) {
    const asked = ids.slice(from, from + most);
    const answered = await withinDeadline(binding, (inner) => binding.host.read(seat, kind, asked, inner), signal);
    asked.forEach((id, at) => {
      const one = Array.isArray(answered) ? answered[at] : undefined;
      // Only the record asked for: an answer under another id is not one this read may serve.
      const own = one && one.id === id ? one : null;
      answers.set(id, own);
      const served = own ? servedHostRecord(binding, store, seat, kind, own) : undefined;
      if (served) records.push(served);
      else gone.push(id);
    });
  }
  return { records, gone, answers };
}

/** The most host records past a seat's cut read by id in one read of its window, by default: the rest are kept from the last read (`PastTheCut`). A host's tier says its own (`AppLimits.pastCut`, `@graview/core/limits`). */
export const HOST_PAST_CUT_MOST = DEFAULT_LIMITS.pastCut;

/** How long a host record read past a seat's cut is kept before a read of the window asks for it again (ms). */
export const HOST_PAST_CUT_FRESH_MS = 5 * 60_000;

/**
 * WHAT ONE SOCKET LAST READ PAST ITS SEAT'S CUT (Graview HQ
 * feature:f-host-window-rereads-bounded): for each kind, each id read by id
 * as the seat, what the host answered (null when it answered nothing) and
 * when. A read of the window asks again for at most `HOST_PAST_CUT_MOST`
 * of the ids the seat's served records link, those never read first, then
 * those a change touched, then those older than `HOST_PAST_CUT_FRESH_MS`,
 * oldest first; the rest are judged again from what was kept, as the seat,
 * by the declaration's sight now. Kept for one seat only: asked for by
 * another, it begins again empty (`pastTheCut`).
 */
export interface PastTheCut {
  seat: string;
  readonly kinds: Map<string, Map<string, { answer: HostRecord | null; at: number; touched: boolean }>>;
}

/** An empty record of what a socket read past its seat's cut. */
export function pastTheCut(): PastTheCut {
  return { seat: "", kinds: new Map() };
}

/** What `kept` holds of `kind` for this seat: emptied first when it was kept for another. */
function keptFor(kept: PastTheCut, seat: Principal, kind: string): Map<string, { answer: HostRecord | null; at: number; touched: boolean }> {
  const key = JSON.stringify(seat);
  if (kept.seat !== key) {
    kept.kinds.clear();
    kept.seat = key;
  }
  let one = kept.kinds.get(kind);
  if (!one) kept.kinds.set(kind, (one = new Map()));
  return one;
}

/** Ids past the cut a change touched the linking records of, or every one kept of the kind when the host said the kind changed (no `ids`): asked again at the next read of the window, whatever their age. */
export function touchPastTheCut(kept: PastTheCut, seat: Principal, kind: string, ids?: Iterable<string>): void {
  const one = keptFor(kept, seat, kind);
  for (const id of ids ?? one.keys()) {
    const entry = one.get(id);
    if (entry) entry.touched = true;
  }
}

/**
 * EACH KIND'S WINDOW, AS THIS SEAT IS SERVED IT: up to the store's
 * `limits.seatWindow` (`HOST_WINDOW_MOST` by default) records of each kind the host keeps, in the host's own order, asked of
 * the host as the seat. A kind the host does not answer in time, or throws
 * for, is `unreached` in a sentence, and the others are served as ever.
 * With `ids`, only those records of one kind are read again: each answered
 * is in `records`, each the host no longer answers for this seat in `gone`.
 * With `linked`, a window cut at the most is read on past the cut for the
 * records the seat's own records link (`hostIdsLinkedFor`), each by its id
 * as the seat: those served join `records`, and every id so asked is in
 * `outside`, so a page says "no access" of one not served rather than not
 * reading it. With `kept` as well, at most `HOST_PAST_CUT_MOST` of those
 * are asked of the host in one read and the rest are judged again from
 * what was kept for this seat (`PastTheCut`).
 */
export async function readHostWindow(binding: HostBinding, store: Judging, seat: Principal, asked: { readonly kind?: string; readonly ids?: readonly string[]; readonly signal?: AbortSignal; readonly linked?: boolean; readonly kept?: PastTheCut } = {}): Promise<HostWindowPart[]> {
  let linkedIds: Map<string, Set<string>> | undefined;
  const linkedOf = (kind: string): ReadonlySet<string> => (linkedIds ??= hostIdsLinkedFor(store, seat)).get(kind) ?? new Set();
  const kinds = asked.kind !== undefined ? (binding.kinds.has(asked.kind) ? [asked.kind] : []) : [...binding.kinds.keys()];
  const most = windowOf(store);
  return Promise.all(
    kinds.map(async (kind): Promise<HostWindowPart> => {
      try {
        if (asked.ids !== undefined) {
          const ids = [...new Set(asked.ids.filter((id) => typeof id === "string" && id.length > 0))].slice(0, most);
          if (ids.length === 0) return { kind, records: [] };
          const { records, gone, answers } = await readByIds(binding, store, seat, kind, ids, asked.signal);
          if (asked.kept) {
            // Read past the cut, or read again where it was kept: what the next read of the window keeps is this answer, never an older one.
            const kept = keptFor(asked.kept, seat, kind);
            const now = Date.now();
            // And one the seat's served records link past the cut now, read before the bound reached it: never said gone at the next read.
            for (const [id, answer] of answers) if (asked.linked || kept.has(id) || linkedOf(kind).has(id)) kept.set(id, { answer, at: now, touched: false });
          }
          return { kind, records, ...(gone.length > 0 ? { gone } : {}), ...(asked.linked ? { outside: ids } : {}) };
        }
        const found = await withinDeadline(binding, (signal) => binding.host.find(seat, kind, { limit: most }, signal), asked.signal);
        const answered = Array.isArray(found?.records) ? found.records.slice(0, most) : [];
        const seen = new Set<string>();
        const records = answered.flatMap((record) => {
          const served = servedHostRecord(binding, store, seat, kind, record);
          if (!served || seen.has(served.id)) return [];
          seen.add(served.id);
          return [served];
        });
        const cut = found.records.length > most || found.next !== undefined || (typeof found.total === "number" && found.total > answered.length);
        if (!cut) return { kind, records, whole: true };
        // Past the cut, the records the seat's own records link are read by id as the seat, so a link reads the same in the window and out of it.
        const linked = asked.linked ? [...linkedOf(kind)].filter((id) => id.length > 0 && !seen.has(id)) : [];
        if (linked.length === 0) return { kind, records, whole: true, cut: true };
        if (!asked.kept) {
          const past = await readByIds(binding, store, seat, kind, linked, asked.signal);
          return { kind, records: [...records, ...past.records], whole: true, cut: true, outside: linked };
        }
        // Within a bound: never read first, then touched, then grown old, oldest first; the rest judged again from what was kept.
        const kept = keptFor(asked.kept, seat, kind);
        const linkedNow = new Set(linked);
        for (const id of [...kept.keys()]) if (!linkedNow.has(id)) kept.delete(id);
        const now = Date.now();
        const due = linked
          .filter((id) => {
            const entry = kept.get(id);
            return !entry || entry.touched || now - entry.at >= HOST_PAST_CUT_FRESH_MS;
          })
          .sort((a, b) => {
            const one = kept.get(a);
            const other = kept.get(b);
            if (!one || !other) return (one ? 1 : 0) - (other ? 1 : 0);
            if (one.touched !== other.touched) return one.touched ? -1 : 1;
            return one.at - other.at;
          })
          .slice(0, limitsHeldBy(store).pastCut);
        if (due.length > 0) {
          const past = await readByIds(binding, store, seat, kind, due, asked.signal);
          for (const [id, answer] of past.answers) kept.set(id, { answer, at: now, touched: false });
        }
        const past: HostRecord[] = [];
        const outside: string[] = [];
        for (const id of linked) {
          const entry = kept.get(id);
          // Not yet read within the bound: not said, so a page reads it as not read rather than "no access".
          if (!entry) continue;
          outside.push(id);
          const served = entry.answer ? servedHostRecord(binding, store, seat, kind, entry.answer) : undefined;
          if (served) past.push(served);
        }
        if (outside.length === 0) return { kind, records, whole: true, cut: true };
        return { kind, records: [...records, ...past], whole: true, cut: true, outside };
      } catch {
        return { kind, records: [], unreached: unreachedSentence(binding, kind) };
      }
    }),
  );
}
