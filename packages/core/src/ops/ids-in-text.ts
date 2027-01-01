/**
 * THE RECORD IDS A TEXT NAMES AS WORDS OF IT: an id quoted inside a longer
 * value ("Assigned to person:pat") names its record as surely as the value
 * that is the id alone, so a seat's sight judges it the same way
 * (`namesUnseen`). At each place a word of the text begins, the longest id
 * held there that ends where a word ends. Only an id that says its kind
 * (`kind:…`, as every minted id and every account does) is looked for: any
 * other is judged as a whole value only, or the app's prose could name it.
 */

/** Whether the character at a place is a letter or a digit: an id met beside one is part of another word. */
const wordy = (text: string, at: number): boolean => {
  const code = text.charCodeAt(at) | 32;
  return (code > 47 && code < 58) || (code > 96 && code < 123) || code > 127;
};

/** Whether an id is one looked for in texts: one that says its kind. */
const kindSaid = (id: string): boolean => id.indexOf(":") > 0 && id.length > 3;

/** The ids to find in texts, kept with a log's records: each read once, as the records read it, and the graph's own once. */
const HELD = new WeakMap<object, { read: number; longest: number; readonly ids: Set<string>; readonly firsts: Set<string> }>();

/** The records a text names as words of it: any the graph holds, and any the log ever held, removed since or not (`Records.ids`). */
export function namedIn(graph: object, records: { ids(): readonly string[] }, text: string): string[] {
  const order = records.ids();
  let held = HELD.get(records);
  const add = (id: string) => {
    if (!kindSaid(id)) return;
    held!.ids.add(id);
    held!.firsts.add(id[0]!);
    held!.longest = Math.max(held!.longest, id.length);
  };
  if (!held) {
    HELD.set(records, (held = { read: 0, longest: 0, ids: new Set(), firsts: new Set() }));
    // The graph's own records, read as they are held (`Graph.nodes`), once: any it takes later comes by the log. Asked for as a judgment would say it read the whole graph (`readsOf`).
    // Only a graph that holds its records in a map (`Graph`); any other reader's records come by the log.
    const nodes = (graph as { readonly nodes?: unknown }).nodes;
    if (nodes instanceof Map) for (const id of nodes.keys()) add(id as string);
  }
  while (held.read < order.length) add(order[held.read++]!);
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

/** Whether new ops make a record, not judged before and hidden from the seat, that a text already served quotes: then what was served is judged again. */
export function quotedIn(texts: ReadonlySet<string>, ops: readonly { readonly primitives: readonly { readonly op: string; readonly node?: { readonly id: string } }[] }[], judged: ReadonlyMap<string, boolean>, sees: (id: string) => boolean): boolean {
  for (const op of ops)
    for (const { op: kind, node } of op.primitives)
      if (kind === "add-node" && kindSaid(node!.id) && !judged.has(node!.id) && !sees(node!.id)) for (const text of texts) if (text !== node!.id && text.includes(node!.id)) return true;
  return false;
}
