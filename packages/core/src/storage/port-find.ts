import { isArchived, type Archived } from "../graph/archived.js";
import type { AnyGraphNode } from "../graph/types.js";
import type { ArrangeGraph } from "../arrangement.js";
import type { AnySchema } from "../schema/schema.js";
import { PORT_SEARCH, type SearchReader, type SearchResult } from "../search.js";

const { ID_WORDS, nearWordOf, nearWordsOf, WHOLE_NAME } = PORT_SEARCH;
import { decodeKey, type Bytes, type Key, type KeyRange } from "./key.js";
import type { KeptRecord } from "./kept.js";
import { layout } from "./layouts.js";
import type { Place } from "../views/types.js";
import type { Operation } from "../ops/types.js";

/*
 * FIND, OVER AN APP SERVED THROUGH ITS PORT (Graview HQ
 * feature:f-port-words-search, and feature:f-page-opens-on-windows piece 4;
 * docs/larger-apps.md D12). The memory store's matcher (`searchThrough`),
 * reading its records from T rather than from a graph held whole: for each
 * word typed, the records whose name, readable fields or id hold a word that
 * begins with it, kept apart by kind and field, and the records whose name
 * is the words squeezed whole. Each is read as the seat is served it before
 * anything is judged of it, so a hit, its rank, its why, a count and where
 * a read stopped are worked out only from what the seat may see: a record
 * the seat may not see, or a field its sight keeps, matches nothing,
 * as in memory. A field the seat's sight keeps on every record of a kind is
 * never read for its words.
 *
 * T is the same for every seat: it holds the words of records a seat may
 * not see and of fields its sight keeps. So a kind is read by T only for a
 * seat that sees every record of it and every field (`FindAccess.byWords`),
 * where nothing T holds of the kind is kept from the seat; and what a find
 * reads of T is held to its own bound (`POSTINGS_MOST`), never to the
 * budget its answer counts in. Every other kind, and every kind where T is
 * not built in this version's format (a port written before it, or under
 * other words than the declaration's records read), is read from its
 * records themselves, a page at a time, as the memory store reads them,
 * each record held to the budget as the memory store's reading holds it;
 * so is a question with no words. Past the budget, the answer says where
 * it stopped.
 */

/** What a port's find is asked, beside the words: as `search` takes them, but who is looking, which the host says. */
export interface PortFindAsk {
  readonly kinds?: readonly string[];
  readonly limit?: number;
  readonly inKind?: string;
  /** The records the person is on: a hit one link from one the seat is shown ranks first in its tier. */
  readonly from?: readonly string[];
  readonly archived?: Archived;
  readonly near?: boolean;
  readonly today?: string;
  readonly everyCondition?: boolean;
  readonly everyRecord?: boolean;
  readonly basePath?: string;
  /** The places the view registry names, which the store cannot see. */
  readonly places?: readonly Place[];
  /** The records the host's rules implicate, where it judges them: none by default, since the port does not judge the app's rules whole. */
  readonly flagged?: ReadonlySet<string>;
  /** The most records one find reads from the kinds' records (`FIND_BUDGET` by default). */
  readonly budget?: number;
}

/** What a port's find answers: the memory store's result, but for the ranker's, and the seq it was read at. */
export type PortFound = Omit<SearchResult, "later"> & {
  readonly asOf: number;
  /** Whether some kind searched was read by T; false where every kind's records were read themselves. */
  readonly byWords: boolean;
};

/** The most records one find reads from the kinds' records, unless the host says. */
export const FIND_BUDGET = 20_000;

/** The most entries of T one find reads, whatever its budget: a word typed as a letter or two in a large app stops here, and says so. */
export const POSTINGS_MOST = 200_000;

/** @internal What a find reads of the store, for one seat. */
export interface FindAccess {
  readonly schema: AnySchema;
  /** Whether the seat is never looked for in a kind: it sees none of it, its module is off, or it is the framework's own. */
  readonly keeps: (kind: string) => boolean;
  readonly told: boolean;
  readonly keptOnEveryRecord: (kind: string, field: string) => boolean;
  /** Whether a kind is read by T, rather than every record: T is built, and nothing of the kind is kept from the seat. */
  readonly byWords: (kind: string) => boolean;
  readonly scan: (range: KeyRange, limit: number) => Iterable<readonly [Key, Bytes]>;
  readonly load: (ids: readonly string[]) => readonly (KeptRecord | undefined)[];
  /** A record as the seat is served it, or undefined where it may not see it. */
  readonly served: (record: KeptRecord) => AnyGraphNode | undefined;
  /** The ids of a kind's records, live and set aside as asked, a page at a time. */
  readonly ids: (kind: string, archived: Archived) => Iterable<string>;
  readonly neighbors: (id: string) => readonly { readonly id: string }[];
  readonly touched: () => ReadonlyMap<string, number>;
  readonly invariants: SearchReader["invariants"];
  readonly conditionGraph: () => ArrangeGraph;
  readonly timeZone?: string;
}

