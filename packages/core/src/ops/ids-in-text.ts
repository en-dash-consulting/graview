/**
 * THE RECORD IDS A TEXT NAMES AS WORDS OF IT: an id quoted inside a longer
 * value ("Assigned to person:pat") names its record as surely as the value
 * that is the id alone, so a seat's sight judges it the same way
 * (`namesUnseen`). At each place a word of the text begins, the longest id
 * held there that ends where a word ends. Only an id that says its kind
 * (`kind:…`, as every minted id and every account does) is looked for: any
 * other is judged as a whole value only, or the app's prose could name it.
 * So is each seat the log names (`seat`), by its id and by what follows its
 * kind where that reads as no word of prose.
 */
import { cameByLink, chainOf, seatsOf } from "../permissions/policy.js";
import type { Principal } from "../permissions/types.js";
import { PERSON_SEAT } from "../graph/archived.js";
import type { Judged } from "../permissions/sight.js";
import type { Author } from "./types.js";

/** Whether the character at a place is a letter or a digit: an id met beside one is part of another word. */
const wordy = (text: string, at: number): boolean => {
  const code = text.charCodeAt(at) | 32;
  return (code > 47 && code < 58) || (code > 96 && code < 123) || code > 127;
};

/** Whether an id is one looked for in texts: one that says its kind. */
const kindSaid = (id: string): boolean => id.indexOf(":") > 0 && id.length > 3;

type Records = { ids(): readonly string[]; kindOf(id: string): string | undefined; creatorOf?(id: string): string | undefined };
interface Held {
  read: number;
  ops: number;
  longest: number;
  readonly ids: Set<string>;
  readonly firsts: Set<string>;
  /** Each seat the log names, by its id and its id without its kind, to its id. */
  readonly seats: Map<string, string>;
  /** The seq of the change each seat was first met in; -1 for one met before the log was read. */
  readonly met: Map<string, number>;
}

/** The ids to find in texts, kept with a log's records: each read once, as the records read it, and the graph's own once. */
const HELD = new WeakMap<object, Held>();

/** What follows an id's kind, where it reads as no word of prose: long, with a digit or `_` in it. */
const bare = (id: string): string | undefined => {
  const rest = id.slice(id.indexOf(":") + 1);
  return rest.length > 5 && /[\d_]/.test(rest) ? rest : undefined;
};

/** Whether a kind holds the app's people: a record of it may be keyed by its account. */
const peopleKind = (store: Pick<Judged, "schema">, kind: string | undefined): boolean => kind !== undefined && (store.schema?.tryDefinition(kind) as { people?: unknown } | undefined)?.people === true;

/** The ids to find in texts, read up to now: the records, and the seats who made each change, for whom, and whom a binding bound. */
function heldOf(store: Pick<Judged, "graph" | "log" | "schema">, records: Records): Held {
  const order = records.ids();
  let held = HELD.get(records);
  const log = store.log as { readonly length?: number; opsFrom?(seq: number): readonly { readonly seq: number; readonly author: Author; readonly primitives: readonly { readonly node?: Record<string, unknown>; readonly after?: Record<string, unknown> }[] }[] };
  // Asked of every string a seat is served: read again only once the log grew.
  if (held && held.read === order.length && (log.opsFrom === undefined || log.length === held.ops)) return held;
  const people = (kind: string | undefined) => (peopleKind(store, kind) ? -1 : undefined);
  const add = (id: unknown, seat?: number) => {
    if (typeof id !== "string" || !kindSaid(id)) return;
    held!.ids.add(id);
    held!.firsts.add(id[0]!);
    held!.longest = Math.max(held!.longest, id.length);
    if (seat === undefined || held!.seats.get(id) === id) return;
    held!.seats.set(id, id);
    held!.met.set(id, seat);
    const rest = bare(id);
    if (rest !== undefined && !held!.seats.has(rest)) {
      held!.seats.set(rest, id);
      held!.ids.add(rest);
      held!.firsts.add(rest[0]!);
    }
  };
  if (!held) {
    HELD.set(records, (held = { read: 0, ops: 0, longest: 0, ids: new Set(), firsts: new Set(), seats: new Map(), met: new Map() }));
    // The graph's own records, read as they are held (`Graph.nodes`), once: any it takes later comes by the log. Asked for as a judgment would say it read the whole graph (`readsOf`).
    // Only a graph that holds its records in a map (`Graph`); any other reader's records come by the log.
    const nodes = (store.graph as { readonly nodes?: unknown }).nodes;
    if (nodes instanceof Map) for (const [id, node] of nodes) add(id, people(node.kind)), add(node.author, -1), add(node[PERSON_SEAT], -1);
  }
  while (held.read < order.length) {
    const id = order[held.read++]!;
    add(id, people(records.kindOf(id)));
    add(records.creatorOf?.(id), -1);
  }
  // Who made a change, and whom a binding bound (`PERSON_SEAT`), come by the log.
  if (log.opsFrom === undefined || log.length === held.ops) return held;
  // A log cut back from its end is read again from its horizon.
  if (log.length! < held.ops) held.ops = 0;
  for (const op of log.opsFrom(held.ops)) {
    for (const by of chainOf(op.author as Principal) ?? [op.author]) add(by.id, op.seq);
    for (const { node, after } of op.primitives) add(node?.["author"], op.seq), add((node ?? after)?.[PERSON_SEAT], op.seq);
  }
  held.ops = log.length!;
  return held;
}

