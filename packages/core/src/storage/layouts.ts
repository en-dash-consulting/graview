import { encodeKey, prefixRange, stringPrefixRange, type FoldedText, type Key, type KeyPart, type KeyRange } from "./key.js";
import { formatKey, HEAD_KEY } from "./port.js";

/**
 * THE KEY LAYOUTS core keeps over the port (docs/larger-apps.md, section 2),
 * one builder per index. Each index's keys begin with its own name, so a
 * range delete of `layout.X.all()` drops one index whole (D10) and nothing
 * else. Not maintained by the store yet: these say where each entry goes.
 *
 * An entry's key carries what a scan orders by; its value carries nothing a
 * scan needs (an empty value) unless it says otherwise. A count is a key of
 * its own whose value is `encodeNumber(n)`, written in the same batch as the
 * entries it counts (D10).
 */

/** Each index's format version, written at `formatKey(name)`; a change rebuilds that index (D10). */
export const INDEX_FORMATS = {
  records: 1,
  log: 1,
  K: 1,
  E: 1,
  EP: 1,
  F: 1,
  C: 1,
  T: 1,
  R: 1,
  X: 1,
  V: 1,
  N: 1,
} as const satisfies Record<string, number>;

export type IndexName = keyof typeof INDEX_FORMATS;

/** Which way a link is read from a record: the links it makes, or the links made to it. */
export type LinkDirection = "out" | "in";

/** A value an F index orders by: a number (a date by its time, an amount), text in the folded order, a plain string (a choice, an external id read by prefix, a place's tile), or none. */
export type IndexedValue = number | string | FoldedText | null;

/** The key of a record, holding the record. */
const record = (id: string): Key => encodeKey(["records", id]);

/** The key of one op of the log, holding the op, by its seq. */
const log = (seq: number): Key => encodeKey(["log", seq]);

/**
 * Every layout, by index. `…Range` and `all()` answer a `[from, to)` for
 * `scan` or `deleteRange`; a builder named for an entry answers its key.
 */
