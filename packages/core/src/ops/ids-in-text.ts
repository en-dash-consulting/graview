/**
 * THE RECORD IDS A TEXT NAMES AS WORDS OF IT: an id quoted inside a longer
 * value ("Assigned to person:pat") names its record as surely as the value
 * that is the id alone, so a seat's sight judges it the same way
 * (`namesUnseen`). At each place a word of the text begins, the longest id
 * held there that ends where a word ends. Only an id that says its kind
 * (`kind:…`, as every minted id and every account does) is looked for: any
 * other is judged as a whole value only, or the app's prose could name it.
 * Each seat the log names is held apart from the records, by its id and by
 * what follows its kind where that reads as no word of prose (`bare`), and
 * looked for only for a seat kept apart from the others (`quotesSeen`).
 */
import { cameByLink, seatsOf } from "../permissions/policy.js";
import type { Principal } from "../permissions/types.js";
import { PERSON_SEAT } from "../graph/archived.js";
import { recordsOf, type Judged } from "../permissions/sight.js";
import { presentOf } from "../seat-of.js";
import type { Author } from "./types.js";
import type { Epoch } from "./log.js";

/** What is never part of a word, though no letter or digit either: a format character (a zero-width space or joiner, a soft hyphen) or a mark that joins the one before it. */
const UNWORDY = /^[\p{Cf}\p{Mn}\p{Me}]$/u;

/** Whether the character at a place is a letter or a digit: an id met beside one is part of another word. */
const wordy = (text: string, at: number): boolean => {
  const code = text.charCodeAt(at);
  if (code < 128) return ((code | 32) > 47 && (code | 32) < 58) || ((code | 32) > 96 && (code | 32) < 123);
  if (Number.isNaN(code)) return false;
  // A character beyond the first plane is read whole, from either half.
  const low = code >= 0xdc00 && code < 0xe000 && at > 0 ? text.codePointAt(at - 1)! : undefined;
  const one = String.fromCodePoint(low !== undefined && low > 0xffff ? low : text.codePointAt(at)!);
  return !UNWORDY.test(one);
};

/** Whether an id is one looked for in texts: one that says its kind. */
const kindSaid = (id: string): boolean => id.indexOf(":") > 0 && id.length > 3;

type Records = { ids(): readonly string[]; kindOf(id: string): string | undefined; creatorOf?(id: string): string | undefined };
type Store = Pick<Judged, "graph" | "log" | "schema">;
export interface Held {
  read: number;
  ops: number;
  longest: number;
  readonly ids: Set<string>;
  readonly firsts: Set<string>;
  /** Each seat the log names, by its id and by what follows its kind (`bare`): its id, and the seq of the change it was first met in (-1 before the log was read). */
  readonly seats: Map<unknown, readonly [string, number]>;
  /** Those of them that say a record of the app's people by what follows its kind: a seat's own word for itself says the seat instead, whichever was met first. */
  readonly people: Set<unknown>;
  /** Each of them as words of a text, made again once another is met. */
  words?: RegExp | undefined;
  /** The host's list of its members this was last read with (`StoreOptions.knownSeats`, `Store.knowSeats`). */
  known?: unknown;
  /** How many words of seats the present this is a moment of had met when it was last read (`pastOf`). */
  present?: number;
  /** Each word two seats are said by (what follows the kind of each): said apart to every seat kept apart, as the one of them that sorts first, whichever was met first. */
  twice?: Set<unknown>;
  /**
   * Whether an id is a record's, where the records are asked one by one (a
   * port's) rather than held in `ids`: every id a text may hold that is
   * shaped as one (no space, at most 200 characters) is asked so, and `ids`
   * holds the rest (`asked`).
   */
  readonly has?: (id: string) => boolean;
  /** Whether any record's id begins with a text, where they are asked one by one: a word no id begins with is asked no further. */
  readonly begins?: (prefix: string) => boolean;
}

/** The ids to find in texts, kept with a log's records: each read once, as the records read it, and the graph's own once. */
const HELD = new WeakMap<object, Held>();

/** What follows an id's kind, where it reads as no word of prose: long, with a digit or `_` in it. */
export const bare = (id: string): string | undefined => {
  const rest = id.slice(id.indexOf(":") + 1);
  return rest.length > 5 && /[\d_]/.test(rest) ? rest : undefined;
};

