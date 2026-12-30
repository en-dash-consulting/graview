import { encodeKey, foldedBound, prefixRange, stringPrefixRange, type FoldedText, type Key, type KeyPart, type KeyRange } from "./key.js";
import { formatKey, HEAD_KEY } from "./port.js";

/**
 * THE KEY LAYOUTS core keeps over the port (docs/larger-apps.md, section 2),
 * one builder per index. Each index's keys begin with its own name, so a
 * range delete of `layout.X.all()` drops one index whole (D10) and nothing
 * else. The store keeps those `KEPT_INDEXES` names (`kept.ts`); the rest say
 * where each entry goes.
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
  K: 2,
  E: 5,
  EP: 1,
  F: 3,
  C: 2,
  T: 2,
  R: 1,
  X: 1,
  V: 1,
  S: 2,
  N: 2,
  H: 1,
  Z: 1,
} as const satisfies Record<string, number>;

export type IndexName = keyof typeof INDEX_FORMATS;

/** Which way a link is read from a record: the links it makes, or the links made to it. */
export type LinkDirection = "out" | "in";

/** The field an F index is over, or a declared composite's fields in order (D11). */
export type IndexedFields = string | readonly string[];

/** A value of each field an F index is over, in the same order; one value for one field. */
export type IndexedValues = IndexedValue | readonly IndexedValue[];

/** A composite's name in its keys: its fields joined by a comma, which no field name holds. */
function fieldsName(fields: IndexedFields): string {
  return typeof fields === "string" ? fields : fields.join(",");
}

/** A value as a key part: a boolean is one byte, false then true, after every text. */
const partOf = (value: IndexedValue): KeyPart => (typeof value === "boolean" ? Uint8Array.of(value ? 1 : 0) : value);

function valuesOf(values: IndexedValues): KeyPart[] {
  return Array.isArray(values) ? (values as readonly IndexedValue[]).map(partOf) : [partOf(values as IndexedValue)];
}

function isFolded(value: IndexedValue): value is FoldedText {
  return value !== null && typeof value === "object";
}

/** A value an F index orders by: a number (a date by its time, an amount), text in the folded order, a plain string (an external id read by prefix, a place's tile), a boolean, or none. */
export type IndexedValue = number | string | FoldedText | boolean | null;