/** A seat the log names that is no record's id: said apart to a seat kept apart (`talkApart`). */
export function seatNamed(store: Pick<Judged, "graph" | "log" | "schema">, records: Records, value: string): boolean {
  return heldOf(store, records).seats.get(value) === value && store.graph.getNode(value) === undefined && records.kindOf(value) === undefined;
}

/**
 * WHETHER A SEAT MAY BE TOLD A STRING THAT IS NO RECORD'S ID: as the
 * records it quotes (`namedIn`). A seat the log names, quoted, or said
 * without its kind, is told to no seat kept apart (`cameByLink`) but that
 * seat itself; where a seat's id is the whole value, it is said apart
 * where it is said (`visitorsApart`, `talkApart`).
 */
export function quotesSeen(store: Pick<Judged, "graph" | "log" | "schema">, records: Records, text: string, sees: (id: string) => boolean, seat: Principal): boolean {
  const held = heldOf(store, records);
  const said = held.seats.get(text);
  if (said === text) return true;
  const found = said !== undefined ? [text] : scan(held, text);
  if (found.length === 0) return true;
  const seen = (id: string): boolean => {
    const said = held.seats.get(id);
    if (said === undefined || !seatNamed(store, records, said)) return sees(said ?? id);
    return !seatsOf(seat).some(cameByLink) || seatsOf(seat).some((one) => one.id === said || one.onBehalfOf?.id === said);
  };
  return found.every(seen);
}

/** The records a text names as words of it: any the graph holds, and any the log ever held, removed since or not (`Records.ids`), and the seats the log names. */
export const namedIn = (store: Pick<Judged, "graph" | "log" | "schema">, records: Records, text: string): string[] => scan(heldOf(store, records), text);

/** The ids held that a text names as words of it. */
function scan(held: Held, text: string): string[] {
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

/** Whether new ops make a record, or name a seat first, not judged before and hidden from the seat, that a text already served quotes: then what was served is judged again. */
export function quotedIn(texts: ReadonlySet<string>, ops: readonly { readonly seq: number; readonly primitives: readonly { readonly op: string; readonly node?: { readonly id: string; readonly kind: string } }[] }[], judged: ReadonlyMap<string, boolean>, sees: (id: string) => boolean, store: Pick<Judged, "graph" | "log" | "schema">, records: Records): boolean {
  // A seat's id is judged as a text that quotes it is (`quotesSeen`): the whole value is said apart where it is said.
  const quoted = (id: string, rest?: string, seat = false): boolean => {
    if (!kindSaid(id) || judged.has(id) || sees(seat ? ` ${id}` : id)) return false;
    for (const text of texts) if (text !== id && (text.includes(id) || (rest !== undefined && text.includes(rest)))) return true;
    return false;
  };
  // A record of the app's people, by its id without its kind too (`peopleKind`).
  for (const op of ops) for (const { op: kind, node } of op.primitives) if (kind === "add-node" && quoted(node!.id, peopleKind(store, node!.kind) ? bare(node!.id) : undefined)) return true;
  // A seat met first in these changes: the texts served before quoted nobody the log then named.
  const first = ops[0]?.seq ?? Infinity;
  for (const [id, seq] of heldOf(store, records).met) if (seq >= first && quoted(id, bare(id), true)) return true;
  return false;
}