/** The seats a checkpoint names of what is behind it: who made each record, who wrote each field, and whom each binding bound, ended or not. */
export const seatsOfCheckpoint = (epoch: Pick<Epoch, "creators" | "writers" | "bound">): string[] => [...Object.values(epoch.creators ?? {}), ...Object.values(epoch.writers ?? {}).flatMap(Object.values), ...Object.keys(epoch.bound ?? {})];

/** Whether a kind holds the app's people: a record of it may be keyed by its account, and is looked for by what follows its kind too. */
const people = (store: Store, kind: unknown): boolean => (store.schema?.tryDefinition(kind as string) as { people?: unknown } | undefined)?.people === true;

/** The ids to find in texts, read up to now: the records, and the seats who made each change, for whom, and whom a binding bound (`PERSON_SEAT`). */
function heldOf(store: Store, records: Records): Held {
  const order = records.ids();
  let held = HELD.get(records);
  const log = store.log as { readonly length?: number; opsFrom?(seq: number): readonly { readonly seq: number; readonly author: Author; readonly primitives: readonly { readonly node?: Record<string, unknown>; readonly after?: Record<string, unknown> }[] }[] };
  // Asked of every string a seat is served: read again only once the log grew.
  const grown = log.opsFrom !== undefined && log.length !== held?.ops;
  const known = (store as { readonly knownSeats?: readonly string[] }).knownSeats;
  const present = presentOf(store) as Store | undefined;
  if (held && held.read === order.length && !grown && held.known === known && (!present || held.present === heldOf(present, recordsOf(present.log as never)).seats.size)) return held;
  const record = (id: unknown, seat?: boolean) => {
    if (typeof id !== "string" || !kindSaid(id)) return;
    held!.ids.add(id);
    held!.firsts.add(id[0]!);
    held!.longest = Math.max(held!.longest, id.length);
    if (seat) noteSeat(held!, bare(id), -1, id, true);
  };
  const add = (id: unknown, seq: number, as = id) => noteSeat(held!, id, seq, as);
  if (!held) {
    HELD.set(records, (held = { read: 0, ops: 0, longest: 0, ids: new Set(), firsts: new Set(), seats: new Map(), people: new Set() }));
    // The graph's own records, read as they are held (`Graph.nodes`), once: any it takes later comes by the log. Asked for as a judgment would say it read the whole graph (`readsOf`).
    // Only a graph that holds its records in a map (`Graph`); any other reader's records come by the log.
    const nodes = (store.graph as { readonly nodes?: unknown }).nodes;
    if (nodes instanceof Map) for (const [id, node] of nodes) record(id, people(store, node.kind)), add(node.author, -1), add(node[PERSON_SEAT], -1);
    // The seats its checkpoints name behind the log.
    for (const id of ((log as { epochs?(): readonly Epoch[] }).epochs?.() ?? []).flatMap(seatsOfCheckpoint)) add(id, -1);
  }
  // A moment of the past knows each seat its present does, one that acted only after the moment too (`pastOf`), read again once its present knows more.
  if (present) {
    const now = heldOf(present, recordsOf(present.log as never));
    if (held.present !== now.seats.size) {
      for (const [said, [id]] of now.seats) if (said === id) add(id, -1);
      held.present = now.seats.size;
    }
  }
  // Those the host says are its members (`StoreOptions.knownSeats`), none of whom need have acted; read again once it says them again (`Store.knowSeats`).
  if (held.known !== known) {
    for (const id of known ?? []) add(id, -1);
    held.known = known;
  }
  if (grown) {
    // A log cut back from its end is read again from its horizon.
    for (const op of log.opsFrom!(log.length! < held.ops ? 0 : held.ops)) for (const id of seatsOfOp(op)) add(id, op.seq);
    held.ops = log.length!;
  }
  while (held.read < order.length) {
    const id = order[held.read++]!;
    record(id, people(store, records.kindOf(id)));
    add(records.creatorOf?.(id), -1);
  }
  return held;
}