/** A text as its UTF-16 code units, two bytes each, high byte first: bytes whose order is JavaScript's own order of the text (`<`). */
function utf16(text: string): Uint8Array {
  const out = new Uint8Array(text.length * 2);
  for (let at = 0; at < text.length; at++) {
    const unit = text.charCodeAt(at);
    out[at * 2] = unit >> 8;
    out[at * 2 + 1] = unit & 0xff;
  }
  return out;
}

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
    /** A kind's records set aside, in their rank (from format 2): what F's entries of them are built again from. */
    aside: (kind: string, rank: string, id: string): Key => encodeKey(["Ka", kind, rank, id]),
    asideOfKind: (kind: string): KeyRange => prefixRange(["Ka", kind]),
    allAside: (): KeyRange => prefixRange(["Ka"]),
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
    /**
     * A record's links in the order of the record at their far end: its
     * kind, its rank, its id, then the link (from format 2). Kept at a people
     * kind's records, which `own` and `via` sight read from, so a seat's
     * list of one kind is read from its cursor, not whole (D3).
     */
    far: (id: string, farKind: string, farRank: string, farId: string, relation: string, direction: LinkDirection): Key => encodeKey(["Ek", id, farKind, farRank, farId, relation, direction]),
    /** A record's links to one kind's records, in their rank. */
    farOfKind: (id: string, farKind: string): KeyRange => prefixRange(["Ek", id, farKind]),
    /** A record's links to one record at their far end: more than one where several relations or both ways join them. */
    farRecord: (id: string, farKind: string, farRank: string, farId: string): KeyRange => prefixRange(["Ek", id, farKind, farRank, farId]),
    /** Every entry a record keeps by its far ends. */
    farOfRecord: (id: string): KeyRange => prefixRange(["Ek", id]),
    /** How many live records of a kind a record's links reach, each once however many links join them. */
    farCount: (id: string, farKind: string): Key => encodeKey(["Ek#", id, farKind]),
    /** How many of those one seat made: what `own` and a link both reach, counted once (D3). */
    farMadeCount: (id: string, farKind: string, maker: string): Key => encodeKey(["Ek#", id, farKind, maker]),
    /** Every count a record keeps by its far ends. */
    farCountsOfRecord: (id: string): KeyRange => prefixRange(["Ek#", id]),
    /** How many live records of a kind one relation joins to a record, either way, each once (format 3): what a `via` sight reaches (D3). */
    farRelationCount: (id: string, farKind: string, relation: string): Key => encodeKey(["Ekr#", id, farKind, relation]),
    /** Every count a record keeps by relation. */
    farRelationCountsOfRecord: (id: string): KeyRange => prefixRange(["Ekr#", id]),
    allFar: (): KeyRange => prefixRange(["Ek"]),
    farCounts: (): KeyRange => prefixRange(["Ek#"]),
    farRelationCounts: (): KeyRange => prefixRange(["Ekr#"]),
    /** A link that carries its own id (format 4), under that id: what says an id is taken, and finds the link a removal names by it. The value is the link's rank and the link. */
    linkId: (id: string): Key => encodeKey(["El", id]),
    linkIds: (): KeyRange => prefixRange(["El"]),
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
   * is a string, read by prefix; a place is its tile. A declared composite
   * (`["state", "due"]`) is one index over both values in turn, so a count
   * of one state's records and a page of them by due date are each one read.
   *
   * A text is kept by its fold, then as written (`indexedPart`,
   * `field-index.ts`): `"File"` and `"file"` are two values, two groups and
   * two counts, as a list groups them today, read one at a time by
   * `ofValue`, and side by side in the fold's order, so a range by the fold
   * finds both in one read. Two names `nameKey` calls equal always fold
   * alike, so a `unique` field, compared by `nameKey`, is one read of the
   * fold's range. A range over a folded text field is cut by the fold
   * (`between`), so case and marks land on the same side of a bound. Kept
   * for live records only, as K is; a record set aside is kept by the same
   * values apart, with no count (`aside`, from format 3), so the records a
   * `where` shows, set aside or not, are two reads (what a sight that
   * `follows` them reads, since a record set aside is still followed).
   */
  F: {
    entry: (kind: string, fields: IndexedFields, values: IndexedValues, rank: string, id: string): Key => encodeKey(["F", kind, fieldsName(fields), ...valuesOf(values), rank, id]),
    /** Every record with these values, in rank order; a composite's leading values alone answer every record that begins with them, by the rest. */
    ofValue: (kind: string, fields: IndexedFields, values: IndexedValues): KeyRange => prefixRange(["F", kind, fieldsName(fields), ...valuesOf(values)]),
    /**
     * The values from `from` (included) to `to` (not) in the field's next
     * position, after the composite's leading `values`: a range of dates or
     * amounts, or of folded text cut by the fold.
     */
    between: (kind: string, fields: IndexedFields, from: IndexedValue, to: IndexedValue, values: readonly IndexedValue[] = []): KeyRange => {
      const lead: KeyPart[] = ["F", kind, fieldsName(fields), ...values.map(partOf)];
      const bound = (value: IndexedValue): Key => (isFolded(value) ? foldedBound(lead, value.folded) : encodeKey([...lead, partOf(value)]));
      return { from: bound(from), to: bound(to) };
    },
    /**
     * Every text that folds as `text` does, each as written, in the fold's
     * order: what a `unique` field's check reads, since two texts `nameKey`
     * calls equal fold alike. A text whose fold only begins with this one's
     * is past it. After a composite's leading `values`, where there are any.
     */
    alike: (kind: string, fields: IndexedFields, text: string, values: readonly IndexedValue[] = []): KeyRange => {
      const from = foldedBound(["F", kind, fieldsName(fields), ...values.map(partOf)], text);
      const to = new Uint8Array(from.length + 1);
      to.set(from);
      to[from.length] = 0xff;
      return { from, to };
    },
    /** String values that begin with `prefix`, after the composite's leading `values`: external ids, tiles. */
    prefixed: (kind: string, fields: IndexedFields, prefix: string, values: readonly IndexedValue[] = []): KeyRange => stringPrefixRange(["F", kind, fieldsName(fields), ...values.map(partOf)], prefix),
    ofField: (kind: string, fields: IndexedFields): KeyRange => prefixRange(["F", kind, fieldsName(fields)]),
    count: (kind: string, fields: IndexedFields, values: IndexedValues): Key => encodeKey(["F#", kind, fieldsName(fields), ...valuesOf(values)]),
    /** Every count a field's values keep: what F built again for the field drops first. */
    countsOfField: (kind: string, fields: IndexedFields): KeyRange => prefixRange(["F#", kind, fieldsName(fields)]),
    all: (): KeyRange => prefixRange(["F"]),
    counts: (): KeyRange => prefixRange(["F#"]),
    /** A record set aside under its values, in rank order, as `entry` keeps a live one. */
    aside: (kind: string, fields: IndexedFields, values: IndexedValues, rank: string, id: string): Key => encodeKey(["Fa", kind, fieldsName(fields), ...valuesOf(values), rank, id]),
    asideOfValue: (kind: string, fields: IndexedFields, values: IndexedValues): KeyRange => prefixRange(["Fa", kind, fieldsName(fields), ...valuesOf(values)]),
    asideOfField: (kind: string, fields: IndexedFields): KeyRange => prefixRange(["Fa", kind, fieldsName(fields)]),
    allAside: (): KeyRange => prefixRange(["Fa"]),
  },

  /** C: the live records a seat made, by kind and rank, for `own` sight and `mine`; with a count per seat and kind (D3). Those set aside apart, with no count (`aside`, from format 2). */
  C: {
    entry: (seat: string, kind: string, rank: string, id: string): Key => encodeKey(["C", seat, kind, rank, id]),
    of: (seat: string, kind: string): KeyRange => prefixRange(["C", seat, kind]),
    count: (seat: string, kind: string): Key => encodeKey(["C#", seat, kind]),
    all: (): KeyRange => prefixRange(["C"]),
    counts: (): KeyRange => prefixRange(["C#"]),
    aside: (seat: string, kind: string, rank: string, id: string): Key => encodeKey(["Ca", seat, kind, rank, id]),
    asideOf: (seat: string, kind: string): KeyRange => prefixRange(["Ca", seat, kind]),
    allAside: (): KeyRange => prefixRange(["Ca"]),
  },

  /**
   * T: a term dictionary and posting lists per (kind, field), so a seat that
   * may not see a field never reads its words (D12). A posting is a record
   * holding the term, by its id; the dictionary keeps each term some
   * record of the kind's field holds, while one does. Every value is empty.
   * Format 2 is the first written (Graview HQ feature:f-port-words-search);
   * a port written before it keeps none, and is built in steps.
   */
  T: {
    term: (kind: string, field: string, term: string): Key => encodeKey(["Td", kind, field, term]),
    /** Terms from `prefix` on, for whole words, prefixes and near words. */
    terms: (kind: string, field: string, prefix = ""): KeyRange => stringPrefixRange(["Td", kind, field], prefix),
    posting: (kind: string, field: string, term: string, id: string): Key => encodeKey(["Tp", kind, field, term, id]),
    /** Every posting of the terms from `prefix` on, in term order and by id within one: what a word typed as the start of one reads. */
    postingsFrom: (kind: string, field: string, prefix: string): KeyRange => stringPrefixRange(["Tp", kind, field], prefix),
    postings: (kind: string, field: string, term: string): KeyRange => prefixRange(["Tp", kind, field, term]),
    /** A kind that declares `search: "parts"` keeps trigrams (D12). */
    trigram: (kind: string, field: string, trigram: string, rank: string, id: string): Key => encodeKey(["Tg", kind, field, trigram, rank, id]),
    trigrams: (kind: string, field: string, trigram: string): KeyRange => prefixRange(["Tg", kind, field, trigram]),
    allWords: (): readonly KeyRange[] => [prefixRange(["Td"]), prefixRange(["Tp"]), prefixRange(["Tg"])],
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

  /**
   * S: what a suggestion's reading needs, by the suggestion (Graview HQ
   * feature:f-port-votes-and-suggestions): the seq of its own op, and of
   * every op that answers it — a vote on it, a change that accepts it, an
   * undo of any of those, a decline — so a vote, an accept or a decline
   * reads the ops it is judged on by key, never the log. Beside them, the
   * suggestions each of those ops is read for, by its id, which an undo of
   * it is kept under; and the suggestions a stop declined, whose ops every
   * suggestion's reading needs. An op's seq by its id, so the op an undo
   * takes back is read by key. And an op that may say no to a change (an
   * undo with the op it takes back, a person's link made or broken), kept
   * under each text the change names, with those texts by the op, which
   * the app's own actor is held to (`declinesIn`). And each suggestion
   * under each text its calls say, so the same change proposed again finds
   * the one that waits (`propose`). Each value empty, but an op's seq.
   *
   * From format 2, every seq any of those keys names is kept under `Sp`
   * too (`pinned`), so a trim of the log (`PortStore.trimLog`) keeps those
   * ops in place, by one read of a range of seqs: what a suggestion's
   * reading and a decline still read by key behind the log's horizon.
   */
  S: {
    entry: (suggestion: string, seq: number): Key => encodeKey(["S", suggestion, seq]),
    of: (suggestion: string): KeyRange => prefixRange(["S", suggestion]),
    readFor: (op: string, suggestion: string): Key => encodeKey(["Sk", op, suggestion]),
    readForOp: (op: string): KeyRange => prefixRange(["Sk", op]),
    stop: (suggestion: string): Key => encodeKey(["Ss", suggestion]),
    stops: (): KeyRange => prefixRange(["Ss"]),
    seqOf: (op: string): Key => encodeKey(["Sq", op]),
    decline: (named: string, seq: number): Key => encodeKey(["Sd", named, seq]),
    declinesOf: (named: string): KeyRange => prefixRange(["Sd", named]),
    declineName: (op: string, named: string): Key => encodeKey(["Sr", op, named]),
    declineNamesOf: (op: string): KeyRange => prefixRange(["Sr", op]),
    named: (named: string, suggestion: string): Key => encodeKey(["Sn", named, suggestion]),
    namedBy: (named: string): KeyRange => prefixRange(["Sn", named]),
    /** An op's seq that one of the keys above names (format 2): the log keeps that op when it is trimmed. */
    pinned: (seq: number): Key => encodeKey(["Sp", seq]),
    /** The seqs pinned from `from` (included) to `to` (not). */
    pinnedBetween: (from: number, to: number): KeyRange => ({ from: encodeKey(["Sp", from]), to: encodeKey(["Sp", to]) }),
    /** Each key family above that names an op's seq, as a trim pins what a port written before format 2 names. */
    seqRanges: (): readonly KeyRange[] => [prefixRange(["S"]), prefixRange(["Sd"]), prefixRange(["Sq"])],
    all: (): readonly KeyRange[] => [prefixRange(["S"]), prefixRange(["Sk"]), prefixRange(["Ss"]), prefixRange(["Sq"]), prefixRange(["Sd"]), prefixRange(["Sr"]), prefixRange(["Sn"]), prefixRange(["Sp"])],
  },

  /**
   * H: the log's moments, record by record (Graview HQ
   * feature:f-port-log-page-for-a-seat), so a change at any depth is judged
   * for a seat where it stood without reading the log from it to the head.
   * Each op writes, for each record a primitive of it adds, takes out or
   * writes, the record as it stood just before the op (`moment`, the value
   * `{ n?, w? }`: its fields and who wrote them, none where it was not
   * there); for each link it makes or breaks, at both ends, the link and
   * whether it stood just before (`link`); for a record it takes out, what
   * the removal said of when and by whom it was made and touched
   * (`removed`); every string shaped as an id its primitives say of a
   * record, with the last seq that said it (`named`); the last seq that
   * spliced its text (`spliced`); and its own seq by its id (`op`). The
   * moments are whole from the seq `HISTORY_FROM` keeps (`history.ts`).
   */
  H: {
    moment: (id: string, seq: number): Key => encodeKey(["H", id, seq]),
    /** A record's moments from `seq` (included) on. */
    momentsFrom: (id: string, seq: number): KeyRange => ({ from: encodeKey(["H", id, seq]), to: prefixRange(["H", id]).to }),
    removed: (id: string, seq: number): Key => encodeKey(["Hr", id, seq]),
    removedFrom: (id: string, seq: number): KeyRange => ({ from: encodeKey(["Hr", id, seq]), to: prefixRange(["Hr", id]).to }),
    link: (id: string, seq: number, edge: string): Key => encodeKey(["Hl", id, seq, edge]),
    linksFrom: (id: string, seq: number): KeyRange => ({ from: encodeKey(["Hl", id, seq]), to: prefixRange(["Hl", id]).to }),
    named: (id: string, value: string): Key => encodeKey(["Hn", id, value]),
    namedBy: (id: string): KeyRange => prefixRange(["Hn", id]),
    spliced: (id: string): Key => encodeKey(["Hs", id]),
    op: (id: string): Key => encodeKey(["Hq", id]),
    /** One record's link moments of op `seq`. */
    linksAt: (id: string, seq: number): KeyRange => prefixRange(["Hl", id, seq]),
    /** A record's changes from `from` (included) to `to`. */
    momentsBetween: (id: string, from: number, to: number): KeyRange => ({ from: encodeKey(["H", id, from]), to: encodeKey(["H", id, to]) }),
    /** The whole record as it stood just before op `seq`, kept now and then so a record is rebuilt from the nearest, never from every change since. */
    copy: (id: string, seq: number): Key => encodeKey(["Hc", id, seq]),
    copiesFrom: (id: string, seq: number): KeyRange => ({ from: encodeKey(["Hc", id, seq]), to: prefixRange(["Hc", id]).to }),
    /** How many changes, and how many bytes of them, a record's moments hold since its last copy. */
    since: (id: string): Key => encodeKey(["Hk", id]),
    /** What op `seq` kept its moments for, which a trim takes out with it. */
    trail: (seq: number): Key => encodeKey(["Hx", seq]),
    trailsBetween: (from: number, to: number): KeyRange => ({ from: encodeKey(["Hx", from]), to: encodeKey(["Hx", to]) }),
    all: (): readonly KeyRange[] => [prefixRange(["H"]), prefixRange(["Hr"]), prefixRange(["Hl"]), prefixRange(["Hn"]), prefixRange(["Hs"]), prefixRange(["Hq"]), prefixRange(["Hx"]), prefixRange(["Hc"]), prefixRange(["Hk"])],
  },

  /**
   * Z: the graph in the order its fingerprint reads it (`snapshotHash`,
   * Graview HQ feature:f-port-snapshot-hash): every link by where it stands
   * (`edgeId`), then every record by its id, each compared as JavaScript
   * compares the text (its UTF-16 code units, written as bytes), so a hash
   * taken a page at a time reads them in the canonical order. A link's
   * value is the link; a record's is empty, read from `records`.
   */
  Z: {
    link: (edgeKey: string): Key => encodeKey(["Z", 0, utf16(edgeKey)]),
    record: (id: string): Key => encodeKey(["Z", 1, utf16(id)]),
    all: (): KeyRange => prefixRange(["Z"]),
  },

  /** N: counters, each value `encodeNumber(n)`. */
  N: {
    kind: (kind: string): Key => encodeKey(["N", "kind", kind]),
    lifecycle: (kind: string, lifecycle: string): Key => encodeKey(["N", "lifecycle", kind, lifecycle]),
    unlinked: (kind: string): Key => encodeKey(["N", "unlinked", kind]),
    /** The seq of the last op that touched the kind: what `moved` reads (D5). */
    changed: (kind: string): Key => encodeKey(["N", "changed", kind]),
    touch: (id: string): Key => encodeKey(["N", "touch", id]),
    /** Format 2: the app's totals, three numbers of eight bytes each: every record it holds (those set aside among them), the bytes its records (as written, not when or by whom each was last touched) and links take as JSON, and the bytes its log takes as JSON. */
    totals: (): Key => encodeKey(["N", "totals"]),
    all: (): KeyRange => prefixRange(["N"]),
  },

  /** job: a migration's own rows (`migration.ts`): its change, its staged pages and what its planning keeps, under its id; no index, read by the job alone, and swept away once it flips or is abandoned. */
  job: {
    entry: (id: string, ...rest: readonly KeyPart[]): Key => encodeKey(["job", id, ...rest]),
    all: (): KeyRange => prefixRange(["job"]),
  },
} as const;

/** Every key prefix the layouts write, so a test can hold that no two indexes share one. */
export const LAYOUT_PREFIXES: readonly KeyPart[] = ["meta", "records", "log", "K", "Ka", "E", "E#", "Ek", "Ek#", "Ekr#", "El", "EP", "F", "F#", "Fa", "C", "C#", "Ca", "Td", "Tp", "Tg", "Rr", "Ru", "X", "V", "Vr", "Vs", "S", "Sk", "Ss", "Sq", "Sd", "Sr", "Sn", "Sp", "N", "job", "H", "Hr", "Hl", "Hn", "Hs", "Hq", "Hx", "Hc", "Hk", "Z"];