type Node = { id: string; kind: string } & Record<string, unknown>;

/** How many keys a find asks the port for at once: a range is read a page at a time, never whole. */
const SCAN_PAGE = 256;

/** @internal The keys of a range, a page at a time, as far as they are read. */
export function* keysIn(scan: FindAccess["scan"], range: KeyRange): Generator<Key> {
  let from = range.from;
  for (;;) {
    const page = [...scan({ from, to: range.to }, SCAN_PAGE)];
    for (const [key] of page) yield key;
    if (page.length < SCAN_PAGE) return;
    from = Uint8Array.from([...page.at(-1)![0], 0]);
  }
}

/** How many records a find loads at once. */
const LOAD_PAGE = 100;

/**
 * @internal A port's records as a search reads them, for one seat: every
 * posting and record read spent from `budget`, which answers false once it
 * is spent; the search stops there.
 */
export function portSearchReader(access: FindAccess, budget: { read(): boolean; readonly out: boolean }): SearchReader {
  /** The fields of a kind T is read in for its words: its name, its id, and each field it declares the seat's sight does not keep on every record. */
  const fieldsOf = (kind: string): readonly string[] => {
    const definition = access.schema.tryDefinition(kind) as
      | {
          readonly fields?: { readonly shape?: Record<string, unknown> };
          readonly computed?: object;
        }
      | undefined;
    const declared = [...Object.keys(definition?.fields?.shape ?? {}), ...Object.keys(definition?.computed ?? {})].filter((field) => field !== "id" && field !== "kind" && field !== "label" && !access.keptOnEveryRecord(kind, field));
    return ["label", ID_WORDS, ...new Set(declared)];
  };
  /** Each entry of a range of T, while the bound on what a find reads of T lasts. */
  function* spent(range: KeyRange): Generator<Key> {
    for (const key of keysIn(access.scan, range)) {
      if (!budget.read()) return;
      yield key;
    }
  }
  const idOf = (key: Key): string => decodeKey(key).at(-1) as string;
  /** The records of a kind among `ids`, as the seat is served them, set aside or not as asked. */
  function* recordsAmong(kind: string, ids: Iterable<string>, archived: Archived, shownOnly = false): Generator<Node | undefined> {
    const all = [...ids];
    for (let at = 0; at < all.length; at += LOAD_PAGE) {
      for (const record of access.load(all.slice(at, at + LOAD_PAGE))) {
        if (!record || record.node.kind !== kind) continue;
        if (archived !== "all" && isArchived(record.node) !== archived) continue;
        const served = access.served(record) as Node | undefined;
        // Read by T, a record the seat is not served is passed over unsaid: nothing it holds is counted against the budget.
        if (served === undefined && shownOnly) continue;
        yield served;
      }
    }
  }
  const intersect = (a: Set<string> | undefined, b: Set<string>): Set<string> => (a === undefined ? b : new Set([...a].filter((id) => b.has(id))));
  // Whether the seat is served a record, judged once a find: an id it is not served is dropped before anything turns on it.
  const shown = new Map<string, boolean>();
  const isShown = (id: string): boolean => {
    let one = shown.get(id);
    if (one === undefined) {
      const record = access.load([id])[0];
      shown.set(id, (one = record !== undefined && access.served(record) !== undefined));
    }
    return one;
  };
  const shownOf = (ids: Set<string>): Set<string> => new Set([...ids].filter(isShown));
  return {
    schema: access.schema,
    keeps: access.keeps,
    keptWhole: access.keeps,
    told: access.told,
    keptOnEveryRecord: access.keptOnEveryRecord,
    flagged: () => new Set(),
    touched: access.touched,
    neighbors: access.neighbors,
    *records(kind, archived, words) {
      if (!access.byWords(kind) || words.length === 0) {
        // Read as the memory store reads a kind: every record, a page at a time.
        const page: string[] = [];
        for (const id of access.ids(kind, archived)) {
          page.push(id);
          if (page.length < LOAD_PAGE) continue;
          yield* recordsAmong(kind, page.splice(0), archived);
        }
        yield* recordsAmong(kind, page, archived);
        return;
      }
      yield* byWords(kind, archived, words);
      // Its words read only in part: one more read is asked for, which a spent bound refuses, so the search says where it stopped.
      if (budget.out) yield undefined;
    },
    *nearRecords(kind, archived, words) {
      yield* nearBy(kind, archived, words);
    },
    conditionGraph: access.conditionGraph,
    served: (id) => {
      const record = access.load([id])[0];
      return record ? (access.served(record) as Node | undefined) : undefined;
    },
    invariants: access.invariants,
    ...(access.timeZone !== undefined ? { timeZone: access.timeZone } : {}),
  };

  /** A kind's records whose words begin with each word typed, somewhere on the record, or whose name is the words squeezed whole. */
  function* byWords(kind: string, archived: Archived, words: readonly string[]): Generator<Node | undefined> {
    let ids: Set<string> | undefined;
    for (const word of words) {
      const found = new Set<string>();
      for (const field of fieldsOf(kind)) for (const key of spent(layout.T.postingsFrom(kind, field, word))) found.add(idOf(key));
      ids = intersect(ids, shownOf(found));
      if (ids.size === 0) break;
    }
    const whole = new Set(ids);
    for (const key of spent(layout.T.postings(kind, WHOLE_NAME, words.join("")))) if (isShown(idOf(key))) whole.add(idOf(key));
    yield* recordsAmong(kind, whole, archived, true);
  }

  /** A kind's records holding, for each word typed, a word that begins with it or is near it: what a near hit is judged on. */
  function* nearBy(kind: string, archived: Archived, words: readonly string[]): Generator<Node | undefined> {
    if (!access.byWords(kind) || words.length === 0) return;
    // Every word as typed or near one of the record's own, read from the kind's words: what a near hit is then judged on.
    let ids: Set<string> | undefined;
    for (const word of nearWordsOf(words)) {
      const found = new Set<string>();
      for (const field of fieldsOf(kind))
        for (const key of spent(layout.T.terms(kind, field))) {
          const term = decodeKey(key).at(-1) as string;
          if (!term.startsWith(word) && nearWordOf(word, term) === undefined) continue;
          for (const posting of spent(layout.T.postings(kind, field, term))) found.add(idOf(posting));
        }
      ids = intersect(ids, shownOf(found));
      if (ids.size === 0) return;
    }
    yield* recordsAmong(kind, ids ?? [], archived, true);
  }
}