/** A seat the log names, by its id and, where it is its own, by what follows its kind, the first time it is met; or a record of the people by what follows its kind (`person`), where no seat is said by it. */
export const noteSeat = (held: Held, id: unknown, seq = -1, as = id, person = false): void => {
  if (held.seats.get(id)?.[0] === id && !held.people.has(id)) return;
  for (const [said, one] of seatWords(id, as)) {
    const was = held.seats.get(said);
    // A word two seats are said by is either's: said apart to every seat kept apart, as the one whose own word it is, else the one that sorts first, in whatever order they were met.
    if (was && !person && !held.people.has(said) && was[0] !== one) {
      (held.twice ??= new Set()).add(said);
      if (was[0] !== said && (one === said || one < was[0])) held.seats.set(said, [one, was[1]]);
      continue;
    }
    if (was && (person || !held.people.has(said) || was[0] === one)) continue;
    held.seats.set(said, [one, seq]);
    if (person) held.people.add(said);
    else held.people.delete(said);
    held.words = undefined;
  }
};

/** What a seat is looked for by in texts, each with the id it says: its id, and what follows its kind where the id is its own (`bare`); none where the id says no kind. */
export const seatWords = (id: unknown, as: unknown = id): (readonly [string, string])[] => {
  if (typeof id !== "string" || typeof as !== "string" || !kindSaid(as)) return [];
  const rest = as === id ? bare(id) : undefined;
  return rest === undefined ? [[id, as]] : [[id, as], [rest, id]];
};

/** The seats a change names: who made it, for whom, and whom each record it writes says made it or is bound to (`PERSON_SEAT`). */
export const seatsOfOp = (op: { readonly author: Author; readonly primitives: readonly object[] }): unknown[] => [op.author.id, op.author.onBehalfOf?.id, ...(op.primitives as readonly { readonly node?: Record<string, unknown>; readonly after?: Record<string, unknown> }[]).flatMap(({ node, after }) => [node?.["author"], (node ?? after)?.[PERSON_SEAT]])];

/** Whether a record of the log or the graph holds an id. */
const recordIn = (store: Store, records: Records) => (id: string): boolean => !!store.graph.getNode(id) || records.kindOf(id) !== undefined;

/** A seat the log names that is no record's id: said apart to a seat kept apart (`talkApart`). */
export const seatNamed = (store: Store, records: Records, value: unknown): boolean => namedSeat(heldOf(store, records), recordIn(store, records), value);
export const namedSeat = (held: Held, record: (id: string) => boolean, value: unknown): boolean => held.seats.get(value)?.[0] === value && !record(value as string);

/** Whether a seat is the one reading, or the one it acts for. */
const ownSeat = (seat: Principal, account: string): boolean => seatsOf(seat).some((one) => one.id === account || one.onBehalfOf?.id === account);

/** Each seat the log names that a text quotes as words of it, to a seat kept apart from the others: where, as what, and whose. */
function* seatsQuoted(held: Held, text: string, seat: Principal): Generator<readonly [number, string, string]> {
  if (held.seats.size === 0 || held.seats.get(text)?.[0] === text || !seatsOf(seat).some(cameByLink)) return;
  // The seats as words of the text, as `wordy` reads a word, in one pass: the longest first, so none is read as a shorter one it begins with.
  held.words ??= new RegExp([...held.seats.keys()].sort((one, other) => (other as string).length - (one as string).length).map((said) => (said as string).replace(/\W/g, "\\$&")).join("|"), "g");
  for (const { 0: said, index: at } of text.matchAll(held.words)) if (!wordy(text, at! - 1) && !wordy(text, at! + said.length)) yield [at!, said, held.seats.get(said)![0]];
}

/**
 * WHETHER A SEAT MAY BE TOLD A STRING THAT IS NO RECORD'S ID: as the
 * records it quotes (`namedIn`), where `sees` is given (none, where the
 * seat sees every record). A seat kept apart from the others (`cameByLink`)
 * is told no text that quotes another seat the log names as it is written:
 * it is told the text with that seat said apart (`seatsApartIn`), and where
 * a seat's id is the whole value, it is said apart where it is said
 * (`visitorsApart`, `talkApart`).
 */
export const quotesSeen = (store: Store, records: Records, text: string, sees: ((id: string) => boolean) | undefined, seat: Principal): boolean => quotesIn(heldOf(store, records), recordIn(store, records), text, sees, seat);