export const layout = {
  head: (): Key => HEAD_KEY,
  format: (index: IndexName): Key => formatKey(index),
  records: {
    entry: record,
    all: (): KeyRange => prefixRange(["records"]),
  },
  log: {
    entry: log,
    /** Ops from seq `from` (included) to `to` (not). */
    between: (from: number, to: number): KeyRange => ({ from: log(from), to: log(to) }),
    all: (): KeyRange => prefixRange(["log"]),
  },

  /** K: a kind's ids in its kept rank, so a cursor is a rank and an id. */
  K: {
    entry: (kind: string, rank: string, id: string): Key => encodeKey(["K", kind, rank, id]),
    ofKind: (kind: string): KeyRange => prefixRange(["K", kind]),
    /** Past a cursor's rank and id, to the end of the kind. */
    after: (kind: string, rank: string, id: string): KeyRange => ({ from: prefixRange(["K", kind, rank, id]).to, to: prefixRange(["K", kind]).to }),
    all: (): KeyRange => prefixRange(["K"]),
  },

  /** E: a record's links, by relation and direction, in link rank, with a count per (record, relation, direction). */
  E: {
    entry: (id: string, relation: string, direction: LinkDirection, linkRank: string, other: string): Key => encodeKey(["E", id, relation, direction, linkRank, other]),
    of: (id: string, relation: string, direction: LinkDirection): KeyRange => prefixRange(["E", id, relation, direction]),
    /** Every link of a record, every relation both ways: what a record's removal deletes. */
    ofRecord: (id: string): KeyRange => prefixRange(["E", id]),
    count: (id: string, relation: string, direction: LinkDirection): Key => encodeKey(["E#", id, relation, direction]),
    all: (): KeyRange => prefixRange(["E"]),
    counts: (): KeyRange => prefixRange(["E#"]),
  },

  /** EP: how many links of a relation join one kind to another; the value is the count. */
  EP: {
    entry: (fromKind: string, relation: string, toKind: string): Key => encodeKey(["EP", fromKind, relation, toKind]),
    from: (fromKind: string): KeyRange => prefixRange(["EP", fromKind]),
    all: (): KeyRange => prefixRange(["EP"]),
  },

  /**
   * F: a declared indexed field's (D11), a state or lifecycle field's and a
   * `unique` field's records by value, then rank; with a count per value. A
   * date is its time, so a range of dates is a range of keys; an external id
   * is a string, read by prefix; a place is its tile.
   */
  F: {
    entry: (kind: string, field: string, value: IndexedValue, rank: string, id: string): Key => encodeKey(["F", kind, field, value, rank, id]),
    ofValue: (kind: string, field: string, value: IndexedValue): KeyRange => prefixRange(["F", kind, field, value]),
    /** Values from `from` (included) to `to` (not): a range of dates or amounts. */
    between: (kind: string, field: string, from: IndexedValue, to: IndexedValue): KeyRange => ({ from: encodeKey(["F", kind, field, from]), to: encodeKey(["F", kind, field, to]) }),
    /** String values that begin with `prefix`: external ids, tiles. */
    prefixed: (kind: string, field: string, prefix: string): KeyRange => stringPrefixRange(["F", kind, field], prefix),
    ofField: (kind: string, field: string): KeyRange => prefixRange(["F", kind, field]),
    count: (kind: string, field: string, value: IndexedValue): Key => encodeKey(["F#", kind, field, value]),
    all: (): KeyRange => prefixRange(["F"]),
    counts: (): KeyRange => prefixRange(["F#"]),
  },

  /** C: the records a seat made, by kind and rank, for `own` sight and `mine`; with a count per seat and kind (D3). */
  C: {
    entry: (seat: string, kind: string, rank: string, id: string): Key => encodeKey(["C", seat, kind, rank, id]),
    of: (seat: string, kind: string): KeyRange => prefixRange(["C", seat, kind]),
    count: (seat: string, kind: string): Key => encodeKey(["C#", seat, kind]),
    all: (): KeyRange => prefixRange(["C"]),
    counts: (): KeyRange => prefixRange(["C#"]),
  },

  /**
   * T: a term dictionary and posting lists per (kind, field), so a seat that
   * may not see a field never reads its words (D12). The dictionary entry's
   * value is the term's count of records; a posting is a record holding it.
   */
  T: {
    term: (kind: string, field: string, term: string): Key => encodeKey(["Td", kind, field, term]),
    /** Terms from `prefix` on, for whole words, prefixes and near words. */
    terms: (kind: string, field: string, prefix = ""): KeyRange => stringPrefixRange(["Td", kind, field], prefix),
    posting: (kind: string, field: string, term: string, rank: string, id: string): Key => encodeKey(["Tp", kind, field, term, rank, id]),
    postings: (kind: string, field: string, term: string): KeyRange => prefixRange(["Tp", kind, field, term]),
    /** A kind that declares `search: "parts"` keeps trigrams (D12). */
    trigram: (kind: string, field: string, trigram: string, rank: string, id: string): Key => encodeKey(["Tg", kind, field, trigram, rank, id]),
    trigrams: (kind: string, field: string, trigram: string): KeyRange => prefixRange(["Tg", kind, field, trigram]),
    all: (): readonly KeyRange[] => [prefixRange(["Td"]), prefixRange(["Tp"]), prefixRange(["Tg"])],
  },

  /** R: a record's rank (the value is the rank as UTF-8), and a kind's records in the order they last changed. */
  R: {
    rank: (id: string): Key => encodeKey(["Rr", id]),
    updated: (kind: string, updatedAt: number, id: string): Key => encodeKey(["Ru", kind, updatedAt, id]),
    updatedOfKind: (kind: string): KeyRange => prefixRange(["Ru", kind]),
    all: (): readonly KeyRange[] => [prefixRange(["Rr"]), prefixRange(["Ru"])],
  },

  /** X: a linked field's far key (another app's record), to the ids here that link it. */
  X: {
    entry: (farKey: string, kind: string, field: string, id: string): Key => encodeKey(["X", farKey, kind, field, id]),
    of: (farKey: string): KeyRange => prefixRange(["X", farKey]),
    all: (): KeyRange => prefixRange(["X"]),
  },

  /**
   * V: what the store judged. A rule's subjects that break it (the value,
   * what the subject read); the reverse-read map, a record to the records
   * whose rules, computed values and `when` read it (D13); and the records
   * marked stale past the fan-out limit.
   */
  V: {
    violation: (rule: string, subject: string): Key => encodeKey(["V", rule, subject]),
    ofRule: (rule: string): KeyRange => prefixRange(["V", rule]),
    readBy: (read: string, dependent: string): Key => encodeKey(["Vr", read, dependent]),
    dependentsOf: (read: string): KeyRange => prefixRange(["Vr", read]),
    stale: (id: string): Key => encodeKey(["Vs", id]),
    allStale: (): KeyRange => prefixRange(["Vs"]),
    all: (): readonly KeyRange[] => [prefixRange(["V"]), prefixRange(["Vr"]), prefixRange(["Vs"])],
  },

  /** N: counters, each value `encodeNumber(n)`. */
  N: {
    kind: (kind: string): Key => encodeKey(["N", "kind", kind]),
    lifecycle: (kind: string, lifecycle: string): Key => encodeKey(["N", "lifecycle", kind, lifecycle]),
    unlinked: (kind: string): Key => encodeKey(["N", "unlinked", kind]),
    /** The seq of the last op that touched the kind: what `moved` reads (D5). */
    changed: (kind: string): Key => encodeKey(["N", "changed", kind]),
    touch: (id: string): Key => encodeKey(["N", "touch", id]),
    all: (): KeyRange => prefixRange(["N"]),
  },
} as const;

/** Every key prefix the layouts write, so a test can hold that no two indexes share one. */
export const LAYOUT_PREFIXES: readonly KeyPart[] = ["meta", "records", "log", "K", "E", "E#", "EP", "F", "F#", "C", "C#", "Td", "Tp", "Tg", "Rr", "Ru", "X", "V", "Vr", "Vs", "N"];
