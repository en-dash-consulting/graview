/*
 * LONG TEXT ARRIVES AFTER THE FIRST DRAW (Graview HQ
 * feature:f-page-keeps-its-copy, part 2).
 *
 * A large app's page used to be sent every long text with every record on
 * open: most of the bytes of a cold open. A host that says
 * `openDeferAbove` sends each string field longer than that as a preview
 * (its first words, cut at a word and ending in "…") and names the fields
 * it shortened, record by record (`DeferredFields`). The page's store opens
 * on that snapshot: a read gives the preview, `isDeferred` says so, and
 * `fill` puts the whole values in as no op once the page has fetched them.
 *
 * What a page must never do is act on a preview as if it were the value.
 * A store refuses a call that carries a preview it holds back as a value
 * (an edit form saved before its text arrived), refuses typing into a
 * field still held back, and judges a rule or a computed value that reads
 * one as pending rather than broken. What reads a record whole (its page,
 * an edit form, a search, an agent's read, an export) asks for its own
 * records first, through `whenFilled`.
 */
import type { GraphSnapshot } from "./graph/types.js";
import { isTouchedField } from "./graph/touched.js";

/** How many characters of a long text the preview keeps, at most. */
export const DEFERRED_PREVIEW_CHARS = 240;

/** What ends every preview: it says there is more. */
export const DEFERRED_MORE = "…";

/** The fields of each record that arrived as previews, by record id. */
export type DeferredFields = Readonly<Record<string, readonly string[]>>;

/** The whole values a page fetched, by record id and field. */
export type FilledValues = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

/** A long text's first words: at most `chars` characters, cut at a word where one ends near enough, and "…". */
export function textPreview(text: string, chars: number = DEFERRED_PREVIEW_CHARS): string {
  if (text.length <= chars) return text;
  let cut = text.slice(0, chars);
  const space = cut.search(/\s\S*$/);
  if (space > chars * 0.6) cut = cut.slice(0, space);
  // Never half of a character written as two.
  if (/[\uD800-\uDBFF]$/.test(cut)) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}${DEFERRED_MORE}`;
}

/** Whether a field of a record is one a host may send as a preview: a string, longer than `above`, and none of the record's own names. */
export function defersField(field: string, value: unknown, above: number): value is string {
  return typeof value === "string" && value.length > above && value.length > DEFERRED_PREVIEW_CHARS && field !== "id" && field !== "kind" && !isTouchedField(field) && READS_AS_PROSE.test(value.slice(0, DEFERRED_PREVIEW_CHARS));
}

/** Words with spaces between them in the first of it: an address, a data URL or a token is one long word, sent whole, since its first characters would be a value that is not one. */
const READS_AS_PROSE = /\S\s+\S.*\s+\S/s;

/**
 * A SNAPSHOT WITH ITS LONG TEXTS AS PREVIEWS, for a host to send on open:
 * each string field longer than `above` characters replaced by its
 * preview, and the fields replaced named record by record. Text that
 * does not read as words (an address, a data URL) and links are
 * untouched. `above` that is not a positive number defers nothing.
 */
export function deferLongText<N extends { readonly id: string; readonly kind: string }>(
  snapshot: GraphSnapshot<N>,
  above: number | undefined,
): { readonly snapshot: GraphSnapshot<N>; readonly deferred?: DeferredFields } {
  if (above === undefined || !(above > 0)) return { snapshot };
  const deferred: Record<string, string[]> = {};
  let any = false;
  const nodes = snapshot.nodes.map((node) => {
    let short: Record<string, unknown> | undefined;
    for (const [field, value] of Object.entries(node)) {
      if (!defersField(field, value, above)) continue;
      short ??= { ...node };
      short[field] = textPreview(value);
      (deferred[node.id] ??= []).push(field);
      any = true;
    }
    return (short ?? node) as N;
  });
  return any ? { snapshot: { nodes, edges: snapshot.edges }, deferred } : { snapshot };
}

/** What fetches the whole values of some records for a store, once a page has said how (`openRemote` does). */
export type DeferredFiller = (ids?: readonly string[]) => Promise<void>;

const FILLERS = new WeakMap<object, DeferredFiller>();

/** Says how this store's held-back text is fetched: `openRemote` says it for the store it opens. */
export function setDeferredFiller(store: object, filler: DeferredFiller | undefined): void {
  if (filler) FILLERS.set(store, filler);
  else FILLERS.delete(store);
}

/** A store's own reading of what it holds back, as `whenFilled` asks it. */
interface HoldsBack {
  deferredIds?(): readonly string[];
}

/**
 * ONCE THESE RECORDS' LONG TEXTS HAVE ARRIVED: at once where nothing of
 * them is held back (or the store holds nothing back at all), else once
 * the store's filler has fetched them. Every record held back, when `ids`
 * is not given. Never rejects: a fetch that failed leaves the previews,
 * which every write that would carry one refuses.
 */
export async function whenFilled(store: object, ids?: Iterable<string>): Promise<void> {
  const held = (store as HoldsBack).deferredIds?.() ?? [];
  if (held.length === 0) return;
  const filler = FILLERS.get(store) ?? FILLERS.get(ALIASES.get(store) ?? store);
  if (!filler) return;
  const asked = ids === undefined ? undefined : [...new Set(ids)];
  if (asked !== undefined) {
    const holding = new Set(held);
    if (!asked.some((id) => holding.has(id))) return;
  }
  try {
    await filler(asked?.filter((id) => held.includes(id)));
  } catch {
    // Said by what reads the preview: a write that carries it is refused.
  }
}

/** Whether a store still holds back any of these records' text (or any at all). */
export function holdsBack(store: object, ids?: Iterable<string>): boolean {
  const held = (store as HoldsBack).deferredIds?.() ?? [];
  if (held.length === 0 || ids === undefined) return held.length > 0;
  const holding = new Set(held);
  for (const id of ids) if (holding.has(id)) return true;
  return false;
}

/** What a graph's store still holds back of a record: the fields read as previews. */
export type HeldBackOf = (id: string) => readonly string[];

/**
 * WHERE A GRAPH SAYS WHAT ITS STORE HOLDS BACK: a property of the graph
 * under a symbol every copy of this module shares, so what reads a graph
 * alone (a computed value, a list written as CSV) asks it without
 * importing this module, which would split what a page loads first into
 * one more chunk. A seat's view of the graph reads it through.
 */
export const HELD_BACK = Symbol.for("@graview/core:held-back");

/** What a graph carries under `HELD_BACK`. */
export type GraphHoldsBack = { readonly fieldsOf: HeldBackOf; readonly holds: (id: string, field: string) => boolean; readonly whenFilled: () => Promise<void> };

/** Says what a store's graph holds back, for what reads the graph alone. */
export function holdBackIn(graph: object, of: HeldBackOf | undefined, store?: object): void {
  if (!of) {
    Reflect.deleteProperty(graph, HELD_BACK);
    return;
  }
  const said: GraphHoldsBack = { fieldsOf: of, holds: (id, field) => of(id).includes(field), whenFilled: () => (store ? whenFilled(store) : Promise.resolve()) };
  Object.defineProperty(graph, HELD_BACK, { value: said, configurable: true, enumerable: false, writable: false });
}

const ALIASES = new WeakMap<object, object>();

/** Says a seat's view of a store, or of its graph, reads what that store holds back (`seatView`). */
export function heldBackAlias(view: object, of: object): void {
  ALIASES.set(view, of);
}