/** `quotesSeen` over the ids held and a way to tell a record (a store's own, or a port's). */
export function quotesIn(held: Held, record: (id: string) => boolean, text: string, sees: ((id: string) => boolean) | undefined, seat: Principal): boolean {
  // A text that may hold more ids than are asked one by one is told to none but a seat that sees every record.
  if (sees && !(scan(held, text)?.every(sees) ?? false)) return false;
  for (const [, word, account] of seatsQuoted(held, text, seat)) if (namedSeat(held, record, account) ? held.twice?.has(word) || !ownSeat(seat, account) : sees && !sees(account)) return false;
  return true;
}

/** A text as a seat kept apart is told it: each seat it quotes that is no record's and not the reader's own said as `said` says it; the same string where none is. */
export function seatsApartIn(held: Held, record: (id: string) => boolean, text: string, seat: Principal, said: (account: string) => string): string {
  let out: string | undefined;
  let from = 0;
  for (const [at, word, account] of seatsQuoted(held, text, seat)) {
    if (!namedSeat(held, record, account) || (ownSeat(seat, account) && !held.twice?.has(word))) continue;
    out = (out ?? "") + text.slice(from, at) + said(account);
    from = at + word.length;
  }
  return out === undefined ? text : out + text.slice(from);
}

/** How many words of seats a store's log has met: what a text said apart is said again by once it moves. */
export const seatsMet = (store: Store, records: Records): number => heldOf(store, records).seats.size;

/** `seatsApartIn` over a store's log. */
export const seatsApart = (store: Store, records: Records, text: string, seat: Principal, said: (account: string) => string): string => seatsApartIn(heldOf(store, records), recordIn(store, records), text, seat, said);

/** The records a text names as words of it: any the graph holds, and any the log ever held, removed since or not (`Records.ids`). */
export const namedIn = (store: Store, records: Records, text: string): string[] => scan(heldOf(store, records), text)!;

/** The ids held that a text names as words of it; undefined where it may hold more than are asked one by one (`asked`). */
function scan(held: Held, text: string): string[] | undefined {
  if (held.has) return asked(held, held.has, text);
  const found: string[] = [];
  for (let from = 0; from < text.length; from++)
    if (held.firsts.has(text[from]!) && !wordy(text, from - 1))
      for (let to = Math.min(text.length, from + held.longest); to > from + 3; to--)
        if (!wordy(text, to) && held.ids.has(text.slice(from, to))) {
          if (to - from < text.length) found.push(text.slice(from, to));
          // What follows is read after it: no id is found inside another.
          from = to - 1;
          break;
        }
  return found;
}

/** The most ids and beginnings of one text asked one by one, each counted once however often it is asked. */
const MOST_ASKED = 1024;
/** The most asks of one text, those answered without the port too. */
const MOST_LOOKED = 64 * 1024;
/** The longest id asked one by one: one longer, or holding a space, is held in `Held.ids` (`idShaped`). */
const LONGEST_ASKED = 200;
/** What ends the run of text an id asked one by one lies in: a space or a control character (`idShaped`). */
const UNSHAPED = /[\s\p{Cc}]/gu;

/**
 * `scan` where the records are asked one by one, finding what it finds: at
 * each place a word may begin, the longest id that ends where a word ends.
 * One held in `ids` is looked for as `scan` looks; any other is asked of
 * `has`, where it may be one asked so: in one run of no space, at most
 * `LONGEST_ASKED` long, holding a colon after its first character. Each
 * end is asked from the nearest on, only while some record's id begins
 * with what is read so far (`begins`). Undefined past `MOST_ASKED` asked
 * once each, or `MOST_LOOKED` asks in all: the same for a text however much
 * was read before it.
 */