/** What a page of the app's history is asked (`PortStore.historyPage`). */
export interface PortHistoryAsk {
  /** The seq the page ends before: the head, unasked; a page's `earlier`, for the one before it. */
  readonly before?: number;
  /** The seq the page begins at, read forward (an export): a page's `later`, for the one after it. Over `before` where both are said. */
  readonly from?: number;
  /** The most changes the page holds: the app's `historyPage` at most. */
  readonly limit?: number;
  /** The host's archive of the changes behind the port's horizon, which a page reaches back into where it is given. */
  readonly archive?: PortHistoryArchive;
}

/**
 * THE CHANGES BEHIND A PORT'S HORIZON, as the host's archive keeps them
 * (`HistoryHost.archived`, what `trimLog` let go): every op from seq `from`
 * up to and not including `to`, in log order, each whole and in its place.
 * Read as the page needs them, a page's range at a time, and the one
 * change an undo on it took back by its seq. Synchronous, as the port is.
 */
export interface PortHistoryArchive {
  ops(from: number, to: number): readonly Operation[];
}

/** One page of the app's history as a seat is served it. */
export interface PortHistoryPage {
  /** The changes, in log order, each as the seat is served it. */
  readonly ops: readonly Operation[];
  readonly asOf: number;
  /** The first change the port holds. */
  readonly horizon: number;
  /** The first change the port pages back to: where it keeps the log's moments from (its horizon, or behind it from an archive), or, on a port written before it kept them, `HISTORY_REACH` changes behind the head. */
  readonly reached: number;
  /** Where the page before this one ends, where there is one to ask. */
  readonly earlier?: number;
  /** Where the page after this one begins, where the log holds one: what `from` asks for next. */
  readonly later?: number;
}