function asked(held: Held, has: (id: string) => boolean, text: string): string[] | undefined {
  const found: string[] = [];
  const asks = new Set<string>();
  let looked = 0;
  const over = (): boolean => asks.size > MOST_ASKED || looked > MOST_LOOKED;
  let colon = -1;
  let run = -1;
  const begins = (prefix: string): boolean => (looked++, asks.add(`b${prefix}`), held.begins?.(prefix) ?? true);
  for (let from = 0; from < text.length; from++) {
    if (wordy(text, from - 1)) continue;
    if (colon <= from) {
      const next = text.indexOf(":", from + 1);
      colon = next < 0 ? text.length : next;
    }
    if (run < from) {
      UNSHAPED.lastIndex = from;
      run = UNSHAPED.exec(text)?.index ?? text.length;
    }
    // Asked one by one: through a colon that is not its first character, in the run.
    let best = -1;
    if (text[from] !== ":" && colon < run && colon - from < LONGEST_ASKED && begins(text.slice(from, colon + 1))) {
      const askTo = Math.min(run, from + LONGEST_ASKED);
      for (let to = colon + 1; to <= askTo; to++) {
        if (to - from <= 3 || wordy(text, to)) continue;
        const id = text.slice(from, to);
        if (over()) return undefined;
        looked++, asks.add(`h${id}`);
        if (has(id)) best = to;
        // An id is asked further only while some record's begins with it.
        else if (to < askTo && !begins(id)) break;
      }
      if (over()) return undefined;
    }
    // Held whole: the longest first, as `scan` reads them.
    if (held.firsts.has(text[from]!))
      for (let to = Math.min(text.length, from + held.longest); to > Math.max(best, from + 3); to--)
        if (!wordy(text, to) && held.ids.has(text.slice(from, to))) {
          best = to;
          break;
        }
    if (best < 0) continue;
    // What follows is read after it: no id is found inside another.
    if (best - from < text.length) found.push(text.slice(from, best));
    from = best - 1;
  }
  return found;
}

/** The texts a seat was served that named no record, as one string: each between two `SEPARATOR`s, kept with the set and grown as it grows. */
const JOINED = new WeakMap<ReadonlySet<string>, { size: number; joined: string; plain: boolean }>();
// A noncharacter, which no text a person writes holds: a set that holds it is read text by text.
const SEPARATOR = "\uffff";

/**
 * Whether a text other than `whole` holds `part` (`quotedIn`). Asked of every
 * text served for each record a change makes, so over the texts joined into
 * one string (`JOINED`), read in one search rather than one per text. The
 * texts served only ever grow (`UNNAMED`); a set that holds the separator,
 * or a part that does, is read text by text.
 */
function inAnother(texts: ReadonlySet<string>, part: string, whole: string): boolean {
  let joined = JOINED.get(texts);
  if (!joined || joined.size > texts.size) JOINED.set(texts, (joined = { size: 0, joined: SEPARATOR, plain: true }));
  if (joined.size < texts.size) {
    let at = 0;
    const more: string[] = [];
    for (const text of texts) if (at++ >= joined.size) more.push(text), (joined.plain &&= !text.includes(SEPARATOR));
    joined.joined += more.join(SEPARATOR) + SEPARATOR;
    joined.size = texts.size;
  }
  if (!joined.plain || part.includes(SEPARATOR)) {
    for (const text of texts) if (text !== whole && text.includes(part)) return true;
    return false;
  }
  const all = joined.joined;
  for (let at = all.indexOf(part); at >= 0; at = all.indexOf(part, at + 1)) {
    const start = all.lastIndexOf(SEPARATOR, at) + 1;
    const end = all.indexOf(SEPARATOR, at + part.length);
    if (end - start !== whole.length || all.slice(start, end) !== whole) return true;
    // The one text that is `whole` holds nothing else: read on past it.
    at = end;
  }
  return false;
}

/** Whether new ops make a record, or name a seat first, not judged before and hidden from the seat, that a text already served quotes: then what was served is judged again. */
export function quotedIn(texts: ReadonlySet<string>, ops: readonly { readonly seq: number; readonly primitives: readonly { readonly op: string; readonly node?: { readonly id: string; readonly kind: string } }[] }[], judged: ReadonlyMap<string, boolean>, sees: (id: string) => boolean, store: Store, records: Records): boolean {
  // A seat's id is judged as a text that quotes it is (`quotesSeen`), and a record of the app's people by what follows its kind too.
  const quoted = (id: string, rest?: string | false, seat?: boolean): boolean => {
    if (!kindSaid(id) || judged.has(id) || sees(seat ? ` ${id}` : id)) return false;
    return inAnother(texts, id, id) || (!!rest && inAnother(texts, rest, id));
  };
  for (const op of ops) for (const { op: kind, node } of op.primitives) if (kind === "add-node" && quoted(node!.id, people(store, node!.kind) && bare(node!.id))) return true;
  // A seat met first in these changes: the texts served before quoted nobody the log then named.
  for (const [said, [id, seq]] of heldOf(store, records).seats) if (said === id && seq >= (ops[0]?.seq ?? Infinity) && quoted(id, bare(id), true)) return true;
  return false;
}
